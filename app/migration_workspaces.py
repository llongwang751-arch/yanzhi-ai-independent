"""Convert library-only creative records in a v1 backup, without importing app configuration."""
import hashlib
import datetime
import json
import math
import re
import shutil
import sqlite3
import tempfile
from pathlib import Path
from urllib.parse import unquote, urlsplit

from studio_store import MAX_STATE, Problem, json_bytes


def text(v):
    return v if isinstance(v,str) else ""


def rows(v):
    return [x for x in v if isinstance(x,dict)] if isinstance(v,list) else []


def tag(*v):
    return hashlib.sha256(json_bytes(v)).hexdigest()[:32]


def media_ref(reader,data,path,prefix,storage):
    try:
        url=urlsplit(path) if isinstance(path,str) else None
    except ValueError:
        return ""
    if not url or url.scheme or url.netloc or not url.path.startswith(prefix):
        return ""
    parts=[unquote(s) for s in url.path[len(prefix):].split("/")]
    if any(not p or p in (".","..") or "/" in p or "\\" in p or ":" in p or "\x00" in p for p in parts):
        return ""
    item=reader.files.get(data+storage+"/".join(parts))
    return reader.media_entry(item) if item else ""


def chats(reader,data,stats):
    base=data+".chat/chat.sqlite3"
    if base not in reader.files:return []
    with tempfile.TemporaryDirectory() as folder:
        tmp=Path(folder)/"chat.sqlite3"
        for suffix in ("","-wal"):
            info=reader.files.get(base+suffix)
            if not info:continue
            if info.file_size>MAX_STATE:raise Problem(413,"单个聊天数据库或 WAL 超过 64 MB。")
            with reader.zip.open(info) as old,Path(str(tmp)+suffix).open("wb") as new:
                shutil.copyfileobj(old,new,1024*1024)
        try:
            db=sqlite3.connect(tmp.as_uri()+"?mode=ro",uri=True)
            try:
                db.execute("PRAGMA trusted_schema=OFF")
                db.execute("PRAGMA query_only=ON")
                db.setlimit(sqlite3.SQLITE_LIMIT_LENGTH,MAX_STATE)
                limit=[0]
                def bounded_query():
                    limit[0]+=1
                    return int(limit[0]>12000)
                db.set_progress_handler(bounded_query,1000)
                verified=dict(db.execute("SELECT name,sql FROM sqlite_schema WHERE type='table' AND name IN ('chat_conversations','chat_messages')"))
                if len(verified)!=2 or any(not re.match(r'^\s*CREATE\s+TABLE\s+',sql,re.I) for sql in verified.values()):
                    raise Problem(400,"聊天库缺少标准会话表或消息表。")
                db.row_factory=sqlite3.Row
                conv={}
                def allowed(table,fields,required):
                    available={r["name"] for r in db.execute("PRAGMA table_info("+table+")")}
                    if not required<=available:raise Problem(400,"聊天库字段与支持的版本不符。")
                    cols=[k for k in fields if k in available]
                    return "SELECT "+",".join(cols)+" FROM "+table
                query=allowed("chat_conversations",("id","title","status","temporary","folder","pinned","parent_conversation_id"),{"id","title"})
                for raw in db.execute(query+" ORDER BY rowid"):
                    r=dict(raw);key=text(r["id"])
                    if not key:continue
                    if r.get("temporary"):stats["temporaryChats"]+=1;continue
                    record={"id":tag("original-chat",key),"title":text(r["title"]) or "原版对话","messages":[],
                            "status":r.get("status") if r.get("status") in ("active","archived","trash") else "active"}
                    if text(r.get("folder")):record["folder"]=r["folder"]
                    conv[key]=record
                query=allowed("chat_messages",("id","conversation_id","role","content","model","starred","status","error","metadata_json","created_at","active_version","version_group","version_index"),{"id","conversation_id","role","content"})
                group_versions={}
                for raw in db.execute(query+(" ORDER BY created_at,rowid" if "created_at" in query else " ORDER BY rowid")):
                    r=dict(raw);c=conv.get(r["conversation_id"])
                    if not c or r["role"] not in ("assistant","user","system"):continue
                    content=text(r["content"]);msg={"id":tag("original-msg",r["id"]),"role":r["role"],"content":content}
                    meta={}
                    if r.get("metadata_json"):
                        try:meta=json.loads(r["metadata_json"])
                        except (TypeError,ValueError,RecursionError):pass
                    if not isinstance(meta,dict):meta={}
                    if text(r.get("model")):msg["model"]=r["model"]
                    if r.get("starred") in (1,True):msg["starred"]=True
                    if r.get("status") in ("stopped","error"):
                        msg["status"]=r["status"]
                        if text(r.get("error")):msg["error"]=r["error"]
                    if meta.get("rating") in ("up","down"):msg["rating"]=meta["rating"]
                    if isinstance(meta.get("durationMs"),(int,float)) and 0<meta["durationMs"]<86400000:msg["durationMs"]=meta["durationMs"]
                    created=r.get("created_at")
                    if isinstance(created,(int,float)) and 0<created<253402300799000:
                        try:msg["createdAt"]=datetime.datetime.fromtimestamp(created/1000,datetime.timezone.utc).isoformat(timespec="milliseconds")
                        except (ValueError,OSError,OverflowError):pass
                    if text(meta.get("quotedMessageId")):msg["_quotedId"]=tag("original-msg",meta["quotedMessageId"])
                    if meta.get("imageUrl"):
                        ref=media_ref(reader,data,meta["imageUrl"],"/api/chat/images/",".chat/images/")
                        if ref:msg["image"]=ref
                        else:stats["missingMedia"]+=1
                    names=[text(x.get("name")) for x in rows(meta.get("attachments")) if text(x.get("name"))]
                    if names:msg["attachmentNames"]=names;stats["attachmentNames"]+=len(names)
                    sources=[]
                    for x in rows(meta.get("webSources")):
                        url=text(x.get("url"))
                        if re.match(r"https?://",url,re.I):sources.append({"title":text(x.get("title")) or url,"url":url})
                    if sources:msg["sources"]=sources
                    group=text(r.get("version_group"))
                    version_index=r.get("version_index")
                    if group and isinstance(version_index,int) and version_index>0:msg["originalVersionIndex"]=version_index
                    if group and r.get("active_version")==0:
                        version={k:msg[k] for k in ("content","image","model","createdAt","status","error","durationMs","rating","sources","originalVersionIndex") if k in msg}
                        version.setdefault("image","")
                        group_versions.setdefault((c["id"],group),[]).append(version)
                        continue
                    if group:msg["_originalGroup"]=group
                    c["messages"].append(msg)
                for c in conv.values():
                    by_id={v["id"]:v for v in c["messages"]}
                    for m in c["messages"]:
                        quote=by_id.get(m.pop("_quotedId",""))
                        if quote:m["quote"]={"id":quote["id"],"role":quote["role"],"content":quote["content"][:4000],**({"image":quote["image"]} if quote.get("image") else {})}
                        group=m.pop("_originalGroup","")
                        alternatives=group_versions.get((c["id"],group))
                        if alternatives:m["originalAlternatives"]=alternatives
                return list(conv.values())
            finally:db.close()
        except sqlite3.Error:
            raise Problem(400,"无法读取聊天库。请重新导出完整整库备份，保留同包 WAL。") from None


