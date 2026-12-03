import html
import re
import zipfile
from pathlib import PurePosixPath
from urllib.parse import urlencode, urlsplit
from urllib import request
from xml.etree import ElementTree

from provider_runtime import http_request
from studio_ai import check_base
from studio_providers import make_bundle, parse_bundle
from studio_store import MIB, Problem, atomic_write, parse_json, json_bytes


def skill(file):
    try:
        with zipfile.ZipFile(file) as z:
            names = [
                n
                for n in z.namelist()
                if PurePosixPath(n).name.casefold() == "skill.md"
                and not n.startswith("__MACOSX/")
            ]
            if len(names) != 1 or z.getinfo(names[0]).file_size > 120000:
                raise ValueError()
            content = z.read(names[0]).decode("utf-8-sig")
    except (ValueError, UnicodeError, KeyError, zipfile.BadZipFile):
        raise Problem(400, "技能包需要包含一个 UTF-8 编码的 SKILL.md。") from None
    name = re.search(r"(?m)^name:\s*[\"']?([^\r\n\"']+)", content) or re.search(
        r"(?m)^#\s+(.+)$", content
    )
    return {
        "name": name.group(1).strip()[:100] if name else "自定义技能",
        "content": content,
    }


def search(store, query):
    q = str(query).strip()[:360]
    if not q:
        raise Problem(400, "请输入搜索问题。")
    f = store.folder / "web-search.json"
    base = parse_json(f.read_bytes()).get("base", "") if f.exists() else ""
    try:
        if base:
            result = http_request(
                {
                    "url": base.rstrip("/")
                    + "/search?"
                    + urlencode({"q": q, "format": "json"}),
                    "headers": {"Accept": "application/json"},
                },
                {"baseUrl": base},
                [],
            )
            if not result["ok"] or not isinstance(result["json"], dict):
                raise ValueError()
            rows = [
                (row.get("title", ""), row.get("url", ""), row.get("content", ""))
                for row in result["json"].get("results", [])
                if isinstance(row, dict)
            ]
        else:
            url = "https://www.bing.com/search?" + urlencode(
                {"format": "rss", "mkt": "zh-CN", "q": q}
            )
            with request.urlopen(
                request.Request(
                    url,
                    headers={
                        "User-Agent": "Mozilla/5.0",
                        "Accept": "application/rss+xml,text/xml",
                    },
                ),
                timeout=12,
            ) as r:
                raw = r.read(1024 * 1024)
            if b"<!ENTITY" in raw.upper():
                raise ValueError()
            rows = [
                (
                    e.findtext("title", ""),
                    e.findtext("link", ""),
                    e.findtext("description", ""),
                )
                for e in ElementTree.fromstring(raw).findall("./channel/item")
            ]
    except Exception:
        raise Problem(
            502,
            "搜索服务没有返回可用结果。可在模型设置填写支持 JSON 的 SearXNG 地址，或关闭联网搜索后继续。",
        ) from None

    def plain(s):
        return html.unescape(re.sub(r"<[^>]*>", "", str(s))).strip()

    out = [
        {"title": plain(t)[:200], "url": u[:3000], "snippet": plain(d)[:750]}
        for t, u, d in rows
        if plain(t) and isinstance(u, str) and urlsplit(u).scheme in ("http", "https")
    ]
    if not out:
        raise Problem(404, "没有找到相关网页，请更换查询词或关闭联网搜索。")
    return {"results": out[:6]}


