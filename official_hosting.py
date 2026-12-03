"""Open and edit the official reference-hosting controls through Windows UI Automation."""
import ctypes
import json
import os
import subprocess
from pathlib import Path

from account_visible import official_window
from studio_store import Problem

# Only read these public settings. Other fields on the settings page can contain keys.
PS = r"""
[Console]::InputEncoding=[Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
$ErrorActionPreference='Stop'
$q=[Console]::In.ReadToEnd()|ConvertFrom-Json
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
$ui=[Windows.Automation.AutomationElement]
$scope=[Windows.Automation.TreeScope]::Descendants
$c=[Windows.Automation.PropertyCondition]
$ct=[Windows.Automation.ControlType]
$root=$ui::FromHandle([IntPtr][long]$q.hwnd)
$toggle=[Windows.Automation.TogglePattern]::Pattern
$invoke=[Windows.Automation.InvokePattern]::Pattern
function Named($text,$type){
 foreach($item in $root.FindAll($scope,$c::new($ui::NameProperty,$text))){if($item.Current.ControlType -eq $type){return $item}}
}
function Reveal($item){
 if(!$item){return}
 $p=$null
 if($item.TryGetCurrentPattern([Windows.Automation.ScrollItemPattern]::Pattern,[ref]$p)){$p.ScrollIntoView()}
}
function Read-Switch($text){
 $item=Named $text $ct::Button
 if(!$item){throw 'missing'}
 return $item.GetCurrentPattern($toggle).Current.ToggleState -eq [Windows.Automation.ToggleState]::On
}
function Set-Switch($text,$desired){
 if((Read-Switch $text) -eq $desired){return}
 $item=Named $text $ct::Button
 if(!$item.Current.IsEnabled){throw 'disabled'}
 Reveal $item
 $item.GetCurrentPattern($toggle).Toggle()
 Start-Sleep -Milliseconds 150
 if((Read-Switch $text) -ne $desired){throw 'not_set'}
}
function Snapshot {
 $enabled=Read-Switch '内置模型使用本机免费图床'
 $fallback=Read-Switch '内置服务器兜底'
 $preferred=''
 if($enabled){
  $combo=Named '内置模型优先图床' $ct::ComboBox
  if($combo){
   $wrap=[Windows.Automation.TreeWalker]::ControlViewWalker.GetParent($combo)
   foreach($label in $wrap.FindAll($scope,$c::new($ui::ControlTypeProperty,$ct::Text))){
    if($label.Current.Name -match '^(自动选择|Litterbox|Uguu|TempFile|qurl|AnonHost|tmp0|AI SENSE|Put\.icu|Datadrop|SAVEDLY|BasePic|Freeimage|img402|Beacon|Pixhost|ImgBB)'){
     $preferred=$label.Current.Name; break
    }
   }
  }
 }
 return @{enabled=$enabled;fallback=$fallback;preferred=$preferred}
}
try{
 if($root.Current.ProcessId -ne [int]$q.pid){throw 'window'}
 if(!(Named '内置模型使用本机免费图床' $ct::Button)){
  if($q.action -eq 'edit'){throw 'stale'}
  $nav=Named '图床' $ct::Button
  if(!$nav){throw 'missing'}
  Reveal $nav
  $nav.GetCurrentPattern($invoke).Invoke()
  Start-Sleep -Milliseconds 300
 }
 $original=Snapshot
 if($q.action -eq 'edit'){
  if($original.enabled -ne $q.expected.enabled -or $original.fallback -ne $q.expected.fallback){throw 'stale'}
  Set-Switch '内置模型使用本机免费图床' $q.enabled
  if($q.enabled){Set-Switch '内置服务器兜底' $q.fallback}
 }
 $result=Snapshot
 if($q.action -eq 'edit'){Reveal (Named '保存设置' $ct::Button)}
 elseif($q.action -eq 'priority'){Reveal (Named '内置模型优先图床' $ct::ComboBox)}
 $result|ConvertTo-Json -Compress
}catch{
 $msg=if($_.Exception.Message -eq 'stale'){'选项已在原厂改变，请重新读取。'}else{'请在原厂「设置 → 图床 → 内置模型上传」核对选项后重试。'}
 @{error=$msg}|ConvertTo-Json -Compress
}
"""


def hosting_options(service, body):
    action=body.get("action")
    if action not in {"inspect","edit","priority"}:
        raise Problem(400,"请选择读取或编辑原厂图床选项。")
    expected=body.get("expected") or {}
    if action=="edit" and (not isinstance(expected,dict) or
        any(type(item.get(k)) is not bool for item in (body,expected) for k in ("enabled","fallback"))):
        raise Problem(400,"请先读取原厂图床开关。")
    with service.lock:
        if action!="edit":
            report=service.action("account")
            if report.get("state") not in {"ready","unavailable","loading","open_settings"}:
                raise Problem(409,report.get("message","请在原厂客户端完成登录。"))
        exe=service._client()
        if not exe or not service._official(exe):
            raise Problem(409,"请先在本机选择原厂客户端。")
        window=official_window(exe)
        if not window or window[2]:
            raise Problem(409,"请在原厂客户端完成登录。")
        hwnd,pid,_=window
        payload={"hwnd":hwnd,"pid":pid,"action":action,"expected":expected,
                 "enabled":body.get("enabled"),"fallback":body.get("fallback")}
        cmd=Path(os.environ["SystemRoot"])/"System32/WindowsPowerShell/v1.0/powershell.exe"
        try:
            proc=subprocess.run([str(cmd),"-NoProfile","-NoLogo","-NonInteractive","-Command",PS],
                                input=json.dumps(payload).encode(),capture_output=True,timeout=10,
                                creationflags=subprocess.CREATE_NO_WINDOW)
            result=json.loads(proc.stdout.decode("utf-8-sig"))
        except (OSError,ValueError,subprocess.TimeoutExpired):
            raise Problem(503,"原厂没有返回图床状态。请在原厂图床页重试。") from None
        if result.get("error"):
            raise Problem(409,result["error"])
        if action in {"edit","priority"}:
            ctypes.windll.user32.SetForegroundWindow(hwnd)
        return {k:result[k] for k in ("enabled","fallback","preferred")}
