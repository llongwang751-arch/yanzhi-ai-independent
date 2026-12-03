"""Use only Chrome's visible, regular Windows controls for an existing Seko session."""

import ctypes
import json
import os
import subprocess
import time
import uuid
import winreg
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from studio_store import MAX_MEDIA, Problem

ORIGIN = "https://seko.sensetime.com"
NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)
SCRIPT = Path(__file__).with_name("seko_chrome_ui.ps1")
PS_BOOT = (
    "[Console]::InputEncoding=[Text.UTF8Encoding]::new($false);"
    "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false);"
    "$q=([Console]::In.ReadToEnd() | ConvertFrom-Json);"
    "& ([ScriptBlock]::Create([IO.File]::ReadAllText($env:SEKO_UI_SCRIPT,[Text.Encoding]::UTF8)))"
)


def chrome_path():
    candidates = []
    for hive in (winreg.HKEY_CURRENT_USER, winreg.HKEY_LOCAL_MACHINE):
        try:
            with winreg.OpenKey(hive, r"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe") as key:
                candidates.append(Path(winreg.QueryValueEx(key, "")[0]))
        except OSError:
            pass
    for name in ("PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA"):
        if os.environ.get(name):
            candidates.append(Path(os.environ[name]) / "Google/Chrome/Application/chrome.exe")
    for candidate in candidates:
        if candidate.name.lower() == "chrome.exe" and candidate.is_file():
            return str(candidate)
    raise Problem(404, "请安装 Google Chrome，再打开商汤 Seko。")


def window(action, **args):
    shell = Path(os.environ["SystemRoot"]) / "System32/WindowsPowerShell/v1.0/powershell.exe"
    try:
        proc = subprocess.run(
            [str(shell), "-NoLogo", "-NoProfile", "-NonInteractive", "-Command", PS_BOOT],
            input=json.dumps({"act": action, **args}, ensure_ascii=False).encode("utf-8"),
            capture_output=True, timeout=11, creationflags=NO_WINDOW,
            env={**os.environ, "SEKO_UI_SCRIPT": str(SCRIPT)},
        )
        result = json.loads(proc.stdout.decode("utf-8-sig"))
    except (ValueError, UnicodeError, OSError, subprocess.TimeoutExpired):
        raise Problem(503, "未能读取 Chrome 的可见控件，请将 Seko 标签页置于前台后重试。") from None
    if result.get("error"):
        raise Problem(409, str(result["error"])[:230])
    return result


def downloads_folder():
    guid = (ctypes.c_ubyte * 16).from_buffer_copy(uuid.UUID("374de290-123f-4565-9164-39c4925e467b").bytes_le)
    pointer = ctypes.c_void_p()
    hr = ctypes.windll.shell32.SHGetKnownFolderPath(ctypes.byref(guid), 0, None, ctypes.byref(pointer))
    if hr:
        return Path.home() / "Downloads"
    try:
        return Path(ctypes.wstring_at(pointer.value))
    finally:
        ctypes.windll.ole32.CoTaskMemFree(pointer)


def completed_files(folder):
    entries = {}
    try:
        for p in folder.iterdir():
            if p.suffix.lower() in (".mp4", ".webm") and not p.is_symlink() and not p.is_junction():
                try:
                    st = p.stat()
                    if p.is_file():
                        entries[p.name] = (st.st_size, st.st_mtime_ns, st.st_ctime_ns)
                except OSError:
                    continue
    except OSError:
        pass
    return entries


def import_video(store, path):
    ext = path.suffix.lower()
    if ext not in (".mp4", ".webm") or not 0 < path.stat().st_size <= MAX_MEDIA:
        raise Problem(400, "请选择 128 MB 以内的 MP4 或 WebM 成片。")
    with path.open("rb") as stream:
        header = stream.read(12)
        if (ext == ".mp4" and header[4:8] != b"ftyp") or (ext == ".webm" and not header.startswith(b"\x1a\x45\xdf\xa3")):
            raise Problem(415, "文件内容与所选视频格式不符。")
        stream.seek(0)
        return store.upload(stream, "video/mp4" if ext == ".mp4" else "video/webm")["url"]


