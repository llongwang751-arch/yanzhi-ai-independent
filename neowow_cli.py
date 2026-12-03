"""NeoWoW story-canvas CLI. All vendor operations go through its documented commands."""
import base64
import json
import math
import os
import re
import shutil
import subprocess
import sys
import threading
import uuid
import io
from pathlib import Path

from studio_ai import download_media, local_media, protect_secret
from studio_store import MAX_MEDIA, Problem, atomic_write, json_bytes, parse_json


def seal(value):
    return base64.b64encode(protect_secret(json_bytes(value), True)).decode("ascii")


def unseal(value):
    return parse_json(protect_secret(base64.b64decode(value), False))


def identifier(value):
    return isinstance(value, str) and re.fullmatch(r"[a-zA-Z0-9_][a-zA-Z0-9_.:-]{0,240}", value)


class NeowowAdapter:
    def __init__(self, store):
        self.store=store
        self.folder=store.folder/"neowow-cli"
        self.folder.mkdir(parents=True,exist_ok=True)
        self.settings=self.folder/"settings.json"
        self.plans=self.folder/"jobs"
        self.plans.mkdir(exist_ok=True)
        self.lock=threading.RLock()
        self.config=parse_json(self.settings.read_bytes()) if self.settings.exists() else {}

    def _path(self):
        if self.config.get("path"):
            p=Path(self.config["path"])
            return p if p.is_file() else None
        roots=[self.store.public_root,Path(sys.executable).resolve().parent]
        for root in roots:
            if not root:continue
            for path in [root/"tools/neowow-cli/neowow.mjs",root/"resources/neowow-cli/neowow.mjs",root.parent/"yanzhi-ai/resources/neowow-cli/neowow.mjs"]:
                if path.is_file():return path.resolve()
        return None

    def public(self):
        with self.lock:
            path=self._path()
            return {"id":"neowow","name":"Neowow 画布 CLI","available":bool(path and shutil.which("node")),
                    **{k:self.config.get(k,"") for k in ("path","canvasId","imageModel","videoModel","imageQuality")},
                    "detectedPath":str(path or ""),"hasKey":bool(self.config.get("key")),
                    "modes":["文生图","参考图生图","文生视频","首尾帧视频"]}

    def update(self, body):
        with self.lock:
            conf={**self.config}
            if "path" in body:
                text=str(body["path"] or "").strip().strip('"')
                p=Path(text).expanduser().resolve() if text else None
                if p and (not p.is_file() or p.name.lower()!="neowow.mjs"):
                    raise Problem(400,"请选择官方发布包中的 neowow.mjs。")
                path=str(p or "")
                if path!=conf.get("path",""):
                    conf.pop("key",None)
                conf["path"]=path
            for k in ("canvasId","imageModel","videoModel","imageQuality"):
                if k in body:
                    v=str(body.get(k) or "").strip()
                    if len(v)>240 or k=="canvasId" and v and not identifier(v):raise Problem(400,"画布 ID 或模型参数无效。")
                    conf[k]=v
            if body.get("clearKey"):conf.pop("key",None)
            elif body.get("apiKey"):
                secret=body["apiKey"]
                if not isinstance(secret,str) or len(secret)>4000 or re.search(r"[\x00-\x1f]",secret):
                    raise Problem(400,"Neo API Key 格式无效。")
                conf["key"]=seal(secret.strip())
            atomic_write(self.settings,json_bytes(conf));self.config=conf
        return self.public()

    def _channel(self):
        with self.lock:
            path=self._path()
            if not path or not shutil.which("node"):raise Problem(400,"需要本机 Node.js 和官方 neowow.mjs。")
            if not self.config.get("key"):raise Problem(400,"请在 Neo 用户中心的 CLI 栏生成专用 Key，并在这里保存。")
            return {**self.config,"path":str(path)}

    def _run(self,c,args,help_only=False):
        node=shutil.which("node")
        if not node:raise Problem(400,"本机找不到 Node.js。")
        home=self.folder/"profile"
        home.mkdir(exist_ok=True)
        temp=home/"temp";temp.mkdir(exist_ok=True)
        env={k:v for k,v in os.environ.items() if k.upper() in ("PATH","SYSTEMROOT","WINDIR","COMSPEC","PATHEXT")}
        env.update(HOME=str(home),USERPROFILE=str(home),APPDATA=str(home),LOCALAPPDATA=str(home),TEMP=str(temp),TMP=str(temp),
                   NEOWOW_CONFIG_DIR=str(home),NEOWOW_NO_UPDATE_CHECK="1")
        if not help_only:env["NEOWOW_API_KEY"]=unseal(c["key"])
        try:
            completed=subprocess.run([node,c["path"],*args],cwd=home,env=env,stdin=subprocess.DEVNULL,capture_output=True,
                                     timeout=120,creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
        except (OSError,subprocess.TimeoutExpired):raise Problem(502,"Neo 官方 CLI 未能返回结果。") from None
        if completed.returncode:
            raise Problem(502,"Neo 官方 CLI 返回错误。请检查专用 Key、模型和画布的权限或参数。")
        text=completed.stdout.decode("utf-8-sig","replace").strip()
        if help_only:return text
        if len(text)>12*1024*1024:raise Problem(502,"CLI 响应过大。")
        for candidate in [text,*reversed(text.splitlines()[-12:])]:
            try:
                v=json.loads(candidate)
                if isinstance(v,dict):
                    if v.get("ok") is False or v.get("success") is False or v.get("error"):raise Problem(502,"Neo 平台未接受本次操作。")
                    return v
            except ValueError:continue
        raise Problem(502,"Neo CLI 没有返回有效 JSON。")

    def models(self,kind):
        if kind not in ("image","video"):raise Problem(400,"模型类型无效。")
        data=self._run(self._channel(),["models",kind])
        rows=data.get("models")
        if not isinstance(rows,list):raise Problem(502,"Neo CLI 没有返回模型目录。")
        out=[]
        for r in rows:
            if not isinstance(r,dict):continue
            ident=r.get("model_name" if kind=="image" else "value")
            if isinstance(ident,str) and ident:
                out.append({"id":ident,"name":str(r.get("model_display_name") or r.get("label") or ident)})
        return {"models":out}

    def _project(self,c):
        if c.get("canvasId"):return c["canvasId"]
        with self.lock:
            if self.config.get("key")!=c["key"]:
                raise Problem(409,"Neo 渠道已更改，请重新预览。")
            if self.config.get("canvasId"):return self.config["canvasId"]
            data=self._run(c,["project","create","盐值AI独立版 · 工作画布"])
            project=data.get("sessionId")
            if not identifier(project):raise Problem(502,"Neo 未返回新建画布的 sessionId。")
            self.config["canvasId"]=project;atomic_write(self.settings,json_bytes(self.config))
            return project

    def _save(self,plan):
        atomic_write(self.plans/(plan["id"]+".json"),json_bytes({"sealed":seal(plan)}))

    def _load(self,receipt):
        ident=receipt.get("planId") if isinstance(receipt,dict) else None
        if not isinstance(ident,str) or not re.fullmatch(r"[a-f0-9]{32}",ident):raise Problem(404,"未找到本机 Neo 任务。")
        p=self.plans/(ident+".json")
        if not p.is_file():raise Problem(404,"未找到本机 Neo 任务。")
        return unseal(parse_json(p.read_bytes())["sealed"])

    @staticmethod
    def _receipt(plan):
        return {"planId":plan["id"],"status":plan["status"],"needsConfirmation":plan["phase"]=="preview",
                "remoteId":plan.get("remoteId",""),"message":plan.get("message",""),**({"url":plan["url"]} if plan.get("url") else {})}

    def submit(self,body):
        kind=body.get("kind")
        if kind not in ("image","video"):raise Problem(400,"请选择图像或视频。")
        c=self._channel()
        model=str(body.get("model") or c.get(kind+"Model") or "").strip()
        prompt=str(body.get("prompt") or "").strip()
        if not prompt or len(prompt)>12000 or not model or len(model)>240:raise Problem(400,"请填写提示词并选择 Neo 模型。")
        ratio=str(body.get("ratio") or "16:9")
        if not re.fullmatch(r"\d{1,2}:\d{1,2}",ratio):raise Problem(400,"请输入有效画幅比例。")
        refs=body.get("referenceImages") or []
        if not isinstance(refs,list):raise Problem(400,"参考图列表格式无效。")
        first,last=body.get("firstFrame"),body.get("lastFrame")
        if kind=="video":
            if last and not first and (not refs or refs==[last]):raise Problem(400,"尾帧需要搭配首帧。")
            if first and refs[:1]==[first]:refs=refs[1:]
            if last and refs[-1:]==[last]:refs=refs[:-1]
            refs=([first] if first else [])+refs+([last] if last else [])
            if len(refs)>2:raise Problem(400,"Neo 首尾帧模式最多接收两张图。")
        if len(refs)>9:raise Problem(400,"一次最多选择 9 张本机参考图。")
        paths=[local_media(self.store,v,{".png",".webp",".jpg",".jpeg"}) for v in refs]
        if any(p.stat().st_size>32*1024*1024 for p in paths):raise Problem(413,"单张参考图过大。")
        options=[]
        if kind=="image":
            options+=["-n","1"]
            size=body.get("resolution")
            if size:options+=["--size",str(size)]
            quality=body.get("quality") or c.get("imageQuality")
            if quality:options+=["--quality",str(quality)]
        else:
            try:duration=float(body.get("duration",5))
            except (ValueError,TypeError):duration=0
            if not math.isfinite(duration) or duration<=0 or duration>120:raise Problem(400,"视频时长无效。")
            options+=["--duration",str(int(duration) if duration.is_integer() else duration)]
            if body.get("resolution"):options+=["--resolution",str(body["resolution"])]
        project=self._project(c)
        created=self._run(c,["node","create","-t",kind,"-p",project,"--name","盐值AI · "+prompt[:36],"--aspect",ratio])
        node=created.get("nodeKey")
        if not identifier(node):raise Problem(502,"Neo 未返回专用生成节点的 nodeKey。")
        args=["gen",kind,"-p",project,"--node",node,"--model",model,"--prompt",prompt,"--ar",ratio,"--refs-only",*options]
        for path in paths:
            uploaded=self._run(c,["upload",str(path),"image"])
            url=uploaded.get("url")
            if not isinstance(url,str) or not url.startswith("https://"):raise Problem(502,"Neo 未返回上传后的参考图链接。")
            args+=["--ref",url]
        preview=self._run(c,[*args,"--dry-run"])
        if not isinstance(preview.get("body"),dict):raise Problem(502,"Neo 未返回有效的生成预览，请检查 CLI 版本。")
        estimate=preview.get("estimate") or {}
        if not isinstance(estimate,dict) or estimate.get("error"):raise Problem(400,"Neo 的积分预估失败，请核对所选模型与参数。")
        points=estimate.get("points")
        price=("预计 %s Neo 积分"%points if type(points) in (float,int) and math.isfinite(points) and points>=0 else "该模式未返回积分报价，按 Neo 平台实际费用结算")
        plan={"id":uuid.uuid4().hex,"kind":kind,"phase":"preview","status":"PENDING","channel":c,"project":project,
              "node":node,"args":args,"message":f"{model} · {len(paths)} 张参考图 · {price}。确认后提交。"}
        with self.lock:self._save(plan)
        return self._receipt(plan)

    def confirm(self,receipt):
        with self.lock:
            plan=self._load(receipt)
            if plan["phase"]!="preview":return self._receipt(plan)
            plan.update(phase="sent",status="RUNNING",message="已送交 Neo CLI，正在等待任务号。")
            self._save(plan)
        try:
            result=self._run(plan["channel"],plan["args"])
            task=result.get("taskId")
            if not identifier(task):raise Problem(502,"Neo 未返回任务号。")
            plan.update(remoteId=task,phase="poll",message="Neo 已受理生成任务。")
        except Problem:
            plan.update(message="提交结果待核实。刷新会查询该专用节点的历史，不会再次提交生成。")
        with self.lock:self._save(plan)
        return self._receipt(plan)

    def _download(self,url,kind):
        raw=download_media(url,"video/mp4,video/webm" if kind=="video" else "image/png,image/jpeg,image/webp",MAX_MEDIA)
        if kind=="video":
            mime="video/mp4" if raw[4:8]==b"ftyp" else "video/webm" if raw.startswith(b"\x1aE\xdf\xa3") else ""
        else:
            mime="image/png" if raw.startswith(b"\x89PNG\r\n\x1a\n") else "image/jpeg" if raw[:3]==b"\xff\xd8\xff" else "image/webp" if raw[:4]==b"RIFF" and raw[8:12]==b"WEBP" else ""
        if not mime:raise Problem(502,"Neo 返回的文件类型不匹配。")
        return self.store.upload(io.BytesIO(raw),mime)["url"]

    def poll(self,receipt):
        with self.lock:plan=self._load(receipt)
        if plan["phase"] in ("preview","done"):return self._receipt(plan)
        c,project=plan["channel"],plan["project"]
        if plan["phase"]=="sent":
            items=self._run(c,["gen","history",plan["node"],"-p",project,"--full"])
            history=items.get("records",items.get("history",items.get("items",[])))
            ids={v["taskId"] for v in history if isinstance(v,dict) and identifier(v.get("taskId"))} if isinstance(history,list) else set()
            if len(ids)!=1:return self._receipt(plan)
            plan.update(remoteId=ids.pop(),phase="poll")
            with self.lock:self._save(plan)
        if plan["phase"]=="poll":
            result=self._run(c,["poll",plan["remoteId"],"--once","--apply","-p",project])
            item=next((x for x in result.get("tasks",[]) if isinstance(x,dict) and x.get("taskId")==plan["remoteId"]),{})
            state=str(item.get("status","")).upper()
            if state in ("FAILED","FAILURE","CANCELED","CANCELLED","ERROR"):
                plan.update(phase="done",status="FAILED",message="Neo 报告该任务已失败或取消。")
            elif state in ("SUCCESS","SUCCEEDED","DONE","COMPLETED"):
                urls=item.get("resultData")
                if not isinstance(urls,list) or not urls or not isinstance(urls[0],str) or not urls[0].startswith("https://"):
                    raise Problem(502,"Neo 报告生成完成，但未返回公开 HTTPS 素材链接。")
                plan.update(phase="download",download=urls[0],message="Neo 已生成，正在保存素材。")
            else:
                msg="Neo 任务正在排队。" if item.get("queuedByConcurrencyLimit") or state=="PENDING" else "正在查询 Neo 任务状态。"
                plan.update(status="RUNNING",message=msg)
            with self.lock:self._save(plan)
        if plan["phase"]=="download":
            url=self._download(plan["download"],plan["kind"])
            plan.update(phase="done",status="SUCCEEDED",message="Neo 生成的素材已保存到本机。",url=url)
            plan.pop("download",None)
        if plan["phase"]=="done":
            for k in ("channel","args"):plan.pop(k,None)
            with self.lock:self._save(plan)
        return self._receipt(plan)
