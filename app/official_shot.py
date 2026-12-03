"""Single-shot handoff through a factory project package or visible, explicitly verified controls."""
import base64
import ctypes
import hashlib
import io
import json
import os
import re
import secrets
import subprocess
import time
import zipfile
from datetime import datetime, timezone
from pathlib import Path

from account_visible import official_window
from studio_store import Problem


def string(value, limit=200, required=False):
    if not isinstance(value, str) or len(value) > limit or "\0" in value or (required and not value.strip()):
        raise Problem(400, "分镜信息有误，请重新打开本镜交接页。")
    return value.replace("\r\n", "\n").replace("\r", "\n").strip()


def number(value):
    if isinstance(value, bool) or not str(value).isdigit() or not 1 <= int(value) <= 99999:
        raise Problem(400, "请填写正确的集号和镜号。")
    return int(value)


def prepare(draft):
    if not isinstance(draft, dict):
        raise Problem(400, "缺少分镜资料。")
    source = [string(draft.get(k), 200, True) for k in ("projectId", "episodeId", "shotId")]
    tag = hashlib.sha256(json.dumps(source, ensure_ascii=False).encode()).hexdigest()[:12]
    project, ep = [string(draft.get(k), 240, True) for k in ("project", "episode")]
    n, s = number(draft.get("episodeNo")), number(draft.get("shotNo"))
    try:
        duration = float(draft.get("duration"))
        if not 0.5 <= duration <= 120:
            raise ValueError
    except (TypeError, ValueError):
        raise Problem(400, "本镜时长需为 0.5 到 120 秒。") from None
    title = string(draft.get("title", ""), 240) or f"镜头 {s}"
    # Text embedded in a shot must never be mistaken for another top-level marker.
    def literal(value):
        value = re.sub(r"(?m)^([ \t]*)(分镜|镜头)(?=\s*\d+)", r"\1（\2）", value)
        return re.sub(r"【(分镜|镜头)\s*(\d+)】", r"（\1\2）", value)
    fields = [("标题", title), ("来源", f"{project} · 第 {n} 集《{ep}》 · 第 {s} 镜"), ("时长", f"{duration:g} 秒")]
    for label, key in (("画面与动作","description"),("台词","dialogue"),("景别","angle"),("运镜","movement"),("绘图提示词","prompt"),("镜头元素","elements")):
        value = string(draft.get(key, ""), 32000)
        if value:
            fields.append((label, value))
    body = "\n".join(f"【{label}】{literal(value)}" for label, value in fields)
    name_prefix = re.sub(r'[\\/:*?"<>|\x00-\x1f]', "_", project)[:19].strip(". ") or "单镜"
    name = f"{name_prefix}－第{n}集第{s}镜－{tag}"
    return {"name": name, "episode": ep, "episodeNo": n, "shotNo": s, "body": body,
            "text": f"分镜{s}：\n{body}", "duration": duration, "title": title,
            "scene": f"第{s}镜画面", "scenePrompt": "\n".join(literal(v) for k,v in fields if k in ("画面与动作","景别","运镜","绘图提示词","镜头元素")) or title}


def package(data):
    name, ep, n, shot = data["name"], data["episode"], data["episodeNo"], data["shotNo"]
    stamp = datetime.now(timezone.utc).isoformat()
    scene, prompt = data["scene"], data["scenePrompt"]
    script = {"episodes":[{"id":n,"title":ep,"chapterId":None,"content": data["body"],"keyScenes":[]}],
              "nextEpisodeId":n+1, "storyboards":[{"episodeId":n,"episodeTitle":ep,"mode":"normal",
              "content":data["text"],"shotMeta":{str(shot):{"duration":data["duration"]}},
              "manualTags":{str(shot):[{"cat":"scene","name":scene}]}}]}
    proj = {"id":name,"name":name,"createdAt":stamp,"updatedAt":stamp,"description":"独立版单镜制作交接",
            "elements":{"scene":[{"name":scene,"userCreated":True,"source":{"name":scene,"description":prompt},"prompt":prompt,"edited":True}]}, "script":script}
    folder = "projects/project-0001"
    manifest = {"format":"yanzhi-ai-project-package","version":1,"createdAt":stamp,
                "projects":[{"id":name,"name":name,"folder":folder}]}
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as archive:
        for path, obj in (("manifest.json", manifest), (folder+"/project.json", proj)):
            archive.writestr("盐值AI-Projects/"+path, json.dumps(obj, ensure_ascii=False).encode("utf-8"))
    return buf.getvalue()


def target_keys(value):
    if not isinstance(value, dict):
        raise Problem(400, "缺少原厂项目定位。")
    return {"project":string(value.get("project"),120,True), "episode": string(value.get("episode"),240,True),
            "episodeNo":number(value.get("episodeNo")), "shotNo":number(value.get("shotNo"))}


