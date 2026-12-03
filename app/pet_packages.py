"""Exchange custom companions using the original gg-desktop-pet v1 archive."""
import io
import json
import re
import stat
import zipfile
from datetime import datetime, timezone
from urllib.parse import parse_qs, urlsplit

from PIL import Image, UnidentifiedImageError

from pet_sprites import actions
from studio_store import MIB, Problem

ROOT = "盐值AI-Pet/"
STANDARD = actions("custom-standard")


def safe_name(name):
    parts = name.split("/")
    if (not name or "\\" in name or any(not p or p in (".", "..") or ":" in p for p in parts)
            or any(ord(c) < 32 for c in name)):
        raise Problem(400, "宠物包包含无效路径。")
    return name


def json_file(archive, info):
    if info.file_size > 256 * 1024:
        raise Problem(400, "宠物包清单过大。")
    try:
        data = json.loads(archive.read(info).decode("utf-8-sig"))
    except (UnicodeError, ValueError, RecursionError):
        raise Problem(400, "宠物包清单不是有效的 UTF-8 JSON。") from None
    if not isinstance(data, dict):
        raise Problem(400, "宠物包清单格式无效。")
    return data


def animation_rows(rows, count):
    basic = [{**a, "row": i} for i, a in enumerate(STANDARD[:9])]
    if not isinstance(rows, list) or not rows:
        return basic
    result, known = [], set()
    for i, entry in enumerate(rows):
        if not isinstance(entry, dict):
            continue
        key = entry.get("id")
        row = entry.get("row", entry.get("index", i))
        if not isinstance(key, str) or not key.strip() or type(row) is not int or not 0 <= row < count:
            continue
        key = key.strip().lower()[:40]
        if key in known:
            continue
        known.add(key)
        n = entry.get("frames", 1)
        n = min(8, max(1, n)) if type(n) is int else 1
        label = entry.get("label")
        action = {"id":key, "name":label[:40] if isinstance(label,str) and label.strip() else key, "frames":n, "row":row}
        if isinstance(entry.get("sequence"), list):
            seq = [c for c in entry["sequence"] if type(c) is int and 0 <= c < n][:24]
            if seq:
                action["sequence"] = seq
        for field in ("frameDurationMs", "lastFrameDurationMs"):
            val = entry.get(field)
            if type(val) in (float, int) and 0 < val < 2**32:
                action[field] = max(60, min(5000, round(val)))
        result.append(action)
        if len(result) == 256:
            break
    return result if len(result) >= 9 else basic


def inspect_zip(archive):
    entries = archive.infolist()
    if len(entries) > 12 or sum(x.file_size for x in entries) > 90 * MIB:
        raise Problem(413, "宠物包超过 12 项或解压后超过 90 MB。")
    found = {}
    seen = set()
    for item in entries:
        name = safe_name(item.orig_filename.rstrip("/"))
        if name.casefold() in seen or stat.S_ISLNK(item.external_attr >> 16) or item.flag_bits & 1:
            raise Problem(400, "宠物包含重复路径、链接或加密文件。")
        seen.add(name.casefold())
        if item.file_size > 40 * MIB or item.file_size > 500 * max(1, item.compress_size):
            raise Problem(413, "宠物包条目超出大小或压缩比限制。")
        if not item.is_dir():
            found[name] = item
    manifests = [k for k in found if k in ("pet.json", ROOT + "pet.json") or k.count("/") == 1 and k.endswith("/pet.json")]
    if len(manifests) != 1:
        raise Problem(400, "宠物包应有一个 pet.json 清单。")
    prefix = manifests[0][:-len("pet.json")]
    if prefix+"manifest.json" in found:
        meta = json_file(archive, found[prefix+"manifest.json"])
        if meta.get("type") != "gg-desktop-pet" or type(meta.get("version")) is not int or meta["version"] != 1:
            raise Problem(422, "目前支持 gg-desktop-pet v1 宠物包。")
    pet = json_file(archive, found[manifests[0]])
    sheet = pet.get("spritesheetPath", "spritesheet.png")
    if not isinstance(sheet,str) or not safe_name(sheet).lower().endswith((".png",".webp")) or prefix+sheet not in found:
        raise Problem(400, "没有找到清单所指的 PNG 或 WebP 图集。")
    return pet, found[prefix+sheet]


