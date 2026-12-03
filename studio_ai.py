"""Optional, user-configured model services. Credentials are kept outside the library."""

import base64
import binascii
import ctypes
import http.client
import io
import ipaddress
import os
import socket
import ssl
import re
import secrets
import hashlib
import json
import threading
import time
from contextlib import contextmanager
from ctypes import wintypes
from urllib import error, parse, request

from studio_store import MEDIA_NAME, MIB, Problem, atomic_write, json_bytes, object_only, parse_json


def local_media(store, url, extensions):
    if not isinstance(url, str) or len(url) > 400:
        raise Problem(400, "请选择已导入的本机素材。")
    if url.startswith("/media/") and MEDIA_NAME.fullmatch(url[7:]):
        root, relative = store.media.resolve(), url[7:]
    elif store.public_root and re.fullmatch(r"/?assets/(?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_.-]+", url):
        root, relative = (store.public_root / "assets").resolve(), url.lstrip("/")[7:]
    else:
        raise Problem(400, "仅支持片库媒体和内置素材。")
    path = (root / relative).resolve()
    if not path.is_relative_to(root) or path.suffix.lower() not in extensions or not path.is_file():
        raise Problem(400, "找不到对应类型的本机素材。")
    return path


def read_images(store, urls, maximum=9, budget=24 * MIB):
    if not isinstance(urls, list) or len(urls) > maximum:
        raise Problem(400, f"参考图数量超过上限或格式错误，可选 {maximum} 张。")
    from PIL import Image
    images = []
    for url in urls:
        path = local_media(store, url, (".jpg", ".jpeg", ".png", ".webp"))
        size = path.stat().st_size
        if size > 8 * MIB or size > budget:
            raise Problem(413, "单张参考图限 8 MB，合计限 24 MB。")
        raw = path.read_bytes()
        try:
            with Image.open(io.BytesIO(raw)) as image:
                mime = {"PNG": "image/png", "JPEG": "image/jpeg", "WEBP": "image/webp"}[image.format]
                if image.width * image.height > 40_000_000:
                    raise Problem(400, "参考图像素超过 4000 万。")
                image.verify()
        except (OSError, ValueError, KeyError, SyntaxError, Image.DecompressionBombError):
            raise Problem(400, "请选择有效的 PNG、JPEG 或 WebP 图片。") from None
        images.append((mime, raw))
        budget -= len(raw)
    return images


def image_data_url(image):
    mime, raw = image
    return "data:" + mime + ";base64," + base64.b64encode(raw).decode("ascii")


def multipart_images(fields, images):
    boundary = "yanzhi-" + secrets.token_hex(24)
    body = io.BytesIO()
    for name, value in fields.items():
        body.write(f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode())
    field = "image" if len(images) == 1 else "image[]"
    for index, (mime, raw) in enumerate(images, 1):
        ext = mime.split("/")[1]
        body.write(f'--{boundary}\r\nContent-Disposition: form-data; name="{field}"; filename="reference-{index}.{ext}"\r\nContent-Type: {mime}\r\n\r\n'.encode("ascii"))
        body.write(raw)
        body.write(b"\r\n")
    body.write(f"--{boundary}--\r\n".encode("ascii"))
    return body.getvalue(), "multipart/form-data; boundary=" + boundary


def protect_secret(raw, encrypt):
    if not raw or os.name != "nt":
        return raw

    class Blob(ctypes.Structure):
        _fields_ = [("size", wintypes.DWORD), ("data", ctypes.POINTER(ctypes.c_ubyte))]

    buf = (ctypes.c_ubyte * len(raw)).from_buffer_copy(raw)
    incoming, outgoing = Blob(len(raw), buf), Blob()
    library = ctypes.windll.crypt32
    function = library.CryptProtectData if encrypt else library.CryptUnprotectData
    if not function(ctypes.byref(incoming), None, None, None, None, 1, ctypes.byref(outgoing)):
        raise Problem(500, "系统无法访问模型密钥。请在设置中重新输入。")
    try:
        return ctypes.string_at(outgoing.data, outgoing.size)
    finally:
        release = ctypes.windll.kernel32.LocalFree
        release.argtypes = [ctypes.c_void_p]
        release(outgoing.data)