def native(service, action, target, body, ticket):
    with service.lock:
        path = service._client()
        if os.name != "nt" or not path or not service._official(path):
            raise Problem(409,"请先在设置的原厂账号页选择原厂客户端，或使用项目包手动导入。")
        win = official_window(path)
        if not win and action == "inspect":
            subprocess.Popen([str(path)],cwd=str(path.parent),stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
            for _ in range(24):
                time.sleep(.25)
                win = official_window(path)
                if win: break
        if not win or win[2]:
            raise Problem(409,"请在原厂窗口完成正常登录，再重新核对分镜。")
        hwnd,pid,_ = win
        who = (hwnd,pid,target,body)
        pending = getattr(service,"_shot_ticket",None)
        if action == "fill":
            if not pending or pending[:2] != (ticket,who) or time.monotonic() >= pending[2]:
                raise Problem(409,"原厂分镜核对已过期，请重新核对。")
            service._shot_ticket = None
        if ctypes.windll.user32.IsIconic(hwnd): ctypes.windll.user32.ShowWindow(hwnd,9)
        ctypes.windll.user32.SetForegroundWindow(hwnd)
        cmd = Path(os.environ["SystemRoot"])/"System32/WindowsPowerShell/v1.0/powershell.exe"
        try:
            result = subprocess.run([str(cmd),"-STA","-NoProfile","-NonInteractive","-Command",AUTOMATION],
                input=json.dumps(dict(hwnd=hwnd,pid=pid,action=action,target=target,body=body)).encode(),
                capture_output=True,timeout=28,creationflags=subprocess.CREATE_NO_WINDOW)
            res=json.loads(result.stdout.decode("utf-8-sig"))
        except (ValueError,OSError,subprocess.TimeoutExpired):
            raise Problem(503,"原厂窗口响应超时。请核对原厂画面，再尝试定位。") from None
        if res.get("state") not in ("ready","same","occupied","written"):
            raise Problem(409,res.get("message") or "请在原厂项目控制台显示准确项目，或手动打开相应项目、剧集和镜头，再核对。")
        if res["state"] == "ready" and action == "inspect":
            key=secrets.token_urlsafe(24)
            service._shot_ticket = (key,who,time.monotonic()+180)
            res["ticket"]=key
        return res


def route_shot(handler, method):
    if method != "POST": raise Problem(405,"请使用单镜交接入口。")
    req=handler.body_json()
    data=prepare(req.get("draft"))
    action=req.get("action")
    if action == "preview":
        return handler.json_response({k:data[k] for k in ("name","text","body","scene")})
    if action == "package":
        return handler.json_response({"filename":data["name"]+".yanzhi-project.zip","file":base64.b64encode(package(data)).decode()})
    if action not in ("inspect","fill"): raise Problem(400,"不支持的单镜交接动作。")
    return handler.json_response(native(handler.server.account,action,target_keys(req.get("target")),data["body"],req.get("ticket")))

AUTOMATION = r"""
[Console]::InputEncoding=[Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
$ErrorActionPreference='Stop'
$q=[Console]::In.ReadToEnd()|ConvertFrom-Json
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes,System.Windows.Forms
Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public static class ShotForeground { [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow(); }'
$ui=[Windows.Automation.AutomationElement];$sc=[Windows.Automation.TreeScope]::Descendants
$pc=[Windows.Automation.PropertyCondition];$ct=[Windows.Automation.ControlType]
$invoke=[Windows.Automation.InvokePattern]::Pattern
$root=$ui::FromHandle([IntPtr][long]$q.hwnd);$t=$q.target
function HasClass($e,$name){return $null -ne $e -and $name -cin $e.Current.ClassName.Split(' ')}
function One($type,$name,$cl){
 $cond=$pc::new($ui::ControlTypeProperty,$type)
 if($name){$cond=[Windows.Automation.AndCondition]::new($cond,$pc::new($ui::NameProperty,$name))}
 $els=@($root.FindAll($sc,$cond)|Where-Object{!$cl -or (HasClass $_ $cl)})
 if($els.Count -eq 1){return $els[0]}
}
function Stage(){
 $items=@($root.FindAll($sc,$pc::new($ui::ControlTypeProperty,$ct::Button))|Where-Object{(HasClass $_ 'stage-tab') -and $_.Current.Name -match '^2\s*分镜(?:\s|$)'})
 if($items.Count -eq 1){return $items[0]}
}
function IsProject(){
 $level=[Windows.Automation.AutomationProperty]::LookupById(30173)
 $els=@($root.FindAll($sc,$pc::new($ui::NameProperty,$t.project))|Where-Object{$level -and $_.GetCurrentPropertyValue($level).ToString() -eq 'Level1'})
 return $els.Count -eq 1 -and (One $ct::Button '项目' 'topbar-back')
}
function Episode(){return One $ct::Button ([string]$t.episodeNo+' · '+$t.episode) 'sb-ep-pill'}
function Shot(){return One $ct::Group ('分镜 '+$t.shotNo+' 正文') 'shot-body'}
function Press($el){if(!$el -or !$el.Current.IsEnabled){throw '未找到可操作的准确目标。'};$el.GetCurrentPattern($invoke).Invoke();Start-Sleep -Milliseconds 220}
function CheckExact(){
 if(!(IsProject) -or !(HasClass (Stage) 'active') -or !(HasClass (Episode) 'active') -or !(Shot)){throw '当前项目、集或镜头已变化。请重新核对。'}
}
function TextValue($el){
 $v=$el.GetCurrentPattern([Windows.Automation.TextPattern]::Pattern).DocumentRange.GetText(-1).Replace("`r`n","`n").Replace("`r","`n").Trim()
 # Chromium exposes the accessible label as the text of an empty contenteditable.
 if($v -ceq $el.Current.Name -and $el.FindAll($sc,[Windows.Automation.Condition]::TrueCondition).Count -eq 0){return ''}
 return $v
}
function SameFocus($el){
 $focused=$ui::FocusedElement
 return $focused -and [Windows.Automation.Automation]::Compare($focused,$el) -and [ShotForeground]::GetForegroundWindow().ToInt64() -eq [long]$q.hwnd
}
try {
 if($root.Current.ProcessId -ne [int]$q.pid){throw '原厂窗口已切换。'}
 foreach($w in $root.FindAll($sc,$pc::new($ui::ControlTypeProperty,$ct::Window))){if(!$w.Current.IsOffscreen){throw '请先关闭原厂窗口中的对话框。'}}
 if($q.action -ceq 'inspect'){
  if(!(IsProject)){
   $card=One $ct::Button ('打开项目：'+$t.project) 'poster-card'
   if(!$card -and !(One $ct::Button '项目' 'topbar-back')){
    $rail=One $ct::Button '项目' 'rail-item'
    if($rail -and !(HasClass $rail 'active')){Press $rail;$card=One $ct::Button ('打开项目：'+$t.project) 'poster-card'}
   }
   if(!(IsProject)){
    if(!$card){throw '请在原厂项目控制台「活跃」列表显示同名项目。新项目请先导入单镜包；若原厂自动加了后缀，请填入完整名称。'}
    Press $card
    for($i=0;$i -lt 12 -and !(IsProject);$i++){Start-Sleep -Milliseconds 200}
   }
  }
  if(!(IsProject)){throw '无法确认原厂项目全名，请手动打开后重试。'}
  $stage=Stage;if(!(HasClass $stage 'active')){Press $stage}
  $episode=Episode;if(!$episode){throw '原厂没有显示这个集号与集名。请核对两项后重试。'}
  if(!(HasClass $episode 'active')){Press $episode}
  if(!(Shot)){throw '请在原厂使用「按镜号跳转」显示目标镜，并展开该镜正文。已锁定的镜头可使用单镜包另行制作。'}
 }
 CheckExact
 $el=Shot
 if((HasClass $el 'is-readonly') -or !$el.Current.IsEnabled -or !$el.Current.IsKeyboardFocusable){throw '该镜已锁定或正文未展开。请使用单镜包另行制作。'}
 $el.SetFocus();Start-Sleep -Milliseconds 120
 $value=TextValue $el
 if($value -ceq $q.body){$state='same'}
 elseif($value.Length){$state='occupied'}
 elseif($q.action -ceq 'inspect'){$state='ready'}
 else{
  CheckExact
  if(!(SameFocus $el) -or (TextValue $el)){throw '编辑焦点或内容已变化。没有粘贴，请重新核对。'}
  [Windows.Forms.Clipboard]::SetText([string]$q.body)
  if(!(SameFocus $el) -or (TextValue $el)){throw '原厂窗口焦点已变化，请重新核对。'}
  [Windows.Forms.SendKeys]::SendWait('^v');Start-Sleep -Milliseconds 180
  if((TextValue $el) -cne $q.body){throw '请在原厂核对粘贴后的正文。未确认成功，请勿重复粘贴。'}
  (Episode).SetFocus();Start-Sleep -Milliseconds 300
  CheckExact
  (Shot).SetFocus();Start-Sleep -Milliseconds 100
  if((TextValue (Shot)) -cne $q.body){throw '未能确认原厂已保存，请在原厂核对本镜。'}
  $state='written'
 }
 @{state=$state}|ConvertTo-Json -Compress
}catch{@{state='unavailable';message=$_.Exception.Message}|ConvertTo-Json -Compress}
"""
