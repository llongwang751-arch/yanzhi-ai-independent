"""A per-pixel-alpha Win32 tool window. Windows GDI+ reads the original PNG."""

import ctypes as C
import queue
import threading
import time
from ctypes import wintypes as W

from studio_store import Problem
from pet_sprites import SpriteSheet

user = C.WinDLL("user32", use_last_error=True)
gdi = C.WinDLL("gdi32", use_last_error=True)
plus = C.WinDLL("gdiplus", use_last_error=True)
kernel = C.WinDLL("kernel32", use_last_error=True)
P = C.c_void_p
I, U, D, B = C.c_int, C.c_uint, C.c_uint32, C.c_ubyte
UINTPTR = C.c_size_t
LRESULT = C.c_ssize_t
WNDPROC = C.WINFUNCTYPE(LRESULT, W.HWND, U, UINTPTR, LRESULT)
ENUMPROC = C.WINFUNCTYPE(W.BOOL, W.HWND, LRESULT)
CLASS = "YanzhiIndependentDesktopPetV1"
TITLE = "盐值AI · 桌宠"


class WindowClass(C.Structure):
    _fields_ = [("style", U), ("proc", WNDPROC), ("classExtra", I), ("windowExtra", I),
                ("instance", P), ("icon", P), ("cursor", P), ("brush", P),
                ("menu", W.LPCWSTR), ("name", W.LPCWSTR)]


class MonitorInfo(C.Structure):
    _fields_ = [("size", D), ("monitor", W.RECT), ("work", W.RECT), ("flags", D)]


class BitmapInfo(C.Structure):
    _fields_ = [("size", D), ("width", I), ("height", I), ("planes", W.WORD),
                ("bits", W.WORD), ("compression", D), ("imageSize", D),
                ("xppm", I), ("yppm", I), ("colors", D), ("important", D), ("color", D)]


class Blend(C.Structure):
    _fields_ = [("op", B), ("flags", B), ("opacity", B), ("alpha", B)]


class Startup(C.Structure):
    _fields_ = [("version", U), ("callback", P), ("background", W.BOOL), ("codecs", W.BOOL)]


def api(module, name, result, *args):
    func = getattr(module, name)
    func.restype, func.argtypes = result, args
    return func


