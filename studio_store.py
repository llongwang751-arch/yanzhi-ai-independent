"""Durable local project storage and portable project packages."""

import copy
import hashlib
import json
import math
import os
import re
import tempfile
import threading
import uuid
import zipfile
from contextlib import contextmanager
from pathlib import Path


MIB = 1024 * 1024
MAX_STATE = 64 * MIB
MAX_MEDIA = 128 * MIB
MAX_PACKAGE = 2048 * MIB
MEDIA_TYPES = {
    "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp",
    "image/gif": "gif", "image/avif": "avif", "image/bmp": "bmp",
    "audio/mpeg": "mp3", "audio/mp3": "mp3", "audio/wav": "wav",
    "audio/x-wav": "wav", "audio/wave": "wav", "audio/ogg": "ogg",
    "audio/mp4": "m4a", "audio/aac": "aac", "audio/flac": "flac",
    "audio/webm": "weba", "video/webm": "webm", "video/mp4": "mp4",
}
MEDIA_NAME = re.compile(r"[a-f0-9]{64}\.(" + "|".join(set(MEDIA_TYPES.values())) + r")\Z")
BUNDLED_ASSET = re.compile(r"/?assets/([A-Za-z0-9_-]+)\.(" + "|".join(set(MEDIA_TYPES.values())) + r")\Z")
FORMAT = "yanzhi-independent"


