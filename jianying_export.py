"""Create self-contained Jianying 5.9 video drafts from selected project shots."""
import ctypes
import json
import math
import os
import re
import shutil
import subprocess
import tempfile
import threading
import time
import uuid
from pathlib import Path

from cut_service import ffmpeg_executable
from studio_store import BUNDLED_ASSET, MEDIA_NAME, Problem, atomic_write, json_bytes

PREF = "jianying-export.json"
COLLECTIONS = """ai_translates audios canvases transitions masks video_effects material_animations texts stickers subtitles video_trackings sound_channel_mappings chromakeys adjusts speeds_v2 smart_crops manual_deformations vocal_separations vocal_beautifys beatTemplates beat_effects""".split()
HIDDEN = getattr(subprocess,"CREATE_NO_WINDOW",0)
JOIN_LOCK = threading.Lock()
VIDEO = {".mp4":"mov",".webm":"matroska"}
AUDIO = {".mp3":"mp3",".wav":"wav",".ogg":"ogg",".weba":"matroska",".m4a":"mov",".aac":"aac",".flac":"flac"}
PHOTO = {".png",".webp",".jpg",".jpeg",".bmp",".gif",".avif"}

def ident():
    return uuid.uuid4().hex.upper()

def detect_roots():
    found=[]
    def add(path):
        try:
            resolved=path.resolve()
            if resolved.is_dir() and resolved not in found:
                found.append(resolved)
        except (OSError,RuntimeError,ValueError):
            pass
    if os.name!="nt":return []
    for env in ("LOCALAPPDATA","APPDATA"):
        base=os.getenv(env)
        if not base:continue
        tree=Path(base)/"JianyingPro"/"User Data"
        # Read only the documented local directory preference from the config.
        settings=tree/"Config"/"globalSetting"
        if settings.is_file() and settings.stat().st_size<2*1024*1024:
            try:
                value=settings.read_text("utf-8-sig",errors="replace")
                match = re.search(r'(?mi)^currentCustomDraftPath\s*=\s*(.+?)\s*$', value)
                if match:
                    qt_path = match.group(1).strip('"')
                    decoded = re.sub(r"\\\\|\\x([0-9A-Fa-f]{1,4})",
                                     lambda token: chr(int(token[1], 16)) if token[1] else "\\", qt_path)
                    if re.match(r'^[A-Za-z]:[\\/].+', decoded) and "\x00" not in decoded:
                        add(Path(decoded))
            except OSError:pass
        for path in (tree/"Projects"/"com.lveditor.draft",Path(base)/"剪映专业版"/"User Data"/"Projects"/"com.lveditor.draft",Path(base)/"JianyingPro"/"drafts"):
            add(path)
    mask=ctypes.windll.kernel32.GetLogicalDrives()
    for i in range(26):
        drive=f"{chr(65+i)}:\\"
        if mask & (1<<i) and ctypes.windll.kernel32.GetDriveTypeW(drive)==3:
            add(Path(drive)/"JianyingPro Drafts")
    return found

def config(store):
    raw=""
    try:raw=json.loads((store.folder/PREF).read_text("utf-8")).get("folder","")
    except (FileNotFoundError,ValueError,AttributeError):pass
    roots=detect_roots()
    chosen=Path(raw) if raw else None
    effective=chosen if chosen and chosen.is_dir() else (None if chosen else next(iter(roots),None))
    return {"configured":raw,"detected":[str(p) for p in roots],"effective":str(effective) if effective else ""}

def set_folder(store,raw):
    if not isinstance(raw,str) or len(raw)>1000 or "\0" in raw:raise Problem(400,"草稿目录格式无效。")
    if raw.strip():
        p=Path(raw.strip().strip('"'))
        if not p.is_absolute() or raw.startswith(("\\\\","//")) or not p.is_dir():raise Problem(400,"请先选择或建立本机草稿文件夹。")
        p=p.resolve()
        if p==Path(p.anchor) or any((p/f).exists() for f in ("draft_content.json","draft_meta_info.json")):raise Problem(400,"请选择草稿库目录或新的专用文件夹。")
        raw=str(p)
    with store.lock:atomic_write(store.folder/PREF,json_bytes({"folder":raw.strip()}))
    return config(store)