class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class ChatTransport:
    """Hold a duplicate TCP handle so headers, TLS and body reads can be interrupted."""
    def __init__(self):
        self.lock = threading.Lock()
        self.cancelled = False
        self.sockets = []

    def check(self):
        if self.cancelled:
            raise Problem(409, "本次对话已停止。")

    def connect(self, connect, *args):
        self.check()
        sock = connect(*args)
        try:
            with self.lock:
                self.check()
                self.sockets.append(sock.dup())
            return sock
        except BaseException:
            sock.close()
            raise

    def cancel(self):
        with self.lock:
            self.cancelled = True
            for sock in self.sockets:
                try:
                    sock.shutdown(socket.SHUT_RDWR)
                except OSError:
                    pass

    def close(self):
        with self.lock:
            for sock in self.sockets:
                sock.close()
            self.sockets.clear()

    def handlers(self):
        ticket = self

        def factory(kind):
            def connection(*args, **kwargs):
                instance = kind(*args, **kwargs)
                connect = instance._create_connection
                instance._create_connection = lambda *values: ticket.connect(connect, *values)
                return instance
            return connection

        class HTTP(request.HTTPHandler):
            def http_open(self, req):
                return self.do_open(factory(http.client.HTTPConnection), req)

        class HTTPS(request.HTTPSHandler):
            def https_open(self, req):
                return self.do_open(factory(http.client.HTTPSConnection), req, context=self._context)

        return [HTTP(), HTTPS()]


def check_base(value):
    if not isinstance(value, str) or len(value) > 2048:
        raise Problem(400, "服务地址格式无效。")
    value = value.strip().rstrip("/")
    if not value:
        return ""
    try:
        parts = parse.urlsplit(value)
        port = parts.port
        local = parts.hostname in ("localhost", "127.0.0.1", "::1")
        if (not parts.hostname or parts.username is not None or parts.password is not None
                or parts.query or parts.fragment or "\\" in value or any(c.isspace() for c in value)
                or (parts.scheme != "https" and not (parts.scheme == "http" and local))
                or port == 0):
            raise ValueError()
    except ValueError:
        raise Problem(400, "请输入 HTTPS 模型地址，本机模型也可以使用 HTTP 回环地址。") from None
    return value


def download_media(value, accept, limit, redirects=0):
    """Use public HTTPS endpoints, preserving hostname verification on the pinned address."""
    if not isinstance(value, str) or len(value) > 12000:
        raise Problem(502, "模型返回的媒体链接无效。")
    try:
        parts = parse.urlsplit(value)
        port = parts.port or 443
        if parts.scheme != "https" or not parts.hostname or parts.username is not None or parts.password is not None:
            raise ValueError()
        addresses = [entry[4][0] for entry in socket.getaddrinfo(parts.hostname, port, type=socket.SOCK_STREAM)]
        ips = [ipaddress.ip_address(address.partition("%")[0]) for address in addresses]
        if not ips or any(not ip.is_global or ip.is_multicast for ip in ips):
            raise ValueError()
        conn = http.client.HTTPSConnection(parts.hostname, port, timeout=45, context=ssl.create_default_context())
        pinned = str(ips[0])
        conn._create_connection = lambda address, timeout, source: socket.create_connection((pinned, address[1]), timeout, source)
        try:
            path = parse.urlunsplit(("", "", parts.path or "/", parts.query, ""))
            conn.request("GET", path, headers={"Accept": accept})
            response = conn.getresponse()
            if response.status in (301, 302, 303, 307, 308) and redirects < 3:
                destination = response.getheader("Location")
                if destination:
                    return download_media(parse.urljoin(value, destination), accept, limit, redirects + 1)
            if response.status != 200:
                raise ValueError()
            raw = response.read(limit + 1)
            if len(raw) > limit:
                raise Problem(413, f"模型返回的媒体超过 {limit // MIB} MB。")
            return raw
        finally:
            conn.close()
    except (OSError, ValueError, http.client.HTTPException, UnicodeError):
        raise Problem(502, "无法下载模型返回的公开 HTTPS 媒体。") from None


def download_image(value):
    return download_media(value, "image/png,image/jpeg,image/webp", 32 * MIB)


