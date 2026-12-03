"""Read the original v1 project transfer and library backup formats as creative data."""
import collections
import hashlib
import math
import os
import re
import stat
import tempfile
import uuid
import zipfile
from pathlib import Path

from studio_store import MAX_MEDIA, MAX_PACKAGE, MAX_STATE, MEDIA_TYPES, Problem, json_bytes, parse_json, validate_rev

ROOTS = {"盐值AI-Projects": "projects", "盐值AI-Backup": "library", "GG-Studio-Backup": "library"}
CATEGORIES = {"character": "人物", "group": "群像", "scene": "场景", "prop": "道具", "effect": "特效", "creature": "妖兽"}
EXTENSIONS = set(MEDIA_TYPES.values()) | {"jpeg"}
SHOT_HEAD = re.compile(r"^[ \t]*分镜\s*(\d+)\s*[：:]|【(?:分镜|镜头)\s*(\d+)】", re.M)
EXCLUSIONS = "整库可合并项目、回收站项目、聊天、独立画布和写作作品。项目包只含项目及其快照。账号、密钥和插件不会迁入；原版任务中心存于备份目录之外。"


def records(value):
    return [x for x in value if isinstance(x, dict)] if isinstance(value, list) else []


def obj(value):
    return value if isinstance(value, dict) else {}


def txt(value):
    return value if isinstance(value, str) else ""


def stable(*parts):
    return hashlib.sha256(json_bytes(parts)).hexdigest()[:32]


def number_id(value):
    return str(value) if isinstance(value, (str, int)) and not isinstance(value, bool) else ""


def filename(value):
    return re.sub(r"[\x00-\x1f]", "", re.sub(r'[\\/:*?"<>|]', "_", str(value).strip())).rstrip(". ").strip()[:80] or "未命名"


def field(body, labels):
    match = re.search(r"(?m)^[ \t]*(?:【(?:" + labels + r")】[ \t]*|(?:" + labels + r")[ \t]*[:：][ \t]*)([^\n]*)", body)
    return match[1].strip() if match else ""


def shots_in(content):
    markers = []
    for m in SHOT_HEAD.finditer(content):
        number = m[1] or m[2]
        if len(number) > 12:
            raise Problem(400, "分镜编号过长。")
        if not markers or int(number) > int(markers[-1][0]):
            markers.append((number, m.start(), m.end()))
    if not markers:
        return [("1", content.strip())] if content.strip() else []
    return [(no, content[start:markers[i+1][1] if i+1 < len(markers) else len(content)].strip()) for i,(no,_,start) in enumerate(markers)]