def pick_folder(store):
    if os.name!="nt":raise Problem(400,"请在设置中输入本机文件夹。")
    from cut_workbench import _PICKER_HEADER,_FOLDER_PICKER
    script=_PICKER_HEADER+_FOLDER_PICKER.replace("选择切割视频的输出文件夹","选择剪映草稿库或新建专用文件夹")+"\n$dlg.Dispose();$owner.Dispose()"
    try:
        sysdir=Path(os.environ["SystemRoot"])/"System32/WindowsPowerShell/v1.0/powershell.exe"
        proc=subprocess.run([str(sysdir),"-NoProfile","-STA","-Command",script],capture_output=True,timeout=300,creationflags=HIDDEN,env={**os.environ,"YZ_CUT_START":config(store)["effective"]})
        paths=json.loads(proc.stdout.decode("utf-8-sig"))
        if proc.returncode or not isinstance(paths,list):raise ValueError()
    except (OSError,ValueError,subprocess.TimeoutExpired):raise Problem(422,"未能打开 Windows 文件选择器。请手动输入目录。") from None
    return set_folder(store,paths[0]) if paths else config(store)

def local_media(store,ref):
    if not isinstance(ref,str):return None
    name=ref.removeprefix("/media/")
    if ref.startswith("/media/") and MEDIA_NAME.fullmatch(name):p=store.media/name
    elif store.public_root and BUNDLED_ASSET.fullmatch(ref):p=store.public_root/ref.lstrip("/")
    else:return None
    return p if p.is_file() else None

def seconds(shot):
    try:v=float(shot.get("duration") or 3)
    except (ValueError,TypeError):v=3
    return min(120,max(.5,v)) if math.isfinite(v) else 3

def run_media(args,timeout=300):
    try:
        return subprocess.run(args,stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE,creationflags=HIDDEN,timeout=timeout)
    except (OSError,subprocess.TimeoutExpired):
        raise Problem(422,"FFmpeg 处理镜头失败或超时。") from None

def metadata(engine,path):
    proc=run_media([engine,"-hide_banner","-nostdin","-protocol_whitelist","file,pipe","-f","mov","-i",str(path)],30)
    details=proc.stderr.decode("utf-8",errors="replace")
    dims=re.search(r"Video:[^\r\n]*?[ ,](\d{1,5})x(\d{1,5})(?:[ ,\[]|$)",details)
    when=re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)",details)
    if not dims or not when:raise Problem(422,"无法读回生成的视频素材。")
    return int(dims[1]),int(dims[2]),round((int(when[1])*3600+int(when[2])*60+float(when[3]))*1000000)

def make_clip(engine,store,shot,index,folder,span,source_start,soundtrack):
    from PIL import Image,ImageOps
    ref=shot.get("video") or shot.get("image")
    source=local_media(store,ref)
    if not source:raise Problem(422,f"镜头 {index} 缺少可用的本地视频或图片。")
    args=[engine,"-hide_banner","-loglevel","error","-nostdin","-y","-filter_threads","2","-protocol_whitelist","file,pipe"]
    stem=f"镜头{index:03d}";out=folder/(stem+".mp4")
    clip_time=(math.ceil(span*30/1000000)/30)
    if shot.get("video"):
        fmt=VIDEO.get(source.suffix.lower())
        if not fmt:raise Problem(422,f"镜头 {index} 视频格式无效。")
        args+=["-f",fmt,"-i",str(source)]
    elif source.suffix.lower() in PHOTO:
        png=folder/(stem+"-原图.png")
        try:
            with Image.open(source) as im:
                if im.width*im.height>40000000:raise ValueError()
                ImageOps.exif_transpose(im).convert("RGBA").save(png)
        except (OSError,ValueError,Image.DecompressionBombError):raise Problem(422,f"镜头 {index} 的图片无法读取。") from None
        args+=["-loop","1","-framerate","30","-i",str(png)]
    else:raise Problem(422,f"镜头 {index} 不是支持的图片。")
    if soundtrack:
        fmt=AUDIO.get(soundtrack.suffix.lower())
        if not fmt:raise Problem(422,"剧集音轨格式无效。")
        args+=["-ss",f"{source_start/1000000:.6f}","-f",fmt,"-i",str(soundtrack),"-map","0:v:0","-map","1:a:0?"]
    else:args+=["-map","0:v:0","-map","0:a:0?"]
    # Keep the original frame aspect and freeze its last frame if the timeline runs longer.
    vf="fps=30,scale=w='min(iw,1920)':h='min(ih,1920)':force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1"
    if shot.get("video"):vf+=f",tpad=stop_mode=clone:stop_duration={clip_time:.6f}"
    args+=["-vf",vf,"-af","apad","-t",f"{clip_time:.6f}","-c:v","libx264","-threads","2","-preset","veryfast","-crf","17","-pix_fmt","yuv420p","-c:a","aac","-b:a","192k","-movflags","+faststart",str(out)]
    if run_media(args).returncode:raise Problem(422,f"镜头 {index} 的视频或音轨无法转换。")
    width,height,actual=metadata(engine,out)
    if actual+11000<span:raise Problem(422,f"镜头 {index} 的素材时长短于时间线。")
    return {"file":out.name,"width":width,"height":height,"actual":max(span,actual),"span":span,"number":index,"title":shot.get("title") or stem}

