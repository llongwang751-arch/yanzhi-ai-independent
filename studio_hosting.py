"""Opt-in reference media hosting with per-provider credentials and direct-link checks."""
import copy
import hashlib
import http.client
import io
import ipaddress
import json
import os
import re
import secrets
import socket
import ssl
import subprocess
import time
import uuid
import wave
from urllib import parse,request
from PIL import Image, ImageDraw

from hosting_cloud import signed_requests
from hosting_free import PRESETS, jsonval, upload_free
from studio_ai import check_base, local_media, protect_secret
from studio_store import MIB, Problem, atomic_write, json_bytes, object_only


MIMES = {'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.gif':'image/gif',
         '.avif':'image/avif','.mp3':'audio/mpeg','.wav':'audio/wav','.m4a':'audio/mp4','.aac':'audio/aac',
         '.flac':'audio/flac','.ogg':'audio/ogg','.weba':'audio/webm','.mp4':'video/mp4','.mov':'video/quicktime','.webm':'video/webm'}
FORMATS = list(dict.fromkeys(MIMES.values()))
CLOUDS = ('aliyun-oss','tencent-cos','cloudflare-r2','aws-s3')
PRIVATE = ('accessKeyId','secretAccessKey','sessionToken','customToken','imgbbKey','freeimageKey')
HEADERS_DENIED = {'host','content-length','transfer-encoding','content-type','connection','upgrade','cookie','set-cookie','proxy-authorization','proxy-connection','expect'}
LOCAL = {'localhost','127.0.0.1','::1'}
LIMIT = 64*MIB
CLOUD_DEFAULT = {'bucket':'','region':'','accountId':'','pathPrefix':'video-api','signedUrlTtlHours':24,'publicBaseUrl':''}


def default_config():
    return {'provider':'none','freeProvider':'auto','freeExpiry':'24h','removedFreeHosts':[],
            'activeCustomHostId':'','customHosts':[],'clouds':{k:CLOUD_DEFAULT.copy() for k in CLOUDS}}


def public_copy(cfg):
    def masked(item):
        out=copy.deepcopy(item)
        for k in PRIVATE:
            out['has'+k[0].upper()+k[1:]]=bool(out.pop(k,''))
        return out
    out=masked(cfg);out['clouds']={k:masked(v) for k,v in cfg['clouds'].items()}
    out['customHosts']=[masked(v) for v in cfg['customHosts']]
    out['presets']=[{'id':k,'name':v[0]} for k,v in PRESETS.items()]
    out['formats']=FORMATS
    return out


def clean(value,limit=300):
    if not isinstance(value,str) or len(value)>limit or any(ord(c)<32 or ord(c)==127 for c in value):
        raise Problem(400,'图床字段过长或包含无效字符。')
    return value.strip()


def address(value, local_origin=''):
    value=clean(value,16384)
    try:
        u=parse.urlsplit(value);port=u.port
        loop=u.hostname in LOCAL
        if (not u.hostname or u.username is not None or u.password is not None or u.fragment or '\\' in value
            or any(c.isspace() for c in value) or port==0 or u.scheme!='https' and not(u.scheme=='http' and loop)):
            raise ValueError
        if loop and local_origin and (u.scheme,u.hostname,port)!=(lambda p:(p.scheme,p.hostname,p.port))(parse.urlsplit(local_origin)):
            raise ValueError
        if not loop:
            try:ip=ipaddress.ip_address(u.hostname)
            except ValueError:ip=None
            if ip and (not ip.is_global or ip.is_multicast):raise ValueError
    except ValueError:raise Problem(400,'图床地址须为公开 HTTPS；本机联调可使用同源回环地址。') from None
    return value