class OriginalArchive:
    def __init__(self, archive, staging):
        self.zip, self.staging = archive, staging
        self.json_size = 0
        self.files = {}
        self.media_cache = {}
        names = set()
        entries = archive.infolist()
        if len(entries) > 50000 or sum(x.file_size for x in entries) > MAX_PACKAGE:
            raise Problem(413, "备份解压后超过 2 GB 或 5 万项，请从原版分批导出。")
        for item in entries:
            path = item.orig_filename.rstrip("/")
            parts = path.split("/")
            if (not path or len(path)>1400 or any(p in ("", ".", "..") for p in parts) or
                    re.search(r'[\\:\x00-\x1f]', path) or stat.S_ISLNK(item.external_attr >> 16) or item.flag_bits & 1):
                raise Problem(400, "备份包含无效路径、符号链接或加密项。")
            key = path.casefold()
            if key in names:
                raise Problem(400, "备份包含重复文件路径。")
            names.add(key)
            if not item.is_dir():
                self.files[path] = item
        roots = [r for r in ROOTS if r + "/manifest.json" in self.files]
        if len(roots) != 1:
            raise Problem(400, "请选择原版导出的项目包或整库备份 ZIP。")
        self.root = roots[0]
        self.kind = ROOTS[self.root]
        manifest = self.read(self.root+"/manifest.json")
        expected = "yanzhi-ai-project-package" if self.kind=="projects" else "gg-studio-backup"
        if manifest.get("format") != expected or manifest.get("version") != 1:
            raise Problem(400, "原版备份清单格式或版本不受支持。")
        self.groups = collections.defaultdict(dict)
        for path, item in self.files.items():
            parts = path.split("/")
            if len(parts)<4 or parts[0]!=self.root:
                continue
            if self.kind=="library" and len(parts)>=6 and parts[1:4]==["data",".trash","projects"]:
                self.groups[".trash/"+parts[4]]["/".join(parts[5:])]=item
                continue
            if parts[1] != ("projects" if self.kind=="projects" else "data") or parts[2].startswith("."):
                continue
            self.groups[parts[2]]["/".join(parts[3:])] = item
        if self.kind=="projects":
            descriptors=records(manifest.get("projects"))
            self.folders=[]
            for d in descriptors:
                folder=txt(d.get("folder"))
                if not re.fullmatch(r"projects/project-\d{4}",folder) or not txt(d.get("id")):
                    raise Problem(400,"项目包清单包含无效项目路径或标识。")
                self.folders.append((folder.split("/")[1],d["id"]))
        else:
            self.folders=[(name,None) for name,files in sorted(self.groups.items()) if "meta.json" in files or "project.json" in files]
        if len(self.folders)>1000 or len(set(k for k,_ in self.folders))!=len(self.folders):
            raise Problem(400,"项目数过多或清单重复。")
        if not self.folders and self.kind=="projects":
            raise Problem(400,"备份中没有可合并的原版项目。")

    def read_value(self, path):
        info=self.files[path]
        self.json_size+=info.file_size
        if self.json_size>MAX_STATE:
            raise Problem(413,"备份项目文字与清单总量超过 64 MB。")
        return parse_json(self.zip.read(info))

    def read(self, path):
        data=self.read_value(path)
        if not isinstance(data,dict):
            raise Problem(400,"备份项目数据格式无效。")
        return data

    def media(self,files):
        gallery,skipped={},0
        for rel,info in sorted(files.items()):
            dirs=rel.split("/")
            if len(dirs)<2 or dirs[0] not in ("images","videos","audio") or any(p.startswith(".") for p in dirs):
                continue
            ext=rel.rpartition(".")[2].lower()
            if ext not in EXTENSIONS or info.file_size<=0 or info.file_size>MAX_MEDIA:
                skipped+=1
                continue
            gallery[rel]=self.media_entry(info)
        return gallery,skipped

    def media_entry(self,info):
        if info.filename in self.media_cache:return self.media_cache[info.filename]
        ext=info.filename.rpartition(".")[2].lower()
        if ext not in EXTENSIONS or not 0<info.file_size<=MAX_MEDIA:return ""
        digest=hashlib.sha256()
        temp=self.staging/"pending" if self.staging else None
        with self.zip.open(info) as stream:
            out=temp.open("wb") if temp else None
            try:
                while block:=stream.read(1024*1024):
                    digest.update(block)
                    if out:out.write(block)
            finally:
                if out:out.close()
        name=digest.hexdigest()+"."+("jpg" if ext=="jpeg" else ext)
        if temp:
            dest=self.staging/name
            if dest.exists():temp.unlink()
            else:os.replace(temp,dest)
        url=self.media_cache[info.filename]="/media/"+name
        return url

    def project(self, folder, descriptor):
        files=self.groups.get(folder,{})
        if "meta.json" in files:
            if not all(k in files for k in ("script.json","elements.json")):
                raise Problem(400,"原版分片项目缺少 script.json 或 elements.json。")
            meta=self.read(files["meta.json"].filename)
            script=self.read(files["script.json"].filename)
            elements=self.read(files["elements.json"].filename)
            settings=self.read(files["settings.json"].filename) if "settings.json" in files else {}
        elif "project.json" in files:
            meta=self.read(files["project.json"].filename)
            script=obj(meta.get("script"))
            elements=obj(meta.get("elements"))
            settings=meta
        else:
            raise Problem(400,"原版清单列出的项目缺少数据。")
        pid=txt(meta.get("id"))
        if not pid or (descriptor is not None and pid!=descriptor):
            raise Problem(400,"原版项目与清单的标识不一致。")
        gallery,skipped=self.media(files)
        p,remote=self.convert_project(meta,script,elements,settings,gallery)
        if folder.startswith(".trash/"):
            p["status"]="trash"
            p["originalImport"]["fingerprint"]=stable("trash",folder,p["originalImport"]["fingerprint"])
        versions=[]
        for path,info in sorted(files.items(),reverse=True):
            stamp=re.fullmatch(r"\.snapshots/([0-9]{4}-\d\d-\d\d)T(\d\d)-(\d\d)-(\d\d)-(\d{3})Z\.json",path)
            if not stamp:continue
            raw=self.read(info.filename)
            if not txt(raw.get("id")):raise Problem(400,"原版项目快照缺少项目标识。")
            snapshot,_=self.convert_project(raw,obj(raw.get("script")),obj(raw.get("elements")),raw,gallery)
            for k in ("id","status","createdAt","updatedAt","originalImport","originalMedia"):snapshot.pop(k,None)
            date,h,m,sec,ms=stamp.groups()
            versions.append({"at":f"{date}T{h}:{m}:{sec}.{ms}Z","label":"原版快照 · "+snapshot["title"],
                             "originalId":stable("snapshot",path,snapshot),"content":snapshot})
        if versions:p["versions"]=versions
        return p,skipped,remote

    def convert_project(self,meta,script,elements,settings,gallery):
        pid=txt(meta.get("id"))
        name=txt(meta.get("name")) or pid
        p={"id":stable("original",pid),"title":name,"description":txt(meta.get("description")),
           "createdAt":txt(meta.get("createdAt")),"updatedAt":txt(meta.get("updatedAt")),
           "status":"archived" if settings.get("archivedAt") else "active","assets":[],"episodes":[],"chapters":[],
           "originalMedia":[{"path":path,"url":url} for path,url in gallery.items()]}
        ratio=settings.get("ratio") or settings.get("aspectRatio")
        p["ratio"]=ratio if isinstance(ratio,str) and ratio in ("16:9","9:16","1:1","4:3","3:4") else "16:9"
        assets={}
        variants={}
        for cat,kind in CATEGORIES.items():
            for index,item in enumerate(records(elements.get(cat))):
                label=txt(item.get("name")).strip()
                if not label: continue
                aid=stable(pid,cat,index,label)
                src=obj(item.get("source"))
                desc=txt(item.get("prompt")) or txt(item.get("description")) or "，".join(txt(src.get(k)) for k in ("identity","appearance","body","hair","clothing","description","features","traits") if txt(src.get(k)))
                base="images/"+kind+"/"
                main=gallery.get(base+filename(label)+".png","")
                ref=gallery.get(base+filename(item.get("referenceImageName") or label+"_参考图")+".png","") if cat=="character" else ""
                record={"id":aid,"type":kind,"name":label,"description":desc,"image":main or ref}
                if ref:record["referenceImage"]=ref
                for key in (("variants","outfits") if cat=="character" else ("areas",) if cat=="scene" else ()):
                    children=[]
                    for child_index,child in enumerate(records(item.get(key))):
                        child_name=txt(child.get("name")).strip()
                        if not child_name:continue
                        ident=stable(aid,key,child_index,child_name)
                        image_name=label+("_形态_" if key=="variants" else "_")+child_name
                        full_name=label+{"variants":"·","outfits":"·服饰·","areas":"·区域·"}[key]+child_name
                        value={"id":ident,"name":child_name,"desc":txt(child.get("desc")) or txt(child.get("description")),
                               "image":gallery.get(base+filename(image_name)+".png","")}
                        if key=="variants":
                            value["clothing"]=txt(child.get("clothing"))
                            for prop,source,suffix in (("clothingReferenceImage","clothingReferenceOutfitImageName","_服装参考"),("logoReferenceImage","clothingReferencePatternImageName","_Logo参考")):
                                ref_name=txt(child.get(source)) or image_name+suffix
                                image=gallery.get(base+filename(ref_name)+".png")
                                if image:value[prop]=image
                        children.append(value)
                        variants[(cat,full_name)]=(aid,ident)
                    if children:record[key]=children
                p["assets"].append(record)
                assets[(cat,label)]=aid
        p["cover"]=next((x["image"] for x in p["assets"] if x["image"]),"")
        chapter_ids={}
        chapters=records(script.get("chapters"))
        if not isinstance(script.get("chapters"),list) and txt(script.get("sourceContent")).strip():
            chapters=[{"id":1,"title":"第1章","sourceText":script["sourceContent"]}]
        for i,ch in enumerate(chapters):
            cid=number_id(ch.get("id")) or str(i+1)
            ident=stable(pid,"chapter",i,cid)
            chapter_ids[cid]=ident
            p["chapters"].append({"id":ident,"title":txt(ch.get("title")) or "第 %d 章"%(i+1),"text":txt(ch.get("sourceText")) or txt(ch.get("text"))})
        boards={number_id(b.get("episodeId")):b for b in records(script.get("storyboards"))}
        episodes=records(script.get("episodes"))
        seen={number_id(e.get("id")) for e in episodes}
        episodes+= [{"id":bid,"title":board.get("episodeTitle","")} for bid,board in boards.items() if bid and bid not in seen]
        remote=0
        for i,ep in enumerate(episodes):
            eno=number_id(ep.get("id")) or str(i+1)
            e={"id":stable(pid,"episode",i,eno),"sourceNumber":eno,"title":txt(ep.get("title")) or "第 %s 集"%eno,
               "script":txt(ep.get("content")) or txt(ep.get("script")),"shots":[]}
            ch=chapter_ids.get(number_id(ep.get("chapterId")))
            if ch:
                e["chapterId"] = ch
                for field_name in ("startOffset", "endOffset"):
                    offset = ep.get(field_name)
                    if type(offset) is int and offset >= 0:
                        e[field_name] = offset
            board=boards.get(eno,{})
            for no,body in shots_in(txt(board.get("content"))):
                meta_shot=obj(obj(board.get("shotMeta")).get(no))
                explicit=field(body,"时长|镜头时长|持续时间")
                values=re.findall(r"(\d+(?:\.\d+)?)\s*(?:s\b|秒)",body,re.I)
                dur=meta_shot.get("duration") or explicit or (max(map(float,values)) if values else 15)
                mt=re.search(r"\d+(?:\.\d+)?",str(dur))
                secs=float(mt[0]) if mt else 15
                if not math.isfinite(secs):secs=15
                title=field(body,"场景|场景名称") or (body.splitlines() or ["镜头 "+no])[0]
                tags={(x.get("cat"),x.get("name")) for x in records(obj(board.get("manualTags")).get(no)) if isinstance(x.get("cat"),str) and isinstance(x.get("name"),str)}
                excluded={(x.get("cat"),x.get("name")) for x in records(obj(board.get("excludedTags")).get(no)) if isinstance(x.get("cat"),str) and isinstance(x.get("name"),str)}
                refs=[aid for k,aid in assets.items() if k in tags or (k not in excluded and k[1] in body)]
                assigned={}
                for key,(owner,variant) in variants.items():
                    if key in tags and key not in excluded:
                        if owner not in refs:refs.append(owner)
                        assigned.setdefault(owner,[]).append(variant)
                cam=field(body,"景别与运镜|景别|运镜") or body
                video_path="videos/"+filename(eno)+"_"+filename(no)+".mp4"
                video=gallery.get(video_path,"")
                if not video and obj(obj(board.get("shotVideos")).get(no)).get("videoUrl"):remote+=1
                lines=[m[1].strip() for m in re.finditer(r"(?m)^[ \t]*(?:【(?:台词|对白|旁白|独白)】[ \t]*|(?:台词|对白|旁白|独白)[ \t]*[：:][ \t]*)([^\n]+)",body)]
                e["shots"].append({"id":stable(pid,i,"shot",no),"sourceNumber":no,"attention":meta_shot.get("needsAttention") is True,"title":title[:80],"description":body,
                    "dialogue":"\n".join(lines),"duration":max(.5,min(120,secs)),"angle":next((a for a in ("特写","近景","中景","全景","远景") if a in cam),"中景"),
                    "movement":next((a for a in ("缓推","缓拉","向左平移","向右平移") if a in cam),"固定"),
                    "assetIds":refs,**({"assetVariantIds":assigned} if assigned else {}),"image":"","video":video,"videoName":video_path.rsplit("/",1)[-1] if video else ""})
            p["episodes"].append(e)
        for chapter in p["chapters"]:
            if not chapter["text"].strip():
                chapter["text"]="\n\n".join(e["script"].strip() for e in p["episodes"]
                                           if e.get("chapterId")==chapter["id"] and e["script"].strip())
        fingerprint=hashlib.sha256(json_bytes({k:v for k,v in p.items() if k not in ("createdAt","updatedAt")})).hexdigest()
        p["originalImport"]={"source":pid,"fingerprint":fingerprint}
        return p,remote