def construct(name,destination,rows,ratio):
    now=time.time_ns()//1000;draft=str(uuid.uuid4()).upper();segments=[];cursor=0
    mats={k:[] for k in COLLECTIONS};mats.update(videos=[],speeds=[])
    crop={"upper_left_x":0,"upper_left_y":0,"upper_right_x":1,"upper_right_y":0,"lower_left_x":0,"lower_left_y":1,"lower_right_x":1,"lower_right_y":1}
    for r in rows:
        mid,sid=ident(),ident();span=r["span"]
        mats["videos"].append(dict(id=mid,material_id=mid,local_material_id="",material_name=r["title"],path=(destination/"materials"/r["file"]).as_posix(),type="video",duration=r["actual"],width=r["width"],height=r["height"],media_path="",crop=crop,crop_ratio="free",crop_scale=1.0,category_id="",category_name="local",check_flag=63487,audio_fade=None))
        mats["speeds"].append(dict(id=sid,type="speed",mode=0,speed=1.0,curve_speed=None))
        segments.append(dict(id=ident(),material_id=mid,target_timerange={"start":cursor,"duration":span},source_timerange={"start":0,"duration":span},extra_material_refs=[sid],speed=1.0,volume=1.0,is_tone_modify=False,render_index=0,visible=True,reverse=False,track_attribute=0,track_render_index=0,clip=dict(alpha=1.0,flip={"horizontal":False,"vertical":False},rotation=0.0,scale={"x":1.0,"y":1.0},transform={"x":0.0,"y":0.0}),uniform_scale={"on":True,"value":1.0},hdr_settings={"intensity":1.0,"mode":1,"nits":1000},common_keyframes=[],keyframe_refs=[],enable_adjust=True,enable_color_curves=True,enable_color_wheels=True,enable_lut=True,last_nonzero_volume=1.0))
        cursor+=span
    size={"9:16":(1080,1920),"1:1":(1080,1080)}.get(ratio,(1920,1080))
    platform=dict(app_id=3704,app_source="lv",app_version="5.9.0",os="windows")
    content=dict(canvas_config={"width":size[0],"height":size[1],"ratio":"original"},color_space=0,config=dict(adjust_max_index=1,maintrack_adsorb=True,material_save_mode=0,video_mute=False,export_range={"end":-1,"start":-1}),cover=None,create_time=now,duration=cursor,fps=30.0,id=draft,keyframes={"adjusts":[],"audios":[],"videos":[]},last_modified_platform=platform,platform=platform,materials=mats,name=name,new_version="110.0.0",relationships=[],source="default",tracks=[dict(id=ident(),type="video",attribute=0,flag=0,is_default_name=True,name="",segments=segments)],update_time=now,version=360000)
    meta=dict(draft_id=draft,draft_name=name,draft_fold_path=destination.as_posix(),draft_root_path=destination.parent.as_posix(),draft_cover="",tm_draft_create=now,tm_draft_modified=now,tm_duration=cursor,draft_materials=[{"type":t,"value":[]} for t in (0,1,2,3,6,7,8)],draft_cloud_materials=[],draft_enterprise_info={"draft_enterprise_extra":"","draft_enterprise_id":"","draft_enterprise_name":"","enterprise_material":[]},draft_is_invisible=False,draft_new_version="",draft_removable_storage_device="",draft_segment_extra_info=[],draft_type="",tm_draft_cloud_modified=0,tm_draft_removed=0)
    return content,meta

