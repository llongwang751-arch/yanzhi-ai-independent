"""Yingge Studio's loopback HTTP desktop host. Python 3.9+; no runtime dependencies."""

import argparse
import contextlib
import http.client
import mimetypes
import os
import re
import secrets
import socket
import subprocess
import sys
import tempfile
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path, PurePosixPath
from urllib import parse, request

from studio_ai import ModelService
from studio_providers import Providers
from studio_cli import CliBridge
from studio_store import (MAX_MEDIA, MAX_PACKAGE, MAX_STATE, MEDIA_NAME, MIB, Problem,
                          Store, atomic_write, json_bytes, object_only, parse_json)
from studio_video import VideoService
from studio_upgrade import BUILD, handoff
from native_pet import PetController, WorkbenchWindow
from call_history import CallHistory
from seko_browser import SekoBrowser, route_seko


FROZEN = getattr(sys, "frozen", False)
APP = Path(sys.executable if FROZEN else __file__).resolve().parent
PUBLIC_ROOT = (Path(sys._MEIPASS) if FROZEN else APP).resolve()
LIBRARY_ROOT = APP if FROZEN else APP.parent
STATIC_TYPES = {".html", ".css", ".js", ".mjs", ".ico", ".svg", ".png", ".jpg",
                ".jpeg", ".gif", ".webp", ".avif", ".woff", ".woff2", ".ttf", ".mp3", ".mp4", ".webm", ".wav"}
EXTRA_MIMES = {".js": "text/javascript", ".mjs": "text/javascript", ".weba": "audio/webm",
               ".m4a": "audio/mp4", ".webm": "video/webm", ".woff2": "font/woff2", ".avif": "image/avif"}


class Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = False

    def __init__(self, address, store):
        super().__init__(address, Handler)
        self.store = store
        self.seko = SekoBrowser(store)
        self.ai = ModelService(store)
        self.providers = Providers(store)
        self.cli = CliBridge(store)
        self.video = VideoService(store)
        from account_service import AccountService
        from studio_hosting import MediaHosting
        self.account = AccountService(store.folder)
        self.hosting = MediaHosting(store)
        self.video.hosting = self.providers.hosting = self.hosting
        self.pet_studio = None
        self.pet_studio_lock = threading.Lock()
        self.web_root = PUBLIC_ROOT
        self.calls = CallHistory(store.folder)
        self.url = f"http://127.0.0.1:{self.server_port}/"
        self.workbench = WorkbenchWindow(lambda: open_window(self.url))
        self.pet = PetController(store.folder, PUBLIC_ROOT / "assets" / "pets", self.workbench.open,
                                 self.open_pet_route)
        self.activity_lock = threading.Lock()
        self.active_requests = 0
        self.opened_window = False
        self.last_activity = time.monotonic()

    def open_pet_route(self, name):
        if name in ("pet-picker", "pet-partner-picker", "pet-hub"):
            panel = "hub" if name == "pet-hub" else "picker"
            url = self.url + "?" + parse.urlencode({"petPanel":panel,"partner":int(name == "pet-partner-picker")}) + "#pet"
            open_window(url, (390, 620))
        else:
            open_window(self.url + "#" + name)

    def monitor_windows(self):
        while True:
            time.sleep(5)
            with self.activity_lock:
                idle = time.monotonic() - self.last_activity
                if (self.active_requests or self.seko.window_open.is_set() or self.pet.public()["visible"]
                        or (self.pet_studio is not None and self.pet_studio.busy())
                        or idle < (30 if self.opened_window else 600)):
                    continue
            self.shutdown()
            return

    def server_close(self):
        try:
            if hasattr(self,"seko"):
                self.seko.close()
            if hasattr(self, "pet"):
                self.pet.close()
        finally:
            super().server_close()


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "YanzhiIndependent/1"
    sys_version = ""

    def setup(self):
        super().setup()
        self.connection.settimeout(180)

    def log_message(self, format, *args):
        # Request bodies, provider keys and local project IDs stay out of process logs.
        pass

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'self'; "
                         "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
                         "media-src 'self' data: blob:; connect-src 'self' data: blob:; "
                         "worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'")
        super().end_headers()

    def check_local(self):
        port = self.server.server_port
        hosts = {f"127.0.0.1:{port}", f"localhost:{port}"}
        if port == 80:
            hosts.update(("127.0.0.1", "localhost"))
        host = self.headers.get("Host", "").lower()
        origin = self.headers.get("Origin")
        if host not in hosts or (origin and origin.lower() != "http://" + host):
            raise Problem(403, "仅接受工作台本机窗口的请求。")
        if self.headers.get("Sec-Fetch-Site") == "cross-site" and self.command != "GET":
            raise Problem(403, "请返回工作台进行操作。")

    def json_response(self, value, status=200):
        body = json_bytes(value)
        self.send_response(status)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def window_session(self):
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Connection", "close")
        self.end_headers()
        self.close_connection = True
        with self.server.activity_lock:
            self.server.opened_window = True
        while True:
            self.wfile.write(b": window open\n\n")
            self.wfile.flush()
            time.sleep(5)

    def request_size(self, limit):
        if self.headers.get("Transfer-Encoding"):
            raise Problem(411, "请求需要提供 Content-Length。")
        length = self.headers.get("Content-Length", "")
        if not length.isascii() or not length.isdigit() or len(length) > 14:
            raise Problem(411, "需要有效的 Content-Length。")
        length = int(length)
        if length > limit:
            raise Problem(413, "文件或请求数据超过容量上限。")
        return length

    @contextlib.contextmanager
    def body_file(self, limit):
        left = self.request_size(limit)
        with tempfile.SpooledTemporaryFile(max_size=MIB, dir=self.server.store.folder) as out:
            while left:
                block = self.rfile.read(min(left, MIB))
                if not block:
                    raise Problem(400, "上传中断，请重新选择文件。")
                out.write(block)
                left -= len(block)
            out.seek(0)
            yield out

    def body_json(self, limit=MIB):
        if self.headers.get_content_type() != "application/json":
            raise Problem(415, "需要 application/json 请求。")
        with self.body_file(limit) as stream:
            return object_only(parse_json(stream.read()))

    def send_stream(self, stream, length, mime, download=None, allow_range=False):
        start, end = 0, length - 1
        partial = False
        if allow_range and self.headers.get("Range"):
            match = re.fullmatch(r"bytes=(\d*)-(\d*)", self.headers["Range"].strip())
            if match and any(match.groups()) and all(len(value) < 20 for value in match.groups()):
                a, b = match.groups()
                if a:
                    start = int(a)
                    end = min(end, int(b)) if b else end
                else:
                    start = max(0, length - int(b))
                partial = start <= end and start >= 0
            if not partial:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{length}")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
        self.send_response(206 if partial else 200)
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", "no-cache" if not download else "no-store")
        if allow_range:
            self.send_header("Accept-Ranges", "bytes")
        if partial:
            self.send_header("Content-Range", f"bytes {start}-{end}/{length}")
        if download:
            self.send_header("Content-Disposition", "attachment; filename*=UTF-8''" + parse.quote(download, safe=""))
        left = max(0, end - start + 1)
        self.send_header("Content-Length", str(left))
        self.end_headers()
        if self.command == "HEAD":
            return
        stream.seek(start)
        while left:
            block = stream.read(min(MIB, left))
            if not block:
                break
            self.wfile.write(block)
            left -= len(block)

    def reply_file(self, path, download=None):
        path = Path(path)
        if not path.is_file():
            raise Problem(404, "找不到该文件。")
        ext = path.suffix.lower()
        mime = EXTRA_MIMES.get(ext) or mimetypes.guess_type(path.name)[0] or "application/octet-stream"
        if mime.startswith("text/"):
            mime += "; charset=utf-8"
        with path.open("rb") as source:
            self.send_stream(source, os.fstat(source.fileno()).st_size, mime, download, allow_range=True)

    def static(self, url_path):
        path = parse.unquote(url_path)
        if path == "/":
            path = "/index.html"
        parts = PurePosixPath(path.lstrip("/")).parts
        if (not parts or "\\" in path or ":" in path or any(s.startswith(".") for s in parts)
                or "\x00" in path or any(s.endswith((" ", ".")) for s in parts)):
            raise Problem(404, "找不到该文件。")
        if parts[0] == "media":
            if len(parts) != 2 or not MEDIA_NAME.fullmatch(parts[1]):
                raise Problem(404, "找不到该素材。")
            return self.reply_file(self.server.store.media / parts[1])
        root = self.server.web_root
        target = root.joinpath(*parts).resolve()
        public_json = len(parts) > 1 and parts[0] == "assets" and target.suffix.lower() == ".json"
        # Only top-level UI files and dedicated public asset directories are web accessible.
        if ((len(parts) > 1 and parts[0] not in ("assets", "fonts", "icons", "vendor", "static"))
                or root not in target.parents or (target.suffix.lower() not in STATIC_TYPES and not public_json)
                or target == self.server.store.folder or self.server.store.folder in target.parents):
            raise Problem(404, "找不到该文件。")
        self.reply_file(target)

    def route(self):
        self.check_local()
        route = parse.urlsplit(self.path)
        path, method = route.path, self.command
        store = self.server.store
        if path.startswith("/api/jianying/"):
            from jianying_export import route_jianying
            return route_jianying(self, path, method)
        if path == "/api/account/shot":
            from official_shot import route_shot
            return route_shot(self,method)
        if path == "/api/account/cover":
            from official_cover import route_cover
            return route_cover(self, method)
        if path == "/api/account" or path.startswith("/api/account/"):
            from account_service import route_account
            return route_account(self, path, method)
        if path == "/api/hosting/config" and method in ("GET", "PUT"):
            hosting = self.server.hosting
            return self.json_response(hosting.public() if method == "GET" else hosting.update(self.body_json()))
        if path in ("/api/hosting/test", "/api/hosting/upload") and method == "POST":
            hosting = self.server.hosting
            run = hosting.test if path.endswith("/test") else hosting.upload_local
            return self.json_response(run(self.body_json()))
        if path.startswith("/api/pet/packages/"):
            from pet_packages import handle_pet_packages
            return handle_pet_packages(self,path,method)
        if path=="/api/pet/studio/jobs" and method=="POST" or path.startswith("/api/pet/studio/jobs/") and method=="GET":
            with self.server.pet_studio_lock:
                if self.server.pet_studio is None:
                    from pet_studio import PetStudio
                    self.server.pet_studio=PetStudio(self.server)
            studio=self.server.pet_studio
            if method=="POST":
                return self.json_response(studio.create(self.body_json()),202)
            return self.json_response(studio.get(path.rsplit("/",1)[1]))
        if path.startswith("/api/seko/"):
            return route_seko(self,path.removeprefix("/api/seko/"),method)
        if path.startswith("/api/cli/"):
            if path=="/api/cli/config" and method=="GET":return self.json_response(self.server.cli.public())
            if path=="/api/cli/config" and method=="PUT":
                data=self.body_json()
                with store.lock:
                    cfg=self.server.cli.update(data)
                    for kind in ("image","video"):
                        if data.get(kind+"Default") is True:self.server.providers.activate(kind,"")
                return self.json_response(cfg)
            if path=="/api/cli/confirm" and method=="POST":return self.json_response(self.server.cli.confirm(self.body_json()))
            if path=="/api/cli/models" and method=="POST":return self.json_response(self.server.cli.models(self.body_json()))
            if path=="/api/cli/login" and method=="POST":return self.json_response(self.server.cli.login(self.body_json()))
            if path=="/api/cli/jobs" and method=="POST":return self.json_response(self.server.cli.submit(self.body_json()))
            if path.startswith("/api/cli/jobs/") and method=="GET":return self.json_response(self.server.cli.poll(path.removeprefix("/api/cli/jobs/")))
        if path.startswith("/api/extensions/"):
            from studio_extensions import route_extensions
            return route_extensions(self, path.removeprefix("/api/extensions/"), method)
        if method in ("GET", "POST") and (path == "/api/cut" or path.startswith("/api/cut/")):
            from cut_service import handle_cut
            if handle_cut(self):
                return
        if method in ("GET", "HEAD"):
            if path == "/api/window" and method == "GET":
                return self.window_session()
            if path == "/api/health":
                return self.json_response({"app": "yanzhi-independent", "instance": store.instance,
                                           "desktopPet": True, "build": BUILD})
            if path == "/api/pet":
                return self.json_response(self.server.pet.public())
            if path == "/api/calls":
                return self.json_response(self.server.calls.snapshot())
            if path == "/api/state":
                return self.json_response(store.snapshot())
            if path == "/api/project-sizes":
                return self.json_response(store.project_sizes())
            if path == "/api/ai/router":
                return self.json_response(self.server.ai.router.public())
            if path == "/api/ai/config":
                cfg=self.server.ai.public()
                plugin=self.server.providers.active("image")
                if plugin:cfg.update(imageDefaultPlugin=plugin["name"],imageEffectiveBaseURL=plugin["baseUrl"],imageEffectiveModel=plugin["model"])
                cli=self.server.cli.default("image")
                if cli:cfg.update(imageDefaultPlugin=cli,imageEffectiveBaseURL="cli:"+cli,imageEffectiveModel=cli)
                return self.json_response(cfg)
            if path == "/api/video/config":
                cfg=self.server.video.public()
                plugin=self.server.providers.active("video")
                if plugin:cfg["defaultPlugin"]=plugin
                cli=self.server.cli.default("video")
                if cli:cfg["defaultPlugin"]={"id":cli,"name":cli,"model":cli}
                return self.json_response(cfg)
            if path.startswith("/api/video/jobs/"):
                job_id=path[len("/api/video/jobs/"):]
                if job_id.startswith("cli-"):return self.json_response(self.server.cli.poll(job_id))
                return self.json_response(self.server.providers.poll(job_id) if job_id.startswith("plugin-") else self.server.video.poll(job_id))
            if path in ("/api/backup", "/api/export"):
                projects = None if path == "/api/backup" else parse.parse_qs(route.query).get("id", [])
                file_name = "盐值整库备份.zip" if projects is None else "盐值项目包.zip"
                with store.package(projects) as file:
                    size = file.seek(0, os.SEEK_END)
                    return self.send_stream(file, size, "application/zip", file_name)
            return self.static(path)
        if method == "PUT":
            if path == "/api/ai/router":
                return self.json_response(self.server.ai.router.update(self.body_json()))
            if path == "/api/pet":
                return self.json_response(self.server.pet.update(self.body_json()))
            if path == "/api/state":
                content = self.body_json(MAX_STATE)
                state = store.commit(content, content.get("revision"))
                return self.json_response({"revision": state["revision"], "initialized": True})
            if path == "/api/ai/config":
                return self.json_response(self.server.ai.update(self.body_json()))
            if path == "/api/video/config":
                return self.json_response(self.server.video.update(self.body_json()))
        if method == "POST":
            if path == "/api/calls/clear":
                if self.headers.get("Content-Length", "0") != "0":
                    self.body_json()
                return self.json_response(self.server.calls.clear_finished())
            if path == "/api/desktop/open":
                self.body_json()
                if self.server.pet.public()["enabled"]:
                    self.server.pet.start()
                threading.Thread(target=self.server.workbench.open, daemon=True).start()
                return self.json_response({"opened": True})
            if path == "/api/canvas/open-folder":
                import hashlib
                import shutil
                board_id = self.body_json().get("canvasId")
                boards = store.snapshot()["settings"].get("tools", {}).get("boards", [])
                board = next((b for b in boards if b["id"] == board_id), None)
                if board is None:
                    raise Problem(404, "找不到对应的画布。")
                # A stable per-board directory lets Explorer reveal this board's media.
                folder = store.folder / "画布素材" / hashlib.sha256(board_id.encode()).hexdigest()[:24]
                folder.mkdir(parents=True, exist_ok=True)
                for card in board["cards"]:
                    node = card.get("canvasNode", {})
                    url = node.get("mediaUrl") or card.get("output") or card.get("originalAudio") or card.get("media", "")
                    filename = url.removeprefix("/media/")
                    if not url.startswith("/media/") or not MEDIA_NAME.fullmatch(filename):
                        continue
                    source = store.media / filename
                    target = folder / filename
                    if source.is_file() and not target.exists():
                        try:
                            os.link(source, target)
                        except FileExistsError:
                            pass
                        except OSError:
                            shutil.copy2(source, target)
                if os.name == "nt":
                    os.startfile(folder)
                else:
                    raise Problem(501, "此功能需要 Windows 文件资源管理器。")
                return self.json_response({"ok": True})
            if path == "/api/media":
                with self.body_file(MAX_MEDIA) as file:
                    return self.json_response(store.upload(file, self.headers.get_content_type()), 201)
            if path in ("/api/import", "/api/restore", "/api/migration/import", "/api/migration/preview"):
                expected = self.headers.get("If-Match")
                if expected is not None:
                    expected = expected.strip().strip('"')
                    if not expected.isascii() or not expected.isdigit() or len(expected) > 15:
                        raise Problem(400, "库版本无效。")
                    expected = int(expected)
                with self.body_file(MAX_PACKAGE) as file:
                    if path.startswith("/api/migration/"):
                        return self.json_response(store.migrate_original(file, commit=path.endswith("/import"), expected=expected))
                    return self.json_response(store.unpack(file, path.rsplit("/", 1)[1], expected))
            if path == "/api/ai/cancel":
                return self.json_response(self.server.ai.cancel(self.body_json()))
            if path in ("/api/ai/chat", "/api/ai/compare"):
                payload = self.body_json(2 * MIB)
                return self.json_response(self.server.ai.chat(payload,compare=path.endswith("/compare"),record=self.server.calls.run))
            if path == "/api/ai/image":
                payload = self.body_json()
                cli=self.server.cli.default("image")
                if cli:return self.json_response(self.server.calls.run("CLI 分镜出图",lambda: self.server.cli.image(payload,cli)))
                return self.json_response(self.server.calls.run("分镜出图", lambda: self.server.providers.image(payload) if self.server.providers.active("image") else self.server.ai.image(payload)))
            if path == "/api/speech":
                from studio_speech import synthesize
                payload = self.body_json()
                return self.json_response(self.server.calls.run("本机配音", lambda: synthesize(store, payload)))
            if path == "/api/video/frame":
                return self.json_response(self.server.video.frame(self.body_json()))
            if path == "/api/video/jobs":
                payload = self.body_json()
                override = payload.get("provider")
                if override:
                    local_client = {"dreamina-cli":"dreamina","xiaoyunque":"pippit","neowow":"neowow"}.get(override)
                    if local_client:
                        return self.json_response(self.server.calls.run("CLI 动态镜头",lambda: self.server.cli.submit({**payload,"kind":"video","provider":local_client})))
                    if override == "video-plugin":
                        return self.json_response(self.server.calls.run("插件动态镜头",lambda: self.server.providers.submit("video",payload,channel_id=payload.get("channelId") or "")))
                    if override == "video-api":
                        config = self.server.video.public()
                        model = payload.get("model")
                        expected = config["keyframeModel"] if payload.get("lastFrame") else config["i2vModel"] if payload.get("firstFrame") else config["model"]
                        if model and model != expected:
                            raise Problem(400,"已配置的视频 API 在此生成模式使用 "+expected+"，请选择该模型或跟随默认。")
                        return self.json_response(self.server.calls.run("视频 API 动态镜头", lambda: self.server.video.submit(payload)))
                    raise Problem(400, "此视频渠道尚未连接本机生成服务。可以在模型设置中配置视频插件，再从本镜选择该插件。")
                cli=self.server.cli.default("video")
                if cli:return self.json_response(self.server.calls.run("CLI 动态镜头",lambda: self.server.cli.submit({**payload,"kind":"video","provider":cli})))
                return self.json_response(self.server.calls.run("提交动态镜头", lambda: self.server.providers.submit("video",payload) if self.server.providers.active("video") else self.server.video.submit(payload)))
        raise Problem(404, "未找到这个工作台操作。")

    def dispatch(self):
        with self.server.activity_lock:
            self.server.active_requests += 1
        try:
            self.route()
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, socket.timeout):
            self.close_connection = True
        except Problem as exc:
            self.close_connection = True
            self.json_response({"error": str(exc), **getattr(exc,"details",{})}, exc.status)
        except (OSError, ValueError, RuntimeError, ImportError, RecursionError) as exc:
            self.close_connection = True
            if sys.stderr is not None:
                print(type(exc).__name__, file=sys.stderr)
            self.json_response({"error": "本机操作失败，请检查磁盘空间、程序文件和目录权限。"}, 500)
        finally:
            with self.server.activity_lock:
                self.server.last_activity = time.monotonic()
                self.server.active_requests -= 1

    do_GET = do_PUT = do_POST = do_HEAD = dispatch


