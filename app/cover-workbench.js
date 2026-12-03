(function CoverWorkbench(){
'use strict';
const genres = ["都市逆袭", "战神赘婿", "神豪系统", "玄幻升级", "都市修仙", "规则怪谈", "悬疑灵异", "权谋官场", "历史争霸", "末世求生", "重生回归", "高武世界", "复仇虐渣", "甜宠婚恋", "马甲大佬", "豪门恩怨", "重生逆袭", "穿越宫斗", "闪婚隐婚", "团宠萌宝", "替身破镜", "年代生活", "悬疑情感", "天降暖婚", "科幻未来", "东方幻想", "青春校园", "末日灾变"];
const styles = {"auto": "智能匹配", "heroic-low": "热血仰视", "neon-rain": "霓虹雨夜", "battlefield-epic": "战场史诗", "ink-wuxia": "水墨武侠", "dark-mystery": "悬疑暗调", "scifi-tech": "科幻机能", "wasteland": "末世废土", "soft-romance": "唯美柔光", "ancient-guofeng": "古风意境", "sweet-warm": "甜宠暖阳", "noble-cool": "豪门冷艳", "fantasy-dream": "幻梦绮丽", "campus-youth": "青春校园", "esports-glory": "电竞赛场", "food-smoke": "烟火市井", "rural-idyll": "田园种田", "officialdom-court": "官场权谋", "cosmic-horror": "诡秘克苏鲁", "folk-ghost": "民俗志怪", "infinite-flow": "无限流", "beast-tamer": "御兽羁绊", "era-nostalgia": "年代怀旧", "sports-blood": "体育热血", "family-warm": "萌宝温馨"};
const positions = {"top": "顶部", "center": "居中", "bottom": "底部", "vertical-left": "左侧竖排", "vertical-right": "右侧竖排"};
const ratios = {"3:4": "竖版", "2:3": "竖版", "4:5": "竖版", "9:16": "竖屏", "1:1": "方形", "4:3": "横版", "3:2": "横版", "16:9": "横屏", "21:9": "超宽"};
const referenceTypes={character:'人物',scene:'场景',prop:'道具',style:'画风'};
const defaults={title:'',storyIdea:'',genre:'都市逆袭',style:'auto',customStyle:'',titlePosition:'top',ratio:'3:4',references:[],selectedId:''};
const MB=1024*1024;
let active=null, generating=false;
function loaded(src){return new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(new Error('无法读取图片'));image.src=src;});}
function blob(canvas,type='image/png',quality){return new Promise((resolve,reject)=>canvas.toBlob(data=>data?resolve(data):reject(Error('图片编码失败')),type,quality));}
async function upload(a,data){const result=await(await a.req('/api/media',{method:'POST',headers:{'Content-Type':data.type},body:data})).json();if(!a.assetUrl(result.url))throw Error('未收到本地素材地址');return result.url;}
function open(root,a,openOffline){
 const e=a.esc;
 const glyphs={download:'Download','rotate-clockwise':'RefreshLeft',upload:'UploadFilled',plus:'Plus',pencil:'MagicStick',trash:'Delete',photo:'Picture',x:'Close',clock:'Clock'};
 const icons=new Map();
 function icon(id){
  if(!icons.has(id)){
   const host=document.createElement('span');
   Vue.render(Vue.h(ElementPlusIconsVue[glyphs[id]]),host);
   icons.set(id,'<i class="el-icon" aria-hidden="true">'+host.innerHTML+'</i>');
   Vue.render(null,host);
  }
  return icons.get(id);
 }
 const field=(key,label,placeholder,max,count=false)=>`<div class="cv-input-host" data-cover-key="${e(key)}" data-label="${e(label)}" data-hint="${e(placeholder)}" data-limit="${max}" data-count="${count}"></div>`;
 const btn=(act,text,ic='',cls='',extra='')=>`<button type="button" class="el-button ${cls}" data-cv="${act}" ${extra}>${ic?icon(ic):''}<span>${text}</span></button>`;
 const tags=(key,options)=>`<div class="cover-studio-genre-grid">${Object.entries(options).map(([value,name])=>`<button type="button" class="cover-studio-genre-option" data-cv-option="${key}" data-value="${e(value)}">${e(name)}</button>`).join('')}</div>`;
 const label=(name,help)=>`<div class="cover-studio-section-label"><span>${name}</span>${help?`<small>${help}</small>`:''}</div>`;
 const legacy=a.state.settings.freeCover?.coverDraft||{};
 const migrated={title:legacy.title||'',storyIdea:String(legacy.prompt||'').slice(0,1200),genre:legacy.genre||defaults.genre,customStyle:legacy.style||'',ratio:ratios[legacy.ratio]?legacy.ratio:defaults.ratio,references:legacy.references||[]};
 const state=a.state.settings.coverWorkbench||=( {...defaults,...migrated,history:[]} );
 if(!Array.isArray(state.history))state.history=[];if(!Array.isArray(state.references))state.references=[];
 state.references=state.references.map(x=>typeof x==='string'?{url:x,name:'参考图'}:x).filter(x=>a.assetUrl(x?.url)).slice(0,9).map(x=>({...x,id:x.id||crypto.randomUUID(),referenceType:referenceTypes[x.referenceType]?x.referenceType:'character'}));
 let timer=0,pending=false,reading=false,disposeOffline=null;
 const save=()=>{pending=false;clearTimeout(timer);return a.save().catch(err=>a.notify(err.message));};
 const changed=()=>{pending=true;clearTimeout(timer);timer=setTimeout(save,380);};
 const shell=root.closest('.studio-shell');shell?.classList.add('is-cover');
 root.innerHTML=`<section class="cover-studio cv-workbench"><main class="cover-studio-workbench"><section class="cover-studio-preview-panel"><header class="cover-studio-panel-head"><div><span class="cover-studio-overline">Preview</span><h2>封面预览</h2></div><span class="cover-studio-ratio-tag" data-cv-ratio></span></header>
 <div class="cover-studio-preview-wrap"><div class="cover-studio-preview-halo"></div><div class="cover-studio-preview" data-cv-preview></div></div>
 <div class="cover-studio-preview-footer"><div class="cover-studio-preview-caption"><span class="cover-studio-overline">Generated cover</span><h3 data-cv-caption></h3><p data-cv-caption-note></p></div>${btn('download','下载 PNG','download','is-plain cover-studio-download')}</div>
 <div class="cover-studio-preview-stats"><span><b data-cv-ratio></b><small>当前画幅</small></span><span><b data-cv-total></b><small>参考素材</small></span><span><b>PNG</b><small>导出格式</small></span></div></section>
 <section class="cover-studio-controls"><header class="cover-studio-controls-head"><div><span class="cover-studio-overline">Create</span><h2>生成设置</h2></div><div class="cover-studio-controls-actions">${btn('clear','一键清空','rotate-clockwise','is-text cover-studio-clear-form','title="清空当前生成设置"')}<span class="cover-studio-step-label">01 / 02</span></div></header>
 <div class="cover-studio-control-section">${label('封面信息')}<div class="cover-studio-title-fields"><label><span>封面标题 <small>可选 · 会写入画面艺术字</small></span>${field('title','封面标题','例如：无儿无女？我的遗产你们别惦记',80)}</label></div>${field('storyIdea','故事想法 / 小说简介','故事想法 / 小说简介（可选）：例如，退役刑警追查妹妹失踪案，每接近真相就会失去一名证人。',1200,true)}</div>
 <div class="cover-studio-control-section cover-studio-genre-section">${label('题材类型','选择一个最接近的方向，也可以在下方输入自定义类型')}${tags('genre',Object.fromEntries(genres.map(g=>[g,g])))}${field('genre','自定义题材','自定义题材，例如：赛博朋克悬疑、东方志怪爱情',80)}</div>
 <div class="cover-studio-control-section cover-studio-genre-section">${label('风格方向','智能匹配按题材选构图与光效；也可以指定风格，或在下方自定义描述')}${tags('style',styles)}${field('customStyle','自定义风格','自定义风格（可选）：描述画面风格，例如“敦煌壁画色调的神佛对峙，金箔质感”，填写后优先于上方选项',200,true)}</div>
 <div class="cover-studio-control-section cover-studio-genre-section">${label('书名位置','书名艺术字在封面上的排版位置，竖排为传统中式从上到下')}${tags('titlePosition',positions)}</div>
 <div class="cover-studio-control-section">${label('画面比例','选择适合发布平台的构图')}<div class="cover-studio-ratio-grid">${Object.entries(ratios).map(([v,name])=>`<button type="button" class="cover-studio-ratio-option" data-cv-option="ratio" data-value="${v}"><i style="aspect-ratio:${v.replace(':',' / ')}"></i><span>${v}</span><small>${name}</small></button>`).join('')}</div></div>
 <div class="cover-studio-control-section cover-studio-reference-section"><div class="cover-studio-section-label"><div><span>本地参考图</span><small>人物、场景、道具或画风 · 最多 9 张</small></div><b data-cv-reference-count></b></div><div class="cover-studio-dropzone"><div class="cover-studio-upload-icon">${icon('upload')}</div><div class="cover-studio-drop-copy"><b>拖入图片，或从电脑选择</b><small>PNG、JPG、WebP 等常见格式，原图不超过 50 MB，保留原始分辨率</small></div>${btn('pick','添加图片','plus','el-button--primary is-plain')}<input type="file" accept="image/*,.png,.jpg,.jpeg,.jfif,.webp,.gif,.bmp,.avif" multiple hidden data-cv-files></div><div class="cover-studio-local-grid" data-cv-references></div></div>
 <footer class="cover-studio-generate-bar"><div><span class="cover-studio-generate-status"><i></i><b data-cv-status></b></span><small data-cv-hint></small></div>${btn('generate','生成封面','pencil','el-button--primary el-button--large cover-studio-generate-button')}</footer></section></main>
 <section class="cover-studio-history" aria-labelledby="cover-history-title"><header class="cover-studio-history-head"><div><span class="cover-studio-overline">Archive</span><h2 id="cover-history-title">历史生成</h2><p>每次成功生成的封面都会保存在这里，可重新预览或下载。</p></div>${btn('clear-history','清空历史','trash','is-text el-button--danger')}</header><div data-cv-history></div></section></section>
 <details class="cv-offline"><summary>项目封面与本地排版</summary><div class="cv-offline-main"></div></details>`;
 const area=root.querySelector('.cv-workbench'),$=q=>area.querySelector(q),all=q=>Array.from(area.querySelectorAll(q));
 const inputs=Vue.shallowReactive({disabled:false});
 const inputApps=all('[data-cover-key]').map(host=>{
  const {coverKey:key,label,hint,limit,count}=host.dataset;
  const multiline=key==='storyIdea';
  inputs[key]=state[key]||'';
  const app=Vue.createApp({render:()=>Vue.h(ElementPlus.ElInput,{
   modelValue:inputs[key],type:multiline?'textarea':'text',rows:multiline?3:undefined,
   maxlength:Number(limit),clearable:!multiline,showWordLimit:count==='true',
   disabled:inputs.disabled,placeholder:hint,'aria-label':label,
   'onUpdate:modelValue':value=>{state[key]=value;changed();refresh();}
  })});
  app.mount(host);
  host.querySelector('input, textarea').dataset.cvField=key;
  return app;
 });
 const official=document.createElement('details');official.className='cv-official-settings';
 official.innerHTML=`<summary>原厂账号生成封面</summary><div class="cv-official-body"><p>把当前封面草稿送到官方客户端。在官方窗口确认账号、计价和模型并点击生成，保存图片后可在此收回成图。</p><div class="actions"><button type="button" class="btn" data-official-send>预检并送入原厂封面</button><button type="button" class="btn" data-official-copy>复制草稿</button><button type="button" class="btn" data-official-receive>从本机收回成图</button><input type="file" hidden data-official-file accept="image/png,image/jpeg,image/webp"></div><p role="status" data-official-note></p></div>`;
 const extensions=document.createElement('dialog');extensions.className='cv-extensions';
 const dismiss=document.createElement('button');dismiss.type='button';dismiss.textContent='关闭';dismiss.onclick=()=>extensions.close();
 extensions.append(dismiss,official,root.querySelector('.cv-offline'));root.append(extensions);
 const more=document.createElement('button');more.type='button';more.className='el-button is-text';more.textContent='更多工具';more.onclick=()=>extensions.showModal();
 area.querySelector('.cover-studio-controls-actions').prepend(more);
 const officialNote=official.querySelector('[data-official-note]'),sendOfficial=official.querySelector('[data-official-send]');
 const officialDraft=()=>({title:state.title||'',story:state.storyIdea||'',genre:state.genre||'',custom:state.customStyle||'',style:styles[state.style]||'智能匹配',ratio:state.ratio||'3:4',position:positions[state.titlePosition]||'顶部'});
 const draftText=d=>['封面标题：'+d.title,'故事简介：'+d.story,'题材：'+d.genre,'画风：'+(d.custom||d.style),'画面比例：'+d.ratio,'书名位置：'+d.position].join('\n');
 const transfer=async(action,draft,ticket='')=>(await a.req('/api/account/cover',a.json('POST',{action,draft,ticket}))).json();
 official.querySelector('[data-official-copy]').onclick=async()=>{const text=draftText(officialDraft());try{await navigator.clipboard.writeText(text);officialNote.textContent='已复制草稿，可粘贴到原厂封面。';}catch{const dlg=a.modal('复制封面草稿','<label class="field">草稿<textarea rows="8" readonly></textarea></label>');const t=dlg.querySelector('textarea');t.value=text;t.focus();t.select();}};
 sendOfficial.onclick=async()=>{
  const draft=officialDraft();sendOfficial.disabled=true;officialNote.textContent='正在打开并核对原厂封面控件…';
  try{
   const info=await transfer('inspect',draft);if(!area.isConnected)return;
   const fmt=v=>v?.length?e(v.join('、')):'无';
   if(!info.changes.length){officialNote.textContent='无需写入。已一致：'+(info.unchanged.join('、')||'无')+'。需要手动填写：'+(info.skipped.join('、')||'无')+'。';return;}
   const d=a.modal('写入原厂封面草稿',`<div class="formgrid"><p>将改动：${fmt(info.changes)}</p><p>其中已有值、确认后会被覆盖：<strong>${fmt(info.occupied)}</strong></p><p>已一致：${fmt(info.unchanged)}。需手动填写：${fmt(info.skipped)}。</p><details><summary>查看将送出的草稿</summary><pre class="cv-official-preview">${e(draftText(draft))}</pre></details><p>参考图请在官方窗口单独选择。请在官方窗口核对计价并点击生成。</p><div class="formfoot"><button type="button" class="btn" data-hold>取消</button><button type="button" class="btn primary" data-apply>确认写入以上字段</button></div></div>`);
   officialNote.textContent='请核对需要覆盖的原厂字段。';d.querySelector('[data-hold]').onclick=()=>{d.close();officialNote.textContent='已取消，原厂草稿保留。';};
   d.querySelector('[data-apply]').onclick=async ev=>{
    const b=ev.currentTarget;b.disabled=true;d.querySelector('[data-hold]').disabled=true;
    try{const out=await transfer('apply',draft,info.ticket);officialNote.textContent='已写入：'+(out.written.join('、')||'无')+'。已一致：'+(out.unchanged.join('、')||'无')+'。需手动填写：'+(out.skipped.join('、')||'无')+'。请在官方窗口核对计价后提交。';}
    catch(err){officialNote.textContent=err.message;}finally{d.close();}
   };
  }catch(err){officialNote.textContent=err.message+' 可用「复制草稿」手动填写。';}finally{sendOfficial.disabled=false;}
 };
 const incoming=official.querySelector('[data-official-file]'),receive=official.querySelector('[data-official-receive]');
 receive.onclick=()=>incoming.click();incoming.onchange=async()=>{
  const file=incoming.files[0];incoming.value='';if(!file)return;
  receive.disabled=true;let temp;const orig={title:state.title||'',genre:state.genre||'',storyIdea:state.storyIdea||'',style:state.style,customStyle:state.customStyle||'',ratio:state.ratio,titlePosition:state.titlePosition};
  try{if(!['image/png','image/webp','image/jpeg'].includes(file.type)||file.size>50*MB)throw Error('请选择小于 50 MB 的 PNG、JPEG 或 WebP 图片。');temp=URL.createObjectURL(file);const im=await loaded(temp);if(im.naturalWidth*im.naturalHeight>40000000)throw Error('图片超过 4000 万像素。');
   const canvas=document.createElement('canvas');canvas.width=im.naturalWidth;canvas.height=im.naturalHeight;canvas.getContext('2d').drawImage(im,0,0);const png=await blob(canvas);const imageUrl=await upload(a,png);
   const record={...orig,id:crypto.randomUUID(),imageUrl,createdAt:new Date().toISOString(),referencesUsed:0,source:'official-file',fileName:file.name.slice(0,190)};
   state.history.unshift(record);state.selectedId=record.id;await save();if(area.isConnected){history();refresh();officialNote.textContent='已将「'+file.name+'」存入封面历史，可下载 PNG。';}
  }catch(err){officialNote.textContent=err.message;}finally{if(temp)URL.revokeObjectURL(temp);receive.disabled=false;}
 };
 const action=(act)=>$('[data-cv="'+act+'"]');const selected=()=>state.history.find(r=>r.id===state.selectedId);
 function refresh(){
  if(!area.isConnected)return;const record=selected(),ratio=Object.hasOwn(ratios,state.ratio)?state.ratio:'3:4';
  inputs.disabled=generating;
  for(const key of ['title','storyIdea','genre','customStyle'])inputs[key]=state[key]||'';
  for(const el of all('[data-cv-option]')){const on=state[el.dataset.cvOption]===el.dataset.value&&!(el.dataset.cvOption==='style'&&state.customStyle);el.classList.toggle('active',on);el.setAttribute('aria-pressed',String(on));el.disabled=generating;}

  for(const el of all('[data-cv-ratio]'))el.textContent=ratio;
  const preview=$('[data-cv-preview]');preview.className='cover-studio-preview ratio-'+ratio.replace(':','-');const viewKey=(record?.id||'')+ratio;
  if(preview.dataset.token!==viewKey){preview.dataset.token=viewKey;preview.innerHTML=(record?`<img src="${e(a.assetUrl(record.imageUrl))}" alt="生成的小说封面">`:`<div class="cover-studio-preview-blank"><div class="cover-studio-blank-mark">${icon('photo')}</div><b>等待第一张封面</b><small>设置标题或上传参考图后开始生成</small></div>`)+`<span class="cover-studio-preview-badge">${ratio}</span>`;}
  $('[data-cv-caption]').textContent=state.title||'未命名封面';$('[data-cv-caption-note]').textContent=record?(record.source==='official-file'?'已收回本机成图，可下载 PNG。':'封面已生成，可下载 PNG 原图。'):'生成结果会只保存在当前独立工作区。';action('download').hidden=!record;
  $('[data-cv-reference-count]').textContent=state.references.length+' / 9';$('[data-cv-total]').textContent=state.references.length;
  $('[data-cv-status]').textContent=generating?'正在生成封面…':'准备就绪';$('[data-cv-hint]').textContent=state.references.length?'参考人物与场景会融入封面构图':'可直接开始生成一张全新封面';
  action('generate').disabled=generating||reading;action('clear').disabled=generating;action('pick').disabled=reading||generating||state.references.length>=9;
  action('clear-history').hidden=!state.history.length;action('clear-history').disabled=generating;
 }
 function references(){const list=$('[data-cv-references]');list.hidden=!state.references.length;list.innerHTML=state.references.map((r,i)=>`<article class="cover-studio-local-item"><button type="button" data-cv="preview-ref" data-index="${i}" aria-label="预览 ${e(r.name)}"><img src="${e(a.assetUrl(r.url))}" alt="${e(r.name)}"></button><div><b title="${e(r.name)}">${e(r.name)}</b><select class="el-select" data-cv-type="${i}" aria-label="${e(r.name)} 的参考类型" ${generating?'disabled':''}>${Object.entries(referenceTypes).map(([key,v])=>`<option value="${key}" ${key===r.referenceType?'selected':''}>${v}</option>`).join('')}</select></div><button type="button" class="el-button is-text is-circle el-button--danger" data-index="${i}" data-cv="remove-ref" aria-label="移除参考图" ${generating?'disabled':''}>${icon('x')}</button></article>`).join('');}
 function history(){const box=$('[data-cv-history]');if(!state.history.length){box.innerHTML=`<div class="cover-studio-history-empty">${icon('clock')}<span>还没有生成记录，完成第一次生成后会显示在这里。</span></div>`;return;}
  box.innerHTML='<div class="cover-studio-history-grid">'+state.history.map((r,i)=>`<article class="cover-studio-history-item ${state.selectedId===r.id?'active':''}"><button type="button" class="cover-studio-history-thumb" data-cv="select" data-index="${i}" aria-label="查看历史封面 ${e(r.title||'未命名封面')}"><img src="${e(a.assetUrl(r.imageUrl))}" alt="${e(r.title||'历史封面')}"><span>${e(r.ratio)}</span></button><div class="cover-studio-history-info"><b>${e(r.title||'未命名封面')}</b><small>${e(new Date(r.createdAt).toLocaleString('zh-CN',{hour12:false}))} · ${r.referencesUsed||0}</small></div><div class="cover-studio-history-actions">${btn('download-history','','download','is-text is-circle',`data-index="${i}" aria-label="下载历史封面"`)}${btn('delete-history','','trash','is-text is-circle el-button--danger',`data-index="${i}" aria-label="删除历史封面"`)}</div></article>`).join('')+'</div>';}
 async function addFiles(files){
  if(reading||generating||!files.length)return;reading=true;refresh();const skipped=[];
  try{for(const file of files){if(state.references.length>=9){skipped.push('最多添加 9');break;}const key=[file.name,file.size,file.lastModified].join(':');if(state.references.some(r=>r.fileKey===key))continue;
    if(file.size>50*MB){skipped.push(file.name+' 超过 50 MB');continue;}const temp=URL.createObjectURL(file);
    try{const im=await loaded(temp);if(im.naturalWidth*im.naturalHeight>40_000_000)throw Error('超过 4000 万像素');const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;c.getContext('2d').drawImage(im,0,0);const data=await blob(c);
      if(data.size>15*MB||state.references.reduce((n,r)=>n+(r.bytes||0),0)+data.size>48*MB)throw Error('转换后超过单张 15 MB 或合计 48 MB');const url=await upload(a,data);state.references.push({id:crypto.randomUUID(),url,name:file.name.slice(0,80),referenceType:'character',fileKey:key,bytes:data.size});
    }catch(err){skipped.push(file.name+'：'+err.message);}finally{URL.revokeObjectURL(temp);}
   }await save();if(skipped.length)a.notify(skipped[0]);
  }finally{reading=false;if(area.isConnected){references();refresh();}}
 }
 async function requestReference(row){
  if((row.bytes||0)<=Math.min(8*MB,Math.floor(24*MB/state.references.length))){
   if(String(row.url).startsWith('data:image/'))return upload(a,await (await fetch(row.url)).blob());
   return row.url;
  }
  const im=await loaded(a.assetUrl(row.url));const c=document.createElement('canvas');let width=im.naturalWidth,height=im.naturalHeight;
  for(let i=0;i<7;i++){const scale=Math.min(1,3000/Math.max(width,height));c.width=Math.max(1,Math.round(scale*width));c.height=Math.max(1,Math.round(scale*height));const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(im,0,0,c.width,c.height);const jpg=await blob(c,'image/jpeg',.88);if(jpg.size<=Math.floor(24*MB/state.references.length)&&jpg.size<=8*MB)return upload(a,jpg);width=Math.floor(c.width*.72);height=Math.floor(c.height*.72);}
  throw Error('参考图无法压缩为当前模型支持的大小。');
 }
 async function pngCover(url,ratio){const image=await loaded(a.assetUrl(url));const [rw,rh]=ratio.split(':').map(Number),factor=rw/rh,actual=image.naturalWidth/image.naturalHeight;
  if(Math.abs(actual-factor)<.001&&url.endsWith('.png'))return url;
  const c=document.createElement('canvas');const long=Math.min(4096,Math.max(image.naturalWidth,image.naturalHeight));c.width=rw>=rh?long:Math.round(long*factor);c.height=rh>=rw?long:Math.round(long/factor);const ctx=c.getContext('2d');
  const scale=Math.min(c.width/image.naturalWidth,c.height/image.naturalHeight),w=scale*image.naturalWidth,h=scale*image.naturalHeight;
  if(Math.abs(actual-factor)>.001){ctx.save();ctx.filter='blur(18px)';ctx.drawImage(image,-24,-24,c.width+48,c.height+48);ctx.restore();}ctx.drawImage(image,(c.width-w)/2,(c.height-h)/2,w,h);return upload(a,await blob(c));}
 async function generate(){if(generating||reading)return;generating=true;refresh();references();const orig={title:state.title||'',storyIdea:state.storyIdea||'',ratio:state.ratio,genre:state.genre||'都市逆袭',customStyle:state.customStyle,style:state.style,titlePosition:state.titlePosition};const refs=state.references.map(r=>({...r}));
  try{const parts=[`设计一张可直接出版的小说封面，画幅 ${orig.ratio}，题材为${orig.genre}。`,`画面风格：${orig.customStyle||styles[orig.style]||'智能匹配'}。`,orig.title?`以“${orig.title}”作为准确的中文艺术书名，排在${positions[orig.titlePosition]}，保持字形清楚完整。`:'不排印虚构书名或其他文字。',orig.storyIdea, ...refs.map((r,i)=>`第 ${i+1}「${r.name}」用于${referenceTypes[r.referenceType]}一致性。`)];const referenceImages=[];for(const r of refs)referenceImages.push(await requestReference(r));
   const [rw,rh]=orig.ratio.split(':').map(Number),size=rw===rh?'1024x1024':rw>rh?'1536x1024':'1024x1536';const result=await(await a.req('/api/ai/image',a.json('POST',{prompt:parts.filter(Boolean).join('\n'),ratio:orig.ratio,size,referenceImages}))).json();if(!a.assetUrl(result.url))throw Error('模型没有返回本地图片');const imageUrl=await pngCover(result.url,orig.ratio);const record={...orig,id:crypto.randomUUID(),imageUrl,createdAt:new Date().toISOString(),referencesUsed:refs.length};state.history.unshift(record);state.selectedId=record.id;await save();a.notify('封面已生成');
  }catch(err){a.notify('封面生成失败：'+err.message);}finally{generating=false;active?.sync();}}
 async function download(r){if(!r)return;const result=await a.req(a.assetUrl(r.imageUrl));a.download(await result.blob(),(r.title||'AI封面').replace(/[\\/:*?"<>|]/g,'_').slice(0,60)+'-'+r.ratio.replace(':','x')+'.png');}
 async function click(event){const opt=event.target.closest('[data-cv-option]');if(opt&&!generating){state[opt.dataset.cvOption]=opt.dataset.value;if(opt.dataset.cvOption==='style')state.customStyle='';changed();refresh();return;}

  const b=event.target.closest('[data-cv]');if(!b)return;const i=Number(b.dataset.index),r=state.history[i];try{switch(b.dataset.cv){
   case 'pick':$('[data-cv-files]').click();break;
   case 'clear':Object.assign(state,{title:'',genre:defaults.genre,style:'auto',customStyle:'',titlePosition:'top',storyIdea:''});changed();refresh();a.notify('生成设置已清空');break;
   case 'generate':await generate();break;
   case 'preview-ref':{const ref=state.references[i];a.modal(ref.name,`<img class="cv-lightbox" src="${e(a.assetUrl(ref.url))}" alt="${e(ref.name)}">`);break;}
   case 'remove-ref':if(!generating){state.references.splice(i,1);changed();references();refresh();}break;
   case 'download':await download(selected());break;case 'download-history':await download(r);break;
   case 'select':if(!generating&&r){for(const k of ['title','genre','storyIdea','ratio'])state[k]=r[k]||defaults[k];Object.assign(state,{style:'auto',customStyle:'',titlePosition:'top'});state.selectedId=r.id;changed();history();refresh();}break;
   case 'delete-history':if(r&&!generating){state.history.splice(i,1);if(state.selectedId===r.id)state.selectedId='';await save();history();refresh();a.notify('历史封面已删除');}break;
   case 'clear-history':if(!generating&&state.history.length){try{await ElementPlus.ElMessageBox.confirm('确定清空全部历史封面吗？此操作无法撤销。','清空历史封面',{type:'warning',confirmButtonText:'清空',cancelButtonText:'取消'});}catch{return;}state.history=[];state.selectedId='';await save();history();refresh();a.notify('历史封面已清空');}break;
  }}catch(err){a.notify(err.message);}}
 area.addEventListener('click',click);
 area.addEventListener('change',ev=>{if(ev.target.hasAttribute('data-cv-files')){addFiles([...ev.target.files]);ev.target.value='';}if(ev.target.hasAttribute('data-cv-type')&&!generating){state.references[Number(ev.target.dataset.cvType)].referenceType=ev.target.value;changed();}});
 const drop=$('.cover-studio-dropzone');for(const type of ['dragenter','dragover','dragleave','drop'])drop.addEventListener(type,ev=>{ev.preventDefault();drop.classList.toggle('dragging',type==='dragenter'||type==='dragover');if(type==='drop')addFiles([...ev.dataTransfer.files]);});
 const extra=root.querySelector('.cv-offline');extra.addEventListener('toggle',()=>{if(extra.open&&!disposeOffline)disposeOffline=openOffline(extra.querySelector('.cv-offline-main'));});if(a.activeId&&a.state.projects.some(p=>p.id===a.activeId)){extra.open=true;extensions.showModal();}
 active={sync(){if(area.isConnected){references();history();refresh();}}};active.sync();return ()=>{active=null;inputApps.forEach(app=>app.unmount());if(pending)save();disposeOffline?.();shell?.classList.remove('is-cover');};
}
window.CoverWorkbench={open};
})();
