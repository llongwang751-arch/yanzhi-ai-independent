(function ElementWorkspace(){
  'use strict';
  const types=['人物','群像','场景','道具','特效','妖兽'];
  const synonyms={角色:'人物',person:'人物',character:'人物',scene:'场景',location:'场景',prop:'道具',item:'道具'};
  const typeName=value=>synonyms[value]||value;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const clean=v=>String(v??'').normalize('NFKC').trim();
  const key=(type,name)=>typeName(type)+'|'+clean(name).toLocaleLowerCase().replace(/\s/g,'');
  const option=(v,l,ch)=>`<option value="${esc(v)}" ${ch?'selected':''}>${esc(l)}</option>`;
  const button=(id,label,primary=false)=>`<button type="button" class="btn ${primary?'primary':''}" data-el="${id}">${esc(label)}</button>`;
  const field=(name,value)=>`<input class="control" data-f="${name}" value="${esc(value)}" maxlength="${name==='name'?72:1500}">`;
  const q=(d,selector)=>d.querySelector(selector);
  const req=async(a,url,body,signal)=>(await a.req(url,{...(body===undefined?{cache:'no-store'}:a.json('POST',body)),signal})).json();
  let opened=null;
  function still(s){return opened===s&&s.d.open&&!s.abort.signal.aborted;}
  function fail(s,error){if(still(s))s.a.notify(error.message||'操作未完成。');}
  function update(s,html){q(s.d,'[data-element-body]').innerHTML=html;}
  function done(s,message){s.d.close();s.redraw();s.a.notify(message);}
  function toolbar(project){
    const gaps=(project.assets||[]).filter(x=>!x.image).length;
    return `<div class="ed-actions" aria-label="元素处理"><button class="ed-btn" data-ed="element-extract">提取新增章节</button><button class="ed-btn" data-ed="element-match">一键匹配图库</button><button class="ed-btn" data-ed="element-paint">批量生成缺图${gaps?'（'+gaps+'）':''}</button></div>`;
  }
  function sourceDocs(p){
    const chapters=(p.chapters||[]).filter(c=>String(c.text||'').trim());
    return (chapters.length?chapters:(p.episodes||[]).filter(ep=>String(ep.script||'').trim())).map(c=>({id:(chapters.length?'ch:':'ep:')+String(c.id),title:c.title||'未命名',text:String(chapters.length?c.text:c.script),kind:chapters.length?'章节':'剧集'}));
  }
  async function signature(text){
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
    return [...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,'0')).join('');
  }
  const nameLists={
    场景:'门厅|大厅|楼道|邮局|邮筒旁|教室|病房|诊室|校园|操场|厨房|花园|房间|卧室|阳台|天台|车站|月台|站台|实验室|图书馆|便利店|电影院|书房|书店|集市|巷口|街角|码头|港口|海岸|沙滩|森林|山谷|门廊|接收站|村口|客厅',
    道具:'蓝边搪瓷碗|搪瓷碗|明信片|信封|信纸|邮筒|钥匙|耳机|钢笔|铅笔盒|手电筒|相机|书包|雨伞|红伞|口袋表|怀表|收音机|对讲机|纸飞机|指南针|帆船模型|手札|地图|木盒|音乐盒|玻璃瓶|灯笼|录音机|望远镜',
    群像:'人群|乘客们|村民们|同学们|工人们|学生们',
    特效:'闪电|火花|光柱|光环|烟雾|极光|光斑',
    妖兽:'白龙|青龙|九尾狐|凤凰|麒麟|妖狼|巨兽'
  };
  const skipPerson=/^(?:一|这|那|他|她|它|有人|没有|出来|看到|见到|转身|轻轻|忽然|突然|然后|说完|还有|谁|你|我|自己|几个人|门口|门外|门内)/;
  function discover(doc){
    const rows=new Map();
    function add(type,raw,line){
      const name=clean(raw).replace(/^[\s“「『【]+|[\s”」』】、，。]+$/g,'');
      if(!types.includes(type)||!name||name.length>60||type==='人物'&&skipPerson.test(name))return;
      const k=key(type,name);if(!rows.has(k))rows.set(k,{type,name,description:line.trim().slice(0,180),sources:[doc.id]});
    }
    const rawLines=doc.text.split(/\n|(?<=[。！？])/u).map(x=>x.trim()).filter(Boolean);
    for(const line of rawLines){
      const tag=line.match(/^(?:【(人物|角色|群像|场景|道具|特效|妖兽)】|(?:人物|角色|群像|场景|道具|特效|妖兽)(?=\s*[：:]))\s*[：:]?\s*(.+)$/u);
      if(tag){const type=typeName(tag[1]||line.match(/^[^：:\s]+/)[0]);for(const item of tag[2].split(/[、，,；;]/))add(type,item.split(/[（(]/)[0],line);}
      const speaker=line.match(/^([\p{Script=Han}A-Za-z·]{1,8})\s*[：:]/u);
      if(speaker&&!['时间','旁白','画外音','场景名称',...types,'角色'].includes(speaker[1]))add('人物',speaker[1],line);
      for(const m of line.matchAll(/(?:^|[，。；：“”\s])((?:小|阿)[\p{Script=Han}]|[赵钱孙李周吴郑王冯陈林许沈叶顾苏陆江宋张刘杨][\p{Script=Han}]{1,2}?)(?=(?:刚|正|终于|忽然|猛|慢慢|轻轻|悄悄)?(?:说|问|答|看|听|站|坐|走|推|跑|拿|捡|伸|蹲|握|提|抱|转|停|捧|抬|开口|皱眉|把|从|在))/gu))add('人物',m[1],line);
      for(const [type,dict] of Object.entries(nameLists)){
        const found=[];
        for(const noun of dict.split('|'))if(line.includes(noun)&&!found.some(n=>n.includes(noun))){found.push(noun);add(type,noun,line);}
      }
    }
    return [...rows.values()];
  }
  function chunks(text,settings){
    const size=Math.max(1000,Math.min(60000,Number(settings?.extractChunkSize)||10000));
    const out=[];for(let start=0;start<text.length;){let end=Math.min(text.length,start+size);if(end<text.length){const cut=text.lastIndexOf('\n',end);if(cut>start+size/2)end=cut+1;}out.push(text.slice(start,end));start=end;}
    return out;
  }
  async function modelChunk(s,doc,chunk){
    const messages=[{role:'system',content:'从小说原文中提取可绘制的元素。只返回 JSON 数组，每项为 {"type":"人物/群像/场景/道具/特效/妖兽中的一个","name":"原文实际出现的名称","description":"不超过100字的形象或作用"}。仅列原文明确出现的对象，不推测名字或情节。没有则返回 []。'},
      {role:'user',content:`章节《${doc.title}》\n${chunk}`}];
    const res=await req(s.a,'/api/ai/chat',{task:'extraction',messages},s.abort.signal);
    const cleanText=String(res.text||'').trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');
    let parsed;try{parsed=JSON.parse(cleanText);}catch{throw Error('模型没有返回有效的元素清单。');}
    if(!Array.isArray(parsed))throw Error('模型返回的元素清单格式不正确。');
    return parsed.filter(x=>x&&types.includes(typeName(x.type))&&typeof x.name==='string'&&x.name.trim()&&x.name.length<=72&&chunk.includes(x.name.trim())).map(x=>({type:typeName(x.type),name:x.name.trim(),description:String(x.description||'').slice(0,700),sources:[doc.id]}));
  }
  function combine(rows){
    const seen=new Map();
    for(const x of rows){
      const k=key(x.type,x.name), old=seen.get(k);
      if(old)x.sources.forEach(id=>{if(!old.sources.includes(id))old.sources.push(id);});
      else seen.set(k,{...x,sources:[...x.sources]});
    }
    return [...seen.values()];
  }
  async function extraction(s){
    const docs=sourceDocs(s.p);
    if(!docs.length){update(s,'<p>先在项目里导入章节原文或填写剧本正文，再来提取元素。</p>');return;}
    const records=!s.force&&Array.isArray(s.p.elementScanSources)?s.p.elementScanSources:[];
    await Promise.all(docs.map(async d=>{d.hash=await signature(d.text);const last=records.find(x=>x.id===d.id);d.status=!last?'新增':last.hash===d.hash?'已提取':'已修改';}));
    if(!still(s))return;
    s.docs=docs;
    update(s,`<p class="hint">仅勾选要处理的${docs[0].kind}。有相同类型和名称的资料卡会保留原有内容。</p><div class="scrollchoices">${docs.map((d,i)=>`<label class="choice"><input type="checkbox" data-source="${i}" ${d.status!=='已提取'?'checked':''}><span><b>${esc(d.title)}</b><small>${d.status} · ${d.text.length} 字</small></span></label>`).join('')}</div><div class="formfoot">${button('local','本地提取')}${button('ai','文本模型提取',true)}</div><p class="hint" data-cost></p>`);
    cost(s);
  }
  const picked=s=>[...s.d.querySelectorAll('[data-source]:checked')].map(n=>s.docs[+n.dataset.source]);
  function cost(s){const n=q(s.d,'[data-cost]');if(n){const docs=picked(s);n.textContent=`已选 ${docs.length} 项。本地提取按文字线索识别；模型提取预计发送 ${docs.reduce((total,x)=>total+chunks(x.text,s.a.state.settings).length,0)} 次文本请求。`;}}
  async function readDocs(s,mode){
    const docs=picked(s);if(!docs.length)return s.a.notify('请先勾选章节。');
    if(s.busy)return;s.busy=true;
    try{
      if(mode==='ai'){const c=await req(s.a,'/api/ai/config',undefined,s.abort.signal);if(!(c.textRouterEnabled&&c.textEffectiveModel)&&(!c.baseURL||!c.model))throw Error('请先在设置中配置文本模型。');}
      update(s,'<p role="status" data-busy></p>');
      const good=[],errors=[],rows=[],parts=docs.map(doc=>mode==='ai'?chunks(doc.text,s.a.state.settings):[doc.text]);
      const tasks=parts.flatMap((list,docIndex)=>list.map((part,partIndex)=>({docIndex,partIndex,part})));
      const result=parts.map(list=>Array(list.length)),failures=new Map();
      let next=0,completed=0;
      async function work(){
        while(still(s)&&next<tasks.length){
          const {docIndex,partIndex,part}=tasks[next++],doc=docs[docIndex];
          try{
            if(!failures.has(docIndex))result[docIndex][partIndex]=mode==='ai'?await modelChunk(s,doc,part):discover(doc);
          }catch(error){failures.set(docIndex,error.message||'请求失败')}
          completed++;
          if(still(s))q(s.d,'[data-busy]').textContent=`已提取 ${completed}/${tasks.length} 个分块 · ${doc.title}`;
        }
      }
      const limit=mode==='ai'?Math.min(4,Math.max(1,Number(s.a.state.settings.extractConcurrency)||3)):1;
      await Promise.all(Array.from({length:Math.min(limit,tasks.length)},work));
      docs.forEach((doc,i)=>{if(failures.has(i))errors.push(doc.title+' · '+failures.get(i));else{rows.push(...result[i].flat());good.push(doc)}});
      if(!still(s))return;
      if(!good.length){update(s,`<p>${esc(errors.join('；')||'未能完成提取。')}</p>${button('again','返回章节列表')}`);return;}
      s.scanned=good;
      const existing=new Set((s.p.assets||[]).map(x=>key(x.type,x.name)));
      s.results=combine(rows).filter(x=>!existing.has(key(x.type,x.name)));
      update(s,`<p class="hint">已读 ${good.length} 项，找到 ${s.results.length} 个新元素。可以在入库前修正类型、名称或描述。</p>${errors.length?`<p>${esc(errors.join('；'))}。未完成的章节仍会出现在下次提取中。</p>`:''}<div class="scrollchoices">${s.results.map((x,i)=>`<section class="panel" data-candidate="${i}"><label><input type="checkbox" data-use checked> 收录候选</label><label class="field">类型<select data-f="type">${types.map(t=>option(t,t,t===x.type)).join('')}</select></label><label class="field">名称${field('name',x.name)}</label><label class="field">描述${field('description',x.description)}</label></section>`).join('')||'<p>没有发现新的同名同类元素。可记录本次检查，或换用模型提取。</p>'}</div><div class="formfoot">${button('again','返回章节列表')}${button('accept','保存提取结果',true)}</div>`);
    }finally{s.busy=false;}
  }
  async function commitResults(s){
    const current=sourceDocs(s.p), valid=new Set();
    for(const doc of s.scanned){const now=current.find(x=>x.id===doc.id);if(now&&now.text===doc.text)valid.add(doc.id);}
    if(valid.size!==s.scanned.length)throw Error('提取期间章节有变动，请重新提取最新正文。');
    const existing=new Set((s.p.assets||[]).map(x=>key(x.type,x.name))),adds=[];
    for(const row of s.d.querySelectorAll('[data-candidate]')){
      if(!q(row,'[data-use]').checked)continue;
      const item=s.results[+row.dataset.candidate],name=clean(q(row,'[data-f=name]').value),type=q(row,'[data-f=type]').value;
      if(!name)throw Error('勾选的资料卡需要填写名称。');
      const k=key(type,name);if(existing.has(k))continue;existing.add(k);
      adds.push({id:crypto.randomUUID(),type,name,description:q(row,'[data-f=description]').value.trim(),image:'',sourceChapterIds:item.sources});
    }
    s.p.assets||=[];s.p.assets.push(...adds);
    const scans=(Array.isArray(s.p.elementScanSources)?s.p.elementScanSources:[]).filter(x=>!valid.has(x.id));
    s.p.elementScanSources=[...scans,...s.scanned.map(d=>({id:d.id,hash:d.hash}))];
    s.a.log(`从《${s.p.title}》提取元素，新增 ${adds.length} 张资料卡`);await s.a.save();if(still(s))done(s,`已收录 ${adds.length} 个新元素。`);
  }
  function match(s){
    const pool=new Map(),missing=(s.p.assets||[]).filter(x=>!x.image);
    for(const p of s.a.state.projects||[]){
      if(p.status==='trash')continue;
      for(const x of p.assets||[]){
        if(!x.name||!x.image||!s.a.assetUrl(x.image))continue;
        const k=key(x.type,x.name),list=pool.get(k)||[];
        if(!list.some(r=>r.image===x.image))list.push({image:x.image,project:p.title,asset:x.name});
        pool.set(k,list);
      }
    }
    s.matches=missing.map(target=>({target,items:pool.get(key(target.type,target.name))||[]})).filter(row=>row.items.length);
    update(s,`<p class="hint">从本机项目的元素卡中按类型和名称匹配。当前 ${missing.length} 张卡缺图，${s.matches.length} 张有同名来源。多个来源时请先选图。</p><div class="scrollchoices">${s.matches.map((m,i)=>`<section class="panel" data-match="${i}"><label><input type="checkbox" data-use ${m.items.length===1?'checked':''}> <b>${esc(m.target.name)}</b> · ${esc(typeName(m.target.type))}</label><label class="field">来源<select data-pick>${m.items.length>1?option('','请选择来源',true):''}${m.items.map((x,j)=>option(j,x.project+' / '+x.asset,m.items.length===1)).join('')}</select></label><img ${m.items.length===1?`src="${esc(s.a.assetUrl(m.items[0].image))}"`:'hidden'} width="125" height="82" alt="来源预览" data-match-img></section>`).join('')}</div>${s.matches.length?`<div class="formfoot">${button('use-match','应用选中的配图',true)}</div>`:''}`);
  }
  async function applyMatch(s){
    const picked=[];
    for(const row of s.d.querySelectorAll('[data-match]')){
      if(!q(row,'[data-use]').checked)continue;
      const m=s.matches[+row.dataset.match],val=q(row,'[data-pick]').value;if(val==='')throw Error(`请选择「${m.target.name}」的来源。`);
      const x=m.items[+val];if(x&&!m.target.image&&s.p.assets.includes(m.target))picked.push([m.target,x.image]);
    }
    if(!picked.length)throw Error('请先选择需要配图的资料卡。');
    picked.forEach(([t,u])=>{t.image=u;});s.a.log(`图库匹配《${s.p.title}》${picked.length} 张元素卡`);await s.a.save();if(still(s))done(s,`已从本机图库匹配 ${picked.length} 张图片。`);
  }
  async function paint(s){
    const gaps=(s.p.assets||[]).filter(x=>!x.image);
    if(!gaps.length){update(s,'<p>现有元素卡均已配图。新增无图资料卡后可在这里批量生成。</p>');return;}
    const cfg=await req(s.a,'/api/ai/config',undefined,s.abort.signal);if(!still(s))return;
    if(!(cfg.imageEffectiveBaseURL||cfg.baseURL)||!(cfg.imageEffectiveModel||cfg.imageModel)){update(s,`<p>请在工作室设置中填写图片模型名称和服务地址，保存后再生成资料图。</p>${button('settings','打开设置')}`);return;}
    s.gaps=gaps;update(s,`<p>图片模型 <b>${esc(cfg.imageEffectiveModel||cfg.imageModel)}</b> 将根据资料卡名称和描述逐张出图。只处理尚无图片的卡，每张调用一次。</p><div class="scrollchoices">${gaps.map((x,i)=>`<label class="choice"><input type="checkbox" data-asset="${i}" checked><span><b>${esc(x.name)} · ${esc(typeName(x.type))}</b><small>${esc(x.description||'使用资料卡名称生成')}</small></span></label>`).join('')}</div><div class="formfoot">${button('paint-now','生成所选资料图',true)}</div>`);
  }
  async function generate(s){
    const ids=[...s.d.querySelectorAll('[data-asset]:checked')].map(n=>s.gaps[+n.dataset.asset].id);
    if(!ids.length)throw Error('请选择资料卡。');
    if(s.busy)return;s.busy=true;
    try{
      const added=await window.StudioQueue.enqueueElements(s.a,s.p.id,ids,true);
      if(!still(s))return;
      if(!added)return done(s,'所选元素已有图片或已在队列中。');
      update(s,`<p>已提交 ${added} 张资料图。生成后将自动写入各自的资料卡。任务中心可查看状态与结果。</p><p role="status" data-paint-status></p><div class="formfoot">${button('queue','打开任务中心')}${button('back-assets','返回元素库',true)}</div>`);
      const relevant=()=>s.a.state.settings.productionJobs.filter(j=>j.kind==='element'&&j.projectId===s.p.id&&ids.includes(j.assetId));
      function progress(){
        if(!still(s))return;
        const jobs=relevant(), completed=ids.filter(id=>s.p.assets.find(x=>x.id===id)?.image).length;
        q(s.d,'[data-paint-status]').textContent=`资料图已就绪 ${completed} / ${ids.length}${jobs.some(x=>x.status==='failed')?'，有失败项可到任务中心重试。':''}`;
        if(jobs.every(j=>!['running','waiting'].includes(j.status))){clearInterval(s.timer);s.redraw();}
      }
      progress();s.timer=setInterval(progress,500);
    }finally{s.busy=false;}
  }
  async function run(action,p,a,redraw,force=false){
    if(opened){opened.abort.abort();clearInterval(opened.timer);}
    const names={'element-extract':'从章节提取元素','element-match':'匹配本机图库','element-paint':'批量生成元素资料图'};
    const d=a.modal(names[action],'<div data-element-body><p role="status">正在准备…</p></div>');
    const s=opened={p,a,d,redraw,force,abort:new AbortController(),busy:false};const signal=s.abort.signal;
    d.addEventListener('close',()=>{clearInterval(s.timer);s.abort.abort();if(opened===s)opened=null;},{once:true,signal});
    d.addEventListener('click',ev=>{
      const n=ev.target.closest('[data-el]');if(!n||n.disabled||!still(s))return;
      const k=n.dataset.el;
      if(k==='settings'){d.close();return a.openTool('settings');}if(k==='queue'){d.close();return a.openTool('activity');}
      if(k==='back-assets'){d.close();redraw();return;}
      const fn={local:()=>readDocs(s,'local'),ai:()=>readDocs(s,'ai'),again:()=>extraction(s),accept:()=>commitResults(s),'use-match':()=>applyMatch(s),'paint-now':()=>generate(s)}[k];
      if(fn){n.disabled=true;Promise.resolve(fn()).catch(er=>fail(s,er)).finally(()=>{if(n.isConnected)n.disabled=false;});}
    },{signal});
    d.addEventListener('change',ev=>{
      if(ev.target.hasAttribute('data-source'))cost(s);
      if(ev.target.hasAttribute('data-pick')){
        const r=ev.target.closest('[data-match]'),v=ev.target.value,img=q(r,'[data-match-img]');q(r,'[data-use]').checked=v!=='';
        if(v===''){img.hidden=true;img.removeAttribute('src');}else{img.src=a.assetUrl(s.matches[+r.dataset.match].items[+v].image);img.hidden=false;}
      }
    },{signal});
    try{if(action==='element-extract')await extraction(s);else if(action==='element-match')match(s);else await paint(s);}
    catch(error){if(still(s))update(s,`<p>${esc(error.message||'读取失败。')}</p>`);}
  }
  const glyphs=new Map();
  function glyph(name){
    if(!glyphs.has(name)){
      const host=document.createElement('span');
      Vue.render(Vue.h(ElementPlusIconsVue[name]),host);
      glyphs.set(name,'<i aria-hidden="true" class="el-icon">'+host.innerHTML+'</i>');
      Vue.render(null,host);
    }
    return glyphs.get(name);
  }
  function gallery(s){
    const {project:p,api:a}=s,category=s.assetType||'人物',items=p.assets.filter(x=>typeName(x.type)===category);
    const cats=['character','group','scene','prop','effect','creature'];
    const action=(key,text,icon,css='',extra='')=>`<button type="button" class="el-button ${css}" data-ed="${key}" ${extra}>${glyph(icon)}<span>${esc(text)}</span></button>`;
    const srcLen=sourceDocs(p).reduce((n,d)=>n+d.text.replace(/\s+/g,'').length,0);
    const cards=items.map(item=>{
      const u=a.assetUrl(item.image),id=esc(item.id);
      const iconButton=(key,title,icon,extra='')=>`<button type="button" class="cast-act" aria-label="${title}" title="${title}" data-ed="${key}" data-value="${id}" ${extra}>${glyph(icon)}</button>`;
      const field=(name,val,placeholder)=>`<label class="el-input el-input--small"><span class="el-input__wrapper"><input class="el-input__inner" aria-label="${placeholder}" placeholder="${placeholder}" data-gallery-field="${name}" value="${esc(val||'')}"></span></label>`;
      return `<article class="cast-card" data-gallery-id="${id}" data-has-img="${!!u}" data-asset-search="${esc([item.name,item.alias,item.description,...(item.aliases||[]),...(item.looks||[]).map(x=>x.name||x.title)].filter(Boolean).join(' '))}">
        <div class="cast-figure uploadable-image" data-drop-asset="${id}">${u?`<img src="${esc(u)}" alt="${esc(item.name)}" data-ed="asset-preview" data-value="${id}">`:`<div class="cast-figure-empty">${glyph('Picture')}<span>未生成 · 可拖图替换</span></div>`}${category==='人物'?`<span class="cast-primary-badge">${glyph('StarFilled')}主形态</span>`:''}<span class="cast-plate">${esc(item.name)}</span>
        <div class="cast-acts">${iconButton('asset-generate',u?'重新生成':'生成图片','MagicStick')}${iconButton('asset-choose-image','选择已生成图片','Collection')}${iconButton('asset-image','从本地上传','UploadFilled')}${iconButton('edit-asset','编辑完整提示词','EditPen')}${iconButton('asset-history','历史版本','Histogram')}${iconButton('asset-download','导出图片','Download',u?'':'disabled')}${iconButton('remove-asset','删除元素','Delete')}</div></div>
        <div class="cast-body"><div class="cast-fields">${field('name',item.name,'元素名')}${field('alias',item.alias,'绑定/引用名（可选，用于分镜标签和视频@名称）')}${category==='人物'?field('aliases',(item.aliases||[]).join('，'),'人物代称，仅用于AI识别归并'):''}${action('asset-save','保存','Select','cast-save el-button--small','data-value="'+id+'"')}</div>
        ${['人物','场景'].includes(category)?`<div class="character-asset-toolbar"><div class="character-asset-toolbar-copy">${glyph(category==='人物'?'Avatar':'PictureFilled')}<span>${category==='人物'?'人物造型':'扩展子区域'}</span><small>${category==='人物'?AssetVariants.list(item).length+' 个造型':'主视图内外相连的走廊、门外、卧室、后院等，以主场景图保持空间连续'}</small></div><div class="character-asset-toolbar-actions">${action('asset-variants',category==='人物'?'管理造型':(item.areas?.length?'管理子区域':'添加子区域'),category==='人物'?'Brush':'Plus','el-button--small el-button--primary is-plain','data-value="'+id+'"')}</div></div>`:''}
        ${category==='人物'?`<details class="voice-reference"><summary>人物音频</summary>${item.audio?`<audio controls src="${esc(a.assetUrl(item.audio))}" preload="none"></audio>`:'<span class="voice-empty">配音参考 · 未上传</span>'}${action('asset-voice','上传音频','UploadFilled','el-button--small','data-value="'+id+'"')}</details>`:''}</div></article>`;
    });
    return `<section class="atelier"><header class="atelier-bar"><nav class="atelier-cats" aria-label="元素分类">${types.map((t,i)=>`<button class="atelier-cat ${category===t?'active':''}" aria-pressed="${category===t}" data-ed="filter" data-value="${t}"><span class="cat-dot ${cats[i]}"></span><b>${t}</b><i>${p.assets.filter(x=>typeName(x.type)===t).length}</i></button>`).join('')}</nav><div class="atelier-bar-side"><label class="el-input element-search"><span class="el-input__wrapper">${glyph('Search')}<input type="search" class="el-input__inner ed-asset-query" aria-label="搜索元素" placeholder="搜索元素名 / 别名 / 造型名" value="${esc(s.assetSearch||'')}"></span></label>${action('global-assets','素材图库','Collection')}${action('element-match','一键匹配','Connection')}${action('add-asset','新增'+category,'Plus','el-button--primary is-plain')}</div></header>
      <div class="atelier-workrow"><div class="atelier-workrow-group">${action('element-extract','从原文提取','MagicStick','el-button--primary',srcLen?'':'disabled')}<span class="chip">原文 ${srcLen} 字</span>${action('element-reextract','重提全部','RefreshRight','is-text el-button--small',srcLen?'':'disabled')}</div><div class="atelier-workrow-group atelier-toggles">${action('asset-paste','粘贴提取','Document','atelier-toggle')}${action('asset-import','批量导入','UploadFilled','atelier-toggle')}</div><div class="atelier-workrow-group atelier-workrow-right">${action('element-paint','仅缺图','Picture')}${action('asset-zip','ZIP','Download')}</div></div>
      <div class="atelier-gallery-head"><span class="atelier-gallery-count">${category}画廊 · <b data-gallery-count>${items.length}</b> / ${items.length}</span>${items.length?`<label class="element-filters"><span class="filter-label">图片</span><select aria-label="按图片筛选" data-gallery-img><option value="">全部</option><option value="true">有图</option><option value="false">缺图</option></select></label>`:''}</div>
      <div class="empty-state" data-ed-search-none hidden>${glyph('Search')}<span>没有匹配的元素</span></div>
      ${cards.length?`<div class="atelier-gallery">${cards.join('')}</div>`:`<div class="empty-state">${glyph('Picture')}<span>暂无${category} —— 点上方「从原文提取」自动建卡，或「新增」手动添加</span></div>`}</section>`;
  }
  function setImage(item,url){
    if(item.image && item.image!==url){
      item.imageHistory ||= [];
      if(!item.imageHistory.includes(item.image))item.imageHistory.push(item.image);
    }
    item.image=url;
  }
  window.ElementDesk={toolbar,run,gallery,setImage,discover};
})();