def open_window(url, dimensions=(1280, 860)):
    if os.name == "nt":
        from studio_frame import open_native_window, size_new_window
        token = secrets.token_hex(5)
        parts = parse.urlsplit(url)
        query = parse.parse_qsl(parts.query, keep_blank_values=True) + [("desktop", "1"), ("frame", token)]
        desktop_url = parse.urlunsplit(parts._replace(query=parse.urlencode(query)))
        native = open_native_window(desktop_url, dimensions, PUBLIC_ROOT)
        if native:
            if getattr(sys, "frozen", False):
                # A second invocation may attach to an existing library and return
                # immediately. Its native host still runs from this invocation's
                # one-file extraction directory until the window has closed.
                threading.Thread(target=native[0].wait, name="native-window-lifetime", daemon=False).start()
            return native
        for var, suffix in (("ProgramFiles(x86)", "Microsoft/Edge/Application/msedge.exe"),
                            ("ProgramFiles", "Microsoft/Edge/Application/msedge.exe"),
                            ("ProgramFiles", "Google/Chrome/Application/chrome.exe"),
                            ("LOCALAPPDATA", "Google/Chrome/Application/chrome.exe")):
            candidate = Path(os.environ.get(var, ".")) / suffix
            if candidate.is_file():
                try:
                    subprocess.Popen([str(candidate), "--app=" + desktop_url, "--window-size=%d,%d" % dimensions], close_fds=True,
                                     stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                    with contextlib.suppress(OSError, AttributeError):
                        size_new_window(token, dimensions)
                    return
                except OSError:
                    pass
    webbrowser.open(url)


@contextlib.contextmanager
def single_writer(folder, filename=".writer.lock"):
    # An OS-held byte/file lock survives exceptions and is released on process exit.
    with (folder / filename).open("a+b") as file:
        if file.tell() == 0:
            file.write(b"1")
            file.flush()
        file.seek(0)
        try:
            if os.name == "nt":
                import msvcrt
                msvcrt.locking(file.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(file, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            yield False
            return
        try:
            yield True
        finally:
            file.seek(0)
            if os.name == "nt":
                msvcrt.locking(file.fileno(), msvcrt.LK_UNLCK, 1)
            else:
                fcntl.flock(file, fcntl.LOCK_UN)


def running_port(folder, instance):
    try:
        port = int((folder / ".port").read_text("ascii"))
        url = "http://127.0.0.1:" + str(port) + "/api/health"
        opener = request.build_opener(request.ProxyHandler({}))
        with opener.open(url, timeout=2) as resp:
            health = parse_json(resp.read(2048))
            if health.get("app") == "yanzhi-independent" and health.get("instance") == instance:
                return port, health.get("build")
    except (OSError, ValueError, Problem, http.client.HTTPException):
        pass
    return None, None


def main():
    args = argparse.ArgumentParser(description="盐值AI独立版本机服务")
    args.add_argument("--port", type=int, default=18329)
    args.add_argument("--data-dir", type=Path)
    args.add_argument("--project", help="启动后直接打开该片库内指定项目的分镜台")
    args.add_argument("--no-browser", action="store_true")
    args.add_argument("--upgrade-when-idle", action="store_true", help="等待当前打开的旧版片库自然退出")
    opt = args.parse_args()
    target = "#project/" + parse.quote(opt.project, safe="") if opt.project else ""
    try:
        store = Store(opt.data_dir or LIBRARY_ROOT / "片库数据", PUBLIC_ROOT)
        with tempfile.TemporaryFile(dir=store.folder):
            pass
    except PermissionError:
        if opt.data_dir or os.name != "nt" or (LIBRARY_ROOT / "片库数据" / "library.json").exists():
            raise
        store = Store(Path(os.environ["LOCALAPPDATA"]) / "YanzhiIndependent" / "片库数据", PUBLIC_ROOT)
    def serve():
        # The previous workbench can save a newer revision during handoff.
        # Read its final committed data only after acquiring the writer lock.
        current_store = Store(store.folder, PUBLIC_ROOT)
        try:
            server = Server(("127.0.0.1", opt.port), current_store)
        except OSError as exc:
            if exc.errno not in (48, 98, 10048, 10013):
                raise
            server = Server(("127.0.0.1", 0), current_store)
        with server:
            port = server.server_port
            atomic_write(store.folder / ".port", str(port).encode())
            url = f"http://127.0.0.1:{port}/"
            if sys.stdout:
                print(url, flush=True)
            if not opt.no_browser:
                server.pet.start()
                threading.Thread(target=server.monitor_windows, daemon=True).start()
                if target:
                    threading.Timer(0.2, open_window, args=(url + target,)).start()
                else:
                    threading.Timer(0.2, server.workbench.open).start()
            try:
                server.serve_forever()
            except KeyboardInterrupt:
                pass

    with single_writer(store.folder) as owner:
        if owner:
            return serve()
    deadline = time.monotonic() + 5
    port, build = running_port(store.folder, store.instance)
    while not port and time.monotonic() < deadline:
        time.sleep(0.15)
        port, build = running_port(store.folder, store.instance)
    if not port:
        with single_writer(store.folder) as owner:
            if owner:
                return serve()
        raise Problem(503, "项目库正在由另一个进程启动，请稍后再打开。")
    if sys.stdout:
        print(f"http://127.0.0.1:{port}/", flush=True)
    if target and not opt.no_browser and not opt.upgrade_when_idle:
        open_window(f"http://127.0.0.1:{port}/" + target)
    elif not opt.no_browser and not opt.upgrade_when_idle:
        url = f"http://127.0.0.1:{port}/"
        try:
            opener = request.build_opener(request.ProxyHandler({}))
            req = request.Request(url + "api/desktop/open", b"{}", {"Content-Type": "application/json"})
            with opener.open(req, timeout=6) as response:
                response.read(2048)
        except (OSError, http.client.HTTPException):
            open_window(url)
    if build is None or build < BUILD:
        return handoff(store.folder, store.instance, port, single_writer, running_port, serve)


if __name__ == "__main__":
    import multiprocessing
    multiprocessing.freeze_support()
    try:
        main()
    except Exception as failure:
        if os.name == "nt" and sys.stderr is None:
            import ctypes
            ctypes.windll.user32.MessageBoxW(None, str(failure), "盐值AI独立版启动失败", 16)
        else:
            raise