def export(store,data):
    dest=config(store)["effective"]
    if not dest:raise Problem(409,"请先在「设置 → 系统与诊断」选择剪映草稿目录。")
    expected=data.get("expectedFolder")
    if expected and (not isinstance(expected,str) or Path(expected).resolve()!=Path(dest).resolve()):
        raise Problem(409,"草稿目录已变更，请重新确认导出位置。")
    root=Path(dest);engine=ffmpeg_executable()
    if not engine:raise Problem(409,"请先安装本机 FFmpeg。")
    if (root/"draft_content.json").exists():raise Problem(400,"目标是单个草稿，请选择草稿库或新的目录。")
    projects=store.snapshot().get("projects",[])
    project=next((p for p in projects if p["id"]==data.get("projectId")),None)
    ep=next((e for e in (project or {}).get("episodes",[]) if e["id"]==data.get("episodeId")),None)
    if not ep:raise Problem(404,"项目或分集不存在。")
    ids=data.get("shotIds")
    if not isinstance(ids,list) or not ids or any(not isinstance(i,str) for i in ids) or len(set(ids))!=len(ids):raise Problem(400,"请勾选要导出的镜头。")
    chosen=set(ids);src=[];cursor=0
    for index,shot in enumerate(ep.get("shots",[]),1):
        span=round(seconds(shot)*1000000)
        if shot["id"] in chosen:src.append((shot,index,span,cursor))
        cursor+=span
    if len(src)!=len(ids):raise Problem(409,"镜头清单已变动，请重新选择。")
    sound=local_media(store,ep.get("audio")) if ep.get("audio") else None
    if ep.get("audio") and not sound:raise Problem(422,"剧集音轨缺失，请补齐后重新导出。")
    name=re.sub(r'[<>:"/\\|?*\x00-\x1f]','_',str(project.get("title") or "项目")+"-"+str(ep.get("title") or "分集")).strip(" .")[:65] or "分集"
    name=name+"-"+time.strftime("%Y%m%d-%H%M%S")+"-"+uuid.uuid4().hex[:8]
    final=root/name
    # Stage beside the destination. Only the complete draft becomes visible under its final name.
    with tempfile.TemporaryDirectory(prefix=".yanzhi-jy-",dir=root) as temporary:
        stage=Path(temporary)/"draft";files=stage/"materials";files.mkdir(parents=True)
        rows=[make_clip(engine,store,shot,index,files,span,start,sound) for shot,index,span,start in src]
        content,meta=construct(name,final,rows,project.get("ratio"))
        # A legacy draft can open with a black card in the current desktop library
        # unless the thumbnail exists before Jianying first scans the directory.
        cover = stage / "draft_cover.jpg"
        thumbnail = run_media([
            engine, "-hide_banner", "-loglevel", "error", "-nostdin",
            "-protocol_whitelist", "file,pipe", "-f", "mov", "-i", str(files / rows[0]["file"]),
            "-frames:v", "1", "-vf", "scale=720:720:force_original_aspect_ratio=decrease",
            "-q:v", "3", "-threads", "1", str(cover)
        ], 30)
        if thumbnail.returncode or not cover.is_file():
            raise Problem(422, "无法生成剪映草稿缩略图。")
        meta["draft_cover"] = cover.name
        for filename,obj in (("draft_content.json",content),("draft_meta_info.json",meta)):
            (stage/filename).write_bytes(json_bytes(obj))
        ts=content["create_time"]//1000000
        (stage/"draft_settings").write_text(f"[General]\ndraft_create_time={ts}\ndraft_last_edit_time={ts}\nreal_edit_seconds=0\nreal_edit_keys=0\n",encoding="utf-8")
        with JOIN_LOCK:
            if final.exists():raise Problem(409,"草稿名称冲突，请重试。")
            stage.rename(final)
    return {"path":str(final),"name":name,"shots":len(rows),"duration":content["duration"]/1000000}

def route_jianying(handler,path,method):
    store=handler.server.store
    if path=="/api/jianying/config" and method in ("GET","PUT"):
        return handler.json_response(config(store) if method=="GET" else set_folder(store,handler.body_json().get("folder","")))
    if path=="/api/jianying/pick" and method=="POST":return handler.json_response(pick_folder(store))
    if path=="/api/jianying/export" and method=="POST":return handler.json_response(export(store,handler.body_json()))
    raise Problem(404,"没有这个剪映草稿操作。")
