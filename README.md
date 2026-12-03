# 盐值 AI 独立版

在 Windows 上把小说或剧本做成漫剧。你可以从零建项目，拆分镜头、管理人物和场景、绑定参考图、导入视频、截取下一镜的参考帧，最后导出视频或剪映草稿。

**[下载 Windows x64 便携版](https://github.com/llongwang751-arch/yanzhi-ai-independent/releases/latest)**

## 开始制作

1. 下载 Release 中的 `yanzhi-ai-independent-windows-x64.zip`，解压到可写目录，双击 **盐值AI独立版.exe**。
2. 在项目控制台输入片名。把原文加入章节，转为分集剧本，再生成分镜。初次练习也可以按 **Ctrl + K** 搜索「制作指南」。
3. 在元素库创建人物和场景，回到分镜为每镜绑定元素、选择图片或导入视频。
4. 打开「导出与工具」预览成片，或导出剪映草稿。用首页的「整库备份」保存项目与素材。

片库默认保存在程序旁的「片库数据」。本地项目管理可直接使用，云端生成使用各服务商自己的账号和额度。原厂账号余额与单镜交接功能需要用户自行安装并登录原厂客户端。更多操作见 [使用说明](使用说明.md)。

## 版本与验证范围

当前发行版为 **2026.12.03.8**。本机已验证建项目、拆镜、绑定素材、本地配音、参考帧保存、备份恢复及剪映草稿导出。界面仍有像素差异。RunningHub、LibTV CLI、UpDream 和 ComfyUI 的内建单镜入口尚未接通生成服务。桌面实测中，同一条 13 秒时间线两次导出的 MP4 时长分别为 12.93 秒和 12.59 秒。

## 从源码运行

使用 64 位 Windows、Python 3.13 和 Microsoft Edge WebView2 Runtime。在仓库根目录打开 PowerShell，执行：

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe .\构建工具\准备FFmpeg.py
.\.venv\Scripts\python.exe .\server.py
```

准备脚本从 Python 软件包索引下载固定版本的 Windows FFmpeg，并校验文件。要构建独立 EXE，使用同一虚拟环境执行：

```powershell
.\.venv\Scripts\python.exe -m pip install pyinstaller==6.22.3
.\构建工具\构建独立版.ps1 -PythonExecutable (Resolve-Path .\.venv\Scripts\python.exe).Path
```

构建使用仓库中已编译的前端资源。第三方组件说明见 [第三方说明](第三方说明/) 和 [FFmpeg 来源](engines/来源.md)。
