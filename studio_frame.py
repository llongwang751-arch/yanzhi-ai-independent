"""Give a newly created workbench its initial bounds without touching existing windows."""
import ctypes
import time
from ctypes import wintypes as w


class MonitorInfo(ctypes.Structure):
    _fields_ = [("cbSize",w.DWORD),("monitor",w.RECT),("work",w.RECT),("flags",w.DWORD)]


def size_new_window(token, dimensions=(1280, 860)):
    user = ctypes.WinDLL("user32", use_last_error=True)
    user.SetThreadDpiAwarenessContext.argtypes = [w.HANDLE]
    user.SetThreadDpiAwarenessContext.restype = w.HANDLE
    old_context = user.SetThreadDpiAwarenessContext(ctypes.c_void_p(-4))
    user.MonitorFromWindow.argtypes = [w.HWND,w.DWORD]
    user.MonitorFromWindow.restype = w.HANDLE
    user.GetMonitorInfoW.argtypes = [w.HANDLE,ctypes.POINTER(MonitorInfo)]
    user.FindWindowW.argtypes = [w.LPCWSTR,w.LPCWSTR]
    user.FindWindowW.restype = w.HWND
    try:
        for _ in range(70):
            hwnd = user.FindWindowW("Chrome_WidgetWin_1","盐值AI独立版 · 正在打开 " + token)
            if hwnd and user.IsWindowVisible(hwnd):
                break
            time.sleep(.075)
        else:
            return False
        if user.IsZoomed(hwnd) or user.IsIconic(hwnd):
            return False
        monitor = MonitorInfo(cbSize=ctypes.sizeof(MonitorInfo))
        if not user.GetMonitorInfoW(user.MonitorFromWindow(hwnd,2),ctypes.byref(monitor)):
            return False
        dpi = user.GetDpiForWindow(hwnd) or 96
        work = monitor.work
        width = min(round(dimensions[0]*dpi/96),work.right-work.left)
        height = min(round(dimensions[1]*dpi/96),work.bottom-work.top)
        x = work.left + (work.right-work.left-width)//2
        y = work.top + (work.bottom-work.top-height)//2
        return bool(user.SetWindowPos(hwnd,0,x,y,width,height,0x4|0x10))
    finally:
        if old_context:
            user.SetThreadDpiAwarenessContext(old_context)


def owns_native_window(identity):
    """Validate both handles before recalling a window, including after HWND reuse."""
    if not identity:
        return False
    process, hwnd = identity
    if process.poll() is not None:
        return False
    user = ctypes.WinDLL('user32', use_last_error=True)
    owner = w.DWORD()
    user.GetWindowThreadProcessId.argtypes = [w.HWND, ctypes.POINTER(w.DWORD)]
    return bool(user.GetWindowThreadProcessId(hwnd, ctypes.byref(owner)) and owner.value == process.pid)


def open_native_window(url, dimensions, public_root):
    """Start an isolated WebView2 host and wait for its first real navigation."""
    import os
    import subprocess
    import uuid
    from pathlib import Path

    exe = Path(public_root) / 'engines' / 'workbench-host' / 'WorkbenchHost.exe'
    if not exe.is_file() or os.name != 'nt':
        return None
    token = uuid.uuid4().hex
    kernel = ctypes.WinDLL('kernel32', use_last_error=True)
    kernel.CreateEventW.argtypes = [w.LPVOID, w.BOOL, w.BOOL, w.LPCWSTR]
    kernel.CreateEventW.restype = w.HANDLE
    kernel.CloseHandle.argtypes = [w.HANDLE]
    kernel.WaitForMultipleObjects.argtypes = [w.DWORD,ctypes.POINTER(w.HANDLE),w.BOOL,w.DWORD]
    kernel.WaitForMultipleObjects.restype = w.DWORD
    event = kernel.CreateEventW(None, True, False, 'Local\\SaltStudioHost-' + token)
    if not event:
        return None
    process = None
    try:
        process = subprocess.Popen([str(exe),url,str(dimensions[0]),str(dimensions[1]),token],
                                   stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        signals = (w.HANDLE * 2)(event, int(process._handle))
        if kernel.WaitForMultipleObjects(2, signals, False, 25000) != 0:
            if process.poll() is None:
                process.terminate()
                process.wait(timeout=4)
            return None
        user = ctypes.WinDLL('user32', use_last_error=True)
        user.GetWindowThreadProcessId.argtypes = [w.HWND, ctypes.POINTER(w.DWORD)]
        owner = w.DWORD()
        found = []
        callback_type = ctypes.WINFUNCTYPE(w.BOOL, w.HWND, w.LPARAM)
        @callback_type
        def find(hwnd, unused):
            if user.IsWindowVisible(hwnd):
                user.GetWindowThreadProcessId(hwnd, ctypes.byref(owner))
                if owner.value == process.pid:
                    found.append(hwnd)
                    return False
            return True
        user.EnumWindows(find, 0)
        if found:
            return process, found[0]
        if process.poll() is None:
            process.terminate()
        return None
    except (OSError, subprocess.SubprocessError):
        return None
    finally:
        kernel.CloseHandle(event)
