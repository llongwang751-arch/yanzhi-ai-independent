"""Local video frame capture and opt-in DashScope text/image-to-video jobs."""
import base64
import http.client
import io
import re
import math
import os
import subprocess
import tempfile
import threading
from pathlib import Path
from urllib import error, parse, request

from studio_ai import NoRedirect, check_base, download_media, image_data_url, local_media, protect_secret, read_images
from studio_store import MAX_MEDIA, MIB, Problem, atomic_write, json_bytes, object_only, parse_json


TASK_ID = re.compile(r"[A-Za-z0-9_-]{1,128}\Z")
SIZES = {"16:9": "1280*720", "9:16": "720*1280", "1:1": "960*960"}


class VideoService:
    def __init__(self, store):
        self.store = store
        self.path = store.folder / "video-private.json"
        self.config = {"baseURL": "", "key": "", "i2vModel": "wan2.7-i2v", "keyframeModel": "wan2.7-i2v"}
        self.frame_slots = threading.BoundedSemaphore(2)
        if self.path.exists():
            self.config.update(object_only(parse_json(self.path.read_bytes())))

    def public(self):
        return {"baseURL": self.config["baseURL"], "model": "wan2.6-t2v",
                "i2vModel": self.config["i2vModel"], "keyframeModel": self.config["keyframeModel"],
                "hasKey": bool(self.config["key"])}

    def update(self, payload):
        value = object_only(payload)
        with self.store.lock:
            config = self.config.copy()
            url = check_base(value.get("baseURL", config["baseURL"]))
            if url != config["baseURL"]:
                config["key"] = ""
            config["baseURL"] = url
            for key, allowed in (("i2vModel", ("wan2.7-i2v", "wan2.6-i2v", "wan2.6-i2v-flash")),
                                 ("keyframeModel", ("wan2.7-i2v",))):
                if key in value:
                    if value[key] not in allowed:
                        raise Problem(400, "请选择支持相应首帧或首尾帧协议的万相模型。")
                    config[key] = value[key]
            if "apiKey" in value:
                key = value["apiKey"]
                if not isinstance(key, str) or len(key) > 8192 or any(ord(c) < 32 for c in key):
                    raise Problem(400, "视频服务密钥格式无效。")
                config["key"] = base64.b64encode(protect_secret(key.strip().encode(), True)).decode()
            atomic_write(self.path, json_bytes(config))
            self.config = config
            return self.public()

    def call(self, path, body=None):
        config = self.config
        if not config["baseURL"] or not config["key"]:
            raise Problem(400, "请先填写视频服务的 API 根地址和密钥。")
        headers = {"Accept": "application/json", "Content-Type": "application/json",
                   "Authorization": "Bearer " + protect_secret(base64.b64decode(config["key"]), False).decode()}
        if body is not None:
            headers["X-DashScope-Async"] = "enable"
        req = request.Request(config["baseURL"] + "/" + path, json_bytes(body) if body is not None else None, headers)
        handlers = [NoRedirect()]
        if parse.urlsplit(config["baseURL"]).hostname in ("127.0.0.1", "localhost", "::1"):
            handlers.append(request.ProxyHandler({}))
        try:
            with request.build_opener(*handlers).open(req, timeout=60) as response:
                raw = response.read(MIB + 1)
            if len(raw) > MIB:
                raise Problem(502, "视频服务响应过大。")
            return object_only(parse_json(raw))
        except error.HTTPError as exc:
            raise Problem(502, f"视频服务返回 HTTP {exc.code}，请检查工作空间地址、密钥和模型额度。") from None
        except (OSError, ValueError, http.client.HTTPException):
            raise Problem(502, "未能连接视频服务，请检查地址和网络。") from None

    def submit(self, payload):
        value = object_only(payload)
        prompt = value.get("prompt")
        duration = value.get("duration")
        ratio = value.get("ratio")
        if not isinstance(prompt, str) or not 1 <= len(prompt.strip()) <= 1500:
            raise Problem(400, "请填写 1 到 1500 字的动态镜头描述。")
        if type(duration) is not int or not 2 <= duration <= 15 or not isinstance(ratio, str) or ratio not in SIZES:
            raise Problem(400, "请选择画幅，并设定 2 至 15 秒的时长。")
        first, last = value.get("firstFrame", ""), value.get("lastFrame", "")
        if not isinstance(first, str) or not isinstance(last, str) or last and not first:
            raise Problem(400, "需要先选择首帧，再选择尾帧。")
        explicit = [x for x in (first, last) if x]
        refs = value.get("referenceImages", explicit)
        if explicit and refs != explicit:
            raise Problem(400, "参考图与指定的首尾帧不一致。")
        images = read_images(self.store, refs, 2)
        inp = {"prompt": prompt.strip()}
        parameters = {"duration": duration, "watermark": True}
        if images:
            model = self.config["keyframeModel" if len(images) == 2 else "i2vModel"]
            parameters["resolution"] = "720P"
            hosting = getattr(self, "hosting", None)
            if hosting and hosting.enabled():
                if not self.config["baseURL"] or not self.config["key"]:
                    raise Problem(400, "请先填写视频服务的 API 根地址和密钥。")
                urls = [hosting.reference(image,self.config['baseURL']) for image in images]
            else:
                urls = [image_data_url(image) for image in images]
            if model == "wan2.7-i2v":
                inp["media"] = [{"type": kind, "url": url}
                                for kind, url in zip(("first_frame", "last_frame"), urls)]
            else:
                inp["img_url"] = urls[0]
        else:
            model = "wan2.6-t2v"
            parameters.update(size=SIZES[ratio], shot_type="single")
        response = self.call("services/aigc/video-generation/video-synthesis",
                             {"model": model, "input": inp, "parameters": parameters})
        output = response.get("output")
        task = output.get("task_id") if isinstance(output, dict) else None
        if not isinstance(task, str) or not TASK_ID.fullmatch(task):
            raise Problem(502, "视频服务未返回任务编号。请去服务商控制台核对提交结果。")
        return {"id": task, "status": "PENDING", "model": model}

    def frame(self, payload):
        from cut_service import ffmpeg_executable
        payload = object_only(payload)
        edge, end = payload.get("edge"), payload.get("endSeconds")
        if edge not in ("first", "last") or end is not None and (
                type(end) not in (float, int) or not math.isfinite(end) or not 0 < end <= 86400):
            raise Problem(400, "请选择首帧或尾帧，并提供有效的镜头时长。")
        path = local_media(self.store, payload.get("video"), (".mp4", ".webm"))
        engine = ffmpeg_executable()
        if not engine:
            raise Problem(503, "未找到本机 FFmpeg，无法提取视频帧。")
        if not self.frame_slots.acquire(blocking=False):
            raise Problem(429, "另有镜头正在提取帧，请稍后重试。")
        try:
            with tempfile.TemporaryDirectory(dir=self.store.folder) as folder:
                output = Path(folder) / "frame.png"
                # Start just before the requested cut. If the cut exceeds the clip,
                # use its real last frame. An unindexed clip can require a full scan.
                windows = [([], None)] if edge == "first" else []
                if edge == "last":
                    if end is not None:
                        start = max(0, end - 2)
                        windows.append((["-ss", str(start)], end - start))
                        # Sparse VFR clips can have no frame in the last two seconds.
                        windows.append(([], end))
                    else:
                        windows.extend([(["-sseof", "-2"], None), ([], None)])
                for seek, span in windows:
                    output.unlink(missing_ok=True)
                    args = [engine, "-nostdin", "-v", "error", "-y", "-protocol_whitelist", "file,pipe",
                            "-threads", "2", "-f", "mov" if path.suffix == ".mp4" else "matroska", *seek,
                            "-i", str(path), "-map", "0:v:0", "-an", "-sn", "-dn"]
                    if span is not None:
                        args.extend(["-t", str(span)])
                    if edge == "first":
                        args.extend(["-frames:v", "1"])
                    args.extend(["-vf", "scale=w='min(1920,iw)':h='min(1920,ih)':force_original_aspect_ratio=decrease",
                                 "-fps_mode", "passthrough", "-threads", "2", "-update", "1", str(output)])
                    try:
                        completed = subprocess.run(args, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                                                   stderr=subprocess.DEVNULL, timeout=90, check=False,
                                                   creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0)
                    except subprocess.TimeoutExpired:
                        raise Problem(422, "提取帧超时，请先剪短视频。") from None
                    if completed.returncode == 0 and output.exists() and output.stat().st_size:
                        with output.open("rb") as file:
                            return self.store.upload(file, "image/png")
                raise Problem(422, "这段视频没有可解码的画面。")
        finally:
            self.frame_slots.release()

    def poll(self, task):
        if not TASK_ID.fullmatch(task):
            raise Problem(400, "视频任务编号无效。")
        response = self.call("tasks/" + task)
        output = response.get("output")
        if not isinstance(output, dict):
            raise Problem(502, "未能读取视频任务状态。")
        status = output.get("task_status")
        if status not in ("PENDING", "RUNNING", "FAILED", "CANCELED", "SUCCEEDED", "UNKNOWN"):
            raise Problem(502, "视频服务返回了未识别的任务状态。")
        result = {"status": status, "id": task}
        if status == "SUCCEEDED":
            raw = self.result_video(output.get("video_url"))
            if raw[4:8] != b"ftyp":
                raise Problem(502, "返回的文件不是可识别的 MP4。")
            result.update(self.store.upload(io.BytesIO(raw), "video/mp4"))
        if status in ("FAILED", "CANCELED", "UNKNOWN"):
            result["message"] = str(output.get("message") or output.get("code") or "请查看服务商任务详情。")[:400]
        return result

    def result_video(self, url):
        # A locally configured compatible engine can serve its MP4 from that
        # exact loopback origin. Media requests never inherit the API token.
        base = parse.urlsplit(self.config["baseURL"])
        if isinstance(url, str) and base.hostname in ("127.0.0.1", "localhost", "::1"):
            try:
                link = parse.urlsplit(url)
                if (link.scheme == base.scheme and link.netloc.lower() == base.netloc.lower()
                        and not link.fragment and not link.username and not link.password):
                    opener = request.build_opener(NoRedirect(), request.ProxyHandler({}))
                    with opener.open(request.Request(url, headers={"Accept": "video/mp4"}), timeout=45) as resp:
                        raw = resp.read(MAX_MEDIA + 1)
                    if len(raw) > MAX_MEDIA:
                        raise Problem(413, "模型返回的视频超过片库容量限制。")
                    return raw
            except (OSError, ValueError, http.client.HTTPException):
                raise Problem(502, "本机视频服务未能提供成片文件。") from None
        return download_media(url, "video/mp4", MAX_MEDIA)
