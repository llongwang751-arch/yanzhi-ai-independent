"""Build local desktop-pet atlases from an uploaded portrait and optional generated strips."""

import copy
import json
import math
import re
import threading
import uuid
from statistics import median

from PIL import Image, ImageChops, ImageDraw, ImageOps
from studio_ai import local_media
from studio_store import Problem, atomic_write, json_bytes, object_only


ROWS = (
    ('idle','待命',6), ('running-right','向右移动',8), ('running-left','向左移动',8),
    ('waving','挥手',4), ('jumping','庆祝',5), ('failed','受挫',8), ('waiting','等待确认',6),
    ('running','专注工作',6), ('review','审阅',6), ('happy','开心互动',6), ('sleeping','睡觉陪伴',6),
    ('eating','吃东西',6), ('surprised','惊喜反应',6), ('special','隐藏彩蛋',8), ('petting','摸头反馈',6),
    ('gift','收到礼物',6), ('comfort','委屈安慰',6), ('signature','专属动作',8), ('inputting','键鼠联动',8),
)
CELL = (192,208)
# Horizontal swing, upward motion, angle, width pulse, height pulse and tempo.
MOTION = ((0,2,0,.008,.02,1),(8,7,-5,.025,.035,2),(-8,7,5,.025,.035,2),
          (2,3,9,.012,.025,1),(0,30,3,.045,.07,1),(-3,1,-8,.035,-.055,1),(2,1,4,.008,.015,1),
          (2,3,-4,.025,.04,2),(1,1,6,.018,.02,1),(4,11,7,.035,.04,1),(0,0,-3,.02,-.055,1),
          (1,4,3,.04,-.045,2),(0,13,-4,-.025,.065,1),(6,14,14,.04,.06,1),(1,0,7,.04,-.06,1),
          (3,8,-7,.025,.04,1),(2,1,-5,.025,-.045,1),(5,8,13,.035,.035,1),(3,3,4,.025,-.025,2))


def rgba(path, max_side):
    with Image.open(path) as im:
        if im.width * im.height > 24_000_000:
            raise ValueError('图像超过 2400 万像素，请先缩小。')
        img=ImageOps.exif_transpose(im).convert('RGBA')
    img.thumbnail((max_side,max_side),Image.Resampling.LANCZOS)
    return img


def remove_background(img, strict=False):
    alpha=img.getchannel('A')
    if alpha.getextrema()[0] < 20:
        return img
    rgb=img.convert('RGB');sample=rgb.resize((48,48))
    border=[sample.getpixel((i,j)) for i in range(48) for j in (0,47)]+[sample.getpixel((j,i)) for i in range(48) for j in (0,47)]
    color=tuple(round(median(x[c] for x in border)) for c in range(3))
    alike=lambda p:max(abs(v-k) for v,k in zip(p,color))<=36
    if sum(map(alike,border))<len(border)*.75:
        if strict:raise ValueError('动作条没有透明或可识别的纯色背景。')
        return img
    channels=ImageChops.difference(rgb,Image.new('RGB',img.size,color)).split()
    delta=ImageChops.lighter(ImageChops.lighter(channels[0],channels[1]),channels[2]); close=delta.point(lambda v:255 if v<47 else 0)
    # Flood the border on a small binary mask; protect matching colors inside the character.
    small=close.copy();small.thumbnail((420,420),Image.Resampling.NEAREST);padded=ImageOps.expand(small,border=1,fill=255)
    ImageDraw.floodfill(padded,(0,0),96)
    connected=padded.crop((1,1,small.width+1,small.height+1)).point(lambda v:255 if v==96 else 0).resize(img.size,Image.Resampling.NEAREST)
    img.putalpha(ImageChops.subtract(alpha,ImageChops.multiply(close,connected)))
    return img


def base_portrait(path):
    img=remove_background(rgba(path,768));box=img.getchannel('A').point(lambda v:255 if v>=20 else 0).getbbox()
    if not box or (box[2]-box[0])*(box[3]-box[1])<16:raise ValueError('立绘是空白图，请选择有人物的 PNG。')
    return ImageOps.contain(img.crop(box),(142,168),Image.Resampling.LANCZOS)


