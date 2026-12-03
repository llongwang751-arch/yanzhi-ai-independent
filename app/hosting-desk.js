(function(){
'use strict';
const names={none:'关闭',free:'免费图床','aliyun-oss':'阿里云 OSS','tencent-cos':'腾讯云 COS','cloudflare-r2':'Cloudflare R2','aws-s3':'AWS S3'};
const grouped={'图片':['image/png','image/jpeg','image/webp','image/gif','image/avif'],'音频':['audio/wav','audio/mpeg','audio/mp4','audio/aac','audio/flac','audio/ogg','audio/webm'],'视频':['video/mp4','video/quicktime','video/webm']};
const formats={'image/jpeg':'JPG / JPEG','audio/mpeg':'MP3','audio/mp4':'M4A','video/quicktime':'MOV'};
const requests=new WeakMap();
async function open(el,a){
 const mark={};requests.set(el,mark);
 async function call(path,method,body){
  const opts=method?{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:undefined;
  return (await a.req('/api/hosting/'+path,opts)).json();
 }
 let config=await call('config'),kind='png',busy=false,feedback='',result=null;
 let official=null,officialDraft=null;
 async function officialRequest(action){
  const body=action==='edit'?{action,expected:official,...officialDraft}:{action};
  const response=await a.req('/api/account/hosting',a.json('POST',body));
  official=await response.json();officialDraft={enabled:official.enabled,fallback:official.fallback};
  feedback=action==='edit'?'已写入原厂界面，请在原厂核对后点击「保存设置」。':'已读取原厂当前图床选项。';
 }
 if(requests.get(el)!==mark)return;
 const esc=a.esc;
 const attr=v=>esc(String(v??''));
 function currentHost(){return config.customHosts.find(h=>h.id===config.activeCustomHostId)}
 function group(key,rows,val){
  return '<div class="hd-choice" data-hd-group="'+key+'" role="group">'+rows.map(([id,text])=>'<button type="button" data-hd-choice="'+key+'" data-id="'+attr(id)+'" aria-pressed="'+(id===val)+'">'+attr(text)+'</button>').join('')+'</div>';
 }
 function field(key,label,source,placeholder='',type='text',wide=false){
  const secret=type==='password', stored=source['has'+key[0].toUpperCase()+key.slice(1)];
  return '<label class="field '+(wide?'hd-wide':'')+'">'+attr(label)+'<input data-hd-field="'+key+'" type="'+type+'" value="'+attr(source[key]??'')+'" placeholder="'+attr(secret&&stored?'已保存 · 留空保留现有值':placeholder)+'" '+(secret?'autocomplete="new-password"':'')+(type==='number'?' min="1" max="168" step="1"':'')+'></label>'+
   (secret&&stored?'<button type="button" class="hd-clear" data-hd-clear="'+key+'">清除已存的'+attr(label)+'</button>':'');
 }
 function render(){
  const isFree=config.provider==='free',cloud=config.clouds[config.provider],selected=currentHost();
  const btn=(id,title,css='')=>'<button type="button" class="btn '+css+'" data-hd="'+id+'">'+title+'</button>';
  const custom=isFree&&config.freeProvider==='custom';
  let html='<header class="hd-head"><div><div class="eyebrow">Media Hosting</div><h2>参考素材中转</h2></div><div>'+btn('test','测试上传')+btn('save','保存','primary')+'</div></header><fieldset class="hd-fields" '+(busy?'disabled':'')+'><div class="hd-label">图床类型</div>'+group('provider',Object.entries(names),config.provider);
  if(config.provider==='none'){
   html+='<section class="hd-state"><b>通用渠道中转已关闭</b><span>通用视频 API 将继续使用原始参考素材。</span></section>';
  }else if(isFree){
   html+='<div class="hd-label">免费图床</div>'+group('freeProvider',[['auto','自动选择'],...config.presets.filter(x=>!config.removedFreeHosts.includes(x.id)).map(x=>[x.id,x.name]),['custom','自定义']],config.freeProvider);
   if(custom){
    html+='<div class="hd-label">我的图床</div>'+group('host',config.customHosts.map(x=>[x.id,x.name]),config.activeCustomHostId)+btn('add','添加图床');
    if(selected){
     html+='<div class="hd-grid">'+field('name','图床名称',selected,'例如：我的备用图床','text',true)+field('endpoint','上传地址',selected,'https://example.com/api/upload','url',true)+field('customFileField','文件字段名',selected,'file')+field('customUrlPath','返回 URL 路径',selected,'data.url 或 files[0].url')+field('customAuthHeader','鉴权 Header',selected,'Authorization')+field('customAuthScheme','鉴权前缀',selected,'Bearer')+field('customToken','Token（可选）',selected,'可选','password',true)+'</div><div class="hd-label">允许上传的格式</div>';
     for(const [title,types] of Object.entries(grouped))html+='<div class="hd-formats"><b>'+title+'</b>'+types.map(t=>'<label><input type="checkbox" data-hd-mime="'+t+'" '+(selected.formats.includes(t)?'checked':'')+'>'+attr(formats[t]||t.split('/')[1].toUpperCase())+'</label>').join('')+'</div>';
     html+=btn('delete','删除此图床');
    }
    html+='<details><summary>填写示例与接口要求</summary><p>上传使用 POST multipart/form-data。支持文本直链、嵌套 JSON 和数组字段。服务需返回可免登录读取的原文件链接。</p></details>';
   }
   if(['litterbox','qurl'].includes(config.freeProvider))html+='<label class="field">文件有效期<select data-hd-field="freeExpiry">'+[1,12,24,72].map(n=>'<option value="'+n+'h" '+(config.freeExpiry===n+'h'?'selected':'')+'>'+n+' 小时</option>').join('')+'</select></label>';
   if(['imgbb','freeimage'].includes(config.freeProvider))html+=field(config.freeProvider+'Key',config.freeProvider==='imgbb'?'ImgBB API Key':'Freeimage.host API Key',config,'自己的服务端 API Key','password');
   if(!custom)html+='<section class="hd-state"><b>免费公共中转</b><span>所选参考素材会上传至此服务。自动选择会按可用顺序尝试其他图床。</span></section>';
   html+='<details><summary>管理免费图床（可用 '+(config.presets.length-config.removedFreeHosts.length)+' 家，已删除 '+config.removedFreeHosts.length+' 家）</summary><ul class="hd-presets">'+config.presets.map(v=>'<li>'+attr(v.name)+'<button type="button" class="btn" data-hd-toggle="'+v.id+'">'+(config.removedFreeHosts.includes(v.id)?'恢复':'删除')+'</button></li>').join('')+'</ul></details>';
  }else if(cloud){
   html+='<div class="hd-grid">'+(config.provider==='cloudflare-r2'?field('accountId','Account ID',cloud,'Cloudflare Account ID'):'')+field('bucket','Bucket',cloud,config.provider==='tencent-cos'?'bucket-appid':'存储桶名称')+(config.provider!=='cloudflare-r2'?field('region','Region',cloud,{'aliyun-oss':'cn-hangzhou','tencent-cos':'ap-guangzhou','aws-s3':'us-east-1'}[config.provider]):'')+field('accessKeyId','Access Key ID',cloud,'','password')+field('secretAccessKey','Secret Access Key',cloud,'','password')+field('sessionToken','Session Token（可选）',cloud,'','password',true)+field('publicBaseUrl','公开访问域名（可选）',cloud,'https://cdn.example.com；留空使用限时签名 URL','url',true)+field('pathPrefix','存储路径',cloud,'video-api')+field('signedUrlTtlHours','签名有效期（小时）',cloud,'1–168','number')+'</div>';
  }
  if(config.provider!=='none'){
   html+='<div class="hd-label">测试样本</div>'+group('format',[['png','图片 PNG'],['wav','音频 WAV'],['mp4','视频 MP4']],kind)+'<p>测试上传使用本机生成的示例。生成视频或通过公开链接插件出图时，使用当前图床中转所选参考素材。</p>'+btn('upload','选择本地文件并上传')+'<input type="file" data-hd-file hidden accept="image/*,audio/*,video/*">';
  }
  if(result)html+='<label class="field">'+(result.pending?'图床返回链接（待核验）':'文件直链（免登录）')+'<input readonly data-hd-url aria-label="文件直链" value="'+attr(result.url)+'"></label><div class="hd-actions">'+(result.pending?btn('verify','仅重新核验直链'):'')+btn('copy','复制直链')+'<a href="'+attr(result.url)+'" target="_blank" rel="noopener noreferrer">打开文件</a></div>';
  const read=official!==null,enabled=officialDraft?.enabled||false,fallback=officialDraft?.fallback||false;
  const toggle=(key,label,value,disabled)=>'<label class="hd-builtin-switch"><span>'+label+'</span><input role="switch" type="checkbox" data-official-toggle="'+key+'" '+(value?'checked ':'')+(disabled?'disabled':'')+'></label>';
  html+='<section class="hd-builtin"><h3>内置模型上传</h3><div class="hd-builtin-controls">'+toggle('enabled','使用本机免费图床',enabled,!read)+toggle('fallback','内置服务器兜底',fallback,!read||!enabled)+(read&&enabled?'<label>优先图床<button type="button" class="btn" data-hd="official-priority">'+attr(official.preferred||'在原厂选择')+' ▾</button></label>':'')+'</div><p>'+(!read?'读取原厂客户端的当前选项后可以编辑。':enabled?(fallback?'先尝试免费图床，失败时使用内置服务器。':'仅使用原厂所选的免费图床。'):'内置模型使用原厂上传流程。')+'</p><div class="hd-builtin-actions">'+btn('official-inspect',read?'重新读取原厂选项':'读取原厂选项')+(read?btn('official-edit','写入原厂并核对保存'):'')+'</div></section>';
  html+='</fieldset><div class="hd-status" role="status">'+attr(feedback)+'</div>';
  el.classList.add('hosting-desk');el.innerHTML=html;
  el.querySelector('[data-hd=test]').disabled=busy||config.provider==='none';
  el.querySelector('[data-hd=save]').disabled=busy;
 }
 function configTarget(key){
  if(key==='imgbbKey'||key==='freeimageKey'||key==='freeExpiry')return config;
  if(config.provider==='free')return currentHost();return config.clouds[config.provider];
 }
 function save(){return call('config','PUT',config).then(value=>{config=value})}
 async function perform(task){
  if(busy)return;busy=true;feedback='正在处理…';render();
  try{await task()}catch(e){feedback=e.message||'图床操作失败';result=null}
  finally{busy=false;if(requests.get(el)===mark&&el.isConnected)render()}
 }
 el.oninput=e=>{
  const n=e.target,k=n.dataset.hdField;
  if(k){const target=configTarget(k);if(target)target[k]=n.type==='number'?Number(n.value):n.value;}
 };
 el.onchange=e=>{
  const officialKey=e.target.dataset.officialToggle;
  if(officialKey&&officialDraft){officialDraft[officialKey]=e.target.checked;render();return;}
  const file=e.target.files?.[0];
  if(e.target.hasAttribute('data-hd-file')&&file){
   perform(async()=>{await save();const upload=await(await a.req('/api/media',{method:'POST',headers:{'Content-Type':file.type||'application/octet-stream'},body:file})).json();result=await call('upload','POST',{url:upload.url});feedback=result.pending?'图床已接收素材。'+result.message:'上传成功 · '+result.host;});
  }
  const type=e.target.dataset.hdMime,host=currentHost();
  if(type&&host)host.formats=e.target.checked?[...new Set([...host.formats,type])]:host.formats.filter(v=>v!==type);
 };
 el.onclick=e=>{
  const n=e.target.closest('button');if(!n||busy)return;
  const k=n.dataset.hdChoice,id=n.dataset.id,action=n.dataset.hd;
  if(k){
   if(k==='format')kind=id;else if(k==='host')config.activeCustomHostId=id;else config[k]=id;
   feedback='';result=null;render();return;
  }
  if(n.dataset.hdClear){const key=n.dataset.hdClear;const tgt=configTarget(key);tgt[key]='';tgt['has'+key[0].toUpperCase()+key.slice(1)]=false;render();return;}
  if(n.dataset.hdToggle){
   const key=n.dataset.hdToggle,old=config.removedFreeHosts;
   if(!old.includes(key)&&!window.confirm('从可用图床中删除 '+key+'？'))return;
   config.removedFreeHosts=old.includes(key)?old.filter(x=>x!==key):[...old,key];if(config.freeProvider===key)config.freeProvider='auto';render();return;
  }
  if(action==='add'){
   const id=crypto.randomUUID();
   config.customHosts.push({id,name:'图床 '+(config.customHosts.length+1),endpoint:'',customFileField:'file',customUrlPath:'',customAuthHeader:'Authorization',customAuthScheme:'Bearer',formats:[...config.formats]});config.activeCustomHostId=id;render();return;
  }
  if(action==='delete'&&currentHost()&&window.confirm('删除「'+currentHost().name+'」？')){
   config.customHosts=config.customHosts.filter(x=>x.id!==config.activeCustomHostId);config.activeCustomHostId=config.customHosts[0]?.id||'';render();return;
  }
  if(action?.startsWith('official-')){perform(()=>officialRequest(action.slice(9)));return;}
  if(action==='save')perform(async()=>{await save();feedback='图床设置已保存';});
  if(action==='test')perform(async()=>{await save();result=await call('test','POST',{format:kind});feedback=result.pending?'图床已接收素材。'+result.message:'可用 · '+result.host+' · '+result.bytes+' 字节';});
  if(action==='verify'&&result?.receiptId)perform(async()=>{result=await call('test','POST',{receiptId:result.receiptId});feedback=result.pending?'已上传，文件直链仍待核验。'+result.message:'直链验证成功 · '+result.host+' · '+result.bytes+' 字节';});
  if(action==='upload')el.querySelector('[data-hd-file]').click();
  if(action==='copy'&&result){navigator.clipboard.writeText(result.url).then(()=>a.notify('已复制直链')).catch(()=>{el.querySelector('[data-hd-url]').select()});}
 };
 render();
}
window.HostingDesk={open};
})();
