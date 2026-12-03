param([string]$OutputDirectory, [string]$PythonVersion = '-3.13', [string]$PythonExecutable)
$ErrorActionPreference = 'Stop'
$pythonCommand = if ($PythonExecutable) { $PythonExecutable } else { 'py' }
$pythonArgs = @()
if (!$PythonExecutable) { $pythonArgs += $PythonVersion }
$sourceDir = Split-Path -Parent $PSScriptRoot
if (-not $OutputDirectory) { $OutputDirectory = $sourceDir }
[IO.Directory]::CreateDirectory($OutputDirectory) | Out-Null
$buildDir = Join-Path ([IO.Path]::GetTempPath()) 'yanzhi-independent-build'
$releaseName = '盐值AI独立版'
# Install prerequisite build tools for the chosen Python interpreter with:
# py -3.13 -m pip install Pillow pyinstaller quickjs-ng==0.18.0.2 playwright
$pythonNotice = & $pythonCommand @pythonArgs -X utf8 -c "import pathlib,sys; print(pathlib.Path(sys.base_prefix)/'LICENSE.txt')"
$pillowNotice = & $pythonCommand @pythonArgs -X utf8 -c "import importlib.metadata as m; d=m.distribution('Pillow'); print(next(str(d.locate_file(p)) for p in d.files if (str(p).lower().endswith('/license') or str(p).lower().endswith('/license.txt'))))"
$quickNotice = & $pythonCommand @pythonArgs -X utf8 -c "import importlib.metadata as m; d=m.distribution('quickjs-ng'); print(next(str(d.locate_file(p)) for p in d.files if str(p).lower().endswith('/license')))"
$browserDriver = & $pythonCommand @pythonArgs -X utf8 -c "import pathlib,playwright; print(pathlib.Path(playwright.__file__).parent/'driver')"
$browserNotice = & $pythonCommand @pythonArgs -X utf8 -c "import importlib.metadata as m; d=m.distribution('playwright'); print(next(str(d.locate_file(p)) for p in d.files if str(p).lower().endswith('.dist-info/licenses/license')))"
$greenNotices = & $pythonCommand @pythonArgs -X utf8 -c "import importlib.metadata as m; d=m.distribution('greenlet'); print(next(str(d.locate_file(p).parent) for p in d.files if '.dist-info/licenses/' in str(p).lower() and str(p).lower().endswith('license')))"
if (-not (Test-Path -LiteralPath (Join-Path $browserDriver 'node.exe') -PathType Leaf)) { throw '请先为构建解释器安装 Playwright 的 Windows 驱动。' }
$freezeNotice = & $pythonCommand @pythonArgs -X utf8 -c "import importlib.metadata as m; d=m.distribution('PyInstaller'); print(next(str(d.locate_file(p)) for p in d.files if str(p).lower().endswith('copying.txt')))"
if ($LASTEXITCODE -ne 0) { throw '请先为所选 Python 安装 Pillow 与 PyInstaller。' }
& (Join-Path $PSScriptRoot '编译工作台窗口.ps1')
$packageArgs = @(
 '--noconfirm','--clean','--noupx','--log-level','WARN','--onefile','--windowed',
 '--name',$releaseName,'--icon',(Join-Path $sourceDir 'assets\app.ico'),
 '--specpath',(Join-Path $buildDir 'spec'),'--workpath',(Join-Path $buildDir 'work'),'--distpath',$OutputDirectory,
 '--add-data',"$sourceDir/*.js;.",'--add-data',"$sourceDir/*.css;.",'--add-data',"$sourceDir/index.html;.",
 '--add-data',"$sourceDir/seko_chrome_ui.ps1;.",
 '--add-data',"$sourceDir/assets;assets",
 '--add-data',"$sourceDir/engines;engines",
 '--add-data',"$pythonNotice;notices/python",'--add-data',"$pillowNotice;notices/pillow",
 '--add-data',"$freezeNotice;notices/pyinstaller",
 '--hidden-import','playwright.sync_api','--hidden-import','greenlet._greenlet',
 '--add-data',"$browserDriver;playwright/driver",'--add-data',"$browserNotice;notices/playwright",'--add-data',"$greenNotices;notices/greenlet",
 '--add-data',"$quickNotice;notices/quickjs-ng",'--hidden-import','quickjs','--hidden-import','_quickjs','--hidden-import','PIL.WebPImagePlugin','--hidden-import','native_pet_win32',
 '--exclude-module','imageio_ffmpeg','--exclude-module','numpy','--exclude-module','matplotlib',
 '--exclude-module','scipy','--exclude-module','pandas','--exclude-module','tkinter','--exclude-module','setuptools',
 (Join-Path $sourceDir 'server.py')
)
& $pythonCommand @pythonArgs -m PyInstaller @packageArgs
if ($LASTEXITCODE -ne 0) { throw '独立版构建失败。' }
Get-Item -LiteralPath (Join-Path $OutputDirectory ($releaseName + '.exe')) | Select-Object FullName,Length
