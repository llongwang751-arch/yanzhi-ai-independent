"""Transfer a draft only through a verified official client's visible cover controls."""
import ctypes
import json
import os
import secrets
import subprocess
import time
from pathlib import Path

from account_visible import official_window
from studio_store import Problem

STYLES = ('智能匹配', '热血仰视', '霓虹雨夜', '战场史诗', '水墨武侠', '悬疑暗调', '科幻机能', '末世废土', '唯美柔光', '古风意境', '甜宠暖阳', '豪门冷艳', '幻梦绮丽', '青春校园', '电竞赛场', '烟火市井', '田园种田', '官场权谋', '诡秘克苏鲁', '民俗志怪', '无限流', '御兽羁绊', '年代怀旧', '体育热血', '萌宝温馨')
RATIOS = ("3:4", "2:3", "4:5", "9:16", "1:1", "4:3", "3:2", "16:9", "21:9")
POSITIONS = ("顶部", "居中", "底部", "左侧竖排", "右侧竖排")
LABELS = {"title":"封面标题","story":"故事简介","genre":"题材","style":"画风选项","custom":"自定义画风","ratio":"画面比例","position":"书名位置"}

PS = r"""
[Console]::InputEncoding=[Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
$ErrorActionPreference='Stop';$q=[Console]::In.ReadToEnd()|ConvertFrom-Json
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
$ui=[Windows.Automation.AutomationElement];$scope=[Windows.Automation.TreeScope]::Descendants
$pc=[Windows.Automation.PropertyCondition];$ct=[Windows.Automation.ControlType]
$vp=[Windows.Automation.ValuePattern]::Pattern;$inv=[Windows.Automation.InvokePattern]::Pattern
$root=$ui::FromHandle([IntPtr][long]$q.hwnd)
function MatchOne($area,$type,$predicate){$found=@();foreach($c in $area.FindAll($scope,$pc::new($ui::ControlTypeProperty,$type))){if((&$predicate $c)){$found+=@($c)}};if($found.Count -eq 1){return $found[0]}}
function InvokeButton($b){if(!$b -or !$b.Current.IsEnabled){throw 'unavailable'};$b.GetCurrentPattern($inv).Invoke()}
function ByClass($key,$cl){return MatchOne $root $ct::Button {param($e) $e.Current.Name -ceq $key -and $e.Current.ClassName.Split(' ') -contains $cl}}
function CoverActive(){return ByClass '封面' 'rail-item'}
function ValueOf($el){return ([string]$el.GetCurrentPattern($vp).Current.Value).Replace("`r`n","`n").Replace("`r","`n")}
function Editor($prefix,$cls){return MatchOne $root $ct::Edit {param($e) $e.Current.Name.StartsWith($prefix) -and $cls -in $e.Current.ClassName.Split(' ') -and !$e.Current.IsPassword}}
function ActiveChoice($names,$class){return MatchOne $root $ct::Button {param($e) $class -in $e.Current.ClassName.Split(' ') -and 'active' -in $e.Current.ClassName.Split(' ') -and $names -contains $e.Current.Name}}
function ReadState(){
 $controls=@{title=Editor '封面标题' 'el-input__inner';story=Editor '故事想法 / 小说简介' 'el-textarea__inner';genre=Editor '自定义题材' 'el-input__inner';custom=Editor '自定义风格' 'el-input__inner'}
 $values=[ordered]@{}
 foreach($id in @('title','story','genre','custom')){if($controls[$id]){$values[$id]=ValueOf $controls[$id]}else{$values[$id]=$null}}
 $activeStyle=ActiveChoice $q.styles 'cover-studio-genre-option';$activePosition=ActiveChoice $q.positions 'cover-studio-genre-option'
 $activeRatio=MatchOne $root $ct::Button {param($b) $b.Current.ClassName -match '^cover-studio-ratio-option\b' -and 'active' -in $b.Current.ClassName.Split(' ')}
 $values.style=if($activeStyle){$activeStyle.Current.Name}else{$null};$values.position=if($activePosition){$activePosition.Current.Name}else{$null}
 $values.ratio=if($activeRatio){$activeRatio.Current.Name.Split(' ')[0]}else{$null}
 return @{values=$values;controls=$controls}
}
function Digest($value){$bytes=[Text.Encoding]::UTF8.GetBytes(($value|ConvertTo-Json -Compress));$hash=[Security.Cryptography.SHA256]::Create();try{return [Convert]::ToBase64String($hash.ComputeHash($bytes))}finally{$hash.Dispose()}}
function ButtonFor($key,$value){if($key -ceq 'ratio'){return MatchOne $root $ct::Button {param($b) $b.Current.ClassName -match '^cover-studio-ratio-option\b' -and $b.Current.Name.Split(' ')[0] -ceq $value}};return ByClass $value 'cover-studio-genre-option'}
function SetField($key,$value,$controls){
 if($controls.ContainsKey($key)){
  $el=$controls[$key];if(!$el -or !$el.Current.IsEnabled){throw 'unavailable'}
  $pat=$el.GetCurrentPattern($vp);if($pat.Current.IsReadOnly){throw 'unavailable'};$pat.SetValue([string]$value)
 }else{InvokeButton (ButtonFor $key $value)}
}
try{
 if($root.Current.ProcessId -ne [int]$q.pid){throw 'window_changed'}
 foreach($modal in $root.FindAll($scope,$pc::new($ui::ControlTypeProperty,$ct::Window))){if(!$modal.Current.IsOffscreen){throw 'dialog_open'}}
 $rail=CoverActive
 if(!$rail){throw 'cover_missing'}
 if('active' -notin $rail.Current.ClassName.Split(' ')){
  if($q.action -ne 'inspect'){throw 'stale'}
  InvokeButton $rail;Start-Sleep -Milliseconds 300
 }
 if('active' -notin (CoverActive).Current.ClassName.Split(' ')){throw 'cover_missing'}
 $start=ReadState;$old=$start.values;$digest=Digest $old
 if($q.action -eq 'apply' -and $q.expected -cne $digest){throw 'stale'}
 $desired=[ordered]@{title=$q.draft.title;story=$q.draft.story;genre=$q.draft.genre;position=$q.draft.position;ratio=$q.draft.ratio}
 $skip=@()
 if($q.draft.custom){$desired.custom=$q.draft.custom}
 elseif($old.custom){
  if($q.draft.style -eq '智能匹配'){$skip+=@('style')}
  else{$desired.custom=$q.draft.style}
 }else{$desired.style=$q.draft.style}
 $changes=@();$same=@();$occupied=@()
 foreach($key in $desired.Keys){
  if($null -eq $old[$key] -or (!$start.controls.ContainsKey($key) -and !(ButtonFor $key $desired[$key]))){$skip+=@($key);continue}
  if($old[$key] -ceq $desired[$key]){$same+=@($key);continue}
  $changes+=@($key);if($old[$key]){$occupied+=@($key)}
 }
 $done=@()
 if($q.action -ceq 'apply'){
  try{
   foreach($key in $changes){
    $before=ReadState;if($before.values[$key] -cne $old[$key]){throw 'stale'}
    $done+=@($key);SetField $key $desired[$key] $before.controls;Start-Sleep -Milliseconds 45
    $after=ReadState;if($after.values[$key] -cne $desired[$key]){throw 'did_not_update'}
   }
  }catch{
   $unrestored=@()
   for($i=$done.Count-1;$i -ge 0;$i--){$key=$done[$i];try{
    $cur=ReadState;if($cur.values[$key] -ceq $old[$key]){continue}
    if($cur.values[$key] -cne $desired[$key]){throw 'draft_changed'}
    SetField $key $old[$key] $cur.controls;Start-Sleep -Milliseconds 45
    if((ReadState).values[$key] -cne $old[$key]){throw 'rollback'}
   }catch{$unrestored+=@($key)}}
   @{state='failed';unrestored=@($unrestored)}|ConvertTo-Json -Compress;exit
  }
 }
 @{state='ready';digest=$digest;changes=@($changes);unchanged=@($same);occupied=@($occupied);skipped=@($skip);written=@($done)}|ConvertTo-Json -Compress
}catch{@{state=if($_.Exception.Message -eq 'stale'){'stale'}else{'unavailable'}}|ConvertTo-Json -Compress}
"""

