$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes,System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class SekoUi {
  delegate bool EnumProc(IntPtr h, IntPtr p);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb,IntPtr p);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h,int how);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a,uint b,bool attach);
  [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h,uint mode);
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(System.Drawing.Point p);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x,int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f,uint x,uint y,uint d,UIntPtr e);
  [DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr ctx);
  [StructLayout(LayoutKind.Sequential)] struct Keyboard {public ushort vk,scan; public uint flags,time; public UIntPtr extra;}
  [StructLayout(LayoutKind.Sequential)] struct Mouse {public int x,y;public uint data,flags,time;public UIntPtr extra;}
  [StructLayout(LayoutKind.Explicit)] struct InputUnion {[FieldOffset(0)] public Keyboard key;[FieldOffset(0)] public Mouse mouse;}
  [StructLayout(LayoutKind.Sequential)] struct Input {public uint type;public InputUnion union;}
  [DllImport("user32.dll",SetLastError=true)] static extern uint SendInput(uint n,Input[] input,int size);
  public static void Text(string value){
    var inputs=new List<Input>();
    foreach(char c in value){
      foreach(uint flag in new uint[]{4,6}){
        var input=new Input();input.type=1;input.union.key.scan=c;input.union.key.flags=flag;inputs.Add(input);
      }
    }
    if(SendInput((uint)inputs.Count,inputs.ToArray(),Marshal.SizeOf(typeof(Input)))!=inputs.Count)throw new Exception("输入被系统中断");
  }
  public static IntPtr[] Windows(){var result=new List<IntPtr>();EnumWindows((h,p)=>{if(IsWindowVisible(h))result.Add(h);return true;},IntPtr.Zero);return result.ToArray();}
  public static uint Pid(IntPtr h){uint pid;GetWindowThreadProcessId(h,out pid);return pid;}
  public static void Front(IntPtr h){if(IsIconic(h))ShowWindow(h,9);uint pid;var a=GetCurrentThreadId();var b=GetWindowThreadProcessId(GetForegroundWindow(),out pid);
    AttachThreadInput(a,b,true);try{BringWindowToTop(h);SetForegroundWindow(h);}finally{AttachThreadInput(a,b,false);}}
}
'@
try { [void][SekoUi]::SetThreadDpiAwarenessContext([IntPtr](-4)) } catch {}
$ui=[Windows.Automation.AutomationElement]
$scope=[Windows.Automation.TreeScope]::Descendants
$condition=[Windows.Automation.PropertyCondition]
$control=[Windows.Automation.ControlType]
$vp=[Windows.Automation.ValuePattern]
function FindDoc($root){return $root.FindFirst($scope,$condition::new($ui::ControlTypeProperty,$control::Document))}
function Address($root) {
 foreach($el in $root.FindAll($scope,$condition::new($ui::ControlTypeProperty,$control::Edit))){
  if($el.Current.ClassName -cne 'OmniboxViewViews'){continue}
  $parent=[Windows.Automation.TreeWalker]::ControlViewWalker.GetParent($el)
  if(!$parent -or $parent.Current.ClassName -cne 'LocationBarView'){continue}
  try{$v=$el.GetCurrentPattern($vp::Pattern).Current.Value;if($v -notmatch '^[a-zA-Z]+://'){$v='https://'+$v};$u=[uri]$v
   if($u.Scheme -ceq 'https' -and $u.Host -ceq 'seko.sensetime.com' -and $u.IsDefaultPort -and !$u.UserInfo){return $u.AbsoluteUri}
  }catch{}}
 return ''
}
function FindNamed($name) {
 $doc=FindDoc $root
 if(!$doc){return}
 @($doc.FindAll($scope,$condition::new($ui::NameProperty,$name)) | Where-Object {!$_.Current.IsOffscreen -and !$_.Current.BoundingRectangle.IsEmpty})
}
function Front {
 [SekoUi]::Front($hw);Start-Sleep -Milliseconds 90
 if([SekoUi]::GetForegroundWindow() -ne $hw){throw '请在桌面点一下对应的 Chrome 窗口后重试。'}
}
function CheckPage {
 if((Address $root) -cne $initial){throw 'Chrome 的当前作品已改变，请重新检查作品。'}
}
function AfterNodeSelection($before) {
 $after=Address $root
 if($before -ceq $after){return $after}
 $a=[uri]$before;$b=[uri]$after
 $idA=[regex]::Match($a.Query,'(?:^\?|&)canvasId=([a-zA-Z0-9_-]+)(?:&|$)').Groups[1].Value
 $idB=[regex]::Match($b.Query,'(?:^\?|&)canvasId=([a-zA-Z0-9_-]+)(?:&|$)').Groups[1].Value
 if(!$idA -or $idA -cne $idB -or $a.AbsolutePath -cne $b.AbsolutePath){throw 'Chrome 已切换到另一件作品，请重新选择画布。'}
 return $after
}
function MovePoint($x,$y) {
 if([SekoUi]::GetForegroundWindow() -ne $hw -or [SekoUi]::GetAncestor([SekoUi]::WindowFromPoint([Drawing.Point]::new($x,$y)),2) -ne $hw){throw 'Chrome 控件被遮挡，请将官网窗口移到前面。'}
 [void][SekoUi]::SetCursorPos($x,$y)
}
function ClickPoint($x,$y,[bool]$twice=$false){
 CheckPage;MovePoint $x $y
 for($i=0;$i -lt (1+[int]$twice);$i++){[SekoUi]::mouse_event(2,0,0,0,[UIntPtr]::Zero);[SekoUi]::mouse_event(4,0,0,0,[UIntPtr]::Zero);if($twice){Start-Sleep -Milliseconds 55}}
}
function Click($el,[bool]$twice=$false){
 $b=$el.Current.BoundingRectangle
 ClickPoint ([int]($b.X+$b.Width/2)) ([int]($b.Y+$b.Height/2)) $twice
}
function UniqueName($name) {
 $els=@(FindNamed $name)
 if($els.Count -eq 1){return $els[0]}
 return $null
}
function FindField {
 foreach($hint in @('输入文字，描绘你想创作的画面内容','结合图片，描述你想生成的角色动作和画面动态')){
   $els=@(FindNamed $hint | Where-Object {$_.Current.ControlType -eq $control::Edit})
   if($els.Count -eq 1){return $els[0]}
 }
 return $null
}
function EditorText($value,$field){
 $text=([string]$value.Current.Value -replace '[\uFEFF\u200B]','').Trim()
 if($text -ceq $field.Current.Name){return ''}
 return $text
}
function Act {
 $candidates=@()
 $chrome=@(Get-Process -Name chrome -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Id)
 foreach($handle in [SekoUi]::Windows()){
  $procId=[SekoUi]::Pid($handle)
  if($procId -notin $chrome){continue}
  $win=$ui::FromHandle($handle)
  if($win.Current.ClassName -ne 'Chrome_WidgetWin_1' -or $win.Current.Name -notmatch '(?i)seko|商汤') {continue}
  if($q.hwnd -and [long]$q.hwnd -ne $handle.ToInt64()){continue}
  $process=Get-CimInstance Win32_Process -Filter "ProcessId=$procId" -Property CommandLine
  if($process.CommandLine -match '(?:^|\s)--remote-debugging-pipe(?:\s|$)'){continue}
  $address=Address $win
  if($address){$candidates+=@([pscustomobject]@{w=$win;h=$handle;url=$address})}
 }
 if($candidates.Count -gt 1){$fg=[SekoUi]::GetForegroundWindow();$active=@($candidates|Where-Object {$_.h -eq $fg});if($active.Count -eq 1){$candidates=$active}}
 if(!$candidates.Count){return @{found=$false}}
 if($candidates.Count -ne 1){throw '有多个 Chrome 窗口打开了 Seko。请在其他窗口切到不同标签页再重试。'}
 $hw=$candidates[0].h;$root=$candidates[0].w;$initial=$candidates[0].url
 if($q.expected -and $q.expected -cne $initial){throw '当前标签页已更换，请重新检查作品。'}
 $r=@{found=$true;hwnd=$hw.ToInt64();url=$initial}
 switch($q.act){
 'inspect' {return $r}
 'status' {foreach($state in @('生成中，请稍候','排队中','正在生成','生成失败','审核中','已完成','生成完成','生成成功','已取消')){if(UniqueName $state){$r.state=$state;break}};if(!$r.state -and (UniqueName '合成视频')){$r.state='视频已生成'};return $r}
 'front' {Front;return $r}
 'canvas' {
  if(([uri]$initial).AbsolutePath -ne '/'){throw '请先打开 Seko 首页。'}
  Front;$entry=UniqueName '新建空白画布'
  if(!$entry){$mode=UniqueName '无限画布';if($mode){Click $mode;Start-Sleep -Milliseconds 420};$entry=UniqueName '新建空白画布'}
  if(!$entry){throw '请在官网首页选择「无限画布」然后打开「新建空白画布」。'}
  Click $entry;return $r
 }
 'node' {
  if(([uri]$initial).AbsolutePath.TrimEnd('/') -ne '/infinite-canvas'){throw '请先在 Google Chrome 打开需要填写的无限画布。'}
  Front
  if($q.fresh -and !(FindField)){
   foreach($label in @('跳过','完成')){$el=UniqueName $label;if($el -and ((UniqueName '创建节点') -or (UniqueName '新手引导') -or $previous)){$previous=$true;Click $el;Start-Sleep -Milliseconds 260}}
   $tip=UniqueName '双击画布创建节点，或拖拽上传素材'
   if(!$tip){$tip=UniqueName '开启全新创作之旅'}
   if($tip -and !(UniqueName '视频生成')){Click $tip $true;Start-Sleep -Milliseconds 350;$initial=AfterNodeSelection $initial}
  }
  $tab=UniqueName '视频生成'
  if($tab){Click $tab;Start-Sleep -Milliseconds 220;$initial=AfterNodeSelection $initial}
  $field=FindField
  if(!$field){throw '请在无限画布双击空白处，选择「视频生成」，再点「填写选中视频节点」。'}
  $value=$field.GetCurrentPattern($vp::Pattern)
  $prior=EditorText $value $field
  if($prior -and $prior -ne $q.prompt.Trim()){throw '此节点已有其他提示词。请选择一个空白视频节点再填写。'}
  if(!$prior){
   CheckPage
   $field.SetFocus();Start-Sleep -Milliseconds 70
   if([SekoUi]::GetForegroundWindow() -ne $hw -or ![Windows.Automation.Automation]::Compare($field,$ui::FocusedElement)){throw '输入框焦点发生变化，请重新选择官网视频节点。'}
   [SekoUi]::Text($q.prompt)
   $verified=$false
   for($i=0;$i -lt 12;$i++){
    Start-Sleep -Milliseconds 150
    $check=FindField
    if($check -and (EditorText ($check.GetCurrentPattern($vp::Pattern)) $check) -ceq $q.prompt.Trim()){$verified=$true;break}
   }
   if(!$verified){throw '官网未完整接收分镜文字，请检查当前节点。'}
  }
  $r.url=Address $root;return $r
 }
 'download' {
  Front
  foreach($label in @('下载视频','下载成片','下载原视频','下载 MP4','下载原片','下载')){
   $buttons=@(FindNamed $label | Where-Object {$_.Current.ControlType -in @($control::Button,$control::Hyperlink)})
   if($buttons.Count -eq 1){Click $buttons[0];return $r}
  }
  $anchor=UniqueName '合成视频'
  if(!$anchor){throw '先在此作品画布中选择已生成的视频，让视频工具栏显示下载按钮。'}
  $b=$anchor.Current.BoundingRectangle
  $buttons=(FindDoc $root).FindAll($scope,$condition::new($ui::ControlTypeProperty,$control::Button))
  foreach($el in $buttons){
   $t=$el.Current.BoundingRectangle
   if($el.Current.Name -or $el.Current.IsOffscreen -or $t.Left -lt $b.Right-4 -or $t.Left -gt $b.Right+3*$b.Width -or [math]::Abs(($t.Top+$t.Height/2)-($b.Top+$b.Height/2)) -gt $b.Height/2){continue}
   MovePoint ([int]($t.X+$t.Width/2)) ([int]($t.Y+$t.Height/2));Start-Sleep -Milliseconds 800
   if((UniqueName '下载') -or (UniqueName '下载视频')){Click $el;return $r}
  }
  throw '请在官网视频工具栏点「下载」，再在工作台选择下载的成片。'
 }
 default {throw '未知官网操作。'}
 }
}
try{$answer=Act;ConvertTo-Json $answer -Compress} catch {ConvertTo-Json @{error=$_.Exception.Message} -Compress}
