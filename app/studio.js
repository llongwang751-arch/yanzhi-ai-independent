(function Studio(){
'use strict';
const $=s=>document.querySelector(s),main=$('#workspace'),dlg=$('#dialog');
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const shellIcons=new Set('folder pencil photo scissors messages presentation list-check settings file-text sun adjustments layout-sidebar-left-collapse layout-sidebar-left-expand folder-open archive trash plus upload download search check rotate-clockwise'.split(' '));
const icon=name=>shellIcons.has(name)?`<svg class="ic salt-icon" aria-hidden="true"><use href="/assets/ui/controls.svg#${esc(name)}"></use></svg>`:`<svg class="ic" aria-hidden="true"><use href="/assets/icons.svg#${esc(name)}"></use></svg>`;
const art=key=>'/assets/'+(['rain','letter','radio','coast'].includes(key)?key:'rain')+'.jpg';
const assetUrl=x=>typeof x==='string'&&(/^\/(?:assets|media)\/[\w./%-]+$/.test(x)||/^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(x))?x:'';
const navGroups=[['创作',[['home','folder','项目'],['writing','pencil','写小说']]],['出片',[['cover','photo','封面'],['cut','scissors','一键切割']]],['灵感',[['chat','messages','聊天'],['canvas','presentation','画布']]],['管理',[['activity','list-check','任务'],['settings','settings','设置'],['logs','file-text','内置日志']]]];
const utilities=[['theme','sun','主题'],['agent','adjustments','Agent'],['pet','camera','桌宠中心'],['assets','stack-2','元素库'],['motion','video','动态镜头'],['cli','settings','平台客户端'],['guide','school','制作指南']];
let selecting=false;const selected=new Set();
const navItems=[...navGroups.flatMap(g=>g[1]),...utilities];
let state,page='home',activeId=null,filter='active',query='',sort='updated',featureIndex=0,queue=Promise.resolve(),conflict=false,noticeTimer=0,lastFocus=null,editorView=null;
let revision=0,init=false;
function notify(msg){const n=$('#notice');n.textContent=msg;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>n.textContent='',4200)}
function allowEstimate(task,signal){
 return new Promise(resolve=>{const d=document.createElement('dialog');d.className='panel';d.innerHTML=`<form method="dialog" class="formgrid"><h2>确认平台生成费用</h2><p></p><div class="actions"><button value="cancel" autofocus class="btn">暂不提交</button><button value="submit" class="btn primary">确认并生成</button></div></form>`;d.querySelector('p').textContent=task.message||'请核对该平台的预估费用后提交。';document.body.append(d);const abort=()=>d.close('cancel');d.addEventListener('close',()=>{signal?.removeEventListener('abort',abort);const ok=d.returnValue==='submit';d.remove();resolve(ok)},{once:true});d.showModal();signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort()})
}
async function checkedMedia(url,r,opts){
 let task=await r.clone().json();if(!task.needsConfirmation)return r;
 if(!await allowEstimate(task,opts.signal))throw Error('已保留估价，本次没有提交。');
 const checked=await req('/api/cli/confirm',{...json('POST',{id:task.id}),signal:opts.signal});task=await checked.json();
 if(url==='/api/video/jobs')return Response.json(task);
 for(let i=0;i<100;i++){if(task.url)return Response.json(task);if(task.status==='FAILED'||task.status==='CANCELED')throw Error(task.message||'平台任务未完成。');if(opts.signal?.aborted)throw new DOMException('操作已停止','AbortError');await new Promise(done=>setTimeout(done,1500));task=await(await req('/api/cli/jobs/'+encodeURIComponent(task.id),{signal:opts.signal})).json()}
 throw Error('任务仍在平台运行，请到「平台客户端」查询原任务。')
}
async function req(url,opts={}){await window.SettingsSections?.guard(url,opts,state?.settings);const r=await fetch(url,{cache:'no-store',...opts});if(!r.ok){let message='操作失败（'+r.status+'）';try{const b=await r.json();message=b.error||b.message||message}catch{}const e=new Error(message);e.status=r.status;throw e}return opts.method==='POST'&&['/api/ai/image','/api/video/jobs'].includes(url)?checkedMedia(url,r,opts):r}
const json=(method,obj)=>({method,headers:{'Content-Type':'application/json'},body:JSON.stringify(obj)});
function applyState(next){state=next;state.settings??={};state.logs??=[];state.projects??=[];revision=state.revision||0;applyPreferences()}
function applyPreferences(){document.body.classList.toggle('high-contrast',!!state.settings.highContrast);document.documentElement.dataset.sidebar=state.settings.railCollapsed?'collapsed':'expanded';StudioAppearance.apply(state.settings.theme,state.settings.scale)}
function log(message){state.logs.unshift({id:crypto.randomUUID(),at:new Date().toISOString(),message});state.logs.splice(350)}
function download(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),15000)}
function save(){
  if(conflict)return Promise.reject(new Error('另一个窗口已更新片库，请重新载入。'));
  const snapshot=JSON.stringify({projects:state.projects,settings:state.settings,logs:state.logs});
  const task=queue.then(async()=>{
    if(conflict)throw new Error('片库版本已变化');
    try{
      const next=await (await req('/api/state',json('PUT',{...JSON.parse(snapshot),initialized:true,revision}))).json();
      revision=next.revision;state.revision=revision;state.initialized=true;
    }catch(e){
      if(e.status===409){conflict=true;showConflict()}else{notify('保存失败：'+e.message)}
      throw e;
    }
  });
  queue=task.catch(()=>{});return task;
}
function showConflict(){
 modal('其他窗口已更新片库',`<p>当前窗口的修改尚未写入。可以先下载当前文字与项目数据，再重新打开最新片库。</p><div class="formfoot"><button class="btn" id="recover">下载当前数据</button><button class="btn primary" id="reload">载入最新片库</button></div>`);
 $('#recover').onclick=()=>download(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}),'盐值AI-未合并数据.json');$('#reload').onclick=()=>location.reload();
}
function modal(title,body){if(!dlg.open)lastFocus=document.activeElement;dlg.innerHTML=`<div class="modalbody"><div class="modaltop"><h2 id="modal-title">${esc(title)}</h2><button type="button" class="iconbtn" data-close aria-label="关闭">${icon('x')}</button></div>${body}</div>`;dlg.setAttribute('aria-labelledby','modal-title');if(!dlg.open)dlg.showModal();dlg.querySelector('[data-close]').onclick=()=>dlg.close();return dlg;}
dlg.addEventListener('click',e=>{if(e.target!==dlg)return;const r=dlg.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dlg.close()});
dlg.addEventListener('close',()=>{if(lastFocus?.isConnected)lastFocus.focus({preventScroll:true})});
function choice(id,ic,title,detail=''){return `<button type="button" class="choice" data-choice="${esc(id)}">${icon(ic)}<span><b>${esc(title)}</b>${detail?`<small>${esc(detail)}</small>`:''}</span>${icon('chevron-right')}</button>`}
function handleChoices(cb){dlg.querySelectorAll('[data-choice]').forEach(b=>b.onclick=()=>Promise.resolve(cb(b.dataset.choice)).catch(e=>notify(e.message)))}
function frame(){
 const shell=document.querySelector('.studio-shell');shell.classList.toggle('is-chat',page==='chat');shell.classList.toggle('is-canvas',page==='canvas');
 const side=$('#studio-rail');
 function railItem([key,symbol,label]){
 const on=page===key||(key==='home'&&page==='editor');
 return `<button class="rail-item ${on?'active':''}" title="${esc(label)}" aria-label="${esc(label)}" ${on?'aria-current="page"':''} data-nav="${key}"><span class="rail-item-icon"><i class="el-icon">${icon(symbol)}</i></span><span class="rail-item-label">${esc(label)}</span></button>`;
 }
 side.innerHTML=`<div class="rail-brand" role="button" tabindex="0" data-nav="home" title="项目控制台" aria-label="回到项目控制台"><div class="brand-mark"><img src="/assets/ui/avatar.png" alt=""></div><span>盐值AI</span></div><nav class="rail-nav">${navGroups.map(([name,rows])=>`<div class="rail-group" role="group" aria-label="${name}"><span class="rail-group-label">${name}</span>${rows.map(railItem).join('')}</div>`).join('')}</nav><div class="rail-foot">${railItem(['theme','sun','主题'])}${railItem(['agent','adjustments','Agent'])}<button id="collapse" class="rail-item rail-collapse" aria-label="切换导航宽度" title="切换导航宽度"><span class="rail-item-icon"><i class="el-icon">${icon(state.settings.railCollapsed?'layout-sidebar-left-expand':'layout-sidebar-left-collapse')}</i></span><span class="rail-item-label">${state.settings.railCollapsed?'展开':'收起'}</span></button></div>`;
 const project=state.projects.find(p=>p.id===activeId),titles={home:'项目控制台',writing:'写作台',cover:'封面生成',cut:'一键切割',chat:'聊天',canvas:'画布',activity:'任务中心',logs:'内置模型日志',settings:'模型与偏好',theme:'界面主题',agent:'Agent 控制台',pet:'桌宠中心',editor:project?.title||'项目工作区',motion:'动态镜头',assets:'元素库',cli:'平台客户端'};
 $('#studio-header').innerHTML=`<div class="topbar-title"><button class="iconbtn mobile-nav" id="mobile" aria-label="展开导航">${icon('menu')}</button>${page==='editor'?`<button class="cmdk-trigger" id="backlib">${icon('arrow-left')}项目</button>`:''}<div class="title-stack"><div class="eyebrow">${page==='editor'?'WORKSPACE':'盐值AI'}</div><h1>${esc(titles[page]||page)}</h1></div></div><div class="topbar-right"><button class="cmdk-trigger" id="jump">${icon('search')}<span>快速跳转</span><kbd>Ctrl K</kbd></button><div class="topbar-context" id="summary-counts"></div></div>`;
 side.querySelector('.rail-brand').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();nav('home')}};
 function nav(id){document.body.classList.remove('navopen');if(id==='theme')return StudioAppearance.menu(side.querySelector('[data-nav=theme]'),api());go(id)}
 side.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>nav(b.dataset.nav));$('#mobile').onclick=()=>document.body.classList.toggle('navopen');$('#jump').onclick=quick;$('#backlib')?.addEventListener('click',()=>go('home'));$('#collapse').onclick=()=>{state.settings.railCollapsed=!state.settings.railCollapsed;applyPreferences();frame();save().catch(()=>{})};
 document.title=(titles[page]||'工作室')+' · 盐值AI独立版';counters()
}
function counters(){
 const el=$('#summary-counts');if(!el)return;
 const active=state.projects.filter(p=>(p.status||'active')==='active');
 const project=page==='editor'?active.find(p=>p.id===activeId):null;
 const assets=project?(project.assets||[]):active.flatMap(p=>p.assets||[]);
 const characters=assets.filter(a=>['人物','character','person','role','角色'].includes(a.type)).length;
 const others=assets.filter(a=>!['人物','character','person','role','角色',...(project?['妖兽','creature']:[])].includes(a.type)).length;
 const counts=[project?[project.episodes?.length||0,'剧集']:[active.length,'项目'],[characters,'人物'],[others,'资产']];
 el.innerHTML=counts.map(([n,t])=>`<span><b>${n}</b>${t}</span>`).join('');
}