register = api(user, "RegisterClassW", W.ATOM, C.POINTER(WindowClass))
unregister = api(user, "UnregisterClassW", W.BOOL, W.LPCWSTR, P)
module_handle = api(kernel, "GetModuleHandleW", P, W.LPCWSTR)
load_cursor = api(user, "LoadCursorW", P, P, P)
create_window = api(user, "CreateWindowExW", P, D, W.LPCWSTR, W.LPCWSTR, D, I, I, I, I, P, P, P, P)
default_proc = api(user, "DefWindowProcW", LRESULT, P, U, UINTPTR, LRESULT)
destroy = api(user, "DestroyWindow", W.BOOL, P)
post = api(user, "PostMessageW", W.BOOL, P, U, UINTPTR, LRESULT)
get_message = api(user, "GetMessageW", I, C.POINTER(W.MSG), P, U, U)
translate = api(user, "TranslateMessage", W.BOOL, C.POINTER(W.MSG))
dispatch = api(user, "DispatchMessageW", LRESULT, C.POINTER(W.MSG))
quit_message = api(user, "PostQuitMessage", None, I)
show = api(user, "ShowWindow", W.BOOL, P, I)
set_pos = api(user, "SetWindowPos", W.BOOL, P, P, I, I, I, I, U)
screen_point = api(user, "ClientToScreen", W.BOOL, P, C.POINTER(W.POINT))
window_rect = api(user, "GetWindowRect", W.BOOL, P, C.POINTER(W.RECT))
capture = api(user, "SetCapture", P, P)
release_capture = api(user, "ReleaseCapture", W.BOOL)
get_cursor = api(user, "GetCursorPos", W.BOOL, C.POINTER(W.POINT))
monitor_rect = api(user, "MonitorFromRect", P, C.POINTER(W.RECT), D)
get_monitor = api(user, "GetMonitorInfoW", W.BOOL, P, C.POINTER(MonitorInfo))
get_metric = api(user, "GetSystemMetrics", I, I)
create_menu = api(user, "CreatePopupMenu", P)
append_menu = api(user, "AppendMenuW", W.BOOL, P, U, UINTPTR, W.LPCWSTR)
track_menu = api(user, "TrackPopupMenu", U, P, U, I, I, I, P, P)
destroy_menu = api(user, "DestroyMenu", W.BOOL, P)
end_menu = api(user, "EndMenu", W.BOOL)
set_timer = api(user, "SetTimer", UINTPTR, P, UINTPTR, U, P)
kill_timer = api(user, "KillTimer", W.BOOL, P, UINTPTR)
enum_windows = api(user, "EnumWindows", W.BOOL, ENUMPROC, LRESULT)
class_name = api(user, "GetClassNameW", I, P, W.LPWSTR, I)
window_title = api(user, "GetWindowTextW", I, P, W.LPWSTR, I)
is_visible = api(user, "IsWindowVisible", W.BOOL, P)
is_iconic = api(user, "IsIconic", W.BOOL, P)
foreground = api(user, "SetForegroundWindow", W.BOOL, P)
get_dc = api(user, "GetDC", P, P)
release_dc = api(user, "ReleaseDC", I, P, P)
create_dc = api(gdi, "CreateCompatibleDC", P, P)
delete_dc = api(gdi, "DeleteDC", W.BOOL, P)
select_obj = api(gdi, "SelectObject", P, P, P)
delete_obj = api(gdi, "DeleteObject", W.BOOL, P)
create_dib = api(gdi, "CreateDIBSection", P, P, C.POINTER(BitmapInfo), U, C.POINTER(P), P, D)
layer = api(user, "UpdateLayeredWindow", W.BOOL, P, P, C.POINTER(W.POINT), C.POINTER(W.SIZE),
            P, C.POINTER(W.POINT), D, C.POINTER(Blend), D)
startup = api(plus, "GdiplusStartup", I, C.POINTER(UINTPTR), C.POINTER(Startup), P)
shutdown = api(plus, "GdiplusShutdown", None, UINTPTR)
load = api(plus, "GdipLoadImageFromFile", I, W.LPCWSTR, C.POINTER(P))
image_width = api(plus, "GdipGetImageWidth", I, P, C.POINTER(U))
image_height = api(plus, "GdipGetImageHeight", I, P, C.POINTER(U))
surface = api(plus, "GdipCreateBitmapFromScan0", I, I, I, I, I, P, C.POINTER(P))
image_context = api(plus, "GdipGetImageGraphicsContext", I, P, C.POINTER(P))
interpolation = api(plus, "GdipSetInterpolationMode", I, P, I)
compositing = api(plus, "GdipSetCompositingMode", I, P, I)
draw_image = api(plus, "GdipDrawImageRectI", I, P, P, I, I, I, I)
delete_graphics = api(plus, "GdipDeleteGraphics", I, P)
dispose = api(plus, "GdipDisposeImage", I, P)

CMD = 0x8001
WM_CLOSE, WM_DESTROY, WM_CANCELMODE = 0x10, 0x2, 0x1F
WM_MOUSEMOVE, WM_LDOWN, WM_LUP, WM_DBLCLK, WM_RUP = 0x200, 0x201, 0x202, 0x203, 0x205


def checked(ok):
    if not ok:
        raise C.WinError(C.get_last_error())


def gdip(status):
    if status:
        raise OSError(f"GDI+ 状态 {status}")