def import_pet(controller, stream):
    try:
        with zipfile.ZipFile(stream) as archive:
            pet, sheet = inspect_zip(archive)
            name = pet.get("displayName") or pet.get("id")
            if not isinstance(name,str) or not name.strip():
                raise Problem(400, "宠物包缺少角色名称。")
            name = name.strip()
            with io.BytesIO(archive.read(sheet)) as source, Image.open(source, formats=["PNG","WEBP"]) as im:
                count, extra = divmod(im.height,208)
                if im.width != 1536 or extra or not 9 <= count <= 64 or getattr(im,"n_frames",1) != 1:
                    raise Problem(422, "图集需为单张 1536 像素宽、每格 192 × 208、9 至 64 行的 PNG 或 WebP。")
                rows = animation_rows(pet.get("rows"),count)
                description = pet.get("description")
                with im.convert("RGBA") as atlas:
                    role = controller.install_custom(name[:80],atlas,rows=count,animation=rows,
                                                     description=description[:180] if isinstance(description,str) else "")
            return {"id":role,"name":name[:80],"shortened":len(name)>80}
    except (zipfile.BadZipFile, UnidentifiedImageError, Image.DecompressionBombError, EOFError, OSError, NotImplementedError):
        raise Problem(400, "无法读取宠物 ZIP 或其中的图集。") from None


def original_canvas(image, rows):
    size=(1536,208*rows)
    if image.size == size:
        return image.copy()
    w,h = image.width//8,image.height//rows
    k = min(192/w,208/h)
    dst = max(1,round(w*k)),max(1,round(h*k))
    atlas = Image.new("RGBA", size)
    for row in range(rows):
        for col in range(8):
            with image.crop((col*w,row*h,(col+1)*w,(row+1)*h)) as tile, tile.resize(dst,Image.Resampling.LANCZOS) as fit:
                atlas.paste(fit,(col*192+(192-dst[0])//2,(row+1)*208-dst[1]))
    return atlas


def export_pet(controller, role, output, extension="ggpet"):
    pet = controller.custom.lookup(role)
    if not pet:
        raise Problem(404, "请选择已安装的自定义动画桌宠。")
    rows = []
    for i, action in enumerate(controller.actions(role)):
        row = {k:v for k,v in action.items() if k != "name"}
        row.update(label=action["name"],row=action.get("row",i))
        rows.append(row)
    name = pet["name"]
    transfer = {"type":"gg-desktop-pet","version":1,"petId":role,"displayName":name,"exportedAt":datetime.now(timezone.utc).isoformat()}
    pet_json = {"id":role,"displayName":name,"spritesheetPath":"spritesheet.png","rows":rows}
    if pet.get("description"):
        pet_json["description"]=pet["description"]
    with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_STORED) as archive:
        for filename,value in (("manifest.json",transfer),("pet.json",pet_json)):
            archive.writestr(ROOT+filename,json.dumps(value,ensure_ascii=False,indent=2).encode("utf-8"))
        with Image.open(controller.sheet_path(role)) as image, original_canvas(image,pet["rows"]) as atlas, archive.open(ROOT+"spritesheet.png","w") as dst:
            atlas.save(dst,format="PNG")
    return re.sub(r'[<>:"/\\|?*\x00-\x1f]',"_",name) + "." + extension


def handle_pet_packages(handler, path, method):
    if path == "/api/pet/packages/import" and method == "POST":
        with handler.body_file(80*MIB) as stream:
            return handler.json_response(import_pet(handler.server.pet,stream),201)
    if path == "/api/pet/packages/delete" and method == "POST":
        role = handler.body_json().get("role")
        if not isinstance(role,str):
            raise Problem(400,"请选择一个自定义桌宠。")
        return handler.json_response(handler.server.pet.remove_custom(role))
    if path.startswith("/api/pet/packages/export/") and method == "GET":
        extension = parse_qs(urlsplit(handler.path).query).get("format", ["ggpet"])[0]
        if extension not in ("ggpet","zip"):
            raise Problem(400,"支持导出 .ggpet 或 .zip。")
        with io.BytesIO() as output:
            name=export_pet(handler.server.pet,path.rsplit("/",1)[-1],output,extension)
            size=output.tell()
            output.seek(0)
            return handler.send_stream(output,size,"application/zip",name)
    raise Problem(404, "找不到宠物包操作。")
