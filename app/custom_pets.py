"""Persist user-created sprite sheets with content-addressed previews."""

import hashlib
import io
from pathlib import Path
import re
import threading
import uuid

from studio_store import Problem, atomic_write, json_bytes, parse_json

CUSTOM_ROLE = re.compile(r"custom-[a-f0-9]{32}\Z")


class CustomPets:
    def __init__(self, folder):
        self.index = Path(folder) / "custom-pets.json"
        self.media = Path(folder) / "media"
        self.lock = threading.RLock()
        self.roles = {}
        if self.index.exists():
            for r in parse_json(self.index.read_bytes()):
                if (
                    isinstance(r, dict)
                    and CUSTOM_ROLE.fullmatch(str(r.get("id", "")))
                    and isinstance(r.get("name"), str)
                    and type(r.get("rows")) is int and 9 <= r["rows"] <= 64
                    and re.fullmatch(
                        r"/media/[a-f0-9]{64}\.png", str(r.get("preview", ""))
                    )
                    and re.fullmatch(
                        r"/media/[a-f0-9]{64}\.webp", str(r.get("sheet", ""))
                    )
                ):
                    self.roles[r["id"]] = r

    def lookup(self, role):
        with self.lock:
            return self.roles.get(role)

    def list(self):
        with self.lock:
            return list(self.roles.values())

    def remove(self, role):
        with self.lock:
            if role not in self.roles:
                raise Problem(404, "找不到该自定义桌宠。")
            remaining = dict(self.roles)
            remaining.pop(role)
            atomic_write(self.index, json_bytes(list(remaining.values())))
            self.roles = remaining

    def save_image(self, image, ext, **options):
        with io.BytesIO() as f:
            image.save(f, format=ext.upper(), **options)
            raw = f.getvalue()
        name = hashlib.sha256(raw).hexdigest() + "." + ext
        self.media.mkdir(parents=True, exist_ok=True)
        path = self.media / name
        if not path.is_file():
            atomic_write(path, raw)
        return "/media/" + name

    def install(self, name, atlas, *, rows=19, animation=None, description=""):
        from PIL import Image

        if not isinstance(name, str) or not 1 <= len(name.strip()) <= 80:
            raise Problem(400, "桌宠名称需为 1 至 80 个字符。")
        if not isinstance(atlas, Image.Image) or atlas.mode != "RGBA":
            raise Problem(400, "桌宠图集须为带透明通道的 RGBA 图片。")
        w, h = atlas.size
        if not 9 <= rows <= 64 or w % 8 or h % rows or not (16 <= w // 8 <= 384 and 16 <= h // rows <= 416):
            raise Problem(400, "桌宠图集须有 8 列、9 至 64 行等大的动作格。")
        idle = next((a for a in animation or [] if a["id"] == "idle"), (animation or [{}])[0])
        top = idle.get("row", 0) * (h // rows)
        column = idle.get("sequence", [0])[0]
        with atlas.crop((column*w//8, top, (column+1)*w//8, top+h//rows)) as preview:
            if not preview.getbbox():
                raise Problem(400, "桌宠待命首帧为空，请检查参考图。")
            preview_url = self.save_image(preview, "png")
        sheet_url = self.save_image(atlas, "webp", lossless=True, method=2)
        role = "custom-" + uuid.uuid4().hex
        data = {
            "id": role,
            "name": name.strip(),
            "preview": preview_url,
            "sheet": sheet_url,
            "rows": rows,
        }
        if animation:
            data["animation"] = animation
        if description:
            data["description"] = description
        with self.lock:
            next_roles = {**self.roles, role: data}
            atomic_write(self.index, json_bytes(list(next_roles.values())))
            self.roles = next_roles
        return role