def migrate(store,source,commit,expected):
    from migration_workspaces import merge_workspaces
    state=store.snapshot()
    if commit:validate_rev(state["revision"],expected)
    projects=list(state["projects"])
    existing={obj(p.get("originalImport")).get("fingerprint"):i for i,p in enumerate(projects) if p.get("originalImport")}
    used_ids={p["id"] for p in state["projects"]}
    used_names={p["title"] for p in state["projects"]}
    try:
        with zipfile.ZipFile(source) as archive, tempfile.TemporaryDirectory(dir=store.folder) as temp:
            staging=Path(temp)
            reader=OriginalArchive(archive,staging if commit else None)
            preview={"kind":reader.kind,"projects":[],"added":0,"duplicates":0,"skippedMedia":0,"remoteVideos":0,"versions":0,"addedVersions":0,"trash":0,"scope":EXCLUSIONS}
            additions=[]
            for folder,descriptor in reader.folders:
                p,skipped,remote=reader.project(folder,descriptor)
                fingerprint=p["originalImport"]["fingerprint"]
                duplicate=fingerprint in existing
                originals=p.get("versions",[])
                new_versions=len(originals) if not duplicate else 0
                preview["versions"]+=len(originals)
                if p["status"]=="trash":preview["trash"]+=1
                original=p["title"]
                suffix=1
                while not duplicate and p["title"] in used_names:
                    p["title"]=f"{original}（原版迁入{'' if suffix==1 else ' '+str(suffix)}）"
                    suffix+=1
                if not duplicate:
                    if p["id"] in used_ids:p["id"]=uuid.uuid4().hex
                    existing[fingerprint]=len(projects);projects.append(p)
                    used_ids.add(p["id"]);used_names.add(p["title"]);additions.append(p)
                    preview["addedVersions"]+=len(originals)
                elif originals:
                    i=existing[fingerprint];current=projects[i]
                    prior=current.get("versions",[])
                    known={r.get("originalId") for r in prior}
                    fresh=[r for r in originals if r["originalId"] not in known]
                    if fresh:
                        projects[i]={**current,"versions":[*prior,*fresh]}
                        new_versions=len(fresh)
                        preview["addedVersions"]+=len(fresh)
                preview["projects"].append({"name":p["title"],"duplicate":duplicate,"chapters":len(p["chapters"]),"episodes":len(p["episodes"]),
                    "shots":sum(len(e["shots"]) for e in p["episodes"]),"assets":len(p["assets"]),"media":len(p["originalMedia"]),"versions":len(originals),"newVersions":new_versions,"trash":p["status"]=="trash"})
                preview["skippedMedia"]+=skipped
                preview["remoteVideos"]+=remote
            preview["added"]=len(additions)
            preview["duplicates"]=len(reader.folders)-len(additions)
            settings,workspaces=merge_workspaces(reader,state["settings"])
            preview["workspaces"]=workspaces
            preview["changes"]=preview["added"]+preview["addedVersions"]+workspaces["changes"]
            if not reader.folders and not any(workspaces[k] for k in ("chats","books","boards")):
                raise Problem(400,"备份中没有可合并的项目、聊天、画布或写作作品。")
            result={"preview":preview}
            if not commit:return result
            with store.lock:
                validate_rev(store.state["revision"],expected)
                if preview["changes"]:
                    inserted=[]
                    try:
                        for f in staging.iterdir():
                            dest=store.media/f.name
                            if not dest.exists():
                                os.replace(f,dest);inserted.append(dest)
                        new={**store.state,"projects":projects,"settings":settings}
                        result["state"]=store.commit(new,expected)
                    except BaseException:
                        for path in inserted:path.unlink(missing_ok=True)
                        raise
                else:result["state"]=store.state
            return result
    except (zipfile.BadZipFile,EOFError,NotImplementedError,RuntimeError,UnicodeError):
        raise Problem(400,"原版 ZIP 已损坏、加密或无法解压。") from None
