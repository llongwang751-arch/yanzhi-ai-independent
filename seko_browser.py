"""Use Seko's visible creation flow in the user's Chrome or a separate Chrome window."""

import queue
import re
import threading
import time
import uuid
from concurrent.futures import Future, TimeoutError as FutureTimeout
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from seko_chrome import ExistingChrome, import_video, chrome_path
from studio_ai import local_media
from studio_store import Problem, atomic_write, json_bytes, parse_json, MAX_MEDIA

OFFICIAL = "https://seko.sensetime.com"
WORK_ID = re.compile(r"[A-Za-z0-9_-]{1,256}\Z")
LOGIN = re.compile(r"(手机号|手机号码|验证码)")
STATES = re.compile(
    r"^(?:生成中[，,]\s*请稍候[。…]*|正在生成(?:中)?|生成中|等待中|排队中|生成失败|生成成功|生成完成|已完成|审核中|已取消)(?:[\s·：:，,（(]*\d{1,3}\s*%[)）]?)?$"
)


class SekoBrowser:
    def __init__(self, store, origin=OFFICIAL, headless=False):
        self.store, self.origin, self.headless = store, origin.rstrip("/"), headless
        self.path = store.folder / "seko-jobs.json"
        self.lock, self.commands = threading.RLock(), queue.Queue()
        self.jobs = parse_json(self.path.read_bytes()) if self.path.exists() else {}
        self.thread = self.context = self.driver = None
        self.pages, self.armed = {}, {}
        self.stopping = False
        self.window_open = threading.Event()
        self.chrome = ExistingChrome(self)

    def public(self):
        with self.lock:
            return {"jobs": [{"browserMode":"dedicated-chrome", **j} for j in reversed(list(self.jobs.values()))]}

    def update(self, job, **changes):
        with self.lock:
            value = {**job, **changes}
            new = {**self.jobs, job["id"]: value}
            atomic_write(self.path, json_bytes(new))
            self.jobs = new
            return dict(value)

    def create(self, data):
        def clean(field, limit):
            value = data.get(field, "")
            if not isinstance(value, str) or len(value) > limit or not value.strip():
                raise Problem(400, "请选择原分镜并填写有效的画面描述。")
            return value.strip()

        ids = {k: clean(k, 200) for k in ("projectId", "episodeId", "shotId")}
        target = next(
            (
                (p, ep, sh)
                for p in self.store.snapshot()["projects"]
                if p["id"] == ids["projectId"]
                for ep in p.get("episodes", [])
                if ep["id"] == ids["episodeId"]
                for sh in ep.get("shots", [])
                if sh["id"] == ids["shotId"]
            ),
            None,
        )
        if not target:
            raise Problem(404, "所选分镜已删除，请重新选择。")
        prompt = clean("prompt", 1800)
        mode = data.get("browserMode", "existing-chrome" if self.origin == OFFICIAL else "dedicated-chrome")
        if mode not in ("existing-chrome", "dedicated-chrome") or (mode == "existing-chrome" and self.origin != OFFICIAL):
            raise Problem(400, "请选择常用 Chrome 或专用 Chrome 窗口。")
        duration, ratio = data.get("duration", 5), data.get("ratio", "16:9")
        if (
            type(duration) is not int
            or not 2 <= duration <= 15
            or ratio not in ("16:9", "9:16", "1:1")
        ):
            raise Problem(400, "镜头时长或画幅无效。")
        refs = []
        for key in ("firstFrame", "lastFrame"):
            url = data.get(key)
            if url and url not in refs:
                local_media(self.store, url, (".jpg", ".jpeg", ".png", ".webp"))
                refs.append(url)
        p, ep, sh = target
        return self.update(
            {
                "id": uuid.uuid4().hex,
                "browserMode": mode,
                **ids,
                "title": str(sh.get("title") or "分镜")[:120],
                "story": (
                    str(p.get("title", "项目")) + " · " + str(sh.get("title") or "分镜")
                )[:80],
                "duration": duration,
                "ratio": ratio,
                "prompt": prompt,
                "refs": refs,
                "dialogue": str(sh.get("dialogue") or "")[:1500],
                "workURL": "",
                "video": "",
                "phase": "已准备",
                "note": "打开 Seko 窗口后，可将镜头填入官网。",
            }
        )

    def command(self, action, data):
        jid = data.get("id")
        if not isinstance(jid, str) or jid not in self.jobs:
            raise Problem(404, "未找到这条 Seko 镜头。")
        future = Future()
        with self.lock:
            if self.stopping:
                raise Problem(503, "工作台正在关闭。")
            if not self.thread or not self.thread.is_alive():
                self.thread = threading.Thread(
                    target=self._run, daemon=True, name="Seko-visible-browser"
                )
                self.thread.start()
            self.commands.put((action, jid, data, future))
        try:
            return future.result(timeout=55)
        except FutureTimeout:
            future.cancel()
            raise Problem(504, "官网操作等待超时，请查看已打开的窗口。") from None

    def close(self):
        with self.lock:
            self.stopping = True
            self.commands.put(None)
        if self.thread:
            self.thread.join(timeout=4)

    def _run(self):
        next_sync = time.monotonic() + 8
        try:
            while True:
                try:
                    cmd = self.commands.get(timeout=0.13)
                except queue.Empty:
                    if self.context:
                        try:
                            pages = self.context.pages
                            if pages:
                                pages[-1].wait_for_timeout(50)
                            if time.monotonic() >= next_sync:
                                next_sync = time.monotonic() + 12
                                self._sync_open_works()
                        except Exception:
                            if not self.context:
                                self.window_open.clear()
                    continue
                if cmd is None:
                    break
                action, jid, data, future = cmd
                if not future.set_running_or_notify_cancel():
                    continue
                try:
                    future.set_result(self._action(action, self.jobs[jid], data))
                except Problem as exc:
                    future.set_exception(exc)
                except Exception:
                    future.set_exception(
                        Problem(
                            502,
                            "未能操作 Seko 官网。请检查网络和 Google Chrome 窗口，再试一次。",
                        )
                    )
        finally:
            if self.context:
                try:
                    self.context.close()
                except Exception:
                    pass
            if self.driver:
                try:
                    self.driver.stop()
                except Exception:
                    pass

    def _browser(self):
        if self.context:
            return
        if not self.driver:
            from playwright.sync_api import sync_playwright

            self.driver = sync_playwright().start()
        self.context = self.driver.chromium.launch_persistent_context(
            str(self.store.folder / "seko-chrome-workspace"),
            executable_path=chrome_path(),
            headless=self.headless,
            accept_downloads=True,
            locale="zh-CN",
            no_viewport=True,
            args=["--no-first-run"],
        )
        self.context.set_default_timeout(2300)

        def closed(*_):
            self.context = None
            self.window_open.clear()

        self.context.on("close", closed)

    def _remember(self, jid, page, parent=None):
        self.pages[jid] = page
        self.window_open.set()

        def closed(*_):
            if self.pages.get(jid) is page:
                if parent and not parent.is_closed():
                    self.pages[jid] = parent
                else:
                    self.pages.pop(jid, None)
            if not self.pages:
                self.window_open.clear()

        page.on("close", closed)
        page.on("popup", lambda child: self._remember(jid, child, page))
        page.on("download", lambda item: self._download(jid, page, item))

    def _safe_url(self, url):
        parsed = urlsplit(url)
        if parsed.scheme + "://" + parsed.netloc != self.origin:
            return ""
        route = parsed.path or "/"
        pairs = []
        for k, v in parse_qsl(parsed.query):
            if k.lower() in (
                "id",
                "projectid",
                "workid",
                "taskid",
                "videoid",
                "canvasid",
                "nodeid",
                "storyid",
                "episodeid",
                "project_id",
                "work_id",
                "task_id",
                "story_id",
                "draftid",
            ) and WORK_ID.fullmatch(v):
                pairs.append((k, v))
        if (
            re.search(
                r"(login|signin|oauth|authorize|callback|account|agreement|token)",
                route,
                re.I,
            )
            or len(route) > 500
            or not re.fullmatch(r"/[A-Za-z0-9/_.%-]*", route)
        ):
            return ""
        if not re.search(
            r"(?:canvas|project|workbench|workshop|studio|editor|storyboard|production|episode|draft|creative|story|create|works)",
            route,
            re.I,
        ):
            return ""
        if not pairs and not any(
            re.fullmatch(r"(?:[0-9]{4,}|[a-f0-9-]{8,}|[A-Za-z0-9_-]{10,})", part)
            and any(c.isdigit() for c in part)
            for part in route.split("/")
        ):
            return ""
        return urlunsplit((parsed.scheme, parsed.netloc, route, urlencode(pairs), ""))

    def _tab(self, job):
        self._browser()
        page = self.pages.get(job["id"])
        if not page or page.is_closed():
            blanks = [
                p
                for p in self.context.pages
                if p.url == "about:blank" and p not in self.pages.values()
            ]
            page = blanks[0] if blanks else self.context.new_page()
            self._remember(job["id"], page)
            page.goto(
                self._safe_url(job["workURL"]) or self.origin + "/",
                wait_until="domcontentloaded",
                timeout=22000,
            )
        return page

    @staticmethod
    def _unique(locator):
        visible = [el for el in locator.all() if el.is_visible()]
        return visible[0] if len(visible) == 1 else None

    def _prepare(self, job, page):
        jid = job["id"]

        def docs(p):
            return p.locator(
                'input[type=file][accept*=".txt" i],input[type=file][accept*="text/plain" i],input[type=file][accept*=".docx" i]'
            )

        def login(p):
            return (
                p.get_by_placeholder(LOGIN).first.is_visible()
                or p.get_by_role("dialog")
                .get_by_text("登录", exact=True)
                .first.is_visible()
            )

        if not docs(page).count() and not login(page):
            entry = self._unique(page.get_by_text("批量上传提示词", exact=True))
            if entry:
                entry.click()
                for _ in range(15):
                    page.wait_for_timeout(150)
                    page = self.pages.get(jid, page)
                    if self._official(page) and (docs(page).count() or login(page)):
                        break
        if not self._official(page) or login(page):
            return self.update(
                job,
                phase="等待登录",
                note="请在 Seko 官方窗口完成登录，然后再次点「填写分镜」。",
            )
        field = docs(page)
        if field.count() != 1:
            return self.update(
                job,
                phase="等待官网表单",
                note="请在该官网窗口打开「批量上传提示词」，然后再点「填写分镜」。",
            )
        title = self._unique(
            page.get_by_placeholder(re.compile("故事名|作品名"))
        ) or self._unique(page.get_by_label(re.compile("故事名|作品名")))
        if title:
            title.fill(job["story"][:40])
        body = f"目标：{job['duration']} 秒，1 个镜头，画幅 {job['ratio']}。\n\n镜头一｜约 {job['duration']} 秒｜{job['title']}\n{job['prompt']}\n"
        if job["dialogue"]:
            body += "台词：" + job["dialogue"] + "\n"
        field.set_input_files(
            {
                "name": "分镜提示词.txt",
                "mimeType": "text/plain",
                "buffer": body.encode("utf-8-sig"),
            }
        )
        return self.update(
            job,
            phase="已填写分镜",
            note="请核对故事名称、分镜文本、主体、模型和官网报价，在官网确认创建或生成。",
        )

    def _read_status(self, job, page):
        visible = list(
            dict.fromkeys(
                x.inner_text().strip()
                for x in page.get_by_text(STATES).all()[:50]
                if x.is_visible()
            )
        )
        note = (
            "页面显示：" + "、".join(visible[:8])
            if visible
            else "此作品页当前未显示可识别的生成状态。"
        )
        phase = visible[0] if len(visible) == 1 and not job["video"] else job["phase"]
        return (
            self.update(job, phase=phase, note=note)
            if (phase, note) != (job["phase"], job["note"])
            else job
        )

    def _sync_open_works(self):
        for jid, page in tuple(self.pages.items()):
            job = self.jobs.get(jid)
            if jid in self.armed and time.monotonic() > self.armed[jid][2]:
                self.armed.pop(jid, None)
            if (
                job
                and job["workURL"]
                and not job["video"]
                and not page.is_closed()
                and jid not in self.armed
                and self._safe_url(page.url) == job["workURL"]
            ):
                try:
                    self._read_status(job, page)
                except Exception:
                    pass

    def _official(self, page):
        p = urlsplit(page.url)
        return p.scheme + "://" + p.netloc == self.origin

    def _action(self, action, job, data):
        if action == "receive":
            if job.get("video"):
                return job
            if not job.get("workURL") or job["workURL"] != data.get("workURL"):
                raise Problem(409, "请先确认此记录关联的官网作品。")
            path = local_media(self.store, data.get("video"), (".mp4",".webm"))
            url = import_video(self.store, path)
            name = str(data.get("filename") or "Seko成片")[:150]
            return self.update(job, video=url, filename=Path(name).name, phase="成片已接收",
                               note="已接收你为此作品选取的视频，请试播核对并应用到原分镜。")
        if job.get("browserMode") == "existing-chrome":
            return self.chrome.command(action, job, data)
        page = self._tab(job)
        if action == "open":
            page.bring_to_front()
            return {**job, "windowOpen": True}
        if not self._official(page):
            raise Problem(409, "请先在专用窗口完成登录并回到 Seko。")
        if action == "prepare":
            page.bring_to_front()
            return self._prepare(job, page)
        if action == "node":
            if urlsplit(page.url).path.rstrip("/") != "/infinite-canvas":
                from playwright.sync_api import TimeoutError as BrowserTimeout
                try:
                    page.wait_for_url(re.compile(r"/infinite-canvas(?:[/?#]|$)"),timeout=1300,wait_until="domcontentloaded")
                except BrowserTimeout:
                    pass
            if urlsplit(page.url).path.rstrip(
                "/"
            ) != "/infinite-canvas" or not self._safe_url(page.url):
                raise Problem(
                    409, "请在此窗口进入 Seko 无限画布，打开「视频生成」节点后再填写。"
                )
            video = page.get_by_text("视频生成", exact=True)
            selected = self._unique(
                page.get_by_role("tab", name="视频生成", exact=True)
            )
            if selected and selected.get_attribute("aria-selected") == "false":
                selected.click()
            elif video.count() == 1 and video.is_visible():
                video.click()
            hint = "输入文字，描绘你想创作的画面内容"
            field = self._unique(
                page.get_by_placeholder(hint, exact=True)
            ) or self._unique(
                page.locator(
                    '[contenteditable="true"][data-placeholder="'
                    + hint
                    + '"],[contenteditable="true"][placeholder="'
                    + hint
                    + '"]'
                )
            )
            if not field and (selected or self._unique(video)):
                field = self._unique(
                    page.locator('[contenteditable="true"]:not([aria-readonly="true"])')
                )
            if not field:
                raise Problem(
                    409, "请在无限画布中双击空白处，选择「视频生成」，再回到这里填写。"
                )
            description = job["prompt"]
            if job["dialogue"]:
                description += "\n台词：" + job["dialogue"]
            field.fill(description)
            page.bring_to_front()
            return self.update(
                job,
                phase="已填写视频节点",
                note=f"请在官网核对模型、{job['ratio']}、{job['duration']} 秒及生成按钮旁的积分价格，再决定提交。",
            )
        if action == "refs":
            refs = [
                local_media(self.store, r, (".jpg", ".jpeg", ".png", ".webp"))
                for r in job["refs"]
            ]
            if not refs:
                raise Problem(400, "此镜头没有选择参考图。")
            field = page.locator(
                'input[type=file][accept*="image" i],input[type=file][accept*=".png" i]'
            )
            if field.count() != 1 or (
                len(refs) > 1 and field.get_attribute("multiple") is None
            ):
                raise Problem(
                    409,
                    "请在官网打开主体图片上传框。只有用途明确且能容纳所选图片的单个入口可自动填写。",
                )
            field.set_input_files([str(r) for r in refs])
            return self.update(
                job, note=f"已向官网的图片选取框填写 {len(refs)} 张参考图，请核对主体。"
            )
        url = self._safe_url(page.url)
        if action == "inspect":
            return {**job, "candidateURL": url}
        if action == "bind":
            if not url or data.get("workURL") != url:
                raise Problem(
                    409, "请先在这条镜头的专用窗口打开具体作品，再确认当前作品地址。"
                )
            if job.get("video") and url != job["workURL"]:
                raise Problem(409, "该镜头记录已有成片。请新建一条记录来关联其他作品。")
            self.armed.pop(job["id"], None)
            return self.update(
                job,
                workURL=url,
                phase="已关联作品",
                note="可以同步官网状态或接收这页的成片下载。",
            )
        if not url or url != job["workURL"]:
            raise Problem(409, "请先关联当前作品页面，或在专用窗口返回已关联作品。")
        if action == "status":
            return self._read_status(job, page)
        if action in ("arm", "download"):
            if job.get("video"):
                return job
            self.armed[job["id"]] = (page, url, time.monotonic() + 600)
            job = self.update(
                job, note="等待此作品页的下一次 MP4 或 WebM 下载，有效期 10 分钟。"
            )
            if action == "download":
                labels = re.compile(
                    r"^(?:下载|下载视频|下载成片|下载原视频|下载 MP4|下载原片)$"
                )
                controls = (
                    page.get_by_role("button", name=labels)
                    .or_(page.get_by_role("link", name=labels))
                    .or_(page.get_by_title(labels))
                )
                button = self._unique(controls)
                if button:
                    button.click(timeout=3500)
                else:
                    page.bring_to_front()
            return self.jobs[job["id"]]
        raise Problem(404, "未知的 Seko 操作。")

    def _download(self, jid, page, download):
        armed = self.armed.get(jid)
        if (
            not armed
            or armed[0] != page
            or armed[1] != self._safe_url(page.url)
            or time.monotonic() > armed[2]
        ):
            return
        basename = Path(download.suggested_filename).name
        ext = Path(basename).suffix.lower()
        if ext not in (".mp4", ".webm"):
            return
        self.armed.pop(jid, None)
        try:
            path = download.path()
            if not path or path.stat().st_size > MAX_MEDIA:
                raise ValueError()
            with path.open("rb") as f:
                header = f.read(32)
                if (
                    ext == ".mp4"
                    and header[4:8] != b"ftyp"
                    or ext == ".webm"
                    and not header.startswith(b"\x1a\x45\xdf\xa3")
                ):
                    raise ValueError()
                f.seek(0)
                result = self.store.upload(
                    f, "video/mp4" if ext == ".mp4" else "video/webm"
                )
            self.update(
                self.jobs[jid],
                video=result["url"],
                filename=basename[:150],
                phase="成片已接收",
                note="可在本机试播，再应用到原分镜。",
            )
        except Exception:
            self.update(
                self.jobs[jid],
                note="下载未完成或不是受支持的视频（上限 128 MB）。可重新接收下载。",
            )


def route_seko(handler, path, method):
    service = handler.server.seko
    if path == "jobs" and method == "GET":
        return handler.json_response(service.public())
    if method == "POST":
        data = handler.body_json()
        if path == "jobs":
            return handler.json_response(service.create(data), 201)
        if path in {
            "open",
            "prepare",
            "node",
            "refs",
            "inspect",
            "bind",
            "status",
            "arm",
            "download",
            "receive",
        }:
            return handler.json_response(service.command(path, data))
    raise Problem(404, "未找到这个 Seko 操作。")