def local_row(base,index):
    key,_,count=ROWS[index];swing,up,angle,sx,sy,tempo=MOTION[index];frames=[]
    portrait=ImageOps.mirror(base) if key=='running-left' else base
    for col in range(count):
        phase=(col/count)*2*math.pi*tempo;wave=math.sin(phase);bounce=(1-math.cos(phase))*.5
        scale=(max(1,round(base.width*(1+sx*wave))),max(1,round(base.height*(1+sy*wave))))
        pose=portrait.resize(scale,Image.Resampling.LANCZOS).rotate(angle*wave,resample=Image.Resampling.BICUBIC,expand=True)
        cell=Image.new('RGBA',CELL);x=round((CELL[0]-pose.width)/2+swing*wave);y=round(CELL[1]-8-pose.height-up*bounce)
        cell.alpha_composite(pose,(x,max(0,y)));frames.append(cell)
    return frames


def generated_row(path,count,jumping):
    img=remove_background(rgba(path,1800),strict=True)
    if img.width<img.height*1.3:raise ValueError('返回图不是横向动作条。')
    poses=[];centers=[]
    for i in range(count):
        cell=img.crop((img.width*i//count,0,img.width*(i+1)//count,img.height));mask=cell.getchannel('A').point(lambda v:255 if v>24 else 0);box=mask.getbbox()
        if not box or mask.histogram()[255]<45:raise ValueError(f'动作条缺少第 {i+1} 帧。')
        if i and box[0]==0 and box[2]==cell.width:raise ValueError(f'第 {i+1} 帧跨越分格，请使用本地动作。')
        centers.append((box[1]+box[3])/2);poses.append(cell.crop(box))
    scale=min((CELL[0]-24)/max(x.width for x in poses),(CELL[1]-20)/max(x.height for x in poses))
    result=[]
    for pose,center in zip(poses,centers):
        p=pose.resize((max(1,round(pose.width*scale)),max(1,round(pose.height*scale))),Image.Resampling.LANCZOS)
        cell=Image.new('RGBA',CELL); offset=round((center-median(centers))*scale) if jumping else 0
        cell.alpha_composite(p,((CELL[0]-p.width)//2,max(2,min(CELL[1]-p.height-6,CELL[1]-p.height-8+offset))));result.append(cell)
    return result


class PetStudio:
    def __init__(self,server):
        self.server=server;self.lock=threading.RLock();self.file=server.store.folder/'pet-studio-jobs.json'
        self.jobs=json.loads(self.file.read_text('utf8')) if self.file.is_file() else {}
        interrupted=False
        for job in self.jobs.values():
            if job['status']=='running':
                job.update(status='failed',error='工作室已关闭，制作中断。已提交的模型请求不会重发。');interrupted=True
        if interrupted:self._save()

    def _save(self):atomic_write(self.file,json_bytes(self.jobs))

    def busy(self):
        with self.lock:return any(j['status']=='running' for j in self.jobs.values())

    def get(self,job_id):
        with self.lock:
            if job_id not in self.jobs:raise Problem(404,'制作任务不存在。')
            return copy.deepcopy(self.jobs[job_id])

    def create(self,payload):
        data=object_only(payload);name=data.get('name');mode=data.get('mode','local');ref=data.get('reference');request_id=data.get('requestId') or str(uuid.uuid4())
        style = data.get("style", "auto")
        if style not in ("auto", "pixel", "plush", "clay", "sticker", "flat-vector", "3d-toy", "painterly") or (style != "auto" and mode != "model"):
            raise Problem(400, "请选择有效的模型绘制风格。")
        if not isinstance(name,str) or not name.strip() or len(name.strip())>32:raise Problem(400,'请输入 1 至 32 字的角色名称。')
        if not isinstance(request_id,str) or not re.fullmatch(r'[A-Za-z0-9_-]{8,72}',request_id):raise Problem(400,'制作请求标识无效。')
        if mode not in ('local','model') or not isinstance(ref,str) or not ref.startswith('/media/'):raise Problem(400,'请选择本地或模型动作，并先上传 PNG 参考图。')
        image_path=local_media(self.server.store,ref,{'.png'});allowed=[k for k,_,_ in ROWS];selected=data.get('actions',allowed if mode=='model' else [])
        if not isinstance(selected,list) or any(not isinstance(x,str) or x not in allowed for x in selected) or len(set(selected))!=len(selected):raise Problem(400,'选择的动作行无效。')
        if (mode=='local' and selected) or (mode=='model' and (not selected or type(data.get('confirmedCalls')) is not int or data['confirmedCalls']!=len(selected))):raise Problem(400,'请先确认本次选择的动作及模型请求数。')
        with self.lock:
            if request_id in self.jobs:
                prior=self.jobs[request_id];expected=[k for k in allowed if k in selected]
                if (prior['name'],prior['mode'],prior['reference'],prior['actions'],prior.get('style','auto'))!=(name.strip(),mode,ref,expected,style):raise Problem(409,'此标识已用于其他制作请求。')
                return copy.deepcopy(prior)
            if self.busy():raise Problem(409,'已有桌宠正在制作，请等待当前任务完成。')
            try:base=base_portrait(image_path)
            except (OSError,ValueError,Image.DecompressionBombError) as exc:raise Problem(400,str(exc)) from None
            rows=[dict(id=k,label=label,frames=n,status='queued',message='') for k,label,n in ROWS]
            job=dict(id=request_id,status='running',progress=0,name=name.strip(),reference=ref,mode=mode,style=style,actions=[k for k in allowed if k in selected],rows=rows,requestedCalls=0,maxCalls=len(selected),role='',error='')
            self.jobs[request_id]=job
            while len(self.jobs)>120:self.jobs.pop(next(iter(self.jobs)))
            self._save();snapshot=copy.deepcopy(job)
            threading.Thread(target=self._build,args=(job,base),daemon=True,name='pet-studio').start();return snapshot

    def _image_route(self):
        cli=self.server.cli.default('image')
        if cli:return lambda body:self.server.cli.image(body,cli)
        plugin=self.server.providers.active('image')
        if plugin:
            def generate(body):
                if self.server.providers.active('image')!=plugin:raise ValueError('默认图像插件已改变。')
                return self.server.providers.image(body)
            return generate
        return self.server.ai.image

    def _build(self,job,base):
        try:
            atlas=Image.new('RGBA',(CELL[0]*8,CELL[1]*len(ROWS)));route=self._image_route() if job['actions'] else None
            for index,(key,label,n) in enumerate(ROWS):
                row=job['rows'][index];frames=None;status='local';message='本地动作'
                if key in job['actions']:
                    with self.lock:row['status']='generating';job['requestedCalls']+=1;self._save()
                    try:
                        text=f"制作角色「{job['name']}」的{label}动画精灵动作条。严格保持参考图中角色的服装、轮廓和比例，完整画出 {n} 个不同的连续动作姿势，排成一行等宽的 {n} 格。每一格仅一名角色，四周留空白，脚底在同一基线。背景全透明；若不支持透明，使用单一纯洋红背景。没有文字、编号、边框或阴影。"
                        if job.get('style','auto') != 'auto':
                            text += ' Render the character consistently in the following visual style: ' + job['style'] + '.'
                        body={'prompt':text,'size':'1536x1024','referenceImages':[job['reference']]}
                        result=self.server.calls.run('桌宠动作 · '+label,lambda:route(body))
                        if result.get('needsConfirmation'):raise ValueError('平台要求单独确认报价，尚未提交，保留本地动作。')
                        path=local_media(self.server.store,result.get('url'),{'.png','.webp','.jpg','.jpeg'});frames=generated_row(path,n,key=='jumping');status='model';message='模型动作'
                    except Exception as exc:status='fallback';message=str(exc)[:230] or '模型未返回可用动作条。'
                if frames is None:frames=local_row(base,index)
                for col,img in enumerate(frames):atlas.alpha_composite(img,(col*CELL[0],index*CELL[1]))
                with self.lock:row.update(status=status,message=message);job['progress']=round((index+1)/len(ROWS)*96);self._save()
            role=self.server.pet.install_custom(job['name'],atlas)
            with self.lock:job.update(status='succeeded',progress=100,role=role);self._save()
        except Exception as exc:
            with self.lock:job.update(status='failed',error=str(exc)[:350] or '桌宠制作失败。');self._save()