class ExistingChrome:
    def __init__(self, service):
        self.service = service
        self.handles = {}

    def _current(self, job):
        hwnd = self.handles.get(job["id"])
        win = window("inspect", hwnd=hwnd) if hwnd else window("inspect")
        return win if win["found"] or not hwnd else window("inspect")

    def _open(self, job, url):
        subprocess.Popen([chrome_path(), "--new-tab", url], creationflags=NO_WINDOW)
        for _ in range(6):
            current = window("inspect")
            if current["found"] and (self.service._safe_url(current["url"]) == url or
                                     url == ORIGIN + "/" and urlsplit(current["url"]).path == "/"):
                self.handles[job["id"]] = current["hwnd"]
                return current
            time.sleep(0.2)
        raise Problem(409, "请在常用 Chrome 中切到刚打开的 Seko 标签页，再重试。")

    @staticmethod
    def _at(win, action, **fields):
        result = window(action, hwnd=win["hwnd"], expected=win["url"], **fields)
        if not result["found"]:
            raise Problem(409, "此 Chrome 窗口已更换标签页，请切回 Seko 作品。")
        return result

    def command(self, action, job, data):
        service = self.service
        current = self._current(job)
        work = job.get("workURL", "")
        active = service._safe_url(current["url"]) if current["found"] else ""
        if action == "open":
            if current["found"] and (not work or active == work):
                self._at(current, "front")
            else:
                current = self._open(job, work or ORIGIN + "/")
            self.handles[job["id"]] = current["hwnd"]
            return {**job, "windowOpen": True}
        if action == "prepare" and not work:
            if not current["found"] or urlsplit(current["url"]).path != "/":
                current = self._open(job, ORIGIN + "/")
            self._at(current, "canvas")
            for _ in range(6):
                current = window("inspect", hwnd=current["hwnd"])
                if current["found"] and service._safe_url(current["url"]):
                    break
                time.sleep(.3)
            if not current["found"] or urlsplit(current["url"]).path.rstrip("/") != "/infinite-canvas":
                raise Problem(409, "已打开新画布，请等官网载入，在视频节点上点击「填写选中视频节点」。")
            active = service._safe_url(current["url"])
            if not active:
                raise Problem(409, "画布还未获得官网作品编号，请稍后关联。")
            job = service.update(job, workURL=active, phase="已建分镜画布", note="在新画布上选择「视频生成」，可继续填写节点。")
            work = active
            data = {**data, "fresh": True}
        if not current["found"]:
            raise Problem(409, "请在常用 Google Chrome 中显示 Seko 作品的标签页，再回到工作台操作。")
        self.handles[job["id"]] = current["hwnd"]
        if action == "inspect":
            return {**job, "candidateURL": active}
        if action == "bind":
            if not active or data.get("workURL") != active:
                raise Problem(409, "官网作品发生了变化，请重新确认当前作品。")
            if job.get("video") and work != active:
                raise Problem(409, "已有成片的记录不能改关联到另一个作品。")
            return service.update(job, workURL=active, phase="已关联作品", note="可同步作品状态或下载当前视频。")
        resumed_new_canvas = False
        if work and active and action in ("prepare", "node") and job["phase"] == "已建分镜画布":
            bound_url, selected_url = urlsplit(work), urlsplit(active)
            bound_ids, selected_ids = parse_qs(bound_url.query), parse_qs(selected_url.query)
            resumed_new_canvas = (bound_url.path == selected_url.path == "/infinite-canvas"
                                  and "canvasId" in bound_ids and "nodeId" not in bound_ids
                                  and bound_ids["canvasId"] == selected_ids.get("canvasId"))
        if work and active != work and not resumed_new_canvas:
            raise Problem(409, "Chrome 当前选中的是其他作品或节点。请打开原作品，或重新确认作品关联。")
        if action in ("node", "prepare"):
            if not active:
                raise Problem(409, "请先在 Seko 无限画布中打开空白视频节点。")
            text = " ".join((job["prompt"] + ("　台词：" + job["dialogue"] if job["dialogue"] else "")).splitlines())
            answer = self._at(current, "node", prompt=text, fresh=bool(data.get("fresh")))
            url = service._safe_url(answer["url"])
            if not url:
                raise Problem(409, "官网作品编号发生变化，请重新确认关联。")
            return service.update(job, workURL=url, phase="已填写视频节点", note=f"提示词已填入 Chrome 并关联此节点。请在官网核对 {job['ratio']}、{job['duration']} 秒、模型和积分后自行决定是否生成。")
        if not work:
            raise Problem(409, "请先确认「关联当前作品」。")
        if action == "status":
            status = self._at(current, "status").get("state")
            return service.update(job, phase=status if status and not job["video"] else job["phase"],
                                  note="官网当前显示「" + status + "」。" if status else "当前页尚未显示可识别的生成状态。")
        if action in ("download", "arm"):
            if job.get("video"):
                return job
            folder = downloads_folder()
            baseline = completed_files(folder)
            self._at(current, "download")
            previous = None
            for _ in range(18):
                time.sleep(.55)
                changes = {k: v for k, v in completed_files(folder).items() if k not in baseline}
                if len(changes) > 1:
                    break
                if len(changes) == 1 and changes == previous:
                    name = next(iter(changes))
                    file = folder / name
                    # Check the address once again before attaching the user's download.
                    if service._safe_url(self._at(current, "inspect")["url"]) != work:
                        break
                    return service.update(job, video=import_video(service.store, file), filename=name[:150],
                                          phase="成片已接收", note="请在此处试播核对后，点「应用到原分镜」。")
                previous = changes
            return service.update(job, note="已点击官网下载。若 Chrome 另存到了自定义位置或出现多个视频，请点「选择已下载成片」。")
        raise Problem(404, "未知的 Chrome 作品操作。")