function go(name,id=null,tab=null){
 if(name==='agent'&&init&&document.querySelector('#studio-rail [data-nav]')&&page!=='agent'&&window.AssistantDesk?.drawer)return AssistantDesk.drawer(api(),typeof id==='string'?id:(id?.projectId||(page==='editor'?activeId:null)));
 if(name==='guide'){if(dlg.open)dlg.close();guide();return}if(!['home','editor',...navItems.map(v=>v[0])].includes(name))name='home';
 if(dlg.open)dlg.close();
 window.CreativeDesk?.close();if(page==='editor')window.StudioEditor?.close?.();if(['canvas','writing','cut'].includes(page))window.StudioTools?.close?.();window.StudioDesk?.close?.();window.MotionDesk?.close?.();window.AssistantDesk?.close?.();window.StudioAppearance?.close?.();window.Companion?.close?.();window.StudioQueue?.close?.();window.CliDesk?.close?.();
 page=name;activeId=id;editorView=tab;selecting=false;selected.clear();document.body.dataset.view=page;
 document.body.classList.remove('navopen');frame();main.innerHTML='';window.scrollTo(0,0);
 if(name==='home')drawHome();
 else if(name==='editor'){
  const p=state.projects.find(p=>p.id===id);
  if(!p)return go('home');
  const edApi={...api(),save:()=>{p.updatedAt=new Date().toISOString();return save()}};
  window.StudioEditor.open(main,p,edApi,typeof tab==='object'&&tab?tab:{tab:tab||'script'});
 }else if(['writing','canvas'].includes(name))window.CreativeDesk.open(main,name,api());
 else if(name==='cut')window.StudioTools.open(main,name,api());
 else if(name==='motion')window.MotionDesk.open(main,api());
 else if(name==='cli')CliDesk.open(main,api());
 else if(name==='activity')StudioQueue.open(main,api());
 else if(name==='theme')StudioAppearance.open(main,api());
 else if(name==='pet'&&window.PetPanel?.mode()==='picker')PetPanel.picker(main,api());
 else if(name==='pet')Companion.open(main,api());
 else if(name==='agent'||name==='logs')AssistantDesk.open(main,name,api());
 else window.StudioDesk.open(main,name,api());
}
function api(){return {state,activeId,save,log,notify,home:()=>go('home'),openTool:(n,target)=>go(n,target||null),openProject:(id,tab)=>go('editor',id,tab),icon,art,assetUrl,esc,req,json,modal,choice,handleChoices,download,guide,openSample,refresh:()=>go(page,activeId,editorView)}}
function openSample(k,tab){let p=state.projects.find(x=>x.lesson===k&&(x.status||'active')==='active');
 if(!p){p=FilmSeed.sample(k);state.projects.unshift(p);log('添加练习项目《'+p.title+'》');save().catch(()=>{})}
 go('editor',p.id,tab)}
