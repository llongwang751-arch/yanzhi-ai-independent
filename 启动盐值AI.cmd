@echo off
chcp 65001 >nul
setlocal
if exist "%~dp0盐值AI独立版.exe" (
  start "" "%~dp0盐值AI独立版.exe"
  exit /b
)
where pyw >nul 2>nul
if not errorlevel 1 (
  start "" pyw -3 "%~dp0server.py"
  exit /b
)
echo 请将盐值AI独立版.exe放在此目录，或安装 Python 和 Pillow 以运行源码。
pause
exit /b 1
