@echo off
chcp 65001 >nul
setlocal
if exist "%~dp0盐值AI独立版.exe" (
  start "" "%~dp0盐值AI独立版.exe"
  exit /b
)
where pyw >nul 2>nul
if not errorlevel 1 (
  py -3 -c "import PIL" >nul 2>nul
  if not errorlevel 1 (
    start "" pyw -3 "%~dp0server.py"
    exit /b
  )
)
echo.
echo ========================================================================
echo   未在当前目录找到「盐值AI独立版.exe」，且未检测到就绪的源码运行环境。
echo.
echo   如果你是从 GitHub 右上角「Code -^> Download ZIP」下载的，
echo   那是给开发者用的源码包，不包含免安装主程序 EXE。
echo.
echo   正确下载方式：请前往 Releases 下载 yanzhi-ai-independent-windows-x64.zip
echo   https://github.com/llongwang751-arch/yanzhi-ai-independent/releases/latest
echo ========================================================================
echo.
choice /c YN /n /m "是否现在用浏览器打开最新版 Windows 便携包下载页？[Y=打开 / N=退出] "
if "%errorlevel%"=="1" (
  start "" "https://github.com/llongwang751-arch/yanzhi-ai-independent/releases/latest"
)
exit /b 1
