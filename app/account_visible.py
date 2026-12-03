"""Read the official Windows client's visible account card and points drawer."""
import ctypes
import json
import os
import subprocess
from pathlib import Path
from ctypes import wintypes as w

from studio_store import Problem

TITLES = ("盐值AI", "盐值AI · 安全模式", "盐值AI · 账号访问", "盐值AI · 账号访问 · 安全模式")


def official_window(executable):
    user = ctypes.WinDLL("user32", use_last_error=True)
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel.OpenProcess.argtypes = [w.DWORD, w.BOOL, w.DWORD]
    kernel.OpenProcess.restype = w.HANDLE
    kernel.CloseHandle.argtypes = [w.HANDLE]
    kernel.QueryFullProcessImageNameW.argtypes = [w.HANDLE,w.DWORD,w.LPWSTR,ctypes.POINTER(w.DWORD)]
    candidates = []
    @ctypes.WINFUNCTYPE(w.BOOL,w.HWND,w.LPARAM)
    def visit(hwnd,_):
        if not user.IsWindowVisible(hwnd):
            return True
        caption = ctypes.create_unicode_buffer(96)
        user.GetWindowTextW(hwnd,caption,len(caption))
        if caption.value not in TITLES:
            return True
        cls=ctypes.create_unicode_buffer(80)
        user.GetClassNameW(hwnd,cls,len(cls))
        if cls.value != "Chrome_WidgetWin_1":
            return True
        pid=w.DWORD()
        user.GetWindowThreadProcessId(hwnd,ctypes.byref(pid))
        process=kernel.OpenProcess(0x1000,False,pid)
        if not process:
            return True
        try:
            path=ctypes.create_unicode_buffer(32768)
            length=w.DWORD(len(path))
            if kernel.QueryFullProcessImageNameW(process,0,path,ctypes.byref(length)) and Path(path.value).resolve()==executable:
                candidates.append((hwnd,pid.value,"账号访问" in caption.value))
        finally:
            kernel.CloseHandle(process)
        return True
    user.EnumWindows(visit,0)
    # An activation dialog controls access when both windows are present.
    login=[v for v in candidates if v[2]]
    matches=login or candidates
    if len(matches)>1:
        raise Problem(409,"多个原厂窗口同时打开。请只保留需要核对的账号窗口。")
    return matches[0] if matches else None