def shot_kit(h, data):
    from tempfile import TemporaryFile
    from studio_store import BUNDLED_ASSET, MEDIA_NAME

    p = next(
        (
            x
            for x in h.server.store.snapshot()["projects"]
            if x["id"] == data.get("projectId")
        ),
        None,
    )
    ep = next(
        (x for x in (p or {}).get("episodes", []) if x["id"] == data.get("episodeId")),
        None,
    )
    sh = next(
        (x for x in (ep or {}).get("shots", []) if x["id"] == data.get("shotId")), None
    )
    if not sh:
        raise Problem(404, "请先保存并选择一条分镜。")
    refs = [
        ("首帧", data.get("firstFrame") or sh.get("firstFrame")),
        ("尾帧", data.get("lastFrame") or sh.get("lastFrame")),
        ("分镜图", sh.get("image")),
    ]
    refs.extend(("构图参考", u) for u in sh.get("referenceImages", []))
    for asset in p.get("assets", []):
        if asset.get("id") not in sh.get("assetIds", []):
            continue
        wanted = (sh.get("assetVariantIds") or {}).get(asset["id"], [])
        versions = [v for key in ("variants","outfits","areas","looks") for v in (asset.get(key) or [])
                    if isinstance(v,dict) and (v.get("id") or key+":"+str(v.get("name") or "")) in wanted]
        if versions:
            refs.extend((asset.get("name","元素")+" · "+v.get("name",""),v.get("image")) for v in versions)
        else:
            refs.append((asset.get("name","元素"),asset.get("image")))
    prompt = data.get("prompt") or sh.get("description", "")
    body = "\r\n".join(
        str(v)
        for v in (
            p.get("title", ""),
            ep.get("title", ""),
            sh.get("title", ""),
            "画幅 " + str(p.get("ratio", "16:9")),
            "时长 " + str(sh.get("duration", 4)) + " 秒",
            sh.get("angle", ""),
            prompt,
            sh.get("dialogue", ""),
        )
        if v
    )
    with TemporaryFile() as f:
        with zipfile.ZipFile(f, "w", zipfile.ZIP_DEFLATED) as z:
            z.writestr("镜头提示词.txt", body.encode("utf-8-sig"))
            seen = set()
            for label, u in refs:
                if not u or u in seen or not isinstance(u, str):
                    continue
                if u.startswith("/media/") and MEDIA_NAME.fullmatch(u[7:]):
                    local = h.server.store.media / u[7:]
                elif BUNDLED_ASSET.fullmatch(u):
                    local = h.server.web_root / u.lstrip("/")
                else:
                    continue
                if (
                    local.suffix.lower()
                    not in (".png", ".jpg", ".jpeg", ".webp", ".gif")
                    or not local.is_file()
                ):
                    continue
                seen.add(u)
                name = re.sub(r"[^\w一-龥-]", "_", str(label))[:32] or "参考"
                z.write(local, f"参考图/{len(seen):02d}-{name}{local.suffix}")
        size = f.seek(0, 2)
        f.seek(0)
        return h.send_stream(f, size, "application/zip", "镜头素材包.zip")


def route_extensions(h, path, method):
    providers = h.server.providers
    store = h.server.store
    if path == "plugins" and method == "GET":
        return h.json_response(providers.snapshot())
    if path == "plugin-zip" and method == "POST":
        with h.body_file(2 * MIB) as f:
            return h.json_response(providers.install(parse_bundle(f)))
    if path == "skill" and method == "POST":
        with h.body_file(2 * MIB) as f:
            return h.json_response(skill(f))
    if path == "web-search-config" and method in ("GET", "PUT"):
        f = store.folder / "web-search.json"
        if method == "PUT":
            atomic_write(
                f, json_bytes({"base": check_base(str(h.body_json().get("base", "")))})
            )
        return h.json_response(
            parse_json(f.read_bytes()) if f.exists() else {"base": ""}
        )
    if method == "POST":
        data = h.body_json(2 * MIB)
        if path == "shot-kit":
            return shot_kit(h, data)
        if path == "builtin":
            pid = data.get("id")
            if pid not in ("volcengine-ark-seedream", "volcengine-ark-seedance"):
                raise Problem(400, "内置插件无效。")
            folder = h.server.web_root / "assets" / "providers" / pid
            return h.json_response(
                providers.install(
                    make_bundle(
                        parse_json((folder / "manifest.json").read_bytes()),
                        (folder / "main.js").read_text("utf-8-sig"),
                    )
                )
            )
        if path == "plugin-files":
            return h.json_response(
                providers.install(make_bundle(data.get("manifest"), data.get("code")))
            )
        if path == "channel":
            return h.json_response(providers.channel(data))
        if path == "activate":
            with store.lock:
                cfg = providers.activate(data.get("kind"), data.get("id", ""))
                if data.get("id"):
                    h.server.cli.clear_default(data["kind"])
            return h.json_response(cfg)
        if path == "models":
            return h.json_response(providers.models(data.get("id")))
        if path == "remove":
            return h.json_response(
                providers.remove(data.get("id"), data.get("type") == "plugin")
            )
        if path == "poll":
            return h.json_response(providers.poll(data.get("id")))
        if path == "search":
            return h.json_response(search(store, data.get("query", "")))
    raise Problem(404, "未找到对应的扩展操作。")