def number(x):
    try:
        value=float(x)
        return value if math.isfinite(value) else 0
    except (ValueError,TypeError,OverflowError):return 0


def boards(reader,data,stats):
    path=data+".canvas/projects.json"
    if path not in reader.files:return []
    raw=reader.read_value(path)
    entries=raw.get("projects") if isinstance(raw,dict) else raw
    if not isinstance(entries,list):raise Problem(400,"原版画布索引格式无效。")
    result=[]
    for b in rows(entries):
        key=text(b.get("id"))
        if not key:continue
        cards=[];ids={}
        nodes=rows(b.get("nodes"))
        xs=[number(n.get("x")) for n in nodes];ys=[number(n.get("y")) for n in nodes]
        dx=-min(0,min(xs,default=0));dy=-min(0,min(ys,default=0))
        for n in nodes:
            nid=text(n.get("id"))
            if not nid or nid in ids:continue
            cid=ids[nid]=tag("original-node",key,nid)
            typ=text(n.get("type"))
            kind=typ if typ in ("image","video") else "text"
            body=text(n.get("content"))
            generated=text(n.get("result"))
            if generated and generated!=body:body=(body+"\n\n"+generated).strip()
            card={"id":cid,"title":text(n.get("title")) or typ or "节点","body":body,"kind":kind,"color":"yellow",
                  "x":round(min(30000,number(n.get("x"))+dx)),"y":round(min(30000,number(n.get("y"))+dy))}
            ref=text(n.get("mediaUrl"))
            if ref:
                url=media_ref(reader,data,ref,"/api/canvas/media/",".canvas-media/")
                if url:card["originalAudio" if typ=="audio" else "media"]=url
                else:stats["missingMedia"]+=1
            card["canvasNode"] = {k: n[k] for k in (
                "title", "content", "result", "color", "x", "y", "width", "height", "ratio", "duration",
                "composerMode", "resolution") if k in n}
            card["canvasNode"].update(id=cid, type=typ, mediaUrl=card.get("media") or card.get("originalAudio", ""),
                                      status="done" if card.get("media") or card.get("originalAudio") else "idle")
            cards.append(card)
        edges=[]
        pairs=set()
        for e in rows(b.get("edges")):
            pair=(ids.get(text(e.get("from"))),ids.get(text(e.get("to"))))
            if all(pair) and pair not in pairs:pairs.add(pair);edges.append(list(pair))
        result.append({"id":tag("original-board",key),"title":text(b.get("name")) or "原版画布","cards":cards,"edges":edges,
                       "canvasLayout":{k:b[k] for k in ("description","zoom","panX","panY","createdAt","updatedAt") if k in b}})
    return result