class Problem(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def json_bytes(value):
    return json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode("utf-8")


def parse_json(raw):
    try:
        return json.loads(raw.decode("utf-8-sig"), parse_constant=lambda _: (_ for _ in ()).throw(ValueError()))
    except (UnicodeError, ValueError, RecursionError):
        raise Problem(400, "JSON 格式无效。") from None


def atomic_write(path, raw):
    fd, name = tempfile.mkstemp(dir=path.parent, prefix=".saving-")
    try:
        with os.fdopen(fd, "wb") as fh:
            fh.write(raw)
            fh.flush()
            os.fsync(fh.fileno())
        os.replace(name, path)
    finally:
        Path(name).unlink(missing_ok=True)


def object_only(value):
    if not isinstance(value, dict):
        raise Problem(400, "需要 JSON 对象。")
    return value


def require_list(data, field):
    value = data.setdefault(field, [])
    if not isinstance(value, list):
        raise Problem(400, f"资料字段 {field} 必须是列表。")
    return value


def record_array(data, field):
    items = require_list(data, field)
    used = set()
    for item in items:
        item = object_only(item)
        if "id" not in item:
            item["id"] = uuid.uuid4().hex
        identity = item["id"]
        if not isinstance(identity, str) or not identity or len(identity) > 200 or identity in used:
            raise Problem(400, f"资料字段 {field} 包含无效或重复 ID。")
        used.add(identity)
    return items


def text_fields(record, fields):
    for field in fields.split():
        if field in record and not isinstance(record[field], str):
            raise Problem(400, f"资料字段 {field} 必须是文字。")


def normalize_project(project):
    text_fields(project, "title description cover status genre ratio lesson createdAt updatedAt")
    project.setdefault("title", "未命名项目")
    if "coverDraft" in project:
        text_fields(object_only(project["coverDraft"]), "title sub ratio background")
    if project.get("status", "active") not in ("active", "archived", "trash"):
        raise Problem(400, "无法识别项目归档状态。")
    for episode in record_array(project, "episodes"):
        text_fields(episode, "title script audio audioName")
        episode.setdefault("title", "未命名剧集")
        episode.setdefault("script", "")
        if "subtitles" in episode and not isinstance(episode["subtitles"], bool):
            raise Problem(400, "字幕开关格式无效。")
        for shot in record_array(episode, "shots"):
            text_fields(shot, "title description dialogue image video videoName angle movement")
            if "duration" in shot:
                try:
                    seconds = float(shot["duration"])
                    if not math.isfinite(seconds) or seconds <= 0 or isinstance(shot["duration"], bool):
                        raise ValueError()
                except (ValueError, TypeError, OverflowError):
                    raise Problem(400, "分镜时长必须为正数。") from None
                shot["duration"] = seconds
    for asset in record_array(project, "assets"):
        text_fields(asset, "type name description image")


def validate_tools(settings):
    if "videoJobs" in settings:
        for job in require_list(settings, "videoJobs"):
            text_fields(object_only(job), "id projectId episodeId shotId title ratio status url message")
            if "pollError" in job and type(job["pollError"]) is not bool:
                raise Problem(400, "视频任务查询状态格式无效。")
            if "duration" in job and (type(job["duration"]) not in (int, float) or not 0 < job["duration"] <= 120):
                raise Problem(400, "视频任务时长无效。")
    if "chats" in settings:
        for chat in record_array(settings, "chats"):
            text_fields(chat, "title")
            for message in require_list(chat, "messages"):
                text_fields(object_only(message), "role content")
    if "tools" not in settings:
        return
    toolbox = object_only(settings["tools"])
    for book in record_array(toolbox, "books"):
        text_fields(book, "title idea")
        for volume in record_array(book, "volumes"):
            text_fields(volume, "title")
            for chapter in record_array(volume, "chapters"):
                text_fields(chapter, "title text")
                chapter.setdefault("text", "")
    for board in record_array(toolbox, "boards"):
        text_fields(board, "title")
        for card in record_array(board, "cards"):
            text_fields(card, "title body color")
            for field in ("x", "y"):
                coord = card.setdefault(field, 0)
                if type(coord) not in (int, float) or not 0 <= coord <= 30000:
                    raise Problem(400, "画布卡片坐标无效。")
        for edge in require_list(board, "edges"):
            if not isinstance(edge, list) or len(edge) != 2 or not all(isinstance(v, str) for v in edge):
                raise Problem(400, "画布连线格式无效。")


def user_state(value):
    data = object_only(value)
    projects, settings, logs = (data.get(key) for key in ("projects", "settings", "logs"))
    if not isinstance(projects, list) or not isinstance(settings, dict) or not isinstance(logs, list):
        raise Problem(400, "项目库格式无效。")
    ids = set()
    for project in projects:
        pid = object_only(project).get("id")
        if not isinstance(pid, str) or not pid or len(pid) > 200 or pid in ids:
            raise Problem(400, "项目 ID 无效或重复。")
        ids.add(pid)
        normalize_project(project)
    for item in logs:
        text_fields(object_only(item), "id at message")
    validate_tools(settings)
    private_fields = {"apikey", "imageapikey", "videoapikey", "textapikey", "aikey", "authorization"}
    if any(key.lower().replace("_", "") in private_fields for key in settings):
        raise Problem(400, "模型密钥需要使用单独的配置接口保存。")
    return {"projects": projects, "settings": settings, "logs": logs}


def values_in(data):
    pending = [data]
    while pending:
        value = pending.pop()
        if isinstance(value, str):
            yield value
        elif isinstance(value, dict):
            pending.extend(value.values())
        elif isinstance(value, list):
            pending.extend(value)


def media_refs(data):
    return {v[7:] for v in values_in(data) if v.startswith("/media/") and MEDIA_NAME.fullmatch(v[7:])}


def apply_replacements(value, replacements):
    if isinstance(value, str):
        return replacements.get(value, value)
    if isinstance(value, list):
        return [apply_replacements(v, replacements) for v in value]
    if isinstance(value, dict):
        return {k: apply_replacements(v, replacements) for k, v in value.items()}
    return value


def file_digest(path):
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        while chunk := fh.read(MIB):
            digest.update(chunk)
    return digest.hexdigest()


def validate_rev(actual, expected):
    if type(expected) is not int:
        raise Problem(428, "请先读取项目库版本再保存。")
    if actual != expected:
        raise Problem(409, "另一窗口已保存更新。请先重新载入项目库。")


def stage_media(source, target, expected_name=None):
    digest, size = hashlib.sha256(), 0
    with target.open("wb") as fh:
        while chunk := source.read(MIB):
            size += len(chunk)
            if size > MAX_MEDIA:
                raise Problem(413, "单个素材上限为 128 MB。")
            digest.update(chunk)
            fh.write(chunk)
    if not size:
        raise Problem(400, "素材文件为空。")
    content_id = digest.hexdigest()
    if expected_name and expected_name.split(".")[0] != content_id:
        raise Problem(400, "素材校验失败，压缩包内容已变更。")
    return content_id


class Store:
    def __init__(self, folder, public_root=None):
        self.folder = Path(folder).resolve()
        self.media = self.folder / "media"
        self.media.mkdir(parents=True, exist_ok=True)
        self.path = self.folder / "library.json"
        self.public_root = Path(public_root).resolve() if public_root else None
        self.lock = threading.RLock()
        self.instance = hashlib.sha256(str(self.folder).casefold().encode("utf8")).hexdigest()[:24]
        self.state = {"initialized": False, "revision": 0, "projects": [], "settings": {}, "logs": []}
        if self.path.exists():
            existing = object_only(parse_json(self.path.read_bytes()))
            content = user_state(existing)
            revision = existing.get("revision", 0)
            if type(revision) is not int or revision < 0:
                raise Problem(500, "项目库缺少有效版本号。请从备份恢复。")
            self.state = {**content, "initialized": True, "revision": revision}

    def snapshot(self):
        # Commits swap the entire state. Previously returned snapshots stay immutable.
        with self.lock:
            return self.state

    def project_sizes(self):
        state = self.snapshot()
        sizes = {}
        measured = {}
        def on_disk(name):
            if name not in measured:
                try:
                    measured[name] = (self.media / name).stat().st_size
                except FileNotFoundError:
                    measured[name] = 0
            return measured[name]
        for project in state["projects"]:
            # Shared media is counted once per project, including its saved versions.
            sizes[project["id"]] = len(json_bytes(project)) + sum(on_disk(name) for name in media_refs(project))
        return {"revision": state["revision"], "sizes": sizes}

    def commit(self, incoming, expected):
        with self.lock:
            validate_rev(self.state["revision"], expected)
            content = user_state(incoming)
            new = {**content, "initialized": True, "revision": self.state["revision"] + 1}
            encoded = json_bytes(new)
            if len(encoded) > MAX_STATE:
                raise Problem(413, "项目资料超过 64 MB，请把图片作为素材上传。")
            atomic_write(self.path, encoded)
            self.state = new
            return new

    def upload(self, source, mime):
        ext = MEDIA_TYPES.get(mime)
        if not ext:
            raise Problem(415, "请选择受支持的图片、音频或视频文件。")
        with tempfile.TemporaryDirectory(dir=self.folder) as staging:
            temp = Path(staging) / "upload"
            name = stage_media(source, temp) + "." + ext
            with self.lock:
                if not (self.media / name).exists():
                    os.replace(temp, self.media / name)
        return {"url": "/media/" + name}

    @contextmanager
    def package(self, project_ids=None):
        state = self.snapshot()
        if project_ids is None:
            kind, content = "library", {key: state[key] for key in ("projects", "settings", "logs")}
        else:
            wanted = set(project_ids)
            projects = [p for p in state["projects"] if p["id"] in wanted]
            if not projects or len(projects) != len(wanted):
                raise Problem(404, "请选择项目库中已有的项目。")
            kind, content = "projects", {"projects": projects}
        assets = {}
        media = {name: self.media / name for name in media_refs(content)}
        if self.public_root:
            for reference in set(v for v in values_in(content) if BUNDLED_ASSET.fullmatch(v)):
                path = self.public_root / reference.lstrip("/")
                if not path.is_file():
                    raise Problem(409, "项目引用的内置图片缺失，请修复程序文件或更换素材。")
                name = file_digest(path) + path.suffix
                assets[reference] = name
                media[name] = path
        with tempfile.TemporaryFile(dir=self.folder) as output:
            with zipfile.ZipFile(output, "w", allowZip64=True) as archive:
                archive.writestr("manifest.json", json_bytes({
                    "format": FORMAT, "version": 1, "kind": kind, "content": content, "bundled": assets
                }), compress_type=zipfile.ZIP_DEFLATED)
                total = 0
                for name, path in sorted(media.items()):
                    if not path.is_file():
                        raise Problem(409, "项目引用的素材缺失，请重新上传后导出。")
                    total += path.stat().st_size
                    if total > MAX_PACKAGE - MAX_STATE:
                        raise Problem(413, "素材总量过大，请分组导出项目。")
                    archive.write(path, "media/" + name)
            output.seek(0)
            yield output

    def migrate_original(self, source, commit=False, expected=None):
        from migration_original import migrate
        return migrate(self, source, commit, expected)

    def unpack(self, source, mode, expected):
        with self.lock:
            revision = self.state["revision"]
            if expected is not None:
                validate_rev(revision, expected)
        try:
            with zipfile.ZipFile(source) as archive, tempfile.TemporaryDirectory(dir=self.folder) as tmp:
                entries = archive.infolist()
                if len(entries) > 50000 or sum(e.file_size for e in entries) > MAX_PACKAGE:
                    raise Problem(413, "项目包解压后超出容量上限。")
                names = {e.filename for e in entries}
                if len(entries) != len(names) or "manifest.json" not in names:
                    raise Problem(400, "没有找到有效的盐值项目清单。请选择本软件导出的 ZIP。")
                if archive.getinfo("manifest.json").file_size > MAX_STATE + MIB:
                    raise Problem(413, "项目清单过大。")
                manifest = object_only(parse_json(archive.read("manifest.json")))
                if manifest.get("format") not in (FORMAT, "yingge-studio") or manifest.get("version") != 1:
                    raise Problem(400, "项目包版本或格式不受支持。")
                kind = manifest.get("kind")
                if mode == "restore" and kind != "library":
                    raise Problem(400, "恢复整库需要选择整库备份 ZIP。")
                if kind not in ("library", "projects"):
                    raise Problem(400, "项目包类型不受支持。")
                payload = object_only(manifest.get("content"))
                content = user_state(payload if kind == "library" else {
                    "projects": payload.get("projects"), "settings": {}, "logs": []
                })
                required = media_refs(content)
                bundled = object_only(manifest.get("bundled", {}))
                replacements = {}
                for reference, name in bundled.items():
                    if not BUNDLED_ASSET.fullmatch(reference) or not isinstance(name, str) or not MEDIA_NAME.fullmatch(name):
                        raise Problem(400, "内置素材清单无效。")
                    local = self.public_root / reference.lstrip("/") if self.public_root else None
                    if not local or not local.is_file() or file_digest(local) != name.partition(".")[0]:
                        replacements[reference] = "/media/" + name
                    required.add(name)
                if replacements:
                    content = apply_replacements(content, replacements)
                staged = []
                for name in required:
                    entry = "media/" + name
                    if entry not in names or archive.getinfo(entry).file_size > MAX_MEDIA:
                        raise Problem(400, "项目包中的素材缺失或过大。")
                    with archive.open(entry) as item:
                        target = Path(tmp) / name
                        stage_media(item, target, name)
                        staged.append(target)
                with self.lock:
                    validate_rev(self.state["revision"], revision)
                    if mode == "import":
                        projects = copy.copy(self.state["projects"])
                        used = {p["id"] for p in projects}
                        for project in content["projects"]:
                            if project["id"] in used:
                                project["id"] = uuid.uuid4().hex
                            used.add(project["id"])
                            projects.append(project)
                        content = {**self.state, "projects": projects}
                    for src in staged:
                        if not (self.media / src.name).exists():
                            os.replace(src, self.media / src.name)
                    return self.commit(content, revision)
        except (zipfile.BadZipFile, KeyError, EOFError, NotImplementedError, RuntimeError):
            raise Problem(400, "读取 ZIP 失败，文件可能已损坏或经过加密。") from None