class ModelService:
    def __init__(self, store):
        from model_router import TextRouter
        self.store = store
        self.router = TextRouter(store)
        self.chat_lock = threading.Lock()
        self.pending_chats = {}
        self.cancelled_chats = {}
        self.receipts = {}
        self.path = store.folder / "model-private.json"
        self.config = dict(baseURL="", model="", imageModel="", key="", imageIndependent=False,
                           imageBaseURL="", imageKey="")
        if self.path.exists():
            self.config.update(object_only(parse_json(self.path.read_bytes())))

    def public(self):
        config = self.config
        base, _, key = self.connection(True, config)
        router = self.router.public()
        selected = next((c for c in router["channels"] if c["id"] == router["defaultId"] and router["enabled"]), None)
        return {**{k: config[k] for k in ("baseURL", "model", "imageModel", "imageIndependent", "imageBaseURL")},
                "textRouterEnabled":router["enabled"], "textEffectiveModel":selected["model"] if selected else config["model"],
                "textEffectiveChannelName":selected["name"] if selected else "默认文本连接",
                "hasKey": bool(config["key"]), "imageHasKey": bool(config["imageKey"]),
                "imageEffectiveBaseURL": base, "imageEffectiveHasKey": bool(key)}

    def connection(self, image, config=None):
        config = config if config is not None else self.config
        separate = image and config["imageIndependent"]
        return (config["imageBaseURL" if separate else "baseURL"],
                config["imageModel" if image else "model"], config["imageKey" if separate else "key"])

    def update(self, value):
        value = object_only(value)
        with self.store.lock:
            config = self.config.copy()
            if "imageIndependent" in value:
                if type(value["imageIndependent"]) is not bool:
                    raise Problem(400, "图像独立连接开关需要布尔值。")
                config["imageIndependent"] = value["imageIndependent"]
            for address, private_key, input_key in (
                ("baseURL", "key", "apiKey"), ("imageBaseURL", "imageKey", "imageApiKey")
            ):
                base = check_base(value.get(address, config[address]))
                if base != config[address]:
                    config[private_key] = ""
                config[address] = base
                if input_key in value:
                    key = value[input_key]
                    if not isinstance(key, str) or len(key) > 8192 or any(ord(c) < 32 for c in key):
                        raise Problem(400, "密钥格式无效。")
                    config[private_key] = base64.b64encode(protect_secret(key.strip().encode(), True)).decode()
            for field in ("model", "imageModel"):
                if field in value:
                    model = value[field]
                    if not isinstance(model, str) or len(model) > 256:
                        raise Problem(400, "模型名称无效。")
                    config[field] = model.strip()
            atomic_write(self.path, json_bytes(config))
            self.config = config
            return self.public()

    @staticmethod
    def request_id(value):
        if not isinstance(value, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,128}", value):
            raise Problem(400, "对话请求编号无效。")
        return value

    def cancel(self, value):
        identity = self.request_id(object_only(value).get("requestId"))
        with self.chat_lock:
            ticket = self.pending_chats.get(identity)
            if ticket:
                ticket.cancel()
            else:
                now = time.monotonic()
                self.cancelled_chats = {k:t for k,t in self.cancelled_chats.items() if now-t < 30}
                if len(self.cancelled_chats) >= 512:
                    self.cancelled_chats.pop(next(iter(self.cancelled_chats)))
                self.cancelled_chats[identity] = now
        return {"requestId": identity, "cancelled": bool(ticket), "scope": "chat-connection"}

    @contextmanager
    def chat_transport(self, identity):
        if identity is None:
            yield None
            return
        identity = self.request_id(identity)
        ticket = ChatTransport()
        with self.chat_lock:
            if identity in self.pending_chats:
                raise Problem(409, "对话请求编号已在使用。")
            cancelled_at = self.cancelled_chats.pop(identity, None)
            if cancelled_at is not None and time.monotonic()-cancelled_at < 30:
                raise Problem(409, "本次对话已停止。")
            self.pending_chats[identity] = ticket
        try:
            yield ticket
            ticket.check()
        except Exception:
            ticket.check()
            raise
        finally:
            with self.chat_lock:
                self.pending_chats.pop(identity, None)
                ticket.close()

    def call(self, endpoint, connection, payload, limit, images=None, transport=None):
        base, model, protected_key = connection
        if not base or not model:
            if endpoint == "chat/completions":
                from model_router import ModelIssue
                raise ModelIssue(400,"configuration","请先填写文本服务地址和模型名称。",True)
            raise Problem(400, "请先在模型设置中填写服务地址和对应的模型名称。")
        parts = parse.urlsplit(base)
        local = parts.hostname in ("localhost", "127.0.0.1", "::1")
        if not local and not protected_key:
            if endpoint == "chat/completions":
                from model_router import ModelIssue
                raise ModelIssue(400,"configuration","请先填写此云服务的密钥。",True)
            raise Problem(400, "请先填写此云服务的密钥。")
        url = parse.urlunsplit((parts.scheme, parts.netloc, parts.path.rstrip("/") + "/" + endpoint, "", ""))
        headers = {"Content-Type": "application/json", "Accept": "application/json", "User-Agent": "YanzhiIndependent/1"}
        if protected_key:
            key = protect_secret(base64.b64decode(protected_key), False).decode()
            headers["Authorization"] = "Bearer " + key
        fields = {"model": model, **payload}
        if images:
            body, headers["Content-Type"] = multipart_images(fields, images)
        else:
            body = json_bytes(fields)
        req = request.Request(url, body, headers, method="POST")
        try:
            handlers = [NoRedirect()]
            if transport:
                handlers.extend(transport.handlers())
            if local:
                handlers.append(request.ProxyHandler({}))
            with request.build_opener(*handlers).open(req, timeout=180) as resp:
                data = resp.read(limit + 1)
            if len(data) > limit:
                raise Problem(502, "模型返回的数据过大。")
            try:
                result = object_only(parse_json(data))
            except Problem:
                raise Problem(502, "模型服务没有返回有效的 JSON。") from None
            return result
        except error.HTTPError as exc:
            if endpoint == "chat/completions":
                from model_router import http_issue
                # Only allow-listed codes affect routing. Provider error text can
                # contain secrets or request fragments and never reaches the UI.
                code = ""
                with exc:
                    try:
                        detail = parse_json(exc.read(16384)).get("error", {})
                        if isinstance(detail,dict): code = detail.get("code") or detail.get("type","")
                    except (Problem, OSError, AttributeError, http.client.HTTPException):
                        pass
                raise http_issue(exc.code,exc.headers.get("Retry-After"),code) from None
            exc.close()
            raise Problem(502, f"模型服务返回 HTTP {exc.code}。请检查服务地址、模型名称、额度和密钥。") from None
        except (OSError, ValueError, http.client.HTTPException) as exc:
            if endpoint == "chat/completions":
                from model_router import ModelIssue
                cause = getattr(exc,"reason",exc)
                if isinstance(cause,(ConnectionRefusedError,socket.gaierror,ssl.SSLCertVerificationError)):
                    raise ModelIssue(502,"connect_failed","未能建立与模型服务的连接。",True) from None
                raise ModelIssue(502,"transport_uncertain","连接中断或超时，未能确认这次生成结果。") from None
            raise Problem(502, "无法连接模型服务。请检查地址、网络和证书。") from None

    def chat(self, value, compare=False, record=None):
        value = object_only(value)
        identity = value.get("requestId")
        # A repeated click or browser retry with the same ID must not run the
        # models again. Receipts are short-lived and never stored on disk.
        signature = (hashlib.sha256(json.dumps([compare,value],sort_keys=True,ensure_ascii=False,separators=(",",":")).encode()).digest()
                     if identity is not None else None)
        with self.chat_transport(identity) as transport:
            if identity is not None:
                with self.chat_lock:
                    receipt = self.receipts.get(identity)
                if receipt and time.monotonic()-receipt[0] < 120:
                    if receipt[1] != signature:
                        raise Problem(409,"此请求编号已经用于另一条对话。")
                    if receipt[3]:
                        status, message, details = receipt[3]
                        err = Problem(status,message)
                        err.details = details
                        raise err
                    if receipt[2] is None:
                        raise Problem(409,"该请求已处理，请使用新的编号开始另一轮。")
                    return receipt[2]
            rows = self.router.plan(value,compare,self.connection(False))
            clean = self.messages(value.get("messages"))
            temperature = value.get("temperature")
            if temperature is not None and (type(temperature) not in (int, float) or not 0 <= temperature <= 1.2):
                raise Problem(400, "创造力应在 0 至 1.2 之间。")
            def execute(row):
                if transport: transport.check()
                def outbound():
                    return self._chat(clean, (row["baseURL"],row["model"],row["key"]), transport, temperature=temperature) if temperature is not None else self._chat(clean, (row["baseURL"],row["model"],row["key"]), transport)
                return record("文本生成 · "+row["name"]+" / "+row["model"],outbound) if record else outbound()
            try:
                result = self.router.dispatch(rows,compare,execute)
                if transport: transport.check()
            except Problem as exc:
                if identity is not None:
                    self.remember_chat(identity,signature,None,(exc.status,str(exc),getattr(exc,"details",{})))
                raise
            if identity is not None:
                self.remember_chat(identity,signature,result if len(json_bytes(result)) <= 256*1024 else None,None)
            return result

    def remember_chat(self,identity,signature,result,failure):
        with self.chat_lock:
            now = time.monotonic()
            self.receipts = {k:v for k,v in self.receipts.items() if now-v[0]<120}
            if len(self.receipts)>=64: self.receipts.pop(next(iter(self.receipts)))
            self.receipts[identity] = (now,signature,result,failure)

    def messages(self, messages):
        if not isinstance(messages, list) or not 1 <= len(messages) <= 80:
            raise Problem(400, "请提供 1 至 80 条对话消息。")
        clean = []
        remaining, budget = 8, 24 * MIB
        for message in messages:
            item = object_only(message)
            role, content = item.get("role"), item.get("content", "")
            refs = item.get("referenceImages", [])
            if (role not in ("system", "user", "assistant") or not isinstance(content, str)
                    or (refs and role != "user") or (not content.strip() and not refs)):
                raise Problem(400, "对话需要文字或用户所附的图片。")
            images = read_images(self.store, refs, remaining, budget)
            if images:
                remaining -= len(images)
                budget -= sum(len(raw) for _, raw in images)
                content = ([{"type": "text", "text": content}] if content.strip() else []) + [
                    {"type": "image_url", "image_url": {"url": image_data_url(img)}} for img in images]
            clean.append({"role": role, "content": content})
        return clean

    def _chat(self, clean, connection, transport, temperature=None):
        body = {"messages": clean, "stream": False}
        if temperature is not None:
            body["temperature"] = temperature
        result = self.call("chat/completions", connection, body, 8 * MIB,
                           transport=transport)
        try:
            if result["choices"][0].get("finish_reason") == "content_filter":
                from model_router import ModelIssue
                raise ModelIssue(422,"content_policy","服务商未能提供此内容的回复。")
            answer = result["choices"][0]["message"]["content"]
            if isinstance(answer, list):
                answer = "".join(item["text"] for item in answer if isinstance(item, dict) and isinstance(item.get("text"), str))
            if not isinstance(answer, str) or not answer.strip():
                raise ValueError()
            actual = result.get("model")
            return {"text": answer, "model":actual if isinstance(actual,str) and 0<len(actual)<=256 else connection[1],
                    "configuredModel":connection[1]}
        except (KeyError, IndexError, AttributeError, TypeError, ValueError):
            raise Problem(502, "模型没有返回可读取的文字。") from None

    def image(self, value):
        value = object_only(value)
        prompt = value.get("prompt")
        if not isinstance(prompt, str) or not prompt.strip() or len(prompt) > 50000:
            raise Problem(400, "请输入 1 至 50000 字的画面描述。")
        payload = {"prompt": prompt, "n": 1}
        if value.get("size"):
            if value["size"] not in ("auto", "256x256", "512x512", "1024x1024", "1536x1024", "1024x1536", "1792x1024", "1024x1792"):
                raise Problem(400, "图片尺寸不受支持。")
            payload["size"] = value["size"]
        connection = self.connection(True)
        if connection[1].lower().startswith("dall-e"):
            payload["response_format"] = "b64_json"
        images = read_images(self.store, value.get("referenceImages", []))
        result = self.call("images/edits" if images else "images/generations", connection, payload, 48 * MIB, images)
        try:
            item = result["data"][0]
            if not item.get("b64_json") and not connection[2]:
                raise Problem(502, "无密钥的本机图像服务需要直接返回 b64_json 图像。")
            raw = base64.b64decode(item["b64_json"], validate=True) if item.get("b64_json") else download_image(item["url"])
        except (KeyError, IndexError, TypeError, AttributeError, binascii.Error, ValueError):
            raise Problem(502, "模型没有返回可读取的图片。") from None
        if raw.startswith(b"\x89PNG\r\n\x1a\n"):
            mime = "image/png"
        elif raw.startswith(b"\xff\xd8\xff"):
            mime = "image/jpeg"
        elif raw[:4] == b"RIFF" and raw[8:12] == b"WEBP":
            mime = "image/webp"
        else:
            raise Problem(502, "模型返回的图片格式不受支持。")
        return self.store.upload(io.BytesIO(raw), mime)
