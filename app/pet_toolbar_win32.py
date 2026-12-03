"""Four accessible, transparent native controls next to the desktop pet."""
import ctypes as C
from ctypes import wintypes as W

from PIL import Image, ImageDraw, ImageFilter

import native_pet_win32 as win


LABELS = ("切换宠物", "打开桌宠中心", "桌宠菜单", "关闭桌宠")
SUBPROC = C.WINFUNCTYPE(win.LRESULT, W.HWND, win.U, win.UINTPTR, win.LRESULT, win.UINTPTR, win.UINTPTR)
controls = C.WinDLL("comctl32", use_last_error=True)
subclass = win.api(controls, "SetWindowSubclass", W.BOOL, W.HWND, SUBPROC, win.UINTPTR, win.UINTPTR)
forward = win.api(controls, "DefSubclassProc", win.LRESULT, W.HWND, win.U, win.UINTPTR, win.LRESULT)


def icon(index, size):
    factor = 4
    dim = size * factor
    scale = dim / 33

    def point(x, y):
        return round(x * scale), round(y * scale)

    base = Image.new("RGBA", (dim, dim))
    draw = ImageDraw.Draw(base)
    draw.ellipse([point(2, 2), point(31, 31)], fill=(62, 45, 12, 45))
    base = base.filter(ImageFilter.GaussianBlur(1.5 * scale))
    face = Image.new("RGBA", base.size)
    draw = ImageDraw.Draw(face)
    draw.ellipse([point(2, 1.5), point(31, 30.5)], fill=(255, 253, 246, 248),
                 outline=(164, 146, 112, 120), width=max(1, round(scale * .65)))
    ink = (142, 122, 83, 255)
    line = max(1, round(scale))
    if index == 0:
        draw.polygon([point(x, y) for x,y in [(16.5,8.8),(18.7,13.6),(23.8,16),(18.7,18.2),(16.5,23.4),(14.1,18.3),(9.1,16),(14.1,13.7)]],fill=ink)
    elif index == 1:
        draw.rectangle([point(10, 9.5), point(23,22.5)],outline=ink,width=line)
        for pos in (13.4,16.6,19.9):
            draw.line([point(pos,9.5),point(pos,22.5)],fill=ink,width=line)
            draw.line([point(10,pos-.5),point(23,pos-.5)],fill=ink,width=line)
    elif index == 2:
        for x in (10.8,16.5,22.2):
            draw.ellipse([point(x-1.7,14.3),point(x+1.7,17.7)],fill=ink)
    else:
        draw.line([point(13,12.5),point(20,19.5)],fill=ink,width=round(scale*1.4))
        draw.line([point(20,12.5),point(13,19.5)],fill=ink,width=round(scale*1.4))
    return Image.alpha_composite(base, face).resize((size,size),Image.Resampling.LANCZOS).convert("RGBa").tobytes("raw","BGRa")


class PetToolbar:
    def __init__(self, pet, instance):
        self.pet = pet
        self.handles = []
        self.bounds = None
        self.proc = SUBPROC(self.dispatch)
        dpi = win.user.GetDpiForWindow(pet.hwnd) or 96
        self.size, self.step = round(33*dpi/96),round(34*dpi/96)
        try:
            for index, label in enumerate(LABELS):
                handle = win.create_window(0x08080080, "BUTTON", label, 0x80000000,
                                           0,0,self.size,self.size,pet.hwnd,None,instance,None)
                win.checked(handle)
                self.handles.append(handle)
                win.checked(subclass(handle,self.proc,1,index))
                self.paint(handle,index)
        except Exception:
            self.close()
            raise

    def paint(self, handle, index):
        dim = self.size
        info = win.BitmapInfo()
        info.size,info.width,info.height,info.planes,info.bits=40,dim,-dim,1,32
        dc=win.create_dc(None)
        bmp=old=None
        try:
            win.checked(dc)
            bits=win.P()
            bmp=win.create_dib(dc,C.byref(info),0,C.byref(bits),None,0)
            win.checked(bmp)
            old=win.select_obj(dc,bmp)
            win.checked(old)
            rgba=icon(index,dim)
            C.memmove(bits,rgba,len(rgba))
            src=W.POINT(0,0); size=W.SIZE(dim,dim); blend=win.Blend(0,0,255,1)
            win.checked(win.layer(handle,None,None,C.byref(size),dc,C.byref(src),0,C.byref(blend),2))
        finally:
            if old:win.select_obj(dc,old)
            if bmp:win.delete_obj(bmp)
            if dc:win.delete_dc(dc)

    def layout(self, visible):
        pet=self.pet
        if not visible:
            self.bounds=None
            for handle in self.handles:win.show(handle,0)
            return
        box=win.work_area(pet.x,pet.y,pet.width,pet.height)
        pad=round(self.size*.15);x=pet.x+pet.width+pad
        if x+self.size>box.right:x=pet.x-pad-self.size
        x=max(box.left,min(x,box.right-self.size))
        height=self.step*3+self.size
        y=max(box.top,min(pet.y+(pet.height-height)//2,box.bottom-height))
        self.bounds=(x,y,x+self.size,y+height)
        for i,handle in enumerate(self.handles):
            win.checked(win.set_pos(handle,-1 if pet.controller.prefs['topmost'] else -2,x,y+i*self.step,0,0,0x0051))

    def contains(self, x, y):
        return self.bounds and self.bounds[0]<=x<self.bounds[2] and self.bounds[1]<=y<self.bounds[3]

    def dispatch(self, hwnd,msg,wp,lp,ident,index):
        try:
            if msg==0x21:return 3
            if msg==0x201:
                win.capture(hwnd)
                return 0
            if msg==0x202:
                win.release_capture()
                x,y=C.c_short(lp&0xffff).value,C.c_short(lp>>16).value
                if 0<=x<self.size and 0<=y<self.size:self.pet.tool_clicked(index)
                return 0
            if msg==0xf5:  # BM_CLICK, also used by Windows UI Automation.
                self.pet.tool_clicked(index)
                return 0
        except Exception as exc:
            self.pet.controller.error=str(exc)
            return 0
        return forward(hwnd,msg,wp,lp)

    def close(self):
        for handle in self.handles:win.destroy(handle)
        self.handles.clear()