def automation(hwnd,pid,action,draft,expected=""):
    data=dict(hwnd=hwnd,pid=pid,action=action,draft=draft,expected=expected,styles=STYLES,positions=POSITIONS)
    cmd=Path(os.environ["SystemRoot"])/"System32/WindowsPowerShell/v1.0/powershell.exe"
    try:
        result=subprocess.run([str(cmd),"-NoLogo","-NoProfile","-NonInteractive","-Command",PS],
                              input=json.dumps(data).encode(),capture_output=True,timeout=22,
                              creationflags=subprocess.CREATE_NO_WINDOW)
        return json.loads(result.stdout.decode("utf-8-sig"))
    except (ValueError,subprocess.TimeoutExpired,OSError):
        raise Problem(503,"原厂窗口没有及时响应。请在原厂封面页核对当前草稿，再重新预检。") from None

def normalized(raw):
    if not isinstance(raw,dict):
        raise Problem(400,"缺少封面草稿。")
    result={}
    for key,limit in (("title",80),("story",1200),("genre",80),("custom",200),("style",32),("ratio",8),("position",8)):
        value=raw.get(key,"")
        if not isinstance(value,str) or len(value)>limit or "\0" in value:
            raise Problem(400,"封面字段格式不正确。")
        result[key]=value.replace("\r\n","\n").replace("\r","\n")
    if result["style"] not in STYLES or result["position"] not in POSITIONS or result["ratio"] not in RATIOS:
        raise Problem(400,"请选择支持的风格、书名位置和比例。")
    return result

