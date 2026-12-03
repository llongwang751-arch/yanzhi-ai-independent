"""Public file hosting API adapters. Uploads are selected explicitly in settings."""
import hashlib
import json
import re
from html.parser import HTMLParser
from urllib.parse import urlsplit, urlunsplit

from studio_store import Problem


# id -> (label, endpoint, file field, returned URL field, accepted URL host, max image MB)
PRESETS = {
    'litterbox':('Litterbox','https://litterbox.catbox.moe/resources/internals/api.php','fileToUpload','','litter.catbox.moe',0),
    'uguu':('Uguu','https://uguu.se/upload','files[]','files[0].url','*.uguu.se',0),
    'tempfile':('TempFile.org','https://tempfile.org/api/upload/local','files','','tempfile.org',0),
    'qurl':('qurl.sh','https://qurl.sh/','', 'url','qurl.sh',0),
    'anonhost':('AnonHost','https://anonhost.cc/api/upload','file','url','anonhost.cc',0),
    'tmp0':('tmp0.cc','https://tmp0.cc/api/v1/upload','file','','tmp0.cc',0),
    'aisense':('AI SENSE','https://aisenseapi.com/services/v1/storage','file','storage_url','aisenseapi.com',0),
    'puticu':('Put.icu','https://put.icu/upload/','','direct_url','put.icu',32),
    'datadrop':('Datadrop','https://datadrop.sh/','file','','datadrop.sh',10),
    'savedly':('SAVEDLY','https://savedly.net/api/upload','','url','savedly.net',32),
    'basepic':('BasePic','https://basepic.com/api/v1/images','image','image_url','basepic.com',16),
    'freeimage':('Freeimage.host','https://freeimage.host/api/1/upload','source','image.url','iili.io',32),
    'img402':('img402','https://img402.dev/api/free','image','url','i.img402.dev',10),
    'beacon':('Beacon','https://beacon.host/v1/publish','file','fileUrl','*.beacon.host',4),
    'pixhost':('Pixhost','https://api.pixhost.to/images','img','show_url','pixhost.to',10),
    'imgbb':('ImgBB','https://api.imgbb.com/1/upload','image','data.url','i.ibb.co',32)
}


def jsonval(doc, path):
    for key in re.sub(r'\[(\d+)\]',r'.\1',path).split('.'):
        if key.isdigit() and isinstance(doc,list) and int(key)<len(doc):
            doc=doc[int(key)]
        elif isinstance(doc,dict):
            doc=doc.get(key)
        else:
            return None
    return doc


def valid_link(url, suffix):
    if not isinstance(url,str):
        raise Problem(502,'图床未返回文件直链。')
    parts=urlsplit(url)
    host=parts.hostname or ''
    allowed=host==suffix or suffix.startswith('*.') and (host==suffix[2:] or host.endswith(suffix[1:]))
    if parts.scheme!='https' or not allowed or parts.username is not None or parts.password is not None or parts.port not in (None,443) or not parts.path.strip('/') or any(c.isspace() for c in url):
        raise Problem(502,'图床返回的链接与服务域名不匹配。')
    return url


class MediaTags(HTMLParser):
    def __init__(self):
        super().__init__(); self.tags=[]
    def handle_starttag(self,tag,attrs):
        if tag in ('img','source','audio','video','input'): self.tags.append((tag,dict(attrs)))


