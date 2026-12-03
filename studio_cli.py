"""Use an independently installed official CLI with a fresh per-studio profile."""
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import uuid
from pathlib import Path

from studio_ai import download_media, local_media
from studio_store import MAX_MEDIA, Problem, atomic_write, json_bytes

CLIENTS = {"dreamina": ("即梦 Dreamina", "dreamina", "dreamina.exe"),
           "pippit": ("小云雀 Pippit", "xiaoyunque", "pippit-tool-cli.exe")}
DONE = {"SUCCEEDED", "FAILED", "CANCELED"}
KINDS = ("image", "video")
MODES = {"dreamina": ["文生图", "图生图", "文生视频", "首帧视频", "首尾帧视频", "全能参考", "多帧叙事"],
         "pippit": ["文生图", "图生图", "文生视频", "参考媒体生视频", "首尾帧视频", "短剧 Agent"]}
TYPES = {".mp4": "video/mp4", ".webm": "video/webm", ".png": "image/png",
         ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp"}


def _valid_id(x):
    return isinstance(x, (str, int)) and re.fullmatch(r"[a-zA-Z0-9._:-]{1,240}", str(x)) is not None


def _json_output(raw):
    text = raw.decode("utf-8-sig", "replace").strip()
    try:
        return json.loads(text)
    except ValueError:
        decoder = json.JSONDecoder()
        for line in text.splitlines(keepends=True):
            if line.lstrip().startswith(("{", "[")):
                try:
                    return decoder.raw_decode(text[text.index(line):].lstrip())[0]
                except ValueError:
                    continue
    raise Problem(502, "官方 CLI 未返回可读取的任务信息，请核对客户端版本及登录状态。")


def _error(message):
    text = str(message).lower()
    if any(k in text for k in ("unauth", "access key", "not logged", "login", "登录", "token expired")):
        return "官方 CLI 需要在当前独立工作区重新登录。"
    if any(k in text for k in ("credit", "quota", "余额", "积分", "billing")):
        return "官方渠道报告积分或配额不足，请到该平台核对。"
    if "complianceconfirmation" in text:
        return "平台要求先在其官方网页完成首次使用确认，再提交生成。"
    if any(k in text for k in ("unsupported", "invalid", "not support", "unknown flag", "不支持", "参数")):
        return "官方客户端未接受当前模型或参数，请检查模型名、时长、画幅和版本。"
    if any(k in text for k in ("policy", "moderation", "riskcontrol", "审核")):
        return "任务未通过官方平台的内容检查，请在官方客户端查看。"
    return "官方客户端未完成此操作，请检查登录、模型、网络和渠道任务记录。"


def _mime(header):
    if header.startswith(b"\x89PNG\r\n\x1a\n"):return "image/png"
    if header.startswith(b"\xff\xd8\xff"):return "image/jpeg"
    if header[:4]==b"RIFF" and header[8:12]==b"WEBP":return "image/webp"
    if header[4:8]==b"ftyp":return "video/mp4"
    if header.startswith(b"\x1aE\xdf\xa3"):return "video/webm"
    return ""


def _result_urls(value,kind):
    asset_keys={"url","image_url","img_url","download_url","output_url","video_url","play_url"}
    if isinstance(value,dict):
        for k,v in value.items():
            if k.lower() in asset_keys and isinstance(v,str) and v.startswith("https://"):
                yield v
            elif isinstance(v,(list,dict)) and not any(s in k.lower() for s in ("input","reference","thumb","cover" if kind=="video" else "audio")):
                yield from _result_urls(v,kind)
    elif isinstance(value,list):
        for child in value:yield from _result_urls(child,kind)


class CliBridge:
    def __init__(self, store):
        self.store = store
        self.folder = store.folder / "official-cli"
        self.folder.mkdir(exist_ok=True)
        self.path = self.folder / "settings.json"
        self.history = self.folder / "jobs.json"
        self.config = self._load(self.path)
        self.jobs = self._load(self.history)
        self.lock = threading.RLock()
        self.busy = set()
        self.logins = {}
        try:
            from neowow_cli import NeowowAdapter
            self.neo = NeowowAdapter(store)
        except ImportError:
            self.neo = None

    @staticmethod
    def _load(path):
        if not path.is_file():
            return {}
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                return data
        except (OSError, ValueError):
            pass
        raise Problem(500, "官方 CLI 工作区配置无法读取，请检查本机数据目录。")

    def _provider(self, body):
        key = body.get("provider") if isinstance(body, dict) else None
        if not isinstance(key,str) or (key not in CLIENTS and not (key == "neowow" and self.neo)):
            raise Problem(400, "请选择可用的官方 CLI 渠道。")
        return key

    def _find(self, key):
        _, directory, exe = CLIENTS[key]
        selected = self.config.get(key, {}).get("path")
        if selected:
            path = Path(selected)
            return path if path.is_file() else None
        roots = list(dict.fromkeys([Path(__file__).resolve().parent, Path(sys.executable).resolve().parent]))
        for root in roots:
            for base in (root, root.parent):
                for path in (base/"engines"/key/exe,base/"engines"/directory/exe,
                             base/"yanzhi-ai"/"resources"/directory/exe,base/"resources"/directory/exe):
                    if path.is_file():
                        return path.resolve()
        found = shutil.which(exe)
        return Path(found).resolve() if found else None

    def _profile(self, key):
        home = self.folder / key / "profile"
        data, local, temp = home / "AppData/Roaming", home / "AppData/Local", home / "Temp"
        for path in (data,local,temp):
            path.mkdir(parents=True,exist_ok=True)
        # Only public OS/runtime variables and the private working directory reach the CLI.
        keep = {"SYSTEMROOT","WINDIR","PATH","PATHEXT","COMSPEC","PROGRAMFILES","PROGRAMFILES(X86)",
                "PROGRAMW6432","SYSTEMDRIVE","LANG","LC_ALL","HTTP_PROXY","HTTPS_PROXY","NO_PROXY"}
        env = {k:v for k,v in os.environ.items() if k.upper() in keep}
        env.update(USERPROFILE=str(home), HOME=str(home), APPDATA=str(data), LOCALAPPDATA=str(local),
                   HOMEDRIVE=home.drive, HOMEPATH=str(home)[len(home.drive):], XDG_CONFIG_HOME=str(home/".config"),
                   XDG_DATA_HOME=str(home/".local/share"), XDG_CACHE_HOME=str(home/".cache"),
                   TEMP=str(temp), TMP=str(temp))
        return home, env

    def public(self):
        with self.lock:
            rows = []
            for key,(name,_,_) in CLIENTS.items():
                config = self.config.get(key,{})
                exe = self._find(key)
                rows.append(dict(id=key,name=name,available=bool(exe),path=config.get("path",""),
                                 detectedPath=str(exe or ""),modes=MODES[key],
                                 imageModel=config.get("imageModel",""),
                                 videoModel=config.get("videoModel","Seedance_2.0_mini_lite" if key=="pippit" else "")))
            if self.neo:
                rows.append(self.neo.public())
            return dict(providers=rows,imageDefault=self.default("image"),videoDefault=self.default("video"),
                        jobs=[self._public_job(j) for j in list(self.jobs.values())[::-1][:100]])

    def default(self, kind):
        with self.lock:
            return self.config.get(kind+"Default","") if kind in KINDS else ""

    def clear_default(self, kind):
        if kind in KINDS:
            with self.lock:
                self.config[kind+"Default"] = ""
                atomic_write(self.path,json_bytes(self.config))

    def update(self, body):
        key = self._provider(body)
        with self.lock:
            cfg = dict(self.config.get(key,{}))
            for kind in KINDS:
                flag = kind+"Default"
                if flag in body and type(body[flag]) is not bool:
                    raise Problem(400,"默认渠道选项无效。")
            if key == "neowow":
                self.neo.update(body)
            else:
                if "path" in body:
                    name = body["path"]
                    if not isinstance(name,str) or len(name)>1200 or "\x00" in name:
                        raise Problem(400,"CLI 路径无效。")
                    name = name.strip().strip('"')
                    if name:
                        dst = Path(name)
                        if not dst.is_absolute() or dst.name.lower()!=CLIENTS[key][2] or not dst.is_file():
                            raise Problem(400,"请选择本机已安装的 "+CLIENTS[key][2]+"。")
                        name = str(dst.resolve())
                    cfg["path"] = name
                for field in ("imageModel","videoModel"):
                    if field in body:
                        value=body[field]
                        if not isinstance(value,str) or len(value)>150 or any(ord(c)<32 for c in value):
                            raise Problem(400,"模型名称无效。")
                        cfg[field]=value.strip()
                self.config[key]=cfg
            for kind in KINDS:
                flag = kind+"Default"
                if body.get(flag) is True:
                    self.config[flag]=key
                elif flag in body and self.default(kind)==key:
                    self.config[flag]=""
            atomic_write(self.path,json_bytes(self.config))
            return self.public()

    def _exe_env(self,key):
        exe=self._find(key)
        if not exe:
            raise Problem(409,"找不到官方 CLI，请安装后在设置中选择其可执行文件。")
        home,env=self._profile(key)
        return exe,home,env

    def login(self, body):
        key=self._provider(body)
        if key=="neowow":
            raise Problem(400,"请在 Neowow 渠道设置中填写自己的官方 API Key。")
        with self.lock:
            previous=self.logins.get(key)
            if previous and previous.poll() is None:
                return {"started":False,"message":"官方登录窗口已打开。"}
            exe,home,env=self._exe_env(key)
            try:
                self.logins[key]=subprocess.Popen([str(exe),"login"],cwd=home,env=env,
                                                  creationflags=getattr(subprocess,"CREATE_NEW_CONSOLE",0))
            except OSError:
                raise Problem(502,"无法启动官方登录窗口。") from None
        return {"started":True,"message":"请在官方 CLI 窗口或其打开的浏览器中完成登录。"}

    def _run(self,key,args,timeout=150):
        exe,home,env=self._exe_env(key)
        try:
            with tempfile.TemporaryFile() as out,tempfile.TemporaryFile() as err:
                p=subprocess.run([str(exe),*args],env=env,cwd=home,stdin=subprocess.DEVNULL,
                                 stdout=out,stderr=err,timeout=timeout,
                                 creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
                out.seek(0);err.seek(0)
                raw=out.read(4*1024**2+1)
                if p.returncode:
                    raise Problem(502,_error((raw[-4000:]+err.read(12000)).decode("utf-8","replace")))
                if len(raw)>4*1024**2:
                    raise Problem(502,"官方 CLI 输出过大，无法读取。")
                return _json_output(raw)
        except subprocess.TimeoutExpired:
            raise Problem(504,"官方命令未在规定时间返回，请先核对官方任务记录，避免重复提交。") from None
        except OSError:
            raise Problem(502,"无法启动官方 CLI。") from None

    def models(self, body):
        key=self._provider(body)
        kind=body.get("kind")
        if kind not in KINDS:
            raise Problem(400,"请选择图像或视频模型。")
        if key=="neowow":
            return self.neo.models(kind)
        if key=="dreamina":
            names=(["5.0","5.0Pro","4.7","4.6","4.5","4.1","4.0"] if kind=="image" else
                   ["seedance2.0fast","seedance2.0","seedance2.0mini","seedance2.5"])
        else:
            raw=self._run(key,["model","list","--type",kind],45)
            names=[]
            def scan(value):
                if isinstance(value,list):
                    for row in value: scan(row)
                elif isinstance(value,dict):
                    fields=("name","model_name","model_key","model","key") if kind=="image" else ("model_key","key","name","model")
                    name=next((value.get(k) for k in fields if isinstance(value.get(k),str)),None)
                    if name and name not in names: names.append(name)
                    for child in value.values():
                        if isinstance(child,(list,dict)):scan(child)
            scan(raw)
        return {"models":[{"id":n,"name":n} for n in names[:150]]}

    def _refs(self,body,field,exts,limit):
        refs=body.get(field,[])
        if not isinstance(refs,list) or len(refs)>limit:
            raise Problem(400,"参考素材数量超出当前模式上限。")
        return [str(local_media(self.store,ref,exts)) for ref in refs]

    def _submit_native(self,key,body):
        kind,prompt=body["kind"],body.get("prompt")
        if not isinstance(prompt,str) or not 1<=len(prompt.strip())<=12000:
            raise Problem(400,"请填写 1 至 12000 字的生成提示词。")
        first,last=body.get("firstFrame"),body.get("lastFrame")
        if last and not first:
            raise Problem(400,"请先选择首帧。")
        refs=dict(body)
        refs.setdefault("referenceImages",[v for v in (first,last) if v])
        model=body.get("model") or self.config.get(key,{}).get(kind+"Model")
        if model and (not isinstance(model,str) or len(model)>150 or any(ord(c)<32 for c in model)):
            raise Problem(400,"模型名称无效。")
        story=key=="dreamina" and kind=="video" and body.get("mode")=="multiframe"
        seed25=key=="dreamina" and kind=="video" and model=="seedance2.5"
        image_limit=20 if story else 30 if seed25 else 10 if key=="dreamina" and kind=="image" else 9
        images=self._refs(refs,"referenceImages",(".jpg",".jpeg",".png",".webp"),image_limit)
        videos=self._refs(refs,"referenceVideos",(".mp4",".webm"),10 if seed25 else 3)
        audio=self._refs(refs,"referenceAudio",(".mp3",".wav",".m4a",".ogg"),10 if seed25 else 3)
        ratio=body.get("ratio") or {"1024x1536":"9:16","1536x1024":"16:9","1024x1024":"1:1"}.get(body.get("size"),"16:9" if kind=="video" else "1:1")
        if ratio not in ("1:1","16:9","9:16","4:3","3:4"):
            raise Problem(400,"当前渠道不支持所选画幅。")
        seconds=body.get("duration",5)
        if key=="dreamina":
            if kind=="image":
                if audio or videos: raise Problem(400,"即梦生图只接受本机图片。")
                args=["image2image" if images else "text2image","--prompt",prompt,"--ratio",ratio,"--resolution_type","2k"]
                for img in images:args.extend(["--images",img])
            elif story:
                if len(images)<2 or videos or audio:raise Problem(400,"多帧叙事需要 2 至 20 张依次上传的图片。")
                args=["multiframe2video","--video_resolution","720p"]
                for img in images:args.extend(["--images",img])
                if len(images)==2:
                    if type(seconds) is not int or not 1<=seconds<=8:raise Problem(400,"两帧之间的过渡时长为 1 至 8 秒。")
                    args.extend(["--prompt",prompt,"--duration",str(seconds)])
                else:
                    transitions=body.get("transitions") or [s.strip() for s in prompt.splitlines() if s.strip()]
                    if not isinstance(transitions,list) or len(transitions)!=len(images)-1 or not all(isinstance(x,str) and len(x)<=2000 and x.strip() for x in transitions):
                        raise Problem(400,"每相邻两帧需要一条过渡说明，请按顺序在提示词框每行写一条。")
                    for text in transitions:args.extend(["--transition-prompt",text])
            else:
                multi=bool(videos or audio or body.get("mode")=="reference" or len(images)>2)
                if multi and (not images and not videos and not (audio and seed25)
                              or len(images)+len(videos)+len(audio)>(50 if seed25 else 12)):
                    raise Problem(400,"请检查全能参考素材。2.0 系列需要图片或视频，最多 12 项；2.5 可仅用音频，最多 50 项。")
                if type(seconds) is not int or not 4<=seconds<=(30 if model=="seedance2.5" else 15):
                    raise Problem(400,"此即梦模型需要 4 至 15 秒；Seedance 2.5 支持 4 至 30 秒。")
                args=["multimodal2video" if multi else "frames2video" if len(images)==2 else "image2video" if images else "text2video",
                      "--prompt",prompt,"--duration",str(seconds),"--video_resolution","720p"]
                if multi or model!="seedance2.5" or not images:args.extend(["--ratio",ratio])
                if multi:
                    for flag,files in (("--image",images),("--video",videos),("--audio",audio)):
                        for path in files:args.extend([flag,path])
                elif len(images)==2:args.extend(["--first",images[0],"--last",images[1]])
                elif images:args.extend(["--image",images[0]])
            if model and not story:args.extend(["--model_version",model])
            args.extend(["--poll","0"])
        elif body.get("mode")=="short-drama":
            if kind!="video" or images or audio or videos:raise Problem(400,"短剧 Agent 只接受文字指令。")
            args=["short-drama","+submit-run","--message",prompt]
        else:
            if kind=="image":
                if audio or videos:raise Problem(400,"生图模式只接受图片参考。")
                ratios={"16:9":"2","9:16":"3","1:1":"6"}
                if ratio not in ratios:raise Problem(400,"小云雀图片请选择 16:9、9:16 或 1:1。")
                args=["generate-image","--prompt",prompt,"--ratio",ratios[ratio]]
            else:
                if type(seconds) is not int or not 1<=seconds<=30:raise Problem(400,"请填写 1 至 30 秒的时长。")
                model=model or "Seedance_2.0_mini_lite"
                args=["generate-video","--prompt",prompt,"--ratio",ratio,"--duration",str(seconds)]
                if len(images)==2 and not videos and not audio and body.get("mode")!="reference":
                    args.extend(["--generate-type","1"])
                elif images or videos or audio:args.extend(["--task-type","reference"])
            if model:args.extend(["--model",model])
            for flag,files in (("--image",images),("--video",videos),("--audio",audio)):
                for path in files:args.extend([flag,path])
        result=self._run(key,args)
        if not isinstance(result,dict):raise Problem(502,"官方 CLI 未返回任务编号。")
        data=result.get("data") if isinstance(result.get("data"),dict) else result
        if key=="dreamina":
            rid=data.get("submit_id") or data.get("submitId")
            if _valid_id(rid):return {"remoteId":str(rid)}
        else:
            thread,run=data.get("thread_id"),data.get("run_id")
            if _valid_id(thread) and _valid_id(run):return {"thread":str(thread),"run":str(run)}
        raise Problem(502,_error(data))

    def submit(self, body):
        key=self._provider(body)
        kind=body.get("kind")
        if kind not in KINDS:raise Problem(400,"请选择图像或视频。")
        remote=self.neo.submit(body) if key=="neowow" else self._submit_native(key,body)
        jid="cli-"+uuid.uuid4().hex
        job={"id":jid,"provider":key,"kind":kind,"remote":remote,"createdAt":int(time.time()),"status":remote.get("status","PENDING")}
        for k in ("url","message","needsConfirmation"):
            if k in remote:job[k]=remote[k]
        with self.lock:
            self.jobs[jid]=job
            atomic_write(self.history,json_bytes(self.jobs))
        return self._public_job(job)

    @staticmethod
    def _public_job(job):
        return {k:v for k,v in job.items() if k!="remote"}

    def _native_poll(self,job):
        key=job["provider"];rem=job["remote"];kind=job["kind"]
        with tempfile.TemporaryDirectory(dir=self.folder) as tmp:
            root=Path(tmp).resolve()
            args=(["query_result","--submit_id",rem["remoteId"],"--download_dir",str(root)] if key=="dreamina" else
                  ["query-result","--thread-id",rem["thread"],"--run-id",rem["run"],"--download-dir",str(root)])
            result=self._run(key,args)
            if not isinstance(result,dict):raise Problem(502,"官方 CLI 未返回任务进度。")
            data=result.get("data") if isinstance(result.get("data"),dict) else result
            state=str(data.get("gen_status") or data.get("genStatus") or data.get("run_status") or data.get("status") or "").lower()
            if state in ("failed","fail","error","canceled","cancelled","aborted") or data.get("error_message") or data.get("fail_reason") or data.get("success") is False or data.get("error"):
                return {"status":"FAILED","message":_error(data)}
            files=[]
            for f in sorted(root.rglob("*")):
                mime=TYPES.get(f.suffix.lower(),"")
                if not mime.startswith(kind+"/") or not f.is_file() or f.is_symlink() or not f.resolve().is_relative_to(root):
                    continue
                if not 0<f.stat().st_size<=MAX_MEDIA:continue
                with f.open("rb") as stream:
                    sig=stream.read(16);stream.seek(0)
                    if _mime(sig)==mime:files.append(self.store.upload(stream,mime)["url"])
            if files:return {"status":"SUCCEEDED","url":files[0],"urls":files}
            final=data.get("completed") is True or state in ("done","complete","success","succeed","succeeded","completed","finish","finished")
            if final:
                for url in list(dict.fromkeys(_result_urls(data,kind)))[:3]:
                    raw=download_media(url,kind+"/*",MAX_MEDIA)
                    mime=_mime(raw[:16])
                    if mime.startswith(kind+"/"):
                        return {"status":"SUCCEEDED",**self.store.upload(io.BytesIO(raw),mime)}
                return {"status":"FAILED","message":"官方任务已结束，但没有下载到可使用的本地图片或视频。"}
            return {"status":"RUNNING" if state or data.get("progress") else "PENDING"}

    def poll(self,jid):
        with self.lock:
            job=self.jobs.get(jid)
            if not job:raise Problem(404,"找不到这项本机 CLI 任务。")
            if job["status"] in DONE or job.get("needsConfirmation") or jid in self.busy:return self._public_job(job)
            self.busy.add(jid)
        try:
            result=self.neo.poll(job["remote"]) if job["provider"]=="neowow" else self._native_poll(job)
            with self.lock:
                job.update({k:v for k,v in result.items() if k in ("url","urls","status","message","needsConfirmation")})
                atomic_write(self.history,json_bytes(self.jobs))
                return self._public_job(job)
        finally:
            with self.lock:self.busy.discard(jid)

    def confirm(self,body):
        jid=body.get("id") if isinstance(body,dict) else None
        with self.lock:
            job=self.jobs.get(jid) if isinstance(jid,str) else None
            if not job or job["provider"]!="neowow":raise Problem(404,"找不到待确认的任务。")
            if not job.get("needsConfirmation") or jid in self.busy:return self._public_job(job)
            self.busy.add(jid)
        try:
            remote=self.neo.confirm(job["remote"])
            with self.lock:
                job["remote"]=remote;job["needsConfirmation"]=False;job["message"]=""
                job.update({k:v for k,v in remote.items() if k in ("status","message","url","needsConfirmation")})
                atomic_write(self.history,json_bytes(self.jobs))
                return self._public_job(job)
        finally:
            with self.lock:self.busy.discard(jid)

    def image(self,payload,provider):
        job=self.submit({**payload,"provider":provider,"kind":"image"})
        if job.get("needsConfirmation"):return job
        end=time.monotonic()+480
        while job.get("status") not in DONE and time.monotonic()<end:
            job=self.poll(job["id"])
            if job.get("status") not in DONE:time.sleep(2.5)
        if job.get("url"):return job
        raise Problem(502,job.get("message") or "官方 CLI 尚未返回图片，可以到官方 CLI 页面继续查询刚才的任务。")