def transfer(service,body):
    action=body.get("action")
    if action not in ("inspect","apply"):
        raise Problem(400,"请选择预检或写入封面草稿。")
    draft=normalized(body.get("draft"))
    with service.lock:
        path=service._client()
        if os.name!="nt" or not path or not service._official(path):
            raise Problem(409,"请先在设置的「原厂账号」中选择已核对的原厂客户端。也可复制草稿后手动填写。")
        window=official_window(path)
        if not window and action=="inspect":
            subprocess.Popen([str(path)],cwd=str(path.parent),stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
            for _ in range(20):
                time.sleep(.2)
                window=official_window(path)
                if window:break
        if not window or window[2]:
            raise Problem(409,"请在原厂窗口完成登录，打开封面页后重新预检。")
        hwnd,pid,_=window
        if ctypes.windll.user32.IsIconic(hwnd):ctypes.windll.user32.ShowWindow(hwnd,9)
        ctypes.windll.user32.SetForegroundWindow(hwnd)
        pending=getattr(service,"_cover_pending",None)
        if action=="apply" and (not pending or pending["expires"]<time.monotonic() or pending["draft"]!=draft or pending["hwnd"]!=hwnd or pending["ticket"]!=body.get("ticket")):
            raise Problem(409,"封面预检已失效，请重新核对官方草稿。")
        result=automation(hwnd,pid,action,draft,pending["digest"] if action=="apply" else "")
        state=result.get("state")
        if state=="stale":raise Problem(409,"官方草稿已发生变化，请重新预检。")
        if state=="failed":
            names="、".join(LABELS[k] for k in result.get("unrestored",[]) if k in LABELS)
            raise Problem(409,"写入未完成，已尝试恢复原厂草稿。"+("请手动核对："+names+"。" if names else "已核对原有值。"))
        if state!="ready":raise Problem(409,"未找到可可靠操作的原厂封面编辑器。请先关闭官方窗口中的弹窗。")
        ticket=secrets.token_urlsafe(24) if action=="inspect" else ""
        service._cover_pending=dict(expires=time.monotonic()+180,ticket=ticket,hwnd=hwnd,draft=draft,digest=result["digest"]) if ticket else None
        return {"ticket":ticket,**{k:[LABELS[i] for i in result.get(k,[]) if i in LABELS] for k in ("changes","occupied","unchanged","skipped","written")}}

def route_cover(handler,method):
    if method!="POST":raise Problem(405,"请使用封面操作入口。")
    handler.json_response(transfer(handler.server.account,handler.body_json()))
