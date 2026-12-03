"""Object-storage PUT authentication and limited-time GET URLs."""
import datetime as dt
import hashlib
import hmac
import re
from urllib.parse import quote, urlencode

from studio_store import Problem


def digest(raw):
    return hashlib.sha256(raw if isinstance(raw, bytes) else raw.encode()).hexdigest()


def query(values):
    return urlencode(sorted(values.items()), quote_via=quote, safe='-_.~')


def signed_requests(kind, config, name, mime, raw, now=None):
    now = (now or dt.datetime.now(dt.timezone.utc)).astimezone(dt.timezone.utc)
    bucket, region = config['bucket'], config['region']
    if not re.fullmatch(r'[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]', bucket) or '..' in bucket:
        raise Problem(400, '请填写有效的 Bucket 名称。')
    if kind != 'cloudflare-r2' and not re.fullmatch(r'[a-z0-9-]{2,40}', region):
        raise Problem(400, '请填写存储桶所在的 Region。')
    if not config.get('accessKeyId') or not config.get('secretAccessKey'):
        raise Problem(400, '请配置该存储桶的 Access Key ID 与 Secret Access Key。')
    key = '/'.join(x for x in [config['pathPrefix'].strip('/'), now.strftime('%Y/%m/%d'), name] if x)
    path = '/' + quote(key, safe='/-_.~')
    kid, secret, token = config['accessKeyId'], config['secretAccessKey'], config.get('sessionToken','')
    ttl = config['signedUrlTtlHours'] * 3600
    if kind == 'aliyun-oss':
        region = region.removeprefix('oss-')
        host = f'{bucket}.oss-{region}.aliyuncs.com'
        url = 'https://' + host + path
        day = now.strftime('%Y%m%d')
        stamp = now.strftime('%Y%m%dT%H%M%SZ')
        scope = day+'/'+region+'/oss/aliyun_v4_request'
        hkey = ('aliyun_v4'+secret).encode()
        for item in (day,region,'oss','aliyun_v4_request'):
            hkey = hmac.digest(hkey,item.encode(),'sha256')
        def oss_signature(verb, fields, params):
            field_lines = ''.join(k+':'+fields[k].strip()+'\n' for k in sorted(fields))
            canonical = '\n'.join((verb,'/'+bucket+path,params,field_lines,'host','UNSIGNED-PAYLOAD'))
            message = '\n'.join(('OSS4-HMAC-SHA256',stamp,scope,digest(canonical)))
            return hmac.digest(hkey,message.encode(),'sha256').hex()
        headers = {'content-type':mime,'host':host,'x-oss-content-sha256':'UNSIGNED-PAYLOAD','x-oss-date':stamp}
        if token:headers['x-oss-security-token']=token
        put = oss_signature('PUT',headers,'')
        headers['Authorization']=f'OSS4-HMAC-SHA256 Credential={kid}/{scope},AdditionalHeaders=host,Signature={put}'
        args = {'x-oss-signature-version':'OSS4-HMAC-SHA256','x-oss-credential':kid+'/'+scope,
                'x-oss-date':stamp,'x-oss-expires':str(ttl),'x-oss-additional-headers':'host'}
        if token:args['x-oss-security-token']=token
        encoded=query(args)
        signed=url+'?'+encoded+'&x-oss-signature='+oss_signature('GET',{'host':host},encoded)
    else:
        if kind == 'aws-s3':
            # Path style keeps dotted bucket names within the AWS TLS certificate.
            host = f's3.{region}.amazonaws.com'
            uri = '/' + bucket + path
        elif kind == 'cloudflare-r2':
            account = config['accountId']
            if not re.fullmatch('[0-9a-fA-F]{32}', account):
                raise Problem(400, 'Cloudflare Account ID 应为 32 位十六进制字符。')
            host, region, uri = account+'.r2.cloudflarestorage.com', 'auto', '/'+bucket+path
        else:
            host, uri = f'{bucket}.cos.{region}.myqcloud.com', path
        url = 'https://' + host + uri
        date = now.strftime('%Y%m%d'); stamp = now.strftime('%Y%m%dT%H%M%SZ')
        scope = f'{date}/{region}/s3/aws4_request'
        hkey = ('AWS4'+secret).encode()
        for field in (date,region,'s3','aws4_request'):
            hkey = hmac.digest(hkey, field.encode(), 'sha256')
        def signature(method, fields, signed_query, payload):
            names = ';'.join(sorted(fields))
            canon = '\n'.join([method,uri,signed_query,''.join(k+':'+fields[k].strip()+'\n' for k in sorted(fields)),names,payload])
            message = '\n'.join(['AWS4-HMAC-SHA256',stamp,scope,digest(canon)])
            return hmac.digest(hkey,message.encode(),'sha256').hex()
        payload = digest(raw)
        headers = {'content-type':mime,'host':host,'x-amz-date':stamp,'x-amz-content-sha256':payload}
        if token:
            headers['x-amz-security-token'] = token
        names = ';'.join(sorted(headers))
        sig = signature('PUT',headers,'',payload)
        headers['Authorization'] = f'AWS4-HMAC-SHA256 Credential={kid}/{scope}, SignedHeaders={names}, Signature={sig}'
        fields = {'X-Amz-Algorithm':'AWS4-HMAC-SHA256','X-Amz-Credential':kid+'/'+scope,
                  'X-Amz-Date':stamp,'X-Amz-Expires':str(ttl),'X-Amz-SignedHeaders':'host'}
        if token:
            fields['X-Amz-Security-Token'] = token
        encoded = query(fields)
        signed = url + '?' + encoded + '&X-Amz-Signature=' + signature('GET',{'host':host},encoded,'UNSIGNED-PAYLOAD')
    public = config.get('publicBaseUrl','').rstrip('/')
    return url, headers, public + path if public else signed
