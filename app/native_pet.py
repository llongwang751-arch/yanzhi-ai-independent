"""Windows desktop companion preferences and window lifecycle."""

import os
import re
import struct
import threading
from pathlib import Path

from studio_store import Problem, atomic_write, json_bytes, parse_json
from pet_sprites import actions, catalog
from custom_pets import CustomPets


class PetController:
    def __init__(self, folder, art, open_workbench, open_route=None, *, is_partner=False, custom=None):
        self.is_partner = is_partner
        self.partner = None
        self.pair_lock = threading.RLock()
        self.path = Path(folder) / ("pet-partner.json" if is_partner else "pet.json")
        self.roles_dir = Path(art)
        self.default_art = self.roles_dir / "frostveil" / "preview.png"
        self.builtins = catalog(self.roles_dir)
        self.custom = custom if custom is not None else CustomPets(folder)
        self.media = Path(folder) / "media"
        self.open_workbench = open_workbench
        self.open_route = open_route or (lambda _: open_workbench())
        self.lock = threading.RLock()
        self.lifecycle = threading.Lock()
        self.window = None
        self.error = ""
        role = next((r["id"] for r in self.roles if r["id"]!="frostveil"), "frostveil") if is_partner else "frostveil"
        self.prefs = {"enabled": not is_partner, "topmost": True, "image": "", "role": role,
                      "action": "idle", "motion": "still", "x": None, "y": None}
        if self.path.is_file():
            try:
                saved = parse_json(self.path.read_bytes())
                if isinstance(saved, dict):
                    if type(saved.get("enabled")) is bool:
                        self.prefs["enabled"] = saved["enabled"]
                    if all(type(saved.get(axis)) is int for axis in ("x", "y")):
                        self.prefs.update(x=saved["x"], y=saved["y"])
                    if type(saved.get("topmost")) is bool:
                        self.prefs["topmost"] = saved["topmost"]
                    if saved.get("motion") in ("still", "walk", "follow"):
                        self.prefs["motion"] = saved["motion"]
                    if saved.get("role") in {r["id"] for r in self.roles}:
                        self.prefs["role"] = saved["role"]
                    if saved.get("action") in {a["id"] for a in self.actions(self.prefs["role"])}:
                        self.prefs["action"] = saved["action"]
                    if saved.get("image") and self.image_path(saved["image"]).is_file():
                        self.prefs["image"] = saved["image"]
            except (OSError, ValueError, Problem):
                self.error = "桌宠偏好无法读取，已使用初始位置。"

        if not is_partner:
            self.partner = PetController(folder, art, open_workbench, open_route, is_partner=True,custom=self.custom)
            if not self.partner.path.exists() and self.partner.prefs["role"]==self.prefs["role"]:
                self.partner.prefs["role"]=next((r["id"] for r in self.roles if r["id"]!=self.prefs["role"]),role)

    @property
    def roles(self):
        return self.builtins+self.custom.list()

    def actions(self, role):
        custom = self.custom.lookup(role)
        return (custom or {}).get("animation") or actions(role)

    def install_custom(self,name,atlas,**metadata):
        return self.custom.install(name,atlas,**metadata)

    def remove_custom(self, role):
        with self.pair_lock:
            if not self.custom.lookup(role):
                raise Problem(404, "只能删除已安装的自定义桌宠。")
            for pet in (self, self.partner):
                if pet and pet.prefs["role"] == role:
                    replacement = {"role":"codex", "image":"", "action":"idle"}
                    if pet.window and pet.window.is_alive():
                        pet.window.command(replacement)
                    else:
                        pet.remember(**replacement)
            self.custom.remove(role)
            return self.public()

    def sheet_path(self,role):
        item=self.custom.lookup(role)
        return self.media / item["sheet"].split("/")[-1] if item else self.roles_dir / role / "spritesheet.webp"

    def public(self):
        pair={}
        if self.partner:
            partner=self.partner.public()
            pair={"partnerEnabled":partner["enabled"], "partnerRole":partner["role"], "partnerVisible":partner["visible"]}
        with self.lock:
            return {**self.prefs, **pair, "available": os.name == "nt" and self.default_art.is_file(),
                    "visible": bool(self.window and self.window.visible), "error": self.error,
                    "roles": self.roles, "actions": self.actions(self.prefs["role"])}

    def image_path(self, name, role=None):
        if name == "":
            selected=role or self.prefs["role"]
            custom=self.custom.lookup(selected)
            return self.media/custom["preview"].split("/")[-1] if custom else self.roles_dir/selected/"preview.png"
        if not isinstance(name, str) or not re.fullmatch(r"/media/[a-f0-9]{64}\.png", name):
            raise Problem(400, "请选择已上传的 PNG 立绘。")
        file = self.media / name.rsplit("/", 1)[1]
        if not file.is_file():
            raise Problem(404, "桌宠立绘文件已移走。")
        with file.open("rb") as stream:
            header = stream.read(24)
        if (len(header) != 24 or header[:8] != b"\x89PNG\r\n\x1a\n" or header[12:16] != b"IHDR"
                or any(not 1 <= size <= 4096 for size in struct.unpack(">II", header[16:24]))):
            raise Problem(400, "请选择宽高在 4096 像素以内的 PNG 立绘。")
        return file

    def remember(self, **changes):
        with self.lock:
            new = {**self.prefs, **changes}
            if new != self.prefs or not self.path.exists():
                atomic_write(self.path, json_bytes(new))
                self.prefs = new

    def start(self):
        if self.prefs["enabled"] and self.public()["available"]:
            try:
                self.update({"enabled": True})
            except (OSError, Problem):
                pass  # The workbench remains available if Windows cannot create the pet.

    def update(self, payload):
        if not self.partner:
            return self._update_one(payload)
        data=dict(payload)
        partner=self.partner
        with self.pair_lock:
            enabled=data.pop("partnerEnabled",partner.prefs["enabled"])
            role=data.pop("partnerRole",partner.prefs["role"])
            if type(enabled) is not bool or not isinstance(role,str) or ("partnerRole" in payload and role not in {r["id"] for r in self.roles}):
                raise Problem(400,"请选择有效的搭档角色及开关。")
            if not data and not ("partnerEnabled" in payload or "partnerRole" in payload):
                raise Problem(400,"请提供桌宠设置。")
            if data:
                self._update_one(data)
            elif enabled and self.prefs["enabled"] and not self.public()["visible"]:
                self._update_one({"enabled":True})
            changed_role=role!=partner.prefs["role"]
            if changed_role:
                available = partner.actions(role)
                action = next((a["id"] for a in available if a["id"]=="idle"), available[0]["id"])
                partner_data = {"role":role, "action":action, "image":""}
            else:
                partner_data = {}
            if "topmost" in data:partner_data["topmost"]=data["topmost"]
            if not self.prefs["enabled"] or not enabled:
                partner.close()
                partner.remember(**partner_data,enabled=enabled)
            elif (partner_data or "partnerEnabled" in payload or "enabled" in data
                  or not (partner.window and partner.window.is_alive())):
                partner._update_one({**partner_data,"enabled":True})
        return self.public()

    def hide_partner(self):
        if self.partner:
            with self.pair_lock:
                self.partner.close()

    def _update_one(self, payload):
        if not payload or set(payload) - {"enabled", "topmost", "image", "motion", "role", "action"}:
            raise Problem(400, "桌宠设置包含未知字段。")
        payload = dict(payload)
        if "role" in payload:
            if not isinstance(payload["role"], str) or payload["role"] not in {r["id"] for r in self.roles}:
                raise Problem(400, "未找到这个桌宠角色。")
            payload.setdefault("image", "")
            available = self.actions(payload["role"])
            payload.setdefault("action", next((a["id"] for a in available if a["id"]=="idle"),available[0]["id"]))
        choices = {a["id"] for a in self.actions(payload.get("role", self.prefs["role"]))}
        if "action" in payload and (not isinstance(payload["action"], str) or payload["action"] not in choices):
            raise Problem(400, "这个角色没有所选动作。")
        for flag in ("enabled", "topmost"):
            if flag in payload and type(payload[flag]) is not bool:
                raise Problem(400, "桌宠开关需要布尔值。")
        if "motion" in payload and payload["motion"] not in ("still", "walk", "follow"):
            raise Problem(400, "请选择静止、跟随或散步。")
        if "image" in payload:
            self.image_path(payload["image"])
        with self.lifecycle:
            try:
                if payload.get("enabled") or "image" in payload or self.window and self.window.is_alive():
                    if not self.public()["available"]:
                        raise Problem(422, "请在 Windows 上使用带桌宠立绘的完整程序。")
                    if not self.window or not self.window.is_alive():
                        from native_pet_win32 import PetWindow
                        self.window = PetWindow(self)
                        self.window.start()
                    self.window.command(dict(payload))
                else:
                    self.remember(**payload)
                self.error = ""
            except (OSError, RuntimeError, Problem) as exc:
                self.error = str(exc) if isinstance(exc, Problem) else "Windows 无法显示桌宠，请确认图片和目录权限。"
                raise Problem(exc.status if isinstance(exc, Problem) else 503, self.error) from exc
        return self.public()

    def close(self):
        self.hide_partner()
        with self.lifecycle:
            if self.window and self.window.is_alive():
                self.window.command("close")
                self.window.join(3)


class WorkbenchWindow:
    """Remember the Chromium window created for this exact desktop instance."""
    def __init__(self, launch):
        self.launch = launch
        self.hwnd = None
        self.native_window = None
        self.lock = threading.Lock()

    def open(self):
        if not self.lock.acquire(blocking=False):
            return
        try:
            if os.name != "nt":
                self.launch()
                return
            from native_pet_win32 import studio_windows, raise_window
            import time
            from studio_frame import owns_native_window
            if owns_native_window(self.native_window) and raise_window(self.native_window[1]):
                return
            self.native_window = None
            before = studio_windows()
            if self.hwnd and self.hwnd in before and raise_window(self.hwnd):
                return
            self.native_window = self.launch()
            if self.native_window:
                return
            # Edge creates the native frame before the document changes its title.
            for _ in range(48):
                time.sleep(.15)
                new = studio_windows() - before
                if new:
                    self.hwnd = next(iter(new))
                    return
        finally:
            self.lock.release()