def upload_free(host, cfg, mime, raw, name, send, form):
    label,endpoint,field,path,domain,limit=PRESETS[host]
    if limit and (not mime.startswith('image/') or len(raw)>limit*1000000):
        raise Problem(400,label+' 不支持当前素材格式或大小。')
    fields={};headers={};method='POST'
    if host=='litterbox':fields={'reqtype':'fileupload','time':cfg['freeExpiry']}
    if host=='tempfile':fields={'expiryHours':'24'}
    if host=='basepic':fields={'expires_in_days':'1'}
    if host=='tmp0':fields={'expires':'1d'}
    if host=='pixhost':fields={'content_type':'0'}
    if host in ('imgbb','freeimage'):
        key=cfg.get(host+'Key','')
        if not key:raise Problem(400,'请填写 '+label+' 的 API Key。')
        fields={'key':key}
        if host=='freeimage':fields.update(action='upload',format='json')
    if field:
        content,blob=form(field,fields,mime,raw,name)
        headers['Content-Type']=content
    else:
        blob=raw;headers['Content-Type']=mime
        if host in ('qurl','puticu'):
            method='PUT';endpoint+=name
        if host=='qurl':headers.update({'X-TTL':cfg['freeExpiry'],'X-Downloads':'100','X-Format':'json'})
        if host=='puticu':headers.update({'Linx-Expiry':'86400','Accept':'application/json'})
        if host=='savedly':headers['X-Filename']=name
    code, _, receipt=send(method,endpoint,headers,blob)
    if not 200<=code<300:raise Problem(502,f'{label} 返回 HTTP {code}。')
    text=receipt.decode('utf8','replace').strip()
    if host=='litterbox':return valid_link(text,domain)
    if host=='datadrop':
        m=re.search(r'URL:\s*(https://datadrop\.sh/[A-Za-z0-9]+)',text)
        if not m:raise Problem(502,'Datadrop 未返回文件编号。')
        return valid_link(m[1]+'/download',domain)
    try: data=json.loads(text)
    except ValueError:raise Problem(502,label+' 回执格式错误。') from None
    if not isinstance(data,dict):raise Problem(502,label+' 回执格式错误。')
    if host=='tempfile':
        id=jsonval(data,'files[0].id')
        if not isinstance(id,str) or not re.fullmatch('[A-Za-z0-9_-]+',id):raise Problem(502,'TempFile 未返回文件编号。')
        return 'https://tempfile.org/'+id+'/download'
    if host=='tmp0':
        fid=data.get('fileId')
        if not isinstance(fid,str) or not re.fullmatch('[A-Za-z0-9_-]+',fid):raise Problem(502,'tmp0 未返回文件编号。')
        status,_,response=send('POST','https://tmp0.cc/api/v1/signed/generate',{'Content-Type':'application/json'},json.dumps(dict(fileId=fid,ttl=86400,oneTimeUse=False,ipBinding=False)).encode())
        try:res=json.loads(response)
        except ValueError:res={}
        if status!=200 or res.get('fileId')!=fid or res.get('oneTimeUse') is not False or res.get('ipBound') is not False:raise Problem(502,'tmp0 未生成可复用的链接。')
        return valid_link(res.get('signedUrl'),domain)
    link=valid_link(jsonval(data,path),domain)
    if host=='qurl':
        if data.get('password_protected') is not False or data.get('size_bytes')!=len(raw):raise Problem(502,'qurl 未返回本次上传的公开文件。')
        p=urlsplit(link);return urlunsplit((p.scheme,p.netloc,p.path,'raw=true',''))
    if host=='puticu' and data.get('sha256sum')!=hashlib.sha256(raw).hexdigest():raise Problem(502,'Put.icu 文件摘要不一致。')
    if host=='savedly':
        fid=data.get('id')
        if not isinstance(fid,str) or not re.fullmatch('[A-Za-z0-9_-]+',fid) or data.get('name')!=name or data.get('protected') is not False or data.get('size')!=len(raw) or link!='https://savedly.net/f/'+fid:
            raise Problem(502,'SAVEDLY 未确认本次上传。')
        status,meta,_=send('HEAD','https://savedly.net/api/stream/'+fid,{},None)
        if status not in (301,302,307,308) or meta.get('location')!='https://cdn.savedly.net/'+fid:raise Problem(502,'SAVEDLY 未提供文件直链。')
        return meta['location']
    if host in ('pixhost','anonhost'):
        status,_,page=send('GET',link,{},None)
        if status!=200:raise Problem(502,'图床分享页不可读。')
        tags=MediaTags();tags.feed(page.decode('utf8','replace'))
        for tag,at in tags.tags:
            url=at.get('src','')
            if (host=='pixhost' and tag=='img' and at.get('id')=='image' and re.fullmatch(r'https://img\d+\.pixhost\.to/images/\d+/[^/?]+',url) and urlsplit(url).path[8:]==urlsplit(link).path[6:]):
                return url
            if host=='anonhost' and re.fullmatch(r'https://r2\.anonhost\.cc/[A-Za-z0-9_-]+\.[A-Za-z0-9]+',url) and urlsplit(url).path.split('.')[0]==urlsplit(link).path=='/'+str(data.get('id')):
                return url
        raise Problem(502,'图床没有返回本次上传的原文件链接。')
    return link