function guide(){modal('从三张图做一集漫剧',`<p class="muted">以《雨停之前》为例，练习一段 12 秒的有字幕分镜短片。</p>${[['读剧本','先找出人物想做的事。把「走到邮筒前」「抽出信」「来到海边」分成三个可见的动作。'],['准备素材','给阿禾、街角和明信片分别建资料卡。用同一组角色与场景图维持画面连续性。'],['排分镜','给每个动作一张图。远景交代地点，特写交代信的线索，最后回到全景。'],['试剪与导出','播放一遍，把第二个镜头从 4 秒改成 2 秒，再比较节奏。满意后导出视频。']].map(([t,d],i)=>`<div class="guide-step"><b>0${i+1}</b><div><strong>${t}</strong><p>${d}</p></div></div>`).join('')}<div class="formfoot"><button class="btn" data-extra-lesson="coast">镜头节奏练习</button><button class="btn" data-extra-lesson="radio">画外音练习</button><button class="btn primary" id="try-lesson">${icon('player-play')}进入练习分镜</button></div>`);$('#try-lesson').onclick=()=>openSample('rain','shots');dlg.querySelectorAll('[data-extra-lesson]').forEach(b=>b.onclick=()=>openSample(b.dataset.extraLesson,'shots'))}
function quick(){
 modal('快速跳转',`<div class="visual-cmdk cmdk-panel"><div class="cmdk-head"><i class="el-icon cmdk-search-icon">${icon('search')}</i><input id="jump-search" class="cmdk-input" role="combobox" aria-expanded="true" aria-controls="jump-out" aria-label="搜索项目、剧集、分镜或工具" placeholder="跳到项目 / 剧集 / 分镜，或执行动作…" autocomplete="off"><button type="button" class="cmdk-esc cmdk-kbd" aria-label="关闭快速跳转">ESC</button></div><div id="jump-out" class="cmdk-list" role="listbox" aria-label="搜索结果"></div><div class="cmdk-foot"><span><kbd>↑↓</kbd> 选择</span><span><kbd>Enter</kbd> 跳转</span><span><kbd>Ctrl K</kbd> 随时唤起</span></div></div>`);
 const input=$('#jump-search'),list=$('#jump-out');let visible=[],selectedIndex=0;
 const here=state.projects.find(p=>p.id===activeId),openStage=tab=>{const p=here||state.projects.find(p=>status(p)==='active');if(p)return go('editor',p.id,tab);go('home');$('#new-title')?.focus();notify('创建项目后即可进入分镜台')};
 const builtins=[
  ['home','folder','项目控制台','创作','projects xiangmu 项目'],['writing','pencil','写小说','创作','novel xiaoshuo 小说'],['animation','video','动画制作台','创作','animation donghua 动画 分镜 时间轴'],
  ['cover','photo','封面生成','出片','cover fengmian 生图'],['cut','scissors','一键切割','出片','split qiege 拆分'],['chat','messages','AI 聊天','灵感','chat liaotian 对话'],
  ['canvas','presentation','画布','灵感','canvas huabu 白板'],['activity','list-check','任务中心','管理','tasks renwu 任务'],['logs','file-text','内置模型日志','管理','builtin logs neizhi'],
  ['settings','settings','设置 · 模型与偏好','管理','settings shezhi'],['agent','adjustments','打开 Agent 控制台','动作','agent zhineng']
 ];
 const commands=builtins.map(([id,symbol,title,hint,keywords])=>({id,symbol,title,hint,keywords,run:()=>{dlg.close();return id==='animation'?openStage('shots'):go(id)}}));
 if(here){for(const [key,symbol,title,hint] of [['assets','stack-2','打开元素库 / 出图','动作'],['script','file-text','回到剧本台','当前项目'],['shots','video','回到分镜台','当前项目']])commands.push({id:'stage:'+key,symbol,title,hint,run:()=>openStage(key)})}
 for(const project of state.projects.filter(p=>(p.status||'active')==='active')){
  commands.push({id:'p:'+project.id,symbol:'folder-open',title:project.title,hint:'打开项目',run:()=>go('editor',project.id)});
  for(const episode of project.episodes||[]){
   const open=(tab,shotId)=>go('editor',project.id,{episodeId:episode.id,shotId,tab});
   commands.push({symbol:'file-text',title:episode.title||'未命名剧集',hint:project.title+' · 剧集',run:()=>open('script')});
   for(const shot of episode.shots||[])commands.push({symbol:'movie',title:shot.title||'未命名镜头',hint:[project.title,episode.title,'分镜'].join(' · '),run:()=>open('shots',shot.id)});
  }
 }
 function highlight(index,scroll){
  selectedIndex=index;
  Array.from(list.children).forEach((row,i)=>{if(row.matches('button')){row.classList.toggle('on',i===index);row.setAttribute('aria-selected',String(i===index));}});
  const active=list.querySelector('.on');if(active){input.setAttribute('aria-activedescendant',active.id);if(scroll)active.scrollIntoView({block:'nearest'});}else input.removeAttribute('aria-activedescendant');
 }
 function update(){
  const q=input.value.trim().toLowerCase(),terms=q.split(/\s+/);
  const extras=utilities.filter(([id])=>id!=='agent').map(([id,symbol,title])=>({id,symbol,title,hint:'工具',run:()=>go(id)}));
  visible=!q?commands.slice(0,14):[...commands,...extras].map(cmd=>{
   const hay=[cmd.title,cmd.hint,cmd.id,cmd.keywords].join(' ').toLowerCase(),ranks=terms.map(term=>hay.indexOf(term));
   return {cmd,score:ranks.includes(-1)?0:ranks.reduce((score,at)=>score+(at===0?3:1),0)}
  }).filter(x=>x.score).sort((a,b)=>b.score-a.score).slice(0,14).map(x=>x.cmd);
  list.innerHTML=visible.map((item,i)=>`<button type="button" id="jump-row-${i}" role="option" tabindex="-1" class="cmdk-item" data-choice="${esc(item.id||'target-'+i)}"><span class="cmdk-item-icon">${icon(item.symbol)}</span><span class="cmdk-item-label">${esc(item.title)}</span><span class="cmdk-item-hint">${esc(item.hint)}</span></button>`).join('')||'<div class="cmdk-empty">没有匹配的结果</div>';
  Array.from(list.querySelectorAll('button')).forEach((row,i)=>{row.onclick=visible[i].run;row.onmouseenter=()=>highlight(i,false);});list.scrollTop=0;highlight(0,false);
 }
 dlg.querySelector('.cmdk-esc').onclick=()=>dlg.close();input.oninput=update;
 input.onkeydown=e=>{if(e.isComposing||!visible.length)return;if(e.key==='Enter'){e.preventDefault();visible[selectedIndex].run();}else if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();highlight((selectedIndex+(e.key==='ArrowDown'?1:-1)+visible.length)%visible.length,true);}};
 update();input.focus();
}
function newProject(p=null){
 modal(p?'项目资料':'新建漫剧项目',`<form id="project-form"><div class="formgrid"><label class="field">项目名称<input id="p-name" required maxlength="120" value="${esc(p?.title)}" placeholder="给你的故事起个名字" autocomplete="off"></label><label class="field">故事简介<textarea id="p-desc" maxlength="10000" placeholder="谁遇到了什么事？">${esc(p?.description)}</textarea></label><label class="field">画面比例<select id="p-ratio">${['16:9','9:16','1:1'].map(v=>`<option ${(p?.ratio||'16:9')===v?'selected':''}>${v}</option>`).join('')}</select></label></div><div class="formfoot"><button type="button" class="btn" id="p-cancel">取消</button><button class="btn primary">${p?'保存资料':'创建并写剧本'}</button></div></form>`);
 $('#p-cancel').onclick=()=>dlg.close();$('#p-name').focus();$('#project-form').onsubmit=async e=>{e.preventDefault();const name=$('#p-name').value.trim();if(!name){$('#p-name').setCustomValidity('请输入项目名称');$('#p-name').reportValidity();$('#p-name').oninput=()=>$('#p-name').setCustomValidity('');return}
 const item=p||FilmSeed.makeProject(name);item.title=name;item.description=$('#p-desc').value.trim();item.ratio=$('#p-ratio').value;item.updatedAt=new Date().toISOString();if(!p)state.projects.unshift(item);log((p?'更新':'创建')+'项目《'+name+'》');e.submitter.disabled=true;await save();dlg.close();if(!p)go('editor',item.id);else go('home')};
}
function drawHome(){
 const ps=state.projects.filter(p=>status(p)==='active'),assets=ps.flatMap(p=>p.assets||[]),eps=ps.flatMap(p=>p.episodes||[]);
 const counts=[[ps.length,'活跃项目'],[assets.filter(a=>['人物','角色','character','person','role'].includes(a.type)).length,'人物'],[assets.filter(a=>['场景','scene','location'].includes(a.type)).length,'场景'],[eps.length,'剧集'],[eps.reduce((n,e)=>n+(e.shots?.length||0),0),'分镜']];
 main.innerHTML=`<section class="projects-dashboard" aria-labelledby="projects-title"><div class="project-command"><div class="command-copy"><div class="eyebrow">PROJECT BOARD</div><h2 id="projects-title">你的故事片场</h2><p class="muted">从一部小说到一部短剧：剧本 · 分镜 · 元素 · 出图 · 视频，全在这里发生。</p><form class="create-box" id="launch-project"><div class="el-input el-input--large"><div class="el-input__wrapper"><input class="el-input__inner" id="new-title" aria-label="新项目名称" autocomplete="off" required maxlength="120" placeholder="给新项目起个名字…"></div></div><button class="el-button el-button--primary el-button--large" type="submit">${icon('plus')}<span>开拍</span></button></form><div class="backup-actions"><button class="el-button is-text el-button--small" id="p-import">${icon('upload')}<span>导入项目包</span></button><button class="el-button is-text el-button--small" id="p-export">${icon('download')}<span>整库备份</span></button><button class="el-button is-text el-button--small" id="lib-restore">${icon('upload')}<span>恢复整库</span></button></div></div><div class="command-stats">${counts.map(([v,n],i)=>`<div class="command-stat ${i?'':'is-lead'}"><strong>${v}</strong><span>${n}</span></div>`).join('')}</div></div>
 <div class="library-bar"><div class="project-library-tabs" id="statusTabs" role="tablist"></div><div class="library-tools"><button class="el-button el-button--danger is-plain" id="delete-many">${icon('trash')}<span>批量删除</span></button><label class="el-input library-search"><span class="el-input__wrapper">${icon('search')}<input class="el-input__inner" id="pq" aria-label="搜索项目" placeholder="搜索名称 / ID / 描述" value="${esc(query)}"></span></label><select id="sort" class="library-sort" aria-label="项目排序"><option value="updated">最近更新</option><option value="recent">最近打开</option><option value="title">名称</option><option value="created">创建时间</option></select><button class="el-button" id="export-many">${icon('check')}<span>批量导出</span></button><button class="el-button is-circle" id="lib-refresh" title="刷新当前项目列表" aria-label="刷新当前项目列表">${icon('rotate-clockwise')}</button></div></div><div id="selection-bar"></div><div id="cards" class="poster-grid"></div></section>`;
 $('#launch-project').onsubmit=async e=>{e.preventDefault();const name=$('#new-title').value.trim();if(!name){$('#new-title').focus();return}const p=FilmSeed.makeProject(name);e.submitter.disabled=true;state.projects.unshift(p);log('创建项目《'+name+'》');await save();go('editor',p.id)};
 $('#p-import').onclick=()=>importDialog('import');$('#p-export').onclick=()=>packageDownload().catch(e=>notify(e.message));$('#lib-restore').onclick=()=>importDialog('restore');
 $('#delete-many').onclick=()=>{if(filter==='trash'){clearTrash();return}selecting=!selecting;selected.clear();drawCards()};
 $('#export-many').onclick=()=>{selecting=!selecting;selected.clear();drawCards()};
 $('#lib-refresh').onclick=async()=>{await queue;const next=await(await req('/api/state')).json();if(next.revision!==revision){if(StudioQueue.working?.())return notify('请在本机任务结束后刷新。');applyState(next);frame();drawHome()}else drawCards();notify('已刷新项目列表')};
 $('#pq').oninput=e=>{query=e.target.value;drawCards()};$('#sort').value=sort;$('#sort').onchange=e=>{sort=e.target.value;drawCards()};drawCards()
}
function clearTrash(){
 const total=ProjectLibrary.trashRows(state.projects).length;if(!total)return;
 modal('清空回收站',`<p>确定永久删除回收站中的 ${total} 项内容？</p><div class="formfoot"><button class="btn" id="keep-items">取消</button><button class="btn primary" id="empty-trash">确认删除</button></div>`);
 $('#keep-items').onclick=()=>dlg.close();$('#empty-trash').onclick=async e=>{e.target.disabled=true;state.projects=state.projects.filter(p=>status(p)!=='trash');for(const p of state.projects)delete p.deletedEpisodes;log('清空项目回收站');await save();go('home')}
}
async function trashEpisodeAction(projectId,episodeId,action){
 const p=state.projects.find(item=>item.id===projectId),entry=p?.deletedEpisodes?.find(item=>item.episode.id===episodeId);if(!entry)return;
 async function apply(){
  if(action==='restore'){if(p.episodes.some(ep=>ep.id===episodeId))return notify('原项目中已有相同编号的剧集');p.episodes.splice(Math.max(0,Math.min(p.episodes.length,entry.index)),0,entry.episode)}
  p.deletedEpisodes=p.deletedEpisodes.filter(item=>item!==entry);p.updatedAt=new Date().toISOString();
  log((action==='restore'?'恢复剧集':'永久删除剧集')+'《'+entry.episode.title+'》');await save();go('home')
 }
 if(action==='restore')return apply();
 modal('永久删除剧集',`<p>确定永久删除《${esc(entry.episode.title)}》及其分镜？</p><div class="formfoot"><button class="btn" id="keep">取消</button><button class="btn primary" id="erase">永久删除</button></div>`);
 $('#keep').onclick=()=>dlg.close();$('#erase').onclick=async e=>{e.target.disabled=true;await apply()}
}
const statusNames={active:'进行中',archived:'已归档',trash:'回收站'};
const status=p=>p.status||'active';
function drawCards(){
 const items=state.projects.filter(p=>status(p)===filter&&[p.title,p.description,p.id].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
 const dateKey=sort==='recent'?'lastOpenedAt':sort==='created'?'createdAt':'updatedAt';
 items.sort((a,b)=>sort==='title'?a.title.localeCompare(b.title,'zh-CN'):String(b[dateKey]||'').localeCompare(String(a[dateKey]||'')));
 const out=$('#cards'),trash=filter==='trash',trashRows=trash?ProjectLibrary.trashRows(state.projects):[];
 $('#statusTabs').innerHTML=[['active','folder-open','活跃'],['archived','archive','已归档'],['trash','trash','回收站']].map(([id,s,l])=>`<button role="tab" aria-selected="${filter===id}" class="${filter===id?'active':''}" data-f="${id}">${icon(s)}<span>${l}</span></button>`).join('');
 $('#statusTabs').querySelectorAll('button').forEach(b=>b.onclick=()=>{filter=b.dataset.f;selecting=false;selected.clear();query='';$('#pq').value='';drawCards()});
 $('#delete-many').disabled=trash?!trashRows.length:!items.length;$('#delete-many').querySelector('span').textContent=trash?'清空回收站':'批量删除';$('#delete-many').hidden=selecting&&!trash;
 $('#export-many').hidden=trash;$('#export-many').querySelector('span').textContent=selecting?'退出批量选择':'批量导出';
 $('#pq').closest('label').hidden=trash;$('#sort').hidden=trash;
 const bar=$('#selection-bar');bar.hidden=!selecting;bar.className=selecting?'project-batch-bar':'';bar.innerHTML=selecting?`<span>${icon('list-check')}已选 ${selected.size} 个项目</span><div><button class="el-button el-button--small" id="b-select">${items.length&&items.every(p=>selected.has(p.id))?'取消全选':'全选当前列表'}</button><button class="el-button el-button--primary el-button--small" id="b-export" ${selected.size?'':'disabled'}>导出所选项目</button><button class="el-button el-button--danger el-button--small" id="b-trash" ${selected.size?'':'disabled'}>删除所选项目（${selected.size}）</button></div>`:'';
 if(selecting){$('#b-select').onclick=()=>{const all=items.every(p=>selected.has(p.id));for(const p of items)all?selected.delete(p.id):selected.add(p.id);drawCards()};$('#b-export').onclick=()=>packageDownload([...selected]).catch(e=>notify(e.message));$('#b-trash').onclick=async()=>{for(const p of state.projects)if(selected.has(p.id)){p.status='trash';p.updatedAt=new Date().toISOString()}log('将 '+selected.size+' 个项目移入回收站');selecting=false;selected.clear();await save();go('home')}}
 const context={esc,icon,assetUrl,selecting,selected},visible=trash?trashRows:items;
 out.className=!visible.length?'empty-state':trash?'trash-project-list':'poster-grid'+(state.settings.listView?' as-list':'');
 out.innerHTML=visible.length?visible.map(row=>trash?ProjectLibrary.trashItem(row,context):ProjectLibrary.poster(row,context)).join(''):`<span class="el-icon">${icon(trash?'trash':'folder')}</span><span>${query?'没有匹配的项目':trash?'回收站为空':filter==='archived'?'暂无归档项目':'片场还空着，写下第一个项目名，开拍'}</span>`;
 const act=(id,action)=>projectAction(id,action).catch(e=>notify(e.message));
 const openCard=id=>{
  if(selecting){selected.has(id)?selected.delete(id):selected.add(id);drawCards();return}
  const p=state.projects.find(item=>item.id===id);if(!p)return;
  p.lastOpenedAt=new Date().toISOString();save().catch(e=>notify(e.message));go('editor',id)
 };
 out.onclick=event=>{
  const target=event.target,card=target.closest('[data-open]'),button=target.closest('button');
  if(button?.dataset.menu)return projectMenu(button.dataset.menu);
  if(button?.dataset.libAct){
   const row=button.closest('[data-trash-project]'),action=button.dataset.libAct;
   if(row?.dataset.trashEpisode)return trashEpisodeAction(row.dataset.trashProject,row.dataset.trashEpisode,action).catch(e=>notify(e.message));
   return act(row?.dataset.trashProject||card.dataset.open,action)
  }
  if(card){if(target.closest('.poster-selector'))event.preventDefault();openCard(card.dataset.open)}
 };
 out.onkeydown=event=>{const card=event.target;if(card.matches('[data-open]')&&(event.key==='Enter'||event.key===' ')){event.preventDefault();openCard(card.dataset.open)}};
 out.oncontextmenu=event=>{const card=event.target.closest('[data-open]');if(card&&!selecting){event.preventDefault();projectMenu(card.dataset.open)}};
 if(visible.length)ProjectLibrary.measure(req,revision,out);counters()
}
function history(p){
 p.versions??=[];
 const short=()=>{const {versions,createdAt,updatedAt,lastOpenedAt,status,...content}=p;return structuredClone(content)};
 function capture(label){p.versions.unshift({at:new Date().toISOString(),label,content:short()});let localCount=0;p.versions=p.versions.filter(v=>v.originalId||++localCount<=12)}
 function show(){const d=modal('版本历史',`<p class="muted">保留最近 12 个手动版本。迁入的原版快照单独保留；快照媒体取自备份中仍可用的同名文件。</p><div class="formfoot"><button class="btn primary" id="save-version">保存当前版本</button></div><div class="scrollchoices">${p.versions.map((v,i)=>choice(String(i),'history',v.label,new Date(v.at).toLocaleString('zh-CN'))).join('')||'<p>尚未保存版本。</p>'}</div>`);
 d.querySelector('#save-version').onclick=async e=>{e.currentTarget.disabled=true;capture(p.title);await save();show()};handleChoices(k=>{const v=p.versions[Number(k)];if(!v?.content)return;modal('恢复项目版本',`<p>恢复 ${esc(new Date(v.at).toLocaleString('zh-CN'))} 的内容。当前内容会先存为一个版本。</p><div class="formfoot"><button class="btn" id="v-no">返回</button><button class="btn primary" id="v-yes">恢复此版本</button></div>`);$('#v-no').onclick=show;$('#v-yes').onclick=async e=>{e.currentTarget.disabled=true;const restored=structuredClone(v.content);capture('恢复前 · '+p.title);const keep={id:p.id,status:p.status,createdAt:p.createdAt,lastOpenedAt:p.lastOpenedAt,versions:p.versions,...(p.originalImport?{originalImport:p.originalImport,originalMedia:p.originalMedia}: {})};for(const prop of Object.keys(p))delete p[prop];Object.assign(p,restored,keep,{updatedAt:new Date().toISOString()});log('恢复项目版本《'+p.title+'》');await save();dlg.close();go('home');notify('版本已恢复')}})}show()
}
function projectMenu(id){const p=state.projects.find(x=>x.id===id),s=status(p);
 let items=s==='active'?[['open','pencil','打开项目'],['edit','adjustments','修改名称与比例'],['duplicate','folders','复制项目'],['history','history','版本历史'],['cover','photo','制作封面'],['archive','archive','归档项目']]:[['restore','restore','恢复到进行中']];
 if(p.originalMedia?.length)items.push(['original-media','photo','查看迁入的原版素材']);
 items.push(['export','download','导出项目包'],[s==='trash'?'delete':'trash','trash',s==='trash'?'彻底删除':'移入回收站']);
 modal(p.title,items.map(a=>choice(...a)).join(''));handleChoices(action=>projectAction(id,action));
}
async function projectAction(id,action){
  const p=state.projects.find(item=>item.id===id);if(!p)return;
  if(action==='rename'){
   modal('重命名项目',`<form id="project-rename"><label class="field">项目名称<input id="rename-title" required maxlength="120" value="${esc(p.title)}"></label><div class="formfoot"><button type="button" class="btn" id="rename-cancel">取消</button><button class="btn primary">确定</button></div></form>`);
   const input=$('#rename-title');input.focus();input.select();$('#rename-cancel').onclick=()=>dlg.close();
   $('#project-rename').onsubmit=async event=>{event.preventDefault();const name=input.value.trim();if(!name)return input.focus();p.title=name;p.updatedAt=new Date().toISOString();event.submitter.disabled=true;log('重命名项目《'+name+'》');await save();go('home')};return
  }
  if(action==='open')return go('editor',id);if(action==='edit')return newProject(p);if(action==='cover')return go('cover',id);
  if(action==='history')return history(p);
  if(action==='original-media')return originalMedia(p);
  if(action==='duplicate'){const copy=structuredClone(p),now=new Date().toISOString();Object.assign(copy,{id:crypto.randomUUID(),title:p.title+' · 副本',createdAt:now,updatedAt:now,versions:[]});delete copy.lesson;delete copy.lastOpenedAt;state.projects.unshift(copy);log('复制《'+p.title+'》');await save();dlg.close();go('home');notify('已创建项目副本');return}
  if(action==='export'){await packageDownload([id]);dlg.close();return}
  if(action==='delete'){modal('彻底删除项目',`<p>《${esc(p.title)}》的剧本、分镜与资料卡会从本机片库删除。</p><div class="formfoot"><button class="btn" id="keep">取消</button><button class="btn primary" id="erase">彻底删除</button></div>`);$('#keep').onclick=()=>dlg.close();$('#erase').onclick=async()=>{state.projects=state.projects.filter(x=>x.id!==id);log('彻底删除《'+p.title+'》');await save();go('home')};return}
  p.status={restore:'active',archive:'archived',trash:'trash'}[action];p.updatedAt=new Date().toISOString();log('《'+p.title+'》移至'+statusNames[p.status]);await save();go('home');notify('已移至'+statusNames[p.status]);
}
async function packageDownload(ids=null){
 await save();const url=ids?'/api/export?'+ids.map(v=>'id='+encodeURIComponent(v)).join('&'):'/api/backup';const b=await(await req(url)).blob();const label=ids?(ids.length===1?state.projects.find(p=>p.id===ids[0]).title:'所选项目'):'全部片库';
 download(b,'盐值AI-'+label.replace(/[\\/:*?"<>|]/g,'_')+'.zip');notify('已生成备份文件');
}
function originalMedia(p){
 const rows=(p.originalMedia||[]).filter(x=>typeof x.path==='string'&&/^\/media\/[a-f0-9]{64}\.[a-z0-9]+$/.test(x.url));
 modal('迁入的原版素材','<label class="field">按文件名查找<input class="control" type="search" id="original-search"></label><div class="scrollchoices" id="original-files"></div>');
 const list=$('#original-files'),input=$('#original-search');
 function draw(){
   const term=input.value.trim().toLowerCase();list.replaceChildren();
   for(const row of rows.filter(x=>x.path.toLowerCase().includes(term))){
     const a=document.createElement('a');a.href=row.url;a.download=row.path.split('/').pop();a.className='choice';a.textContent=row.path;list.append(a);
   }
   if(!list.childElementCount)list.textContent='没有匹配的素材。';
 }
 input.oninput=draw;draw();
}
function originalImport(){
 modal('迁移原版项目或整库',`<form id="original-form"><div class="formgrid"><label class="field">原版项目包或整库 ZIP<input required type="file" accept=".zip,application/zip" id="original-file"></label><p>先查看可迁入的项目、历史版本、对话、画布和写作作品。确认后合并到本机片库，同名项目保留两份，相同来源与内容只收录一次。</p><div id="original-preview" aria-live="polite"></div></div><div class="formfoot"><button class="btn primary" id="original-submit">预览迁移范围</button></div></form>`);
 const form=$('#original-form'), file=$('#original-file'),button=$('#original-submit'),panel=$('#original-preview');
 let preview=null;
 file.onchange=()=>{preview=null;panel.replaceChildren();button.disabled=false;button.textContent='预览迁移范围';};
 form.onsubmit=async e=>{
   e.preventDefault();const zip=file.files[0];if(!zip)return;
   const committing=!!preview;button.disabled=true;file.disabled=true;button.textContent=committing?'正在合并…':'正在核验原版文件…';
   try{
     if(committing)await save();
     const headers={'Content-Type':'application/zip'};if(committing)headers['If-Match']=String(revision);
     const response=await(await req('/api/migration/'+(committing?'import':'preview'),{method:'POST',headers,body:zip})).json();
     if(committing){
       applyState(response.state);const p=response.preview,w=p.workspaces;const message=`已合并 ${p.added} 个项目、${p.addedVersions} 个快照、${w.chatsChanged||0} 段对话、${w.boardsChanged||0} 张画布、${w.booksChanged||0} 部作品。`;log(message);await save();dlg.close();filter='active';query='';go('home');notify(message);return;
     }
     if(!form.isConnected)return;
     preview=response.preview;
     panel.innerHTML=`<p><b>${preview.kind==='projects'?'原版项目包':'原版整库备份'}</b> · 可新增 ${preview.added} 个项目，已收录 ${preview.duplicates} 个。</p><div class="scrollchoices">${preview.projects.map(p=>`<div class="choice"><span><b>${esc(p.name)}</b><small>${p.chapters} 章 · ${p.episodes} 集 · ${p.shots} 镜 · ${p.assets} 个元素 · ${p.media} 份素材 · ${p.versions} 个快照${p.trash?' · 回收站':''}${p.duplicate?(p.newVersions?' · 可补入 '+p.newVersions+' 个快照':' · 已收录'):''}</small></span></div>`).join('')}</div><p>${esc(preview.scope)}</p>${preview.kind==='library'?`<p><b>工作区</b> · ${preview.workspaces.chats} 段对话（${preview.workspaces.messages} 条消息）、${preview.workspaces.boards} 张画布（${preview.workspaces.nodes} 个节点）、${preview.workspaces.books} 部作品（${preview.workspaces.chapters} 章）。其中 ${preview.workspaces.changes} 项有新内容。${preview.trash} 个项目将放回回收站。</p><p>聊天附件保留文件名（${preview.workspaces.attachmentNames} 项）；临时对话跳过 ${preview.workspaces.temporaryChats} 段，缺失或外链的工作区媒体 ${preview.workspaces.missingMedia} 项。</p>`:''}<p>单个素材上限 128 MB；本包有 ${preview.skippedMedia} 份超限、空文件或不支持格式的素材，${preview.remoteVideos} 个镜头仅存外部视频记录。其余媒体可在项目菜单中下载。</p>`;
   }catch(err){if(form.isConnected)panel.textContent=err.message;if(err.status===409)showConflict();}
   finally{file.disabled=false;button.disabled=!!preview&&!preview.changes;button.textContent=preview?(preview.changes?'确认合并到片库':'全部资料已收录'):'预览迁移范围';}
 };
}
function importDialog(mode){modal(mode==='restore'?'恢复整库':'导入项目包',`<form id="importform"><div class="formgrid"><p>${mode==='restore'?'恢复会替换当前片库、设置及操作记录。你可以先导出整库备份。':'选择本地工作台导出的 ZIP 项目包，项目和素材将加入当前片库。'}</p><label class="field">选择 ZIP 文件<input id="zipfile" required type="file" accept=".zip,application/zip"></label><button type="button" class="btn" id="original-import">迁移原版项目包 / 整库备份…</button></div><div class="formfoot">${mode==='restore'?'<button type="button" class="btn" id="before-restore">先备份当前片库</button>':''}<button class="btn primary">${mode==='restore'?'替换并恢复':'导入项目'}</button></div></form>`);
 $('#original-import').onclick=originalImport;
 $('#before-restore')?.addEventListener('click',()=>packageDownload().catch(e=>notify(e.message)));$('#importform').onsubmit=async e=>{e.preventDefault();const f=$('#zipfile').files[0];if(!f)return;const btn=e.submitter;btn.disabled=true;try{await save();const r=await req('/api/'+mode,{method:'POST',headers:{'Content-Type':'application/zip','If-Match':String(revision)},body:f});applyState(await r.json());log(mode==='restore'?'从备份恢复片库':'导入项目包');await save();filter='active';query='';go('home');notify('已完成'+(mode==='restore'?'整库恢复':'项目导入'))}catch(err){notify(err.message);if(err.status===409)showConflict()}finally{btn.disabled=false}}}
function batch(){const active=state.projects.filter(p=>status(p)===filter);modal('批量管理项目',`<form id="batchform"><div class="scrollchoices">${active.map(p=>`<label class="choice"><input type="checkbox" value="${esc(p.id)}"><b>${esc(p.title)}</b></label>`).join('')||'<p>当前分类为空。</p>'}</div><div class="formfoot">${filter==='trash'?'':'<button name="trash" class="btn danger">移入回收站</button>'}<button name="export" class="btn primary">导出所选项目</button></div></form>`);$('#batchform').onsubmit=async e=>{e.preventDefault();const ids=[...e.target.querySelectorAll('input:checked')].map(x=>x.value);if(!ids.length)return notify('请先选择项目');const btn=e.submitter;btn.disabled=true;try{if(btn.name==='export')await packageDownload(ids);else{active.filter(p=>ids.includes(p.id)).forEach(p=>{p.status='trash';p.updatedAt=new Date().toISOString()});log('将 '+ids.length+' 个项目移入回收站');await save()}go('home')}catch(err){notify(err.message)}finally{btn.disabled=false}}}
function packages(){modal('项目与备份',[['import','file-import','导入项目包','将项目和配套媒体加入片库'],['batch','folders','批量管理','勾选项目后批量导出或移入回收站'],['backup','database','备份整库','保存所有项目、媒体和工作室设置'],['restore','restore','恢复整库','从本机工作台的整库备份恢复']].map(a=>choice(...a)).join(''));handleChoices(async k=>{if(k==='batch')return batch();if(k==='backup'){await packageDownload();dlg.close()}else importDialog(k)})}
document.addEventListener('keydown',e=>{if(init&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();quick()}if(e.key==='Escape')document.body.classList.remove('navopen')});
window.addEventListener('unhandledrejection',e=>{notify(e.reason?.message||'操作未完成，请重试。')});
async function start(){try{
 applyState(await(await req('/api/state')).json());
 if(!state.initialized){log('本机工作台已创建');await save()}
 init=true;const fromHash=()=>{
  const n=location.hash.slice(1);
  if(n.startsWith('project/')){
   let projectId;try{projectId=decodeURIComponent(n.slice(8))}catch{return go('home')}
   const p=state.projects.find(row=>row.id===projectId);
   if(p)return go('editor',p.id,{tab:'shots',episodeId:p.episodes?.[0]?.id,shotId:p.episodes?.[0]?.shots?.[0]?.id});
  }
  go(navItems.some(t=>t[0]===n)?n:'home')
 };fromHash();window.addEventListener('hashchange',fromHash);
 }catch(e){main.innerHTML=`<div class="panel"><h2>工作室暂时无法打开</h2><p>${esc(e.message)}</p><p>请双击「盐值AI独立版」启动本机服务。</p><button class="btn" id="retry">重新载入</button></div>`;$('#retry').onclick=()=>location.reload()}}
start();
})();
