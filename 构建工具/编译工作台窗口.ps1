$ErrorActionPreference = 'Stop'
$src = Split-Path -Parent $PSScriptRoot
$bin = Join-Path $src 'engines/workbench-host'
$csc = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
$arguments = @('/nologo','/platform:x64','/optimize+','/target:winexe','/codepage:65001',
    ("/out:" + (Join-Path $bin 'WorkbenchHost.exe')), ("/win32icon:" + (Join-Path $src 'assets/app.ico')),
    '/reference:System.Windows.Forms.dll','/reference:System.Drawing.dll','/reference:System.Core.dll',
    ("/reference:" + (Join-Path $bin 'Microsoft.Web.WebView2.Core.dll')),
    ("/reference:" + (Join-Path $bin 'Microsoft.Web.WebView2.WinForms.dll')),
    (Join-Path $PSScriptRoot 'WorkbenchHost.cs'))
& $csc @arguments
if ($LASTEXITCODE -ne 0) { throw 'Windows 工作台窗口编译失败。' }