# Some explicitly configured Windows desktop proxies resolve public names to an
# RFC 2544/5180 benchmark address and implement their own DNS on CONNECT.
_BENCHMARK = (ipaddress.ip_network('198.18.0.0/15'), ipaddress.ip_network('2001:2::/48'))
_STATIC_HOSTS = {parse.urlsplit(row[1]).hostname for row in PRESETS.values()} | {
    row[4] for row in PRESETS.values() if not row[4].startswith('*.')
} | {'r2.anonhost.cc','cdn.savedly.net'}
_DYNAMIC_HOSTS = re.compile(
    r'(?:[a-z0-9-]+\.(?:uguu\.se|beacon\.host)|img[0-9]+\.pixhost\.to|'
    r'[0-9a-f]{32}\.r2\.cloudflarestorage\.com|s3\.[a-z0-9-]+\.amazonaws\.com|'
    r'[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]\.(?:cos\.[a-z0-9-]+\.myqcloud\.com|oss-[a-z0-9-]+\.aliyuncs\.com))'
)


def explicit_desktop_proxy(host, port):
    if os.name!='nt' or port!=443 or (host not in _STATIC_HOSTS and not _DYNAMIC_HOSTS.fullmatch(host)):
        return None
    try:
        # Only the user's enabled, explicit Windows proxy; never PAC discovery.
        if request.proxy_bypass_registry(host):return None
        url=request.getproxies_registry().get('https','')
        proxy=parse.urlsplit(url)
        if (proxy.scheme!='http' or not proxy.hostname or proxy.username is not None or proxy.password is not None
             or proxy.path not in ('','/') or proxy.query or proxy.fragment):
            return None
        # Use a literal loopback endpoint, avoiding DNS for the proxy itself.
        ip=ipaddress.ip_address(proxy.hostname)
        if ip.is_loopback and proxy.port:return str(ip),proxy.port
    except (AttributeError,ValueError,OSError):
        pass
    return None


def connect_origin(u, ips):
    port=u.port or (443 if u.scheme=='https' else 80)
    local=u.hostname in LOCAL
    proxy=explicit_desktop_proxy(u.hostname,port) if u.scheme=='https' and not local else None
    def public(ip):return ip.is_global and not ip.is_multicast
    def benchmark(ip):return any(ip.version==net.version and ip in net for net in _BENCHMARK)
    safe=all(ip.is_loopback for ip in ips) if local else all(public(ip) or (proxy and benchmark(ip)) for ip in ips)
    if not ips or not safe:
        raise Problem(400,'图床域名解析到了不受支持的地址。')
    if proxy:
        # HTTPSConnection performs CONNECT first, then validates TLS against the
        # target hostname. Origin credentials are never supplied as tunnel headers.
        conn=http.client.HTTPSConnection(proxy[0],proxy[1],timeout=45,context=ssl.create_default_context())
        conn.set_tunnel(u.hostname,port)
        return conn
    if u.scheme=='https':conn=http.client.HTTPSConnection(u.hostname,port,timeout=45,context=ssl.create_default_context())
    else:conn=http.client.HTTPConnection(u.hostname,port,timeout=45)
    target=str(ips[0])
    conn._create_connection=lambda addr,timeout,src:socket.create_connection((target,addr[1]),timeout,src)
    return conn


def request_bytes(method,url,headers,body,limit=512*1024):
    """Pin public DNS results and keep credentials on the configured origin."""
    url=address(url)
    u=parse.urlsplit(url);port=u.port or (443 if u.scheme=='https' else 80)
    connection=None
    try:
        addrs=socket.getaddrinfo(u.hostname,port,type=socket.SOCK_STREAM)
        ips=[ipaddress.ip_address(a[4][0].partition('%')[0]) for a in addrs]
        connection=connect_origin(u,ips)
        outgoing={'User-Agent':'YanzhiAI-Independent/1.0',**headers}
        connection.request(method,parse.urlunsplit(('','',u.path or '/',u.query,'')),body,outgoing)
        res=connection.getresponse();raw=res.read(limit+1)
        if len(raw)>limit:raise Problem(502,'图床返回内容过大。')
        return res.status,{k.lower():v for k,v in res.getheaders()},raw
    except (OSError,ValueError,UnicodeError,http.client.HTTPException):
        raise Problem(502,'无法连接图床，请核对地址、网络与 TLS 证书。') from None
    finally:
        if connection:connection.close()


