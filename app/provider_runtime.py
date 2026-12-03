"""Run a media provider's v1 module in an isolated JS engine, with host-mediated HTTP."""

import base64
import http.client
import ipaddress
import json
import multiprocessing
import re
import socket
import ssl
import uuid
from urllib.parse import urljoin, urlsplit

from studio_store import MIB, Problem, json_bytes

LIMIT = 64 * MIB


def _execute(pipe, code, method, context):
    try:
        import quickjs

        vm = quickjs.Context()
        vm.set_memory_limit(256 * MIB)
        vm.set_max_stack_size(2 * MIB)

        def request(data):
            pipe.send(("request", data))
            return pipe.recv()

        vm.add_callable("_sdk_network", request)
        # The v1 format is a single module, exporting the three synchronous entry points.
        code, n = re.subn(
            r"(?m)^(\s*)export\s+default\s+",
            r"\1globalThis.__studioPlugin = ",
            code,
            count=1,
        )
        if not n:
            raise ValueError()
        vm.module(code)
        vm.set("_studioInput", json.dumps(context, ensure_ascii=True))
        if method == "validate":
            result = vm.eval(
                "['listModels','submit','poll'].every(k=>typeof __studioPlugin[k]==='function')"
            )
        else:
            raw = vm.eval(
                "JSON.stringify(__studioPlugin["
                + json.dumps(method)
                + "](JSON.parse(_studioInput), Object.freeze({request(v){const w=JSON.parse(_sdk_network(JSON.stringify(v)));if(w.error)throw Error(w.error);return w.response},log(){}})))"
            )
            if not isinstance(raw, str) or len(raw) > LIMIT:
                raise ValueError()
            result = json.loads(raw)
        pipe.send(("done", result))
    except Exception:
        # Plugin source and context can contain a provider credential.
        pipe.send(("error", "插件未返回有效结果，请核对入口、渠道与供应商协议。"))
    finally:
        pipe.close()


def origin(url):
    u = urlsplit(url)
    if (
        not u.hostname
        or u.username is not None
        or u.password is not None
        or u.fragment
        or "\\" in url
    ):
        raise Problem(400, "插件请求地址无效。")
    return (
        u.scheme,
        u.hostname.lower(),
        u.port or (443 if u.scheme == "https" else 80),
    )


def multipart(parts):
    parts = parts if isinstance(parts, list) else []
    if not 1 <= len(parts) <= 64:
        raise Problem(400, "multipart 字段数无效。")
    boundary = "salt-" + uuid.uuid4().hex
    lines = []
    for part in parts:
        name = str(part["name"])
        file = part.get("filename")
        if not re.fullmatch(r'[^"\\\r\n]{1,200}', name) or (
            file is not None and not re.fullmatch(r'[^"\\\r\n]{1,240}', str(file))
        ):
            raise Problem(400, "multipart 字段名无效。")
        hdr = 'Content-Disposition: form-data; name="' + name + '"'
        if "base64" in part:
            mime = str(part.get("mime", "application/octet-stream"))
            if not re.fullmatch(r"[\w.+-]+/[\w.+-]+", mime):
                raise Problem(400, "媒体类型无效。")
            hdr += '; filename="' + str(file or "file") + '"\r\nContent-Type: ' + mime
            value = base64.b64decode(part["base64"], validate=True)
        else:
            value = str(part.get("value", "")).encode()
        lines.extend(
            [("--" + boundary + "\r\n" + hdr + "\r\n\r\n").encode(), value, b"\r\n"]
        )
    lines.append(("--" + boundary + "--\r\n").encode())
    return b"".join(lines), "multipart/form-data; boundary=" + boundary