def studio_windows():
    windows = set()
    @ENUMPROC
    def visit(hwnd, _):
        name, title = C.create_unicode_buffer(128), C.create_unicode_buffer(400)
        if is_visible(hwnd) and class_name(hwnd, name, 128) and name.value == "Chrome_WidgetWin_1":
            window_title(hwnd, title, 400)
            if title.value.startswith("盐值AI") or " · 盐值AI" in title.value:
                windows.add(hwnd)
        return True
    enum_windows(visit, 0)
    return windows


def raise_window(hwnd):
    if is_iconic(hwnd):
        show(hwnd, 9)
    foreground(hwnd)
    return bool(is_visible(hwnd))


def work_area(x, y, width, height):
    rect = W.RECT(x, y, x + width, y + height)
    monitor = monitor_rect(C.byref(rect), 2)
    info = MonitorInfo()
    info.size = C.sizeof(info)
    checked(get_monitor(monitor, C.byref(info)))
    return info.work


class PetWindow(threading.Thread):
    def __init__(self, controller):
        super().__init__(name="盐值桌宠", daemon=True)
        self.controller = controller
        self.window_class = CLASS + ("Partner" if controller.is_partner else "")
        self.window_title = TITLE + ("搭档" if controller.is_partner else "")
        self.ready = threading.Event()
        self.requests = queue.Queue()
        self.visible = False
        self.hwnd = self.dc = self.bitmap = self.old_bitmap = self.atom = None
        self.bits = None
        self.sprites = None
        self.tick = 0
        self.moved = 0
        self.width = self.height = 1
        self.x = self.y = 0
        self.drag = None
        self.menu_open = False
        self.toolbar = None
        self.direction = -1
        self.failure = None
        self.proc = WNDPROC(self.wndproc)

    def render(self, art):
        token = UINTPTR()
        gdip(startup(C.byref(token), C.byref(Startup(1, None, False, False)), None))
        image, scaled, graphics, bits = P(), P(), P(), P()
        try:
            gdip(load(str(art), C.byref(image)))
            sw, sh = U(), U()
            gdip(image_width(image, C.byref(sw)))
            gdip(image_height(image, C.byref(sh)))
            dpi = api(user, "GetDpiForWindow", U, P)(self.hwnd) if hasattr(user, "GetDpiForWindow") else 96
            scale = min(174 * (dpi or 96) / (96 * sh.value), 190 * (dpi or 96) / (96 * sw.value))
            self.width, self.height = max(1, round(sw.value * scale)), max(1, round(sh.value * scale))
            info = BitmapInfo()
            info.size, info.width, info.height, info.planes, info.bits = 40, self.width, -self.height, 1, 32
            self.dc = create_dc(None)
            checked(self.dc)
            self.bitmap = create_dib(self.dc, C.byref(info), 0, C.byref(bits), None, 0)
            checked(self.bitmap)
            self.bits = bits
            self.old_bitmap = select_obj(self.dc, self.bitmap)
            checked(self.old_bitmap)
            gdip(surface(self.width, self.height, self.width * 4, 0xE200B, bits, C.byref(scaled)))
            gdip(image_context(scaled, C.byref(graphics)))
            gdip(interpolation(graphics, 7))
            gdip(compositing(graphics, 1))
            gdip(draw_image(graphics, image, 0, 0, self.width, self.height))
        finally:
            if graphics: delete_graphics(graphics)
            if scaled: dispose(scaled)
            if image: dispose(image)
            shutdown(token)

    def place(self, x, y, first=False):
        box = work_area(x, y, self.width, self.height)
        self.x = max(box.left, min(x, box.right - self.width))
        self.y = max(box.top, min(y, box.bottom - self.height))
        if first:
            self.present()
        else:
            checked(set_pos(self.hwnd, None, self.x, self.y, 0, 0, 0x0015))
        if self.toolbar:self.toolbar.layout(self.visible and self.drag is None)

    def present(self):
        dest, origin = W.POINT(self.x, self.y), W.POINT(0, 0)
        size, alpha = W.SIZE(self.width, self.height), Blend(0, 0, 255, 1)
        checked(layer(self.hwnd, None, C.byref(dest), C.byref(size), self.dc,
                      C.byref(origin), 0, C.byref(alpha), 2))

    def animate(self):
        if not self.sprites or not self.visible:
            return
        action = self.controller.prefs["action"]
        if action == "idle" and time.monotonic() - self.moved < .3:
            action = "running-right" if self.direction > 0 else "running-left"
        data = self.sprites.frame(action, self.tick)
        C.memmove(self.bits, data, len(data))
        set_timer(self.hwnd, 2, self.sprites.delay(action,self.tick), None)
        self.tick += 1
        self.present()

    def z_order(self):
        order = -1 if self.controller.prefs["topmost"] else -2
        checked(set_pos(self.hwnd, order, 0, 0, 0, 0, 0x0013))

    def buffer(self):
        return (self.dc, self.bitmap, self.old_bitmap, self.width, self.height)

    @staticmethod
    def free_buffer(buf):
        dc, bitmap, old, _, _ = buf
        if old: select_obj(dc, old)
        if bitmap: delete_obj(bitmap)
        if dc: delete_dc(dc)

    def change_image(self, name, role):
        previous = self.buffer()
        previous_bits = self.bits
        self.dc = self.bitmap = self.old_bitmap = None
        sprites = None
        try:
            self.render(self.controller.image_path(name, role))
            if not name:
                sprites = self.sprite_sheet(role)
            self.place(self.x, self.y, first=True)
        except Exception:
            self.free_buffer(self.buffer())
            self.dc, self.bitmap, self.old_bitmap, self.width, self.height = previous
            self.bits = previous_bits
            if sprites: sprites.close()
            raise
        self.free_buffer(previous)
        if self.sprites: self.sprites.close()
        self.sprites, self.tick = sprites, 0

    def motion_timer(self):
        kill_timer(self.hwnd, 1)
        kill_timer(self.hwnd, 2)
        if self.visible and self.controller.prefs["motion"] != "still":
            set_timer(self.hwnd, 1, 60, None)
        if self.visible and self.sprites:
            set_timer(self.hwnd, 2, 130, None)

    def sprite_sheet(self, role):
        pet = self.controller
        custom = pet.custom.lookup(role) or {}
        return SpriteSheet(pet.roles_dir,role,(self.width,self.height),pet.sheet_path(role),
                           pet.actions(role),custom.get("rows"))

    def step(self):
        if not self.visible or self.drag or self.menu_open:
            return
        pt = W.POINT()
        if not get_cursor(C.byref(pt)):
            return
        if self.toolbar and self.toolbar.contains(pt.x,pt.y):return
        # Hold still under the pointer so both modes stay easy to grab.
        if self.x-7 <= pt.x <= self.x+self.width+7 and self.y-7 <= pt.y <= self.y+self.height+7:
            return
        motion = self.controller.prefs["motion"]
        if motion == "follow":
            box = work_area(pt.x, pt.y, 1, 1)
            tx = pt.x + 32 if pt.x + 32 + self.width < box.right else pt.x-self.width-32
            ty = min(box.bottom-self.height-6, pt.y+24)
            dx, dy = tx-self.x, ty-self.y
            x = self.x + max(-9, min(9, dx))
            y = self.y + max(-9, min(9, dy))
        elif motion == "walk":
            box = work_area(self.x, self.y, self.width, self.height)
            if self.x <= box.left+4: self.direction = 1
            if self.x >= box.right-self.width-4: self.direction = -1
            x = self.x + self.direction * 2
            y = self.y + max(-4, min(4, box.bottom-self.height-10-self.y))
        else:
            return
        if (x, y) != (self.x, self.y):
            if x != self.x: self.direction = 1 if x > self.x else -1
            self.moved = time.monotonic()
            self.place(x, y)

    def command(self, action):
        if not self.ready.wait(10) or self.failure or not self.hwnd:
            raise OSError("桌宠原生窗口无法启动。") from self.failure
        done = threading.Event()
        errors = []
        self.requests.put((action, done, errors))
        post(self.hwnd, WM_CANCELMODE, 0, 0)
        checked(post(self.hwnd, CMD, 0, 0))
        if not done.wait(5):
            raise OSError("桌宠原生窗口没有响应。")
        if errors:
            raise errors[0]

    def run(self):
        instance = module_handle(None)
        try:
            if hasattr(user, "SetThreadDpiAwarenessContext"):
                api(user, "SetThreadDpiAwarenessContext", P, P)(-4)
            wc = WindowClass(0x8, self.proc, 0, 0, instance, None, load_cursor(None, 32649), None, None, self.window_class)
            self.atom = register(C.byref(wc))
            checked(self.atom)
            self.hwnd = create_window(0x08080088, self.window_class, self.window_title, 0x80000000,
                                      0, 0, 1, 1, None, None, instance, None)
            checked(self.hwnd)
            self.render(self.controller.image_path(self.controller.prefs["image"]))
            if not self.controller.prefs["image"]:
                self.sprites = self.sprite_sheet(self.controller.prefs["role"])
            x, y = (self.controller.prefs[axis] for axis in ("x", "y"))
            if x is None or y is None:
                box = work_area(0, 0, 1, 1)
                x, y = box.right - self.width - (250 if self.controller.is_partner else 32), box.bottom - self.height - 28
            self.place(x, y, first=True)
            from pet_toolbar_win32 import PetToolbar
            self.toolbar = PetToolbar(self, instance)
            self.ready.set()
            msg = W.MSG()
            while get_message(C.byref(msg), None, 0, 0) > 0:
                translate(C.byref(msg))
                dispatch(C.byref(msg))
        except Exception as exc:
            self.failure = exc
        finally:
            self.visible = False
            if self.toolbar:self.toolbar.close()
            if self.hwnd:
                destroy(self.hwnd)
            self.hwnd = None
            self.free_buffer(self.buffer())
            if self.sprites: self.sprites.close()
            if self.atom: unregister(self.window_class, instance)
            self.ready.set()

    def apply(self, action):
        if isinstance(action, dict):
            current = self.controller.prefs
            role, image = action.get("role", current["role"]), action.get("image", current["image"])
            if image != current["image"] or role != current["role"]:
                self.change_image(image, role)
            if "action" in action:
                self.tick = 0
            self.controller.remember(**action, x=self.x, y=self.y)
            self.z_order()
            if "enabled" in action:
                show(self.hwnd, 8 if action["enabled"] else 0)
                self.visible = action["enabled"]
            if self.toolbar:self.toolbar.layout(self.visible)
            self.motion_timer()
            self.animate()
        elif action == "hide":
            self.controller.remember(x=self.x, y=self.y)
            show(self.hwnd, 0)
            self.visible = False
            if self.toolbar:self.toolbar.layout(False)
            self.motion_timer()
        elif action == "close":
            destroy(self.hwnd)

    def tool_clicked(self, index):
        if index == 0 or index == 1:
            panel = ("pet-partner-picker" if self.controller.is_partner else "pet-picker") if index == 0 else "pet-hub"
            threading.Thread(target=self.controller.open_route, args=(panel,), daemon=True).start()
        elif index == 2:
            point = W.POINT()
            if get_cursor(C.byref(point)):self.popup(self.hwnd, point)
        elif index == 3:
            self.apply({"enabled": False})
            if not self.controller.is_partner:
                threading.Thread(target=self.controller.hide_partner, daemon=True).start()

    def popup(self, hwnd, point):
        menu = create_menu()
        if not menu:
            return
        self.menu_open = True
        try:
            for command_id, label in [(1, "打开工作台"), (4, "打开 Agent"), (5, "桌宠中心"),
                                      (6, "置顶"), (2, "隐藏到下次启动"), (3, "退出桌宠")]:
                checked_flag = 8 if command_id == 6 and self.controller.prefs["topmost"] else 0
                append_menu(menu, checked_flag, command_id, label)
            selected = track_menu(menu, 0x0182, point.x, point.y, 0, hwnd, None)
        finally:
            self.menu_open = False
            destroy_menu(menu)
        if selected == 1:
            self.open()
        elif selected in (2, 3):
            self.apply("hide" if selected == 2 else {"enabled": False})
            threading.Thread(target=self.controller.hide_partner,daemon=True).start()
        elif selected in (4, 5):
            route = "agent" if selected == 4 else "pet"
            threading.Thread(target=self.controller.open_route, args=(route,), daemon=True).start()
        elif selected == 6:
            self.apply({"topmost": not self.controller.prefs["topmost"]})

    def open(self):
        threading.Thread(target=self.controller.open_workbench, name="唤起工作台", daemon=True).start()

    def wndproc(self, hwnd, msg, wp, lp):
        try:
            if msg == 0x21:  # WM_MOUSEACTIVATE
                return 3
            if msg == 0x113:
                if wp == 1: self.step()
                elif wp == 2: self.animate()
                elif wp == 3:
                    kill_timer(hwnd, 3)
                    if self.visible:threading.Thread(target=self.controller.open_route,args=('agent',),daemon=True).start()
                return 0
            if msg in (0x215, WM_CANCELMODE) and self.drag:
                self.drag = None
                self.controller.remember(x=self.x, y=self.y)
            if msg == CMD:
                while not self.requests.empty():
                    action, done, errors = self.requests.get_nowait()
                    try:
                        self.apply(action)
                    except Exception as exc:
                        errors.append(exc)
                    finally:
                        done.set()
                return 0
            if msg in (WM_LDOWN, WM_MOUSEMOVE, WM_RUP):
                pt = W.POINT(C.c_short(lp & 0xffff).value, C.c_short((lp >> 16) & 0xffff).value)
                screen_point(hwnd, C.byref(pt))
                if msg == WM_LDOWN:
                    kill_timer(hwnd, 3)
                    self.drag = (pt.x, pt.y, self.x, self.y)
                    capture(hwnd)
                elif msg == WM_MOUSEMOVE and self.drag and wp & 1:
                    sx, sy, x, y = self.drag
                    if abs(pt.x - sx) + abs(pt.y - sy) >= 4:
                        self.place(x + pt.x - sx, y + pt.y - sy)
                elif msg == WM_RUP:
                    self.popup(hwnd, pt)
                return 0
            if msg == WM_LUP and self.drag:
                sx,sy,_,_=self.drag
                self.drag = None
                release_capture()
                point=W.POINT(C.c_short(lp & 0xffff).value,C.c_short((lp >> 16) & 0xffff).value)
                screen_point(hwnd,C.byref(point))
                if abs(point.x-sx)+abs(point.y-sy)<4:
                    set_timer(hwnd,3,user.GetDoubleClickTime()+20,None)
                if self.toolbar:self.toolbar.layout(self.visible)
                self.controller.remember(x=self.x, y=self.y)
                return 0
            if msg == WM_DBLCLK:
                kill_timer(hwnd,3)
                self.drag = None
                self.open()
                return 0
            if msg == 0x007e and self.hwnd and self.width > 1:  # WM_DISPLAYCHANGE
                self.place(self.x, self.y)
                self.controller.remember(x=self.x, y=self.y)
                return 0
            if msg == WM_CLOSE:
                self.apply({"enabled": False})
                threading.Thread(target=self.controller.hide_partner,daemon=True).start()
                return 0
            if msg == WM_DESTROY:
                self.visible = False
                quit_message(0)
                return 0
        except Exception as exc:
            self.controller.error = str(exc)
        return default_proc(hwnd, msg, wp, lp)