def form(field,fields,mime,raw,name):
    boundary='salt-'+secrets.token_hex(20);parts=[]
    for k,v in fields.items():
        parts.extend([('--'+boundary+'\r\nContent-Disposition: form-data; name="'+k+'"\r\n\r\n').encode(),str(v).encode(),b'\r\n'])
    parts.extend([('--'+boundary+'\r\nContent-Disposition: form-data; name="'+field+'"; filename="'+name+'"\r\nContent-Type: '+mime+'\r\n\r\n').encode(),raw,('\r\n--'+boundary+'--\r\n').encode()])
    return 'multipart/form-data; boundary='+boundary,b''.join(parts)


def picture_sample(im):
    # Some image hosts re-encode JPEG/PNG. Compare the visible colors and alpha
    # as well as dimensions so that a placeholder cannot pass as a reference.
    if im.width*im.height>40_000_000 or getattr(im,'is_animated',False):
        return None
    return im.convert('RGBA').convert('RGBa').resize((32,32),Image.Resampling.BOX).tobytes()


def fingerprint(mime,raw):
    size=None
    pixels=None
    if mime.startswith('image/'):
        try:
            with Image.open(io.BytesIO(raw)) as im:
                size=im.size
                pixels=picture_sample(im)
        except (OSError,ValueError,Image.DecompressionBombError):
            raise Problem(400,'本机素材不是可读取的图片。') from None
    return {'sha256':hashlib.sha256(raw).hexdigest(),'length':len(raw),'dimensions':size,'pixels':pixels}


def check_link(url, endpoint, mime, expected, send):
    url=address(url,endpoint)
    original=url
    redirects=0;attempt=0
    while True:
        status,headers,data=send('GET',url,{'Accept':mime},None,min(max(expected['length']*2+65536,2*MIB),LIMIT))
        if status in (301,302,303,307,308) and headers.get('location'):
            redirects+=1
            if redirects>3:raise Problem(502,'图床文件直链重定向次数过多。')
            url=address(parse.urljoin(url,headers['location']),endpoint);continue
        if status==404 and parse.urlsplit(original).hostname=='qurl.sh' and attempt<3:
            # The CDN may cache a just-created object's first 404 longer than
            # the object's own lifetime. Retry reads only and return the URL that worked.
            time.sleep((.4,1.3,3.)[attempt]);attempt+=1
            parts=parse.urlsplit(original)
            fields=[(k,v) for k,v in parse.parse_qsl(parts.query,keep_blank_values=True) if k!='verified']
            fields.append(('verified',secrets.token_hex(8)))
            url=parse.urlunsplit((parts.scheme,parts.netloc,parts.path,parse.urlencode(fields),''))
            continue
        if status!=200:raise Problem(502,f'直链免登录读取失败（HTTP {status}）。')
        sha=hashlib.sha256(data).hexdigest()
        if sha==expected['sha256']:return url,sha
        if mime.startswith('image/'):
            try:
                with Image.open(io.BytesIO(data)) as im:
                    if im.size!=expected['dimensions'] or im.width*im.height>40_000_000:raise ValueError
                    source=expected.get('pixels')
                    actual=picture_sample(im)
                    if not source or not actual:raise ValueError
                    mean_delta=sum(abs(x-y) for x,y in zip(source,actual))/len(actual)
                    if mean_delta>5:raise ValueError
                return url,sha
            except (OSError,ValueError,Image.DecompressionBombError):pass
        raise Problem(502,'图床直链的图片内容或音视频文件与上传素材不一致。')


