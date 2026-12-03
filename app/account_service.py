"""Read-only points integration through the official Yanzhi AI Windows client."""
import ctypes
import datetime
import hashlib
import os
import subprocess
import sys
import threading
import time
from pathlib import Path

from account_visible import official_window, probe
from studio_store import Problem, atomic_write, json_bytes, parse_json


FILES={
    "盐值AI.exe":"018f5e9f3385c557d0acb8a39f77de0dcf13b1396dc52c217c3b9b2a9864a1bb",
    "resources/app.asar":"1a3468ed8ec18bedc6cd434c9e39f9300d9d253c214d69c959049c8300e55469",
}
NOTES={
    "unverified":"可读取原厂客户端当前显示的账号状态与积分。",
    "not_installed":"请选择原厂盐值AI 1.1.58 的安装程序位置，或先在本机安装原厂客户端。",
    "unsupported":"这个文件与已核对的原厂 1.1.58 发行文件不匹配。可直接在原厂客户端查看积分。",
    "closed":"原厂客户端尚未打开。请点「打开官方账号」后，在原厂窗口登录。",
    "login":"请在原厂「账号访问」窗口完成登录及原有审核或激活。",
    "open_settings":"原厂客户端已打开。打开官方账号页后可读取当前余额。",
    "ready":"数值来自原厂客户端当前的积分卡。",
    "unavailable":"原厂积分卡暂未返回余额，可在官方页面查看提示或刷新。",
    "loading":"原厂客户端正在读取积分。",
    "opening":"原厂客户端正在启动。完成登录后可重新核对。",
}


def now():
    return datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")


class AccountService:
    def __init__(self,folder):
        self.path=Path(folder)/"official-account-client.json"
        self.lock=threading.RLock()
        self.configured=""
        if self.path.is_file():
            try:
                item=parse_json(self.path.read_bytes()).get("clientPath","")
                if isinstance(item,str):
                    self.configured=item
            except (OSError,Problem,AttributeError):
                pass
        self._verified={}
        self.last={}

    def _client(self):
        if self.configured:
            candidate=Path(self.configured)
            return candidate.resolve() if candidate.is_file() else None
        home=(Path(sys.executable) if getattr(sys,"frozen",False) else Path(__file__)).resolve().parent
        roots=[home.parent/"yanzhi-ai"]
        for name,suffix in (("LOCALAPPDATA","Programs/yanzhi-ai"),("PROGRAMFILES","yanzhi-ai"),("PROGRAMFILES","盐值AI")):
            if os.getenv(name):
                roots.append(Path(os.environ[name])/suffix)
        return next(((d/"盐值AI.exe").resolve() for d in roots if (d/"盐值AI.exe").is_file()),None)

    def _official(self,path):
        if not path or path.name.casefold()!="盐值ai.exe":
            return False
        try:
            files=[path.parent/n for n in FILES]
            stamp=tuple((p.stat().st_size,p.stat().st_mtime_ns) for p in files)
            old=self._verified.get(path)
            if old and old[0]==stamp:
                return old[1]
            matches=True
            for p,digest in zip(files,FILES.values()):
                with p.open("rb") as stream:
                    if hashlib.file_digest(stream,"sha256").hexdigest()!=digest:
                        matches=False
                        break
            self._verified[path]=(stamp,matches)
            return matches
        except OSError:
            return False

    def _report(self,state,client=None,**values):
        report=dict(state=state, message=NOTES[state], clientPath=str(client or self.configured),
                    configured=bool(self.configured),supportedVersion="1.1.58",source="原厂客户端可见界面",
                    authenticated=None,balance=None,updatedLabel="",checkedAt="",ledgerState="closed",
                    ledgerCount=None,transactions=[])
        report.update(values)
        return report

    def public(self):
        with self.lock:
            path=self._client()
            if not path:
                return self._report("not_installed")
            if not self._official(path):
                return self._report("unsupported",path)
            return dict(self.last) if self.last.get("clientPath")==str(path) else self._report("unverified",path)

    def update(self,data):
        raw=data.get("clientPath","")
        if not isinstance(raw,str) or len(raw)>1024 or "\0" in raw:
            raise Problem(400,"请输入本机原厂客户端的可执行文件位置。")
        raw=raw.strip().strip('"')
        if raw:
            entry=Path(raw)
            if raw.startswith(("\\\\","//")) or not entry.is_absolute() or not entry.is_file() or not self._official(entry.resolve()):
                raise Problem(400,"请选择本地原厂 1.1.58 的「盐值AI.exe」，并保留同目录的官方程序资源。")
            raw=str(entry.resolve())
        with self.lock:
            atomic_write(self.path,json_bytes({"clientPath":raw}))
            self.configured=raw
            self.last={}
            return self.public()

    def action(self,act):
        if act not in {"verify","refresh","account","ledger","sync_ledger"}:
            raise Problem(400,"请选择官方账号或积分明细。")
        with self.lock:
            path=self._client()
            if not path or not self._official(path):
                return self.public()
            if os.name!="nt":
                return self._report("not_installed")
            window=official_window(path)
            opens=act in ("account","ledger")
            if not window and opens:
                subprocess.Popen([str(path)],cwd=str(path.parent),stdin=subprocess.DEVNULL,
                                 stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
                for _ in range(25):
                    time.sleep(.2)
                    window=official_window(path)
                    if window:
                        break
            if not window:
                self.last=self._report("opening" if opens else "closed",path,checkedAt=now())
                return dict(self.last)
            hwnd,pid,login=window
            if opens:
                user=ctypes.windll.user32
                if user.IsIconic(hwnd):
                    user.ShowWindow(hwnd,9)
                user.SetForegroundWindow(hwnd)
            if login:
                self.last=self._report("login",path,authenticated=False,checkedAt=now())
            else:
                result=probe(hwnd,pid,act)
                state=result.pop("state")
                self.last=self._report(state,path,checkedAt=now(),**result)
            return dict(self.last)


def route_account(handler,path,method):
    service=handler.server.account
    route=path.removeprefix("/api/account").strip("/")
    if method=="GET" and route in ("","config"):
        return handler.json_response(service.public())
    if method=="PUT" and route=="config":
        return handler.json_response(service.update(handler.body_json()))
    if method=="POST":
        data=handler.body_json()
        if route=="hosting":
            from official_hosting import hosting_options
            return handler.json_response(hosting_options(service,data))
        if route=="open":
            section=data.get("section","account")
            if section in ("account","ledger"):
                return handler.json_response(service.action(section))
            raise Problem(400,"请选择官方账号或积分明细。")
        if route=="sync-ledger":
            return handler.json_response(service.action("sync_ledger"))
        if route in ("verify","refresh"):
            return handler.json_response(service.action(route))
    raise Problem(404,"未找到这个官方账号操作。")
