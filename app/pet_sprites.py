"""Catalog and rendering of the licensed character sprite sheets."""

from collections import OrderedDict

NAMES = {"frostveil": "Frostveil", "bsod": "BSOD", "codex": "Codex", "dewey": "Dewey",
         "fireball": "Fireball", "hoots": "Hoots", "null-signal": "Null Signal",
         "rocky": "Rocky", "seedy": "Seedy", "stacky": "Stacky"}
SEQUENCES = [
    ("idle", "待命", 6), ("running-right", "向右移动", 8), ("running-left", "向左移动", 8),
    ("waving", "挥手", 4), ("jumping", "庆祝", 5), ("failed", "受挫", 8),
    ("waiting", "等待确认", 6), ("running", "专注工作", 6), ("review", "审阅", 6),
    ("happy", "开心互动", 6), ("sleeping", "睡觉陪伴", 6),
]


CUSTOM_SEQUENCES = SEQUENCES + [("eating","吃东西",6),("surprised","惊喜反应",6),("special","隐藏彩蛋",8),("petting","摸头反馈",6),("gift","收到礼物",6),("comfort","委屈安慰",6),("signature","专属动作",8),("inputting","键鼠联动",8)]


def actions(role):
    rows = CUSTOM_SEQUENCES if isinstance(role,str) and role.startswith("custom-") else SEQUENCES[:9 if role=="frostveil" else 11]
    return [{"id": key, "name": title, "frames": frames} for key, title, frames in rows]


def catalog(directory):
    return [{"id": key, "name": name, "preview": "/assets/pets/" + key + "/preview.png",
             "rows": 9 if key == "frostveil" else 11} for key, name in NAMES.items()
            if (directory / key / "spritesheet.webp").is_file()]


class SpriteSheet:
    def __init__(self, directory, role, size, sheet_path=None, animation=None, row_count=None):
        from PIL import Image, WebPImagePlugin
        with Image.open(sheet_path or directory / role / "spritesheet.webp") as image:
            self.sheet = image.convert("RGBA")
        self.rows = {a["id"]: {**a, "row": a.get("row", i)} for i,a in enumerate(animation or actions(role))}
        self.fallback = self.rows.get("idle") or next(iter(self.rows.values()))
        self.cell = (self.sheet.width // 8, self.sheet.height // (row_count or len(self.rows)))
        self.size = size
        self.cache = OrderedDict()
        self.filter = Image.Resampling.LANCZOS

    def frame(self, action, tick):
        meta = self.rows.get(action,self.fallback)
        row = meta["row"]
        columns = meta.get("sequence") or range(meta["frames"])
        col = columns[tick % len(columns)]
        key = (row, col)
        if key not in self.cache:
            w, h = self.cell
            frame = self.sheet.crop((col*w, row*h, (col+1)*w, (row+1)*h))
            self.cache[key] = frame.resize(self.size, self.filter).convert("RGBa").tobytes("raw", "BGRa")
            if len(self.cache) > 24:
                self.cache.popitem(last=False)
        self.cache.move_to_end(key)
        return self.cache[key]

    def delay(self, action, tick):
        meta = self.rows.get(action,self.fallback)
        length = len(meta.get("sequence") or range(meta["frames"]))
        normal = meta.get("frameDurationMs",130)
        return meta.get("lastFrameDurationMs",normal) if tick % length == length-1 else normal

    def close(self):
        self.cache.clear()
        self.sheet.close()