PS = r"""
[Console]::InputEncoding=[Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
$ErrorActionPreference='Stop'
$q=[Console]::In.ReadToEnd()|ConvertFrom-Json
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
$ui=[Windows.Automation.AutomationElement]
$scope=[Windows.Automation.TreeScope]::Descendants
$pc=[Windows.Automation.PropertyCondition]
$type=[Windows.Automation.ControlType]
$walker=[Windows.Automation.TreeWalker]::ControlViewWalker
function Exact($area,$name,$control=$null){
 if(!$area){return $null}
 foreach($el in $area.FindAll($scope,$pc::new($ui::NameProperty,$name))){
  if(!$el.Current.IsOffscreen -and (!$control -or $el.Current.ControlType -eq $control)){return $el}
 }
 return $null
}
function InvokeExact($area,$name){
 $button=Exact $area $name $type::Button
 if(!$button -or !$button.Current.IsEnabled){return $false}
 $pattern=$null
 if(!$button.TryGetCurrentPattern([Windows.Automation.InvokePattern]::Pattern,[ref]$pattern)){return $false}
 $pattern.Invoke();return $true
}
function Amount($name) {
 if($name -match '^-?(?:\d{1,3}(?:,\d{3})+|\d{1,12})(?:\.\d{1,2})?$'){return $name.Replace(',','')}
 return $null
}
function TextNodes($area){
 if($area){$area.FindAll($scope,$pc::new($ui::ControlTypeProperty,$type::Text))|Where-Object {!$_.Current.IsOffscreen}}
}
function Snapshot($root){
 $out=@{state='open_settings';authenticated=$null;balance=$null;updatedLabel='';ledgerState='closed';transactions=@();ledgerCount=$null}
 $account=Exact $root '软件账号与激活' $type::Group
 $card=Exact $root '服务器内置模型积分余额' $type::Group
 $drawer=Exact $root '积分明细' $type::Window
 if($account -and (Exact $account '退出登录' $type::Button)){$out.authenticated=$true}
 if($card){
  $out.state='unavailable'
  $numbers=@()
  foreach($node in @(TextNodes $card)){
   $name=$node.Current.Name
   $n=Amount $name
   if($null -ne $n){$numbers+=@($n)}
   if($name -match '^更新于\s*\d{1,2}:\d{2}(?::\d{2})?$'){$out.updatedLabel=$name}
   if($name -in @('正在读取余额…','正在读取余额…（正在刷新…）')){$out.state='loading'}
  }
  if($numbers.Count -eq 1 -and !(Exact $card '余额暂时无法获取，不影响其他设置')){
   $out.balance=$numbers[0];$out.state='ready';$out.authenticated=$true
  }
 }
 if($drawer){
  $summary=Exact $drawer '积分概览' $type::Group
  if($summary){
   $nodes=@(TextNodes $summary);$count=$nodes.Count
   for($i=0;$i -lt $count-1;$i++){
    $name=$nodes[$i].Current.Name;$next=$nodes[$i+1].Current.Name
    if($name -ceq '当前余额' -and $null -ne (Amount $next)){$out.balance=Amount $next;$out.state='ready';$out.authenticated=$true}
    if($name -ceq '筛选结果' -and $next -match '^([\d,]+)\s*条$'){$out.ledgerCount=[long]$Matches[1].Replace(',','')}
   }
  }
  if(Exact $drawer '暂无积分流水'){$out.ledgerState='empty';return $out}
  if(Exact $drawer '正在读取积分明细'){$out.ledgerState='loading';return $out}
  if((Exact $drawer '积分明细暂不可用') -or (Exact $drawer '暂时无法读取积分明细') -or (Exact $drawer '重试' $type::Button)){$out.ledgerState='unavailable';return $out}
  $rowControls=$drawer.FindAll($scope,$pc::new($ui::ClassNameProperty,'builtin-points-row'))
  foreach($el in $rowControls){
   if($el.Current.IsOffscreen -or $out.transactions.Count -ge 30){continue}
   $entry=@{amount='';balanceAfter='';type='';date=''}
   foreach($node in @(TextNodes $el)){
    $name=$node.Current.Name
    if($name -match '^[+\-−](?:[\d,]+)(?:\.\d{1,2})?$'){$entry.amount=$name.Replace(',','').Replace('−','-')}
    elseif($name -match '^余额\s*(-?[\d,]+(?:\.\d{1,2})?)$'){$entry.balanceAfter=$Matches[1].Replace(',','')}
    elseif($name -match '^\d{4}[-/.年]\d{1,2}[-/.月]\d{1,2}日?[,， ]+\d{1,2}:\d{2}(?::\d{2})?$'){$entry.date=$name}
    elseif($name -in @('充值','清零','撤销','积分变动','赠送','退款','消费','扣费','扣减','退回','返还','补发','调整','收入','支出','增加','扣除','加分','扣分','补偿')){$entry.type=$name}
   }
   if($entry.amount -or $entry.balanceAfter){$out.transactions+=@($entry)}
  }
  if($out.transactions.Count){$out.ledgerState='ready'}
  else{$out.ledgerState='visible'}
 }
 return $out
}
try {
 $root=$ui::FromHandle([IntPtr][long]$q.hwnd)
 if($root.Current.ProcessId -ne [int]$q.pid){throw '窗口已经变化'}
 $drawer=Exact $root '积分明细' $type::Window
 $card=Exact $root '服务器内置模型积分余额' $type::Group
 if($q.action -in @('account','ledger','sync_ledger','refresh')){
  if(!$card -and !$drawer){
   if(InvokeExact $root '设置'){Start-Sleep -Milliseconds 370}
   foreach($item in $root.FindAll($scope,$pc::new($ui::NameProperty,'服务器内置模型积分余额'))){
    if($item.Current.ControlType -ne $type::Group){continue}
    if($item.Current.IsOffscreen){
     $scroll=$null
     if($item.TryGetCurrentPattern([Windows.Automation.ScrollItemPattern]::Pattern,[ref]$scroll)){$scroll.ScrollIntoView();Start-Sleep -Milliseconds 120}
    }
    break
   }
   $card=Exact $root '服务器内置模型积分余额' $type::Group
  }
  if($q.action -in @('ledger','sync_ledger') -and !$drawer -and $card){[void](InvokeExact $card '查看明细');Start-Sleep -Milliseconds 400}
  if($q.action -ceq 'account' -and $drawer){[void](InvokeExact $drawer '关闭此对话框');Start-Sleep -Milliseconds 220}
 }
 if($q.action -ceq 'refresh' -or ($q.action -ceq 'sync_ledger' -and $drawer)){
  if($drawer){[void](InvokeExact $drawer '刷新')}
  elseif($card){[void](InvokeExact $card '刷新余额')}
  Start-Sleep -Milliseconds 450
 }
 $result=Snapshot $root
 if($q.action -ne 'verify'){
  for($i=0;$i -lt 16 -and ($result.state -eq 'loading' -or $result.ledgerState -eq 'loading');$i++){Start-Sleep -Milliseconds 200;$result=Snapshot $root}
 }
 ConvertTo-Json $result -Depth 5 -Compress
}catch{ConvertTo-Json @{bridgeError=$true} -Compress}
"""


def probe(hwnd,pid,action):
    script=Path(os.environ["SystemRoot"])/"System32/WindowsPowerShell/v1.0/powershell.exe"
    try:
        r=subprocess.run([str(script),"-NoProfile","-NoLogo","-NonInteractive","-Command",PS],
                         input=json.dumps({"hwnd":hwnd,"pid":pid,"action":action}).encode(),
                         capture_output=True,timeout=12,creationflags=subprocess.CREATE_NO_WINDOW)
        result=json.loads(r.stdout.decode("utf-8-sig"))
        if result.get("bridgeError") or result.get("state") not in {"ready","unavailable","open_settings","loading"}:
            raise ValueError()
        return result
    except (OSError,subprocess.TimeoutExpired,ValueError,UnicodeError):
        raise Problem(503,"当前无法读取原厂窗口。请在原厂客户端打开设置，再重试。") from None
