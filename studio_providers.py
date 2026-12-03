"""Local registry for v1 media plugins, channel credentials and recoverable provider jobs."""

import base64
import copy
import hashlib
import io
import json
import re
import time
import uuid
import zipfile
from pathlib import PurePosixPath

from provider_runtime import run, origin, http_request
from studio_ai import check_base, protect_secret
from studio_store import (
    MIB,
    BUNDLED_ASSET,
    MEDIA_NAME,
    Problem,
    atomic_write,
    json_bytes,
    parse_json,
)


def seal(obj):
    return base64.b64encode(protect_secret(json_bytes(obj), True)).decode()


def unseal(value):
    return parse_json(protect_secret(base64.b64decode(value), False))


def parse_bundle(files):
    try:
        with zipfile.ZipFile(files) as z:
            items = [i for i in z.infolist() if not i.is_dir()]
            if len(items) > 180 or sum(i.file_size for i in items) > 4 * MIB:
                raise ValueError()
            names = [i.filename for i in items]
            if len(set(names)) != len(names) or any(
                PurePosixPath(n).is_absolute()
                or ".." in PurePosixPath(n).parts
                or "\\" in n
                for n in names
            ):
                raise ValueError()
            matches = [
                n
                for n in names
                if PurePosixPath(n).name == "manifest.json"
                and not n.startswith("__MACOSX/")
            ]
            if len(matches) != 1:
                raise ValueError()
            m = parse_json(z.read(matches[0]))
            source = str(PurePosixPath(matches[0]).with_name("main.js"))
            if z.getinfo(source).file_size > MIB:
                raise ValueError()
            return make_bundle(m, z.read(source).decode("utf-8-sig"))
    except (zipfile.BadZipFile, RuntimeError, KeyError, UnicodeError, ValueError):
        raise Problem(
            400, "请选择含有一个 manifest.json 和同目录 main.js 的 v1 插件包。"
        ) from None


def make_bundle(m, code):
    if (
        not isinstance(m, dict)
        or m.get("apiVersion") != 1
        or m.get("kinds") not in (["image"], ["video"])
        or not re.fullmatch(r"[a-z][a-z0-9-]{2,63}", str(m.get("id", "")))
        or not re.fullmatch(r"\d+\.\d+\.\d+", str(m.get("version", "")))
        or not isinstance(code, str)
        or not 0 < len(code.encode()) <= MIB
    ):
        raise Problem(400, "不兼容的插件清单或入口。")
    networks = m.get("network", [])
    fields = m.get("configFields", [])
    if (
        not isinstance(networks, list)
        or len(networks) > 40
        or not isinstance(fields, list)
        or len(fields) > 60
    ):
        raise Problem(400, "插件清单字段无效。")
    for url in networks:
        if not isinstance(url, str) or origin(url)[0] != "https":
            raise Problem(400, "插件附加来源需要 HTTPS。")
    keys = set()
    for field in fields:
        k = field.get("key") if isinstance(field, dict) else None
        if (
            not isinstance(k, str)
            or not re.fullmatch(r"[a-zA-Z][a-zA-Z0-9_-]{0,63}", k)
            or k in keys
            or field.get("type") not in ("text", "secret", "number", "select")
        ):
            raise Problem(400, "插件渠道配置字段无效。")
        keys.add(k)
    bundle = {"manifest": m, "code": code}
    if not run(bundle, "validate", {}):
        raise Problem(400, "插件必须提供 listModels、submit 与 poll。")
    return bundle