def sample(kind):
    data=io.BytesIO()
    if kind=='wav':
        with wave.open(data,'wb') as f:f.setparams((1,2,8000,0,'NONE',''));f.writeframes(bytes(4000))
        return 'audio/wav',data.getvalue()
    if kind=='mp4':
        from cut_service import ffmpeg_executable
        ff=ffmpeg_executable()
        if not ff:raise Problem(409,'本机没有用于生成测试 MP4 的 FFmpeg。')
        args=[ff,'-v','error','-nostdin','-f','lavfi','-i','color=c=0x5961bb:s=80x48:r=5:d=0.4','-an','-c:v','libx264','-pix_fmt','yuv420p','-movflags','empty_moov+frag_keyframe','-f','mp4','-']
        try:return 'video/mp4',subprocess.check_output(args,timeout=20,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
        except (OSError,subprocess.SubprocessError):raise Problem(500,'无法生成测试 MP4。') from None
    if kind!='png':raise Problem(400,'可选测试样本为 PNG、WAV 和 MP4。')
    image=Image.new('RGB',(96,64),'#eff2ff');p=ImageDraw.Draw(image);p.rectangle((8,8,88,56),fill='#5361a4')
    p.ellipse((36,20,60,44),fill='#ffca80');image.save(data,'PNG')
    return 'image/png',data.getvalue()


class MediaHosting:
    def __init__(self,store):
        self.store=store;self.path=store.folder/'hosting-private.dat';self.cfg=default_config();self.send=request_bytes;self.receipts={}
        if self.path.is_file():
            try:self.cfg=json.loads(protect_secret(self.path.read_bytes(),False))
            except (ValueError,OSError):raise Problem(500,'无法读取本机图床设置。') from None

    def public(self):return public_copy(self.cfg)

    def enabled(self):return self.cfg['provider']!='none'

    def update(self,body):
        value=object_only(body)
        with self.store.lock:
            cfg=copy.deepcopy(self.cfg)
            for field,valid in [('provider',('none','free',*CLOUDS)),('freeProvider',('auto','custom',*PRESETS)),('freeExpiry',('1h','12h','24h','72h'))]:
                if field in value:
                    if value[field] not in valid:raise Problem(400,'未知图床选项。')
                    cfg[field]=value[field]
            for k in ('imgbbKey','freeimageKey'):
                if k in value:cfg[k]=clean(value[k],4096)
            if 'removedFreeHosts' in value:
                removed=value['removedFreeHosts']
                if not isinstance(removed,list) or any(x not in PRESETS for x in removed):raise Problem(400,'图床名单无效。')
                cfg['removedFreeHosts']=list(dict.fromkeys(removed))
            if 'clouds' in value:
                for k,changes in object_only(value['clouds']).items():
                    if k not in CLOUDS:raise Problem(400,'未知云存储。')
                    changes=object_only(changes);old=cfg['clouds'][k];c=old.copy()
                    for name in ('region','bucket','accountId','pathPrefix','publicBaseUrl'):
                        if name in changes:c[name]=clean(changes[name],512)
                    if c['publicBaseUrl']:c['publicBaseUrl']=check_base(c['publicBaseUrl'])
                    if not re.fullmatch(r'[\w/-]{0,160}',c['pathPrefix']) or '//' in c['pathPrefix']:
                        raise Problem(400,'存储路径仅支持文字、数字、斜线、下划线与短横线。')
                    if 'signedUrlTtlHours' in changes:
                        ttl=changes['signedUrlTtlHours']
                        if type(ttl)!=int or not 1<=ttl<=168:raise Problem(400,'签名有效期为 1 至 168 个整小时。')
                        c['signedUrlTtlHours']=ttl
                    for name in ('accessKeyId','secretAccessKey','sessionToken'):
                        if (old.get('accountId'),old.get('bucket'),old.get('region'))!=(c['accountId'],c['bucket'],c['region']):c.pop(name,None)
                        if name in changes:c[name]=clean(changes[name],8192)
                    cfg['clouds'][k]=c
            if 'customHosts' in value:
                hosts=value['customHosts'];old={x['id']:x for x in cfg['customHosts']};new={}
                if not isinstance(hosts,list) or len(hosts)>50:raise Problem(400,'自定义图床数量过多。')
                for h in hosts:
                    h=object_only(h);id=clean(h.get('id',''))
                    if not re.fullmatch('[A-Za-z0-9_-]{1,64}',id) or id in new:raise Problem(400,'图床编号无效。')
                    row={'id':id, 'name':clean(h.get('name','自定义图床'),80), 'endpoint':check_base(h.get('endpoint','')),
                         'customFileField':clean(h.get('customFileField','file'),64),'customUrlPath':clean(h.get('customUrlPath',''),128),
                         'customAuthHeader':clean(h.get('customAuthHeader','Authorization'),64),'customAuthScheme':clean(h.get('customAuthScheme','Bearer'),64),
                         'formats':h.get('formats',FORMATS)}
                    if not re.fullmatch(r'[A-Za-z0-9_.-]+(?:\[\])?',row['customFileField']):raise Problem(400,'请输入合法的文件字段名。')
                    header=row['customAuthHeader']
                    if not re.fullmatch('[A-Za-z0-9-]+',header) or header.lower() in HEADERS_DENIED:raise Problem(400,'鉴权 Header 名称无效。')
                    if not isinstance(row['formats'],list) or any(v not in FORMATS for v in row['formats']):raise Problem(400,'素材格式无效。')
                    if row['customUrlPath'] and not re.fullmatch(r'[\w-]+(?:\[\d+\]|\.[\w-]+)*',row['customUrlPath']):raise Problem(400,'返回路径格式无效，例如 files[0].url。')
                    prev=old.get(id,{})
                    row['customToken']=clean(h['customToken'],8192) if 'customToken' in h else prev.get('customToken','') if prev.get('endpoint')==row['endpoint'] else ''
                    new[id]=row
                cfg['customHosts']=list(new.values())
            if 'activeCustomHostId' in value:cfg['activeCustomHostId']=clean(value['activeCustomHostId'],64)
            atomic_write(self.path,protect_secret(json_bytes(cfg),True));self.cfg=cfg
            return self.public()

    def validate_receipt(self,receipt,allow_pending):
        try:
            url,sha=check_link(receipt['url'],receipt['endpoint'],receipt['mime'],receipt['expected'],self.send)
        except Problem as exc:
            if exc.status!=502:raise
            if not allow_pending:
                raise Problem(502,'图床已接收素材，但直链未通过核验。'+str(exc)) from None
            rid=receipt['id']
            with self.store.lock:
                self.receipts[rid]=receipt
                while len(self.receipts)>24:self.receipts.pop(next(iter(self.receipts)))
            return {'ok':False,'pending':True,'receiptId':rid,'url':receipt['url'],'host':receipt['host'],
                    'bytes':receipt['expected']['length'],'mime':receipt['mime'],'message':str(exc)}
        with self.store.lock:self.receipts.pop(receipt['id'],None)
        return {'ok':True,'url':url,'host':receipt['host'],'readbackSha256':sha,
                'sha256':receipt['expected']['sha256'],'bytes':receipt['expected']['length'],'mime':receipt['mime']}

    def _upload(self,mime,raw,allow_pending=False):
        cfg=self.cfg;kind=cfg['provider'];send=self.send
        if kind=='none':raise Problem(409,'参考素材中转已关闭，请先在设置中选择图床。')
        if len(raw)>LIMIT:raise Problem(413,'单次图床上传限 64 MB。')
        ext=next((e for e,v in MIMES.items() if v==mime),None)
        if not ext:raise Problem(400,'不支持的中转素材格式。')
        name='reference-'+uuid.uuid4().hex+ext
        def verify(url,endpoint,label):
            url=address(url,endpoint)
            return self.validate_receipt({'id':secrets.token_hex(20),'at':time.monotonic(),'url':url,'endpoint':endpoint,
                                          'mime':mime,'host':label,'expected':fingerprint(mime,raw)},allow_pending)

        if kind in CLOUDS:
            endpoint,heads,url=signed_requests(kind,cfg['clouds'][kind],name,mime,raw)
            status,_,_=send('PUT',endpoint,heads,raw)
            if not 200<=status<300:raise Problem(502,f'对象存储返回 HTTP {status}，请检查密钥、区域和写权限。')
            return verify(url,endpoint,kind)
        def custom(h):
            if not h or not h['endpoint']:raise Problem(400,'请配置自定义图床上传地址。')
            if mime not in h['formats']:raise Problem(400,'自定义图床未启用该素材格式。')
            content,body=form(h['customFileField'],{},mime,raw,name);headers={'Content-Type':content}
            if h.get('customToken'):headers[h['customAuthHeader']]=(h['customAuthScheme']+' '+h['customToken']).strip()
            status,_,receipt=send('POST',h['endpoint'],headers,body)
            if not 200<=status<300:raise Problem(502,f'自定义图床返回 HTTP {status}。')
            try:
                text=receipt.decode('utf8','replace').strip()
                try:doc=json.loads(text)
                except ValueError:doc=text
                value=jsonval(doc,h['customUrlPath']) if h['customUrlPath'] else None
                if not h['customUrlPath']:
                    value=doc if isinstance(doc,str) else next((v for p in ('url','data.url','files[0].url','data[0].url','image.url','storage_url','link') if isinstance(v:=jsonval(doc,p),str)),None)
                if not isinstance(value,str) or not value.strip():raise Problem(502,'图床未返回可识别的文件链接，请核对 URL 路径。')
                url=parse.urljoin(h['endpoint'],value)
                return verify(url,h['endpoint'],h['name'])
            except Problem as exc:
                exc.upload_acknowledged=True
                raise
        pick=cfg['freeProvider']
        if pick=='custom':return custom(next((h for h in cfg['customHosts'] if h['id']==cfg['activeCustomHostId']),None))
        ids=[pick] if pick!='auto' else ['imgbb',*PRESETS]
        last=None
        for host in dict.fromkeys(ids):
            if host in cfg['removedFreeHosts'] or pick=='auto' and (host=='pixhost' or host in ('imgbb','freeimage') and not cfg.get(host+'Key')):continue
            acknowledged=False
            def track(method,url,headers,body,*args):
                nonlocal acknowledged
                response=send(method,url,headers,body,*args)
                if method in ('POST','PUT') and 200<=response[0]<300:acknowledged=True
                return response
            try:
                url=upload_free(host,cfg,mime,raw,name,track,form)
            except (ValueError,TypeError,Problem) as e:
                last=e if isinstance(e,Problem) else Problem(502,'免费图床的响应格式无效。')
                if acknowledged:raise last
                continue
            return verify(url,PRESETS[host][1],PRESETS[host][0])
        if pick=='auto':
            for h in cfg['customHosts']:
                if h['endpoint'] and mime in h['formats']:
                    try:return custom(h)
                    except Problem as e:
                        if getattr(e,'upload_acknowledged',False):raise
                        last=e
        if last:raise last
        raise Problem(409,'没有可用于该素材的图床，请在设置中选择或恢复提供方。')

    def test(self,body):
        data=object_only(body)
        if 'receiptId' in data:
            rid=data['receiptId']
            with self.store.lock:receipt=self.receipts.get(rid) if isinstance(rid,str) else None
            if not receipt or time.monotonic()-receipt['at']>3600:raise Problem(404,'此回执已经过期。')
            return self.validate_receipt(receipt,True)
        mime,raw=sample(data.get('format','png'))
        return self._upload(mime,raw,True)

    def upload_local(self,body):
        path=local_media(self.store,object_only(body).get('url'),tuple(MIMES))
        if path.stat().st_size>LIMIT:raise Problem(413,'素材超过 64 MB。')
        return self._upload(MIMES[path.suffix.lower()],path.read_bytes(),True)

    def reference(self,image,target=None):
        url=self._upload(*image)['url']
        if target and parse.urlsplit(url).hostname in LOCAL and parse.urlsplit(target).hostname not in LOCAL:
            raise Problem(400,'图床返回了本机回环链接，远端模型无法读取。请配置可公开访问的直链。')
        return url