def http_request(desc, channel, extra, binary=False):
    base = channel["baseUrl"]
    url = urljoin(base.rstrip("/") + "/", str(desc.get("url", "")))
    scheme, host, port = origin(url)
    base_origin = origin(base)
    if (scheme, host, port) not in {base_origin, *(origin(x) for x in extra)}:
        raise Problem(403, "插件请求超出已配置的服务地址。")
    user_local = (scheme, host, port) == base_origin and host in (
        "127.0.0.1",
        "::1",
        "localhost",
    )
    if not user_local and scheme != "https":
        raise Problem(400, "外部插件服务需要 HTTPS。")
    addresses = [
        ipaddress.ip_address(v[4][0].partition("%")[0])
        for v in socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    ]
    if not addresses or any(
        (not x.is_loopback) if user_local else (not x.is_global or x.is_multicast)
        for x in addresses
    ):
        raise Problem(400, "插件服务地址无法使用。")
    timeout = max(1, min(120, int(desc.get("timeoutMs", 120000)) / 1000))
    conn = (
        http.client.HTTPSConnection(
            host, port, timeout=timeout, context=ssl.create_default_context()
        )
        if scheme == "https"
        else http.client.HTTPConnection(host, port, timeout=timeout)
    )
    conn._create_connection = lambda address, timeout, source: socket.create_connection(
        (str(addresses[0]), port), timeout, source
    )
    method = str(desc.get("method", "GET")).upper()
    if method not in ("GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"):
        raise Problem(400, "插件请求方法无效。")
    headers = {}
    forbidden = {
        "host",
        "content-length",
        "transfer-encoding",
        "connection",
        "proxy-authorization",
        "cookie",
        "upgrade",
        "proxy-connection",
    }
    for k, v in (desc.get("headers") or {}).items():
        if (
            k.lower() in forbidden
            or not re.fullmatch(r"[\w-]+", k)
            or any(x in str(v) for x in "\r\n")
        ):
            raise Problem(400, "插件请求头无效。")
        headers[k] = str(v)
    body = None
    if "form" in desc:
        body, headers["Content-Type"] = multipart(desc["form"])
    elif "json" in desc and desc["json"] is not None:
        body = json_bytes(desc["json"])
        headers.setdefault("Content-Type", "application/json")
    elif "text" in desc:
        body = str(desc["text"]).encode()
    if body and len(body) > LIMIT:
        raise Problem(413, "插件请求过大。")
    u = urlsplit(url)
    try:
        conn.request(
            method,
            u.path + ("?" + u.query if u.query else "")
            if u.path
            else "/" + ("?" + u.query if u.query else ""),
            body,
            headers,
        )
        r = conn.getresponse()
        data = r.read((128 * MIB if binary else LIMIT) + 1)
        if len(data) > (128 * MIB if binary else LIMIT):
            raise Problem(413, "插件响应过大。")
        if binary:
            if r.status != 200:
                raise Problem(502, f"素材下载返回 HTTP {r.status}。")
            return data, r.getheader("Content-Type", "").split(";")[0]
        txt = data.decode("utf8", "replace")
        try:
            obj = json.loads(txt)
        except ValueError:
            obj = None
        return {
            "ok": 200 <= r.status < 300,
            "status": r.status,
            "text": txt,
            "json": obj,
            "headers": {
                k.lower(): v for k, v in r.getheaders() if k.lower() != "set-cookie"
            },
        }
    finally:
        conn.close()


def run(bundle, method, context):
    mp = multiprocessing.get_context("spawn")
    parent, child = mp.Pipe()
    process = mp.Process(
        target=_execute, args=(child, bundle["code"], method, context), daemon=True
    )
    process.start()
    child.close()
    try:
        # A windowed single-file build can take several seconds to start its worker.
        for i in range(42):
            if not parent.poll(20 if i == 0 else 5):
                raise Problem(408, "插件运行超时。")
            action, result = parent.recv()
            if action == "done":
                return result
            if action == "error":
                raise Problem(400, str(result))
            if action != "request" or method == "validate" or i >= 40:
                raise Problem(400, "插件操作不符合 v1 协议。")
            try:
                call = http_request(
                    json.loads(result),
                    context["channel"],
                    bundle["manifest"].get("network", []),
                )
                reply = {"response": call}
            except (
                Problem,
                OSError,
                ValueError,
                KeyError,
                TypeError,
                http.client.HTTPException,
            ) as error:
                reply = {
                    "error": str(error)
                    if isinstance(error, Problem)
                    else "插件网络请求失败。"
                }
            parent.send(json.dumps(reply, ensure_ascii=True))
    except (EOFError, BrokenPipeError):
        raise Problem(502, "插件进程意外结束。") from None
    finally:
        parent.close()
        process.join(0.3)
        if process.is_alive():
            process.terminate()
            process.join(3)