def books(reader,data,stats):
    base=data+"writer/works/"
    grouped={}
    for name in sorted(reader.files):
        if not name.startswith(base):continue
        match=re.fullmatch(r"([^/]+/)(?:meta\.json|chapters/\d+\.json)",name[len(base):])
        if match:
            grouped.setdefault(base+match[1],[]).append(name)
    result=[]
    for prefix,files in grouped.items():
        if prefix+"meta.json" not in files:continue
        meta=reader.read(prefix+"meta.json")
        key=text(meta.get("id"))
        if not key:continue
        idea="\n\n".join(dict.fromkeys(text(meta.get(k)).strip() for k in ("idea","intro","styleNotes") if text(meta.get(k)).strip()))
        vols={};chapters_by_order={}
        for p in files:
            if p==prefix+"meta.json":continue
            raw=reader.read(p)
            order=max(1,int(number(raw.get("order"))))
            i=max(1,int(number(raw.get("volumeIndex"))) or (order-1)//20+1)
            vol=vols.setdefault(i,{"id":tag("original-volume",key,i),"title":f"第 {i} 卷","chapters":[]})
            cid=chapters_by_order[order]=tag("original-chapter",key,text(raw.get("id")) or p)
            vol["chapters"].append({"id":cid,"title":text(raw.get("title")) or f"第 {order} 章",
                                    "text":text(raw.get("content")),"outline":text(raw.get("intent"))})
        book={"id":tag("original-book",key),"title":text(meta.get("title")) or "原版作品","idea":idea,"volumes":list(vols.values())}
        blueprint=meta.get("blueprint");memory=meta.get("memory")
        blueprint=blueprint if isinstance(blueprint,dict) else {}
        memory=memory if isinstance(memory,dict) else {}
        notes=[]
        for label,field in (("题材",meta.get("genre")),("故事前提",blueprint.get("premise")),("开局",blueprint.get("openingAnchor")),("结局",blueprint.get("endingAnchor")),("情绪曲线",blueprint.get("emotionCurve")),("前情",memory.get("rollingSummary"))):
            if text(field).strip():notes.append(label+"："+field.strip())
        for label,entries,fields in (("幕结构",blueprint.get("acts"),("title","goal","climax")),("人物",blueprint.get("characters"),("name","role","desire","arc")),("人物近况",memory.get("characterStates"),("name","location","goal","status"))):
            for entry in rows(entries):
                values=[text(entry.get(f)).strip() for f in fields if text(entry.get(f)).strip()]
                if values:notes.append(label+"："+" · ".join(values))
        if notes:book["originalNotes"]="\n".join(notes)
        ledger=[]
        for index,entry in enumerate(rows(memory.get("ledger"))):
            title=text(entry.get("content")).strip()
            if title:
                start=int(number(entry.get("plantedChapter")));end=int(number(entry.get("resolvedChapter")))
                ledger.append({"id":tag("original-ledger",key,text(entry.get("id")) or [index,title]),"title":title,
                               "planted":chapters_by_order.get(start,""),"resolved":chapters_by_order.get(end,""),
                               "closed":entry.get("status")=="resolved","note":""})
        if ledger:book["ledger"]=ledger
        if not book["volumes"]:book["volumes"]=[{"id":tag("original-volume",key,1),"title":"第一卷","chapters":[]}]
        cover=reader.files.get(prefix+"cover.png")
        if cover:
            u=reader.media_entry(cover)
            if u:book["cover"]=u
        result.append(book)
    return result


def extends(old,new):
    if isinstance(old,dict) and isinstance(new,dict):
        return all(k=="originalImport" or k in new and extends(value,new[k]) for k,value in old.items())
    if isinstance(old,list) and isinstance(new,list):
        if all(isinstance(r,dict) and "id" in r for r in [*old,*new]):
            keyed={n["id"]:n for n in new}
            return all(r["id"] in keyed and extends(r,keyed[r["id"]]) for r in old)
        if all(isinstance(row,dict) and "content" in row for row in [*old,*new]):
            # Older imports kept only content and image for inactive answer versions.
            return len(old)<=len(new) and all(extends(value,new[i]) for i,value in enumerate(old))
        return len(old)<=len(new) and old==new[:len(old)]
    return old==new


def merge_records(existing,incoming):
    out=list(existing);changes=0;duplicates=0
    used={x["id"] for x in out}
    by_source={}
    for index,item in enumerate(out):
        rec=item.get("originalImport") or {}
        if rec.get("source"):by_source.setdefault(rec["source"],[]).append(index)
    for item in incoming:
        source=item["id"];sig=tag(item)
        candidates=by_source.get(source,[])
        if any(sig in out[i]["originalImport"].get("seen",[]) for i in candidates):duplicates+=1;continue
        handled=False
        for i in reversed(candidates):
            old=out[i]
            clean={k:v for k,v in old.items() if k!="originalImport"}
            clean["id"]=source
            copy_title=old["originalImport"].get("originalTitle")
            if copy_title and clean.get("title")==copy_title+"（迁入副本）":clean["title"]=copy_title
            if extends(clean,item):
                # New material is appended to the unaltered imported record. Local conflicts get a separate copy.
                record={**item,"id":old["id"],"originalImport":{**old["originalImport"],"seen":[*old["originalImport"]["seen"],sig]}}
                if copy_title:record["title"]=old["title"]
                out[i]=record;handled=True;break
        if not handled:
            item={**item,"originalImport":{"source":source,"seen":[sig]}}
            if item["id"] in used:
                item["id"]=tag("original-copy",source,sig)
                if item["id"] in used:item["id"]=tag(item["id"],len(out))
                item["originalImport"]["originalTitle"]=item["title"]
                item["title"]+="（迁入副本）"
            used.add(item["id"]);by_source.setdefault(source,[]).append(len(out));out.append(item)
        changes+=1
    return out,changes,duplicates


def merge_workspaces(reader,settings):
    s=dict(settings);tools=dict(s.get("tools") or {})
    stats={"temporaryChats":0,"missingMedia":0,"attachmentNames":0}
    total=0
    if reader.kind!="library":
        return s,{"changes":0,"chats":0,"messages":0,"boards":0,"nodes":0,"books":0,"chapters":0,**stats}
    data=reader.root+"/data/"
    for key,parser,container in (("chats",chats,s),("boards",boards,tools),("books",books,tools)):
        imported=parser(reader,data,stats)
        stats[key]=len(imported)
        if key=="chats":stats["messages"]=sum(len(x["messages"]) for x in imported)
        if key=="boards":stats["nodes"]=sum(len(x["cards"]) for x in imported)
        if key=="books":stats["chapters"]=sum(len(v["chapters"]) for b in imported for v in b["volumes"])
        if imported:
            merged,n,dups=merge_records(container.get(key,[]),imported)
            stats[key+"Changed"]=n;stats[key+"Existing"]=dups
            if n:container[key]=merged;total+=n
    if tools:s["tools"]=tools
    stats["changes"]=total
    return s,stats