class Providers:
    def __init__(self, store):
        self.store = store
        self.folder = store.folder / "providers"
        self.folder.mkdir(exist_ok=True)
        self.path = self.folder / "registry.json"
        self.db = (
            parse_json(self.path.read_bytes())
            if self.path.exists()
            else {"plugins": {}, "channels": {}, "active": {}, "jobs": {}}
        )
        self.polling = set()

    def write(self):
        atomic_write(self.path, json_bytes(self.db))

    def snapshot(self):
        with self.store.lock:
            return {
                "plugins": [x["manifest"] for x in self.db["plugins"].values()],
                "channels": [
                    self.public_channel(c) for c in self.db["channels"].values()
                ],
                "active": dict(self.db["active"]),
                "jobs": [
                    self.public_job(j) for j in reversed(list(self.db["jobs"].values()))
                ][:120],
            }

    def public_channel(self, c):
        info = {k: v for k, v in c.items() if k != "sealed"}
        private = unseal(c["sealed"])
        info["hasKey"] = bool(private["apiKey"])
        secret = {
            x["key"]
            for x in self.db["plugins"][c["plugin"]]["manifest"].get("configFields", [])
            if x["type"] == "secret"
        }
        info["config"] = {k: v for k, v in private["config"].items() if k not in secret}
        return info

    def install(self, bundle):
        m = bundle["manifest"]
        digest = hashlib.sha256(json_bytes(bundle)).hexdigest()
        filename = digest + ".json"
        with self.store.lock:
            old = self.db["plugins"].get(m["id"])
            if (
                old
                and old["manifest"]["version"] == m["version"]
                and old["file"] != filename
            ):
                raise Problem(409, "插件同一版本的内容不同；请先更新插件版本号。")
            if old and old["manifest"]["kinds"] != m["kinds"]:
                raise Problem(400, "插件类别不能改变。")
            atomic_write(self.folder / filename, json_bytes(bundle))
            self.db["plugins"][m["id"]] = {"file": filename, "manifest": m}
            self.write()
        return self.snapshot()

    def channel(self, x):
        with self.store.lock:
            old = self.db["channels"].get(x.get("id"), {})
            plugin = self.db["plugins"].get(x.get("plugin"))
            if not plugin:
                raise Problem(400, "请先安装插件。")
            url = check_base(x.get("baseUrl", ""))
            if not url:
                raise Problem(400, "请填写渠道地址。")
            keep = old.get("plugin") == x["plugin"] and old.get("baseUrl") == url
            prev = unseal(old["sealed"]) if keep else {"apiKey": "", "config": {}}
            conf = {}
            for f in plugin["manifest"].get("configFields", []):
                k = f["key"]
                v = (x.get("config") or {}).get(k, "")
                if v in ("", None):
                    v = prev["config"].get(k, f.get("default", ""))
                if f.get("required") and v in ("", None):
                    raise Problem(400, "请填写 " + str(f.get("label", k)))
                if f["type"] == "number" and v != "":
                    v = float(v)
                conf[k] = v
            cid = old.get("id") or uuid.uuid4().hex
            key = x["apiKey"] if x.get("apiKey") else prev["apiKey"]
            if x.get("clearKey"):
                key = ""
            self.db["channels"][cid] = {
                "id": cid,
                "plugin": x["plugin"],
                "name": str(
                    x.get("name") or plugin["manifest"].get("name") or x["plugin"]
                )[:120],
                "kind": plugin["manifest"]["kinds"][0],
                "baseUrl": url,
                "model": str(x.get("model", ""))[:160],
                "sealed": seal({"apiKey": key, "config": conf}),
            }
            self.write()
        return self.snapshot()

    def activate(self, kind, cid):
        if kind not in ("image", "video"):
            raise Problem(400, "插件类别无效。")
        with self.store.lock:
            c = self.db["channels"].get(cid)
            if cid and (not c or not c["model"] or c["kind"] != kind):
                raise Problem(400, "请先选好该类型的渠道与模型。")
            self.db["active"][kind] = cid
            self.write()
        return self.snapshot()

    def active(self, kind):
        with self.store.lock:
            c = self.db["channels"].get(self.db["active"].get(kind))
            return {k: c[k] for k in ("id", "name", "model", "baseUrl")} if c else None

    def remove(self, cid, plugin=False):
        with self.store.lock:
            if plugin and any(c["plugin"] == cid for c in self.db["channels"].values()):
                raise Problem(409, "请先移除该插件的渠道。")
            self.db["plugins" if plugin else "channels"].pop(cid, None)
            if not plugin:
                for k, v in list(self.db["active"].items()):
                    if v == cid:
                        self.db["active"][k] = ""
            self.write()
        return self.snapshot()

    def parts(self, cid):
        with self.store.lock:
            c = self.db["channels"].get(cid)
            if not c:
                raise Problem(400, "未找到插件渠道。")
            entry = self.db["plugins"][c["plugin"]]
            return copy.deepcopy(c), entry["file"]

    def models(self, cid):
        c, filename = self.parts(cid)
        result = run(
            parse_json((self.folder / filename).read_bytes()),
            "listModels",
            {"channel": {"baseUrl": c["baseUrl"], **unseal(c["sealed"])}},
        )
        if not isinstance(result, list):
            raise Problem(502, "插件未返回模型列表。")
        return {
            "models": [
                {"id": str(m["id"]), "name": str(m.get("name") or m["id"])}
                for m in result[:2000]
                if isinstance(m, dict)
                and m.get("id")
                and m.get("kind", c["kind"]) == c["kind"]
            ]
        }

    def reference(self, url):
        if not isinstance(url, str):
            raise Problem(400, "参考图地址无效。")
        if url.startswith("/media/") and MEDIA_NAME.fullmatch(url[7:]):
            path = self.store.media / url[7:]
        elif BUNDLED_ASSET.fullmatch(url):
            path = self.store.public_root / url.lstrip("/")
        else:
            raise Problem(400, "参考图应来自本机素材库。")
        mime = {".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"}.get(
            path.suffix.lower()
        )
        if not mime or not path.is_file() or path.stat().st_size > 20 * MIB:
            raise Problem(400, "参考图不存在或文件过大。")
        return {
            "name": path.name,
            "kind": "image",
            "mime": mime,
            "base64": base64.b64encode(path.read_bytes()).decode(),
        }

    def public_job(self, j):
        return {
            k: j[k]
            for k in ("id", "kind", "model", "status", "message", "url", "urls")
            if k in j
        }

    def submit(self, kind, data, channel_id=None):
        current = self.active(kind) if channel_id is None else {"id": channel_id}
        if not current:
            raise Problem(400, "请选择插件渠道。")
        c, filename = self.parts(current["id"])
        if c.get("kind") != kind:
            raise Problem(400, "插件渠道类型与生成任务不符。")
        bundle = parse_json((self.folder / filename).read_bytes())
        refs = list(data.get("referenceImages") or [])
        if kind == "video":
            first, last = data.get("firstFrame"), data.get("lastFrame")
            if last and not first and (not refs or refs == [last]):
                raise Problem(400, "尾帧需要搭配首帧图片。")
            if first and refs and refs[0] == first:
                refs = refs[1:]
            if last and refs and refs[-1] == last:
                refs = refs[:-1]
            refs = ([first] if first else []) + refs + ([last] if last else [])
        if len(refs) > 9:
            raise Problem(400, "最多 9 张参考图。")
        transport = bundle["manifest"].get("referenceTransport")
        hosting = getattr(self, "hosting", None)
        enabled = bool(hosting and hosting.enabled())
        if refs and transport == "public-url" and not enabled:
            raise Problem(400, "此插件需要公开参考链接，请在设置中的图床配置参考素材中转。")
        prompt = str(data.get("prompt", "")).strip()
        if not prompt or len(prompt) > 50000:
            raise Problem(400, "请填写生成提示词。")
        refs = [self.reference(v) for v in refs]
        if sum(len(v["base64"]) for v in refs) > 48 * MIB:
            raise Problem(413, "参考图总大小过大。")
        accepts_url = transport in ("public-url", "either") or bundle["manifest"]["id"] in (
            "volcengine-ark-seedream", "volcengine-ark-seedance"
        )
        if refs and enabled and accepts_url:
            for ref in refs:
                ref["url"] = hosting.reference((ref["mime"], base64.b64decode(ref.pop("base64"))), c["baseUrl"])
        jid = "plugin-" + uuid.uuid4().hex
        j = {
            "id": jid,
            "kind": kind,
            "model": c["model"],
            "file": filename,
            "channel": c,
            "status": "UNKNOWN",
            "taskId": "",
            "state": {},
        }
        ctx = {
            "kind": kind,
            "channel": {"baseUrl": c["baseUrl"], **unseal(c["sealed"])},
            "model": j["model"],
            "prompt": prompt,
            "ratio": data.get("ratio")
            or {"1536x1024": "3:2", "1024x1536": "2:3"}.get(data.get("size"), "1:1"),
            "duration": data.get("duration", 5),
            "resolution": data.get("resolution", ""),
            "generateAudio": data.get("generateAudio", False),
            "requestId": jid,
            "references": refs,
        }
        with self.store.lock:
            self.db["jobs"][jid] = j
            self.write()
            self.polling.add(jid)
        try:
            result = run(bundle, "submit", ctx)
            self.apply(j, result, bundle)
            return self.public_job(j)
        finally:
            with self.store.lock:
                self.polling.discard(jid)

    def apply(self, j, result, bundle):
        status = {
            "submitted": "PENDING",
            "running": "RUNNING",
            "succeeded": "SUCCEEDED",
            "failed": "FAILED",
            "unknown": "UNKNOWN",
        }.get(result.get("status") if isinstance(result, dict) else None)
        if not status:
            raise Problem(502, "插件返回未知协议状态，可从插件任务重新查询。")
        task = str(result.get("taskId") or j["taskId"])
        if status in ("PENDING", "RUNNING") and not task:
            raise Problem(502, "插件未返回任务编号。")
        if len(json_bytes(result.get("state", {}))) > 65536:
            raise Problem(502, "插件状态过大。")
        with self.store.lock:
            j.update(taskId=task, state=result.get("state", {}))
            self.write()
        if status == "SUCCEEDED":
            outputs = result.get("outputs")
            if not isinstance(outputs, list) or not 1 <= len(outputs) <= 64:
                raise Problem(502, "插件返回的媒体列表为空或过大。")
            slots = []
            for out in outputs:
                if not isinstance(out, dict):
                    raise Problem(502, "插件返回了无效素材。")
                if out.get("base64"):
                    try:
                        raw = base64.b64decode(out["base64"], validate=True)
                    except (ValueError, TypeError):
                        raise Problem(502, "插件返回的素材编码无效。") from None
                    slots.append({"local": self.store_output(j["kind"], raw)})
                elif isinstance(out.get("url"), str) and 0 < len(out["url"]) <= 32768:
                    slots.append(
                        {"url": out["url"], "auth": out.get("auth") == "channel-bearer"}
                    )
                else:
                    raise Problem(502, "插件返回的素材没有下载地址。")
            with self.store.lock:
                j.update(
                    pendingOutputs=seal(slots),
                    status="RUNNING",
                    message="正在保存媒体。",
                )
                self.write()
            return self.finish_outputs(j, bundle, slots)
        with self.store.lock:
            j.update(
                status=status,
                message="渠道报告生成失败。" if status == "FAILED" else "",
            )
            self.write()

    def store_output(self, kind, raw):
        if kind == "image":
            mime = (
                "image/png"
                if raw.startswith(b"\x89PNG\r\n\x1a\n")
                else "image/jpeg"
                if raw[:3] == b"\xff\xd8\xff"
                else "image/webp"
                if raw[:4] == b"RIFF" and raw[8:12] == b"WEBP"
                else None
            )
        else:
            mime = (
                "video/mp4"
                if raw[4:8] == b"ftyp"
                else "video/webm"
                if raw.startswith(b"\x1aE\xdf\xa3")
                else None
            )
        if not mime:
            raise Problem(502, "返回的媒体格式与任务不符。")
        return self.store.upload(io.BytesIO(raw), mime)["url"]

    def finish_outputs(self, j, bundle, slots):
        c = j["channel"]
        for index, item in enumerate(slots):
            if item.get("local"):
                continue
            try:
                target = item["url"]
                headers = {}
                if item.get("auth"):
                    if origin(target) != origin(c["baseUrl"]):
                        raise Problem(403, "媒体下载不匹配原渠道。")
                    headers["Authorization"] = "Bearer " + unseal(c["sealed"])["apiKey"]
                raw, _ = http_request(
                    {"url": target, "headers": headers},
                    {"baseUrl": c["baseUrl"]},
                    bundle["manifest"].get("network", []),
                    True,
                )
                slots[index] = {"local": self.store_output(j["kind"], raw)}
            except (Problem, OSError, ValueError, TypeError):
                with self.store.lock:
                    j.update(
                        status="UNKNOWN",
                        message="生成已结束，第 %d 份媒体下载失败。可重查并继续下载。"
                        % (index + 1),
                    )
                    self.write()
                return
            with self.store.lock:
                j["pendingOutputs"] = seal(slots)
                self.write()
        urls = [v["local"] for v in slots]
        with self.store.lock:
            j.pop("pendingOutputs", None)
            j.update(url=urls[0], urls=urls, status="SUCCEEDED", message="")
            self.write()

    def poll(self, jid):
        with self.store.lock:
            j = self.db["jobs"].get(jid)
            if not j:
                raise Problem(404, "未找到插件任务。")
            if j["status"] in ("FAILED", "SUCCEEDED") or jid in self.polling:
                return self.public_job(j)
            self.polling.add(jid)
        try:
            c = j["channel"]
            bundle = parse_json((self.folder / j["file"]).read_bytes())
            if j.get("pendingOutputs"):
                self.finish_outputs(j, bundle, unseal(j["pendingOutputs"]))
                return self.public_job(j)
            ctx = {
                "channel": {"baseUrl": c["baseUrl"], **unseal(c["sealed"])},
                "kind": j["kind"],
                "model": j["model"],
                "requestId": jid,
                "taskId": j["taskId"],
                "state": j["state"],
            }
            result = run(bundle, "poll", ctx)
            self.apply(j, result, bundle)
            return self.public_job(j)
        finally:
            with self.store.lock:
                self.polling.discard(jid)

    def image(self, data):
        j = self.submit("image", data)
        for _ in range(55):
            if j["status"] == "SUCCEEDED":
                return {"url": j["url"], "urls": j.get("urls") or [j["url"]]}
            if j["status"] in ("FAILED", "UNKNOWN"):
                break
            time.sleep(1.5)
            j = self.poll(j["id"])
        raise Problem(502, "图片尚无可用结果。请在设置的插件任务中查询本次请求。")
