"""Cooperate with a previous portable host until its last workbench window closes."""
import ctypes
import os
import socket
import time
from ctypes import wintypes
from contextlib import ExitStack

BUILD = "2026.12.03.8"


def listener_state(port):
    """Return the IPv4 listener PID and whether a client connection still exists."""
    if os.name != "nt":
        return None, True
    size = wintypes.DWORD()
    table = ctypes.windll.iphlpapi.GetExtendedTcpTable
    table(None, ctypes.byref(size), False, socket.AF_INET, 5, 0)
    if not 4 <= size.value <= 16 * 1024 * 1024:
        return None, True
    raw = ctypes.create_string_buffer(size.value)
    if table(raw, ctypes.byref(size), False, socket.AF_INET, 5, 0) != 0:
        return None, True
    entries = wintypes.DWORD.from_buffer(raw).value
    row = wintypes.DWORD * 6
    if 4 + entries * ctypes.sizeof(row) > size.value:
        return None, True
    owner, busy = None, False
    for i in range(entries):
        state, local, local_port, _, _, pid = row.from_buffer(raw, 4 + i * ctypes.sizeof(row))
        if local != 0x0100007F or socket.ntohs(local_port & 65535) != port:
            continue
        if state == 2:
            owner = pid
        elif state in (3, 4, 5):
            busy = True
    return owner, busy


def release_idle_pet(pid):
    """Ask only this desktop pet thread to finish its native message loop."""
    user = ctypes.windll.user32
    enum_type = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
    user.GetWindowThreadProcessId.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.DWORD)]
    user.GetClassNameW.argtypes = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]

    @enum_type
    def check(hwnd, _):
        process = wintypes.DWORD()
        thread = user.GetWindowThreadProcessId(hwnd, ctypes.byref(process))
        if process.value == pid:
            name = ctypes.create_unicode_buffer(128)
            user.GetClassNameW(hwnd, name, len(name))
            if name.value == "YanzhiIndependentDesktopPetV1":
                # Unlike disabling the pet, WM_QUIT leaves the user's preference intact.
                user.PostThreadMessageW(thread, 0x12, 0, 0)
        return True

    user.EnumWindows(check, 0)


def workbench_windows():
    if os.name != "nt":
        return set()
    from native_pet_win32 import studio_windows, window_title
    result = set()
    for hwnd in studio_windows():
        title = ctypes.create_unicode_buffer(400)
        window_title(hwnd, title, len(title))
        if "盐值AI独立版" in title.value:
            result.add(hwnd)
    return result


def handoff(folder, instance, old_port, writer, discover, serve):
    with ExitStack() as lifetime:
        with writer(folder, ".upgrade.lock") as coordinator:
            if not coordinator:
                return
            old_pid, _ = listener_state(old_port)
            # A separately opened demonstration copy can stay on screen. The
            # old host's actual SSE connections guard any later editor windows.
            protected_windows = workbench_windows()
            quiet_since = None
            pet_released = False
            while True:
                lock = ExitStack()
                if lock.enter_context(writer(folder)):
                    lifetime.enter_context(lock)
                    break
                lock.close()
                owner, busy = listener_state(old_port)
                if busy or not old_pid or owner != old_pid or protected_windows.intersection(workbench_windows()):
                    quiet_since = None
                elif quiet_since is None:
                    quiet_since = time.monotonic()
                elif not pet_released and time.monotonic() - quiet_since >= 35:
                    # Confirm the exact previous library's host. The host itself
                    # waits for all handlers before releasing its writer lock.
                    port, build = discover(folder, instance)
                    if port == old_port and build != BUILD:
                        release_idle_pet(old_pid)
                        pet_released = True
                time.sleep(1)
        return serve()
