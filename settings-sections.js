(function SettingsSectionsModule(){
'use strict';
const groups=[
 ['界面',[['theme','brush','主题外观']]],
 ['模型接入',[['text','messages','文本模型'],['route','adjustments','模型路由'],['image','photo','图片模型'],['hosting','cloud','图床'],['video','video','视频模型'],['status','grid-dots','内置模型状态'],['cost','chart-bar','成本中心']]],
 ['创作偏好',[['safety','shield','生成防误发'],['prompt','wand','提示词设置'],['library','pencil','提示词库'],['extract','settings','提取设置']]],
 ['运行环境',[['system','device-desktop','系统与诊断'],['plugins','stack-2','生成平台与插件']]]
];
const groupsOfCalls={text:'文本',image:'图片',video:'视频'};
function guard(url,opts,settings){
 if(opts?.method?.toUpperCase()!=='POST'||!settings?.generationGuard)return;
 const path=String(url).split('?')[0];
 let kind={'/api/ai/chat':'text','/api/ai/compare':'text','/api/ai/image':'image','/api/video/jobs':'video'}[path];
 if(path==='/api/cli/jobs'){try{kind=JSON.parse(opts.body).kind}catch{}}
 if(groupsOfCalls[kind]&&settings.generationGuard[kind]&&!window.confirm('将向所选渠道提交'+groupsOfCalls[kind]+'生成请求。确认发送？'))throw Error('已取消生成请求。');
}
function open(root,a){
 const detail=root.querySelector('.settings-detail'),nav=root.querySelector('.settings-nav'),model=root.querySelector('#settings-model'),local=root.querySelector('#settings-local');
 const account=document.createElement('div');account.className='settings-account-overview';detail.prepend(account);
 window.AccountDesk?.mount(account,a);
 const prefs=a.state.settings,esc=a.esc,button=(id,label)=>'<button type="button" class="btn" data-go="'+id+'">'+label+'</button>';
 const stateID='settings-audit-tab',known=new Set(groups.flatMap(([,items])=>items.map(([id])=>id)));
 let active=sessionStorage.getItem(stateID)||'text';if(!known.has(active))active='text';
 nav.innerHTML='<div class="settings-nav-head"><div class="eyebrow">Settings</div><h2>系统配置</h2></div>'+groups.map(([label,items])=>'<div class="settings-nav-group"><span class="settings-nav-label">'+label+'</span>'+items.map(([id,ic,name])=>'<button type="button" data-section="'+id+'">'+a.icon(ic)+'<span>'+name+'</span></button>').join('')+'</div>').join('');
 const overlines={text:'Text',image:'Image',video:'Video',hosting:'Media Hosting',status:'Built-in Models',cost:'Cost Center',safety:'Generation Safety',prompt:'Prompt',library:'Prompt Library',extract:'Extract',system:'System',route:'Model Routing',theme:'Appearance',plugins:'Plugins'};
 function heading(id,title){return '<div class="settings-head"><div><div class="eyebrow">'+overlines[id]+'</div><h2>'+title+'</h2></div></div>'}
 const panes={};for(const [id,,title] of groups.flatMap(([,items])=>items)){
  if(['text','image','plugins','route','system'].includes(id))continue;
  const pane=document.createElement('section');pane.hidden=true;pane.className='panel salt-settings-pane';pane.dataset.pane=id;
  pane.innerHTML=heading(id,title)+'<div data-content></div>';detail.append(pane);panes[id]=pane;
 }
 const body=id=>panes[id].querySelector('[data-content]');
 const field=(label,html)=>'<label class="field">'+label+html+'</label>';
 function chooseProject(){return '<select data-project>'+a.state.projects.filter(x=>(x.status||'active')==='active').map(x=>'<option value="'+esc(x.id)+'">'+esc(x.title)+'</option>').join('')+'</select>'}
 function getProject(el){return a.state.projects.find(p=>p.id===el.querySelector('[data-project]')?.value)}
 function extra(pane,section){const b=document.createElement('button');b.type='button';b.className='btn';b.textContent=section[1];b.onclick=()=>a.openTool(section[0]);pane.append(b)}
 function toolBox(el){for(const btn of el.querySelectorAll('[data-go]'))btn.onclick=()=>{const key=btn.dataset.go;if(known.has(key))select(key);else a.openTool(key)}}
 function report(err){a.notify(err?.message||'保存失败')}
 function save(){return a.save().then(()=>a.notify('设置已保存')).catch(report)}
 function mountTextPrompt(){
  const el=body('prompt');el.innerHTML='<form class="formgrid">'+field('创作聊天系统提示词','<textarea name="system" rows="6">'+esc(prefs.chatSystem||'你是中文漫剧创作助手。给出具体的建议。')+'</textarea>')+field('附加长期记忆','<textarea name="memory" rows="3">'+esc(prefs.chatMemory||'')+'</textarea>')+'<div class="actions"><button class="btn primary">保存提示词</button></div></form>';
  el.querySelector('form').onsubmit=e=>{e.preventDefault();const f=e.target.elements;prefs.chatSystem=f.system.value.trim();prefs.chatMemory=f.memory.value.trim();save()};
 }
 let libraryKind='script',libraryId=null;
 function mountLibrary(){
  const el=body('library'),items=prefs.settingsPrompts||=[],rows=items.filter(x=>(x.kind||'script')===libraryKind),sel=rows.find(x=>x.id===libraryId);
  el.innerHTML=`<div class="prompt-manager"><aside><b>类型</b><div class="actions"><button class="el-button el-button--small ${libraryKind==='script'?'el-button--primary':''}" data-kind="script">剧本</button><button class="el-button el-button--small ${libraryKind==='storyboard'?'el-button--primary':''}" data-kind="storyboard">分镜</button></div><div class="actions"><button class="el-button el-button--primary el-button--small" data-add>＋ 新增</button><button class="el-button el-button--small" data-import>导入</button><input type="file" accept=".txt,text/plain" hidden></div><div class="prompt-items">${rows.map(x=>`<button data-pick="${esc(x.id)}" aria-pressed="${x===sel}">${esc(x.title)}</button>`).join('')||'<p>暂无提示词</p>'}</div></aside><section>${sel?`<form class="formgrid">${field('名称','<input name="title" maxlength="100" required value="'+esc(sel.title)+'">')}${field('模板正文','<textarea name="content" rows="9" required>'+esc(sel.content)+'</textarea>')}<div class="actions"><button class="btn primary">保存提示词</button><button type="button" class="btn" data-download>导出 TXT</button><button type="button" class="btn" data-use>应用到创作聊天</button><button type="button" class="textbtn" data-remove>删除</button></div></form>`:'<div class="prompt-placeholder">'+a.icon('file-text')+'<b>选择提示词开始编辑</b><small>可以在左侧新建一条剧本或分镜提示词。</small></div>'}</section></div>`;
  el.querySelectorAll('[data-kind]').forEach(b=>b.onclick=()=>{libraryKind=b.dataset.kind;libraryId=null;mountLibrary()});
  el.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>{libraryId=b.dataset.pick;mountLibrary()});
  async function add(title,content){const x={id:crypto.randomUUID(),kind:libraryKind,title,content};(prefs.settingsPrompts||=[]).push(x);libraryId=x.id;await a.save();mountLibrary();el.querySelector('[name=title]')?.select()}
  el.querySelector('[data-add]').onclick=()=>add('新提示词','').catch(report);const file=el.querySelector('[type=file]');el.querySelector('[data-import]').onclick=()=>file.click();
  file.onchange=async()=>{const f=file.files[0];if(!f)return;try{if(f.size>1024*1024)throw Error('请选择 1 MB 以内的 TXT 文件');const value=await f.text();if(!value.trim())throw Error('文件中没有提示词');await add(f.name.replace(/\.txt$/i,'').slice(0,100),value.trim())}catch(err){report(err)}};
  if(!sel)return;
  const form=el.querySelector('form');form.onsubmit=async e=>{e.preventDefault();const f=form.elements;if(!f.title.value.trim()||!f.content.value.trim())return;sel.title=f.title.value.trim();sel.content=f.content.value.trim();await save();mountLibrary()};
  el.querySelector('[data-use]').onclick=async()=>{prefs.chatSystem=form.elements.content.value.trim();await save();select('prompt')};
  el.querySelector('[data-download]').onclick=()=>a.download(new Blob([form.elements.content.value],{type:'text/plain;charset=utf-8'}),(form.elements.title.value||'提示词')+'.txt');
  el.querySelector('[data-remove]').onclick=async()=>{if(!confirm('删除这条提示词？'))return;prefs.settingsPrompts=items.filter(x=>x!==sel);libraryId=null;await save();mountLibrary()};
 }
 function mountExtract(){
  const el=body('extract');
  el.innerHTML='<form class="salt-steppers"><fieldset><legend>元素提取逻辑</legend><span class="el-button el-button--primary el-button--small">第一套</span></fieldset>'+field('分块大小','<input type="number" name="size" required min="1000" max="60000" step="1000" value="'+esc(prefs.extractChunkSize||10000)+'">')+field('元素提取并发数','<input type="number" name="jobs" required min="1" max="4" step="1" value="'+esc(prefs.extractConcurrency||3)+'">')+'<div class="settings-save"><button class="el-button el-button--primary">保存设置</button><small data-extract-status>全局创作</small></div></form><details class="section-gap"><summary>章节提取记录</summary><div class="formgrid">'+field('选择项目',chooseProject())+'<div data-extract></div></div></details>';
  el.querySelector('form').onsubmit=async event=>{event.preventDefault();const form=event.target;prefs.extractChunkSize=form.elements.size.valueAsNumber;prefs.extractConcurrency=form.elements.jobs.valueAsNumber;await save();el.querySelector('[data-extract-status]').textContent='已保存'};
  function draw(){const p=getProject(el),out=el.querySelector('[data-extract]');if(!p){out.textContent='先创建一个项目，再管理需要提取的章节。';return}const scanned=Array.isArray(p.elementScanSources)?p.elementScanSources:[];out.innerHTML='<p>已记录 '+scanned.length+' 个提取来源。新增和修改的章节会在下次提取时自动勾选。</p><div class="actions">'+button('go-assets','进入元素库')+'<button type="button" class="btn" data-reset '+(scanned.length?'':'disabled')+'>标记全部来源待提取</button></div>';
   out.querySelector('[data-go]').onclick=()=>a.openProject(p.id,{tab:'assets'});out.querySelector('[data-reset]').onclick=async()=>{if(!confirm('将所有已提取来源标记为待提取？现有资料卡予以保留。'))return;p.elementScanSources=[];await save();draw()};
  }el.querySelector('[data-project]').onchange=draw;draw();
 }
 function mountSafety(){const el=body('safety');el.innerHTML='<p>为选中的模型生成操作增加提交确认。</p><div class="optiongrid">'+Object.entries(groupsOfCalls).map(([id,label])=>'<label class="choice"><input data-kind="'+id+'" type="checkbox" '+(prefs.generationGuard?.[id]?'checked':'')+'><span>'+label+'生成前确认</span></label>').join('')+'</div>';el.querySelectorAll('[data-kind]').forEach(b=>b.onchange=()=>{(prefs.generationGuard||={})[b.dataset.kind]=b.checked;save()});}
 async function mountStatus(){const el=body('status');el.textContent='正在读取模型配置…';const [config,router,video,plugins]=await Promise.all(['/api/ai/config','/api/ai/router','/api/video/config','/api/extensions/plugins'].map(path=>a.req(path).then(r=>r.json())));
  const info=[['文本模型',router.enabled?'已启用模型路由':config.model||'未配置'],['图片模型',plugins.active?.image?'已启用插件渠道':config.imageModel||'未配置'],['视频模型',plugins.active?.video?'已启用插件渠道':video.hasKey?video.model:'未配置']];
  el.innerHTML='<p>当前工作台使用的本机模型连接</p>'+info.map(([k,v])=>'<div class="salt-setting-record"><b>'+k+'</b><span>'+esc(v)+'</span></div>').join('')+'<div class="actions">'+button('logs','查看调用日志')+'<button type="button" data-refresh class="btn">刷新状态</button></div>';toolBox(el);el.querySelector('[data-refresh]').onclick=()=>mountStatus().catch(report);
 }
 async function mountCosts(){const el=body('cost');el.textContent='正在读取本机调用统计…';const data=await(await a.req('/api/calls')).json(),rows=data.records||[],labels=[...new Set(rows.filter(x=>x.label!=='本机配音').map(x=>x.label))];const rates=prefs.localCallRates||{};el.innerHTML='<p>按本机已保留的调用记录和自填参考单价估算，实际价格以服务商账单为准。</p><div class="formgrid" data-stats></div>';
  const table=el.querySelector('[data-stats]');if(!labels.length){table.textContent='当前没有模型调用记录。';return}let total=0;let unknown=false;
  for(const label of labels){const n=rows.filter(x=>x.label===label&&x.status==='success').length,rate=rates[label];if(rate!=null)total+=n*rate;else if(n)unknown=true;const row=document.createElement('label');row.className='salt-setting-record';row.innerHTML='<b>'+esc(label)+'</b><span>成功 '+n+' 次</span> <small>估算单价（元/次）</small><input class="control" type="number" min="0" step="any" placeholder="未设置">';const input=row.querySelector('input');if(rate!=null)input.value=String(rate);input.onchange=async()=>{if(!input.reportValidity())return;const dict=prefs.localCallRates||={};if(input.value==='')delete dict[label];else dict[label]=Number(input.value);await save();mountCosts().catch(report)};table.append(row)}
  const foot=document.createElement('b');foot.textContent='已设单价项目合计 ¥'+total.toFixed(2)+(unknown?'，另有未设单价的调用。':'');table.append(foot);
 }
 function mountVideo(){const el=body('video');el.innerHTML='<p>管理万相视频模型连接，或使用已安装的视频插件和官方客户端。</p><div class="actions">'+button('motion','动态镜头工作台')+button('plugins','生成平台与插件')+button('cli','平台客户端')+'</div><div data-connection></div>';toolBox(el);
  a.req('/api/video/config').then(r=>r.json()).then(c=>{if(!el.isConnected)return;const box=el.querySelector('[data-connection]');box.innerHTML='<form class="formgrid">'+field('百炼工作空间 API 根地址','<input type="url" name="base" value="'+esc(c.baseURL||'')+'" placeholder="https://工作空间域名/api/v1">')+field('API 密钥','<input type="password" name="secret" autocomplete="new-password" placeholder="'+(c.hasKey?'已保存，留空沿用':'填写密钥')+'">')+(c.hasKey?'<label><input type="checkbox" name="clear"> 清除已保存的密钥</label>':'')+field('首帧视频模型','<select name="model">'+['wan2.7-i2v','wan2.6-i2v','wan2.6-i2v-flash'].map(id=>'<option '+(c.i2vModel===id?'selected':'')+'>'+id+'</option>').join('')+'</select>')+'<div><button class="btn primary">保存视频连接</button></div></form>';box.querySelector('form').onsubmit=async e=>{e.preventDefault();const f=e.target.elements;const payload={baseURL:f.base.value.trim(),i2vModel:f.model.value};if(f.clear?.checked)payload.apiKey='';else if(f.secret.value.trim())payload.apiKey=f.secret.value.trim();try{await a.req('/api/video/config',a.json('PUT',payload));mountVideo();a.notify('视频连接已保存')}catch(err){report(err)}}}).catch(report);
 }
 function mountHosting(){const el=body('hosting');panes.hosting.querySelector('.settings-head').hidden=true;window.HostingDesk.open(el,a).catch(report)}
 function mountJianying(){
  let section=local.querySelector('[data-jianying-config]');
  if(!section){section=document.createElement('section');section.dataset.jianyingConfig='';section.className='section-gap';local.append(section);}
  section.innerHTML='<h3>剪映草稿目录</h3><form class="formgrid"><label class="field">导出到剪映专业版<input name="folder" placeholder="使用自动检测的草稿路径"></label><p class="muted" data-path></p><div class="actions"><button class="btn" type="button" data-detect>自动检测</button><button class="btn" type="button" data-pick>选择文件夹</button><button class="btn primary">保存目录</button></div></form>';
  const form=section.querySelector('form'),note=section.querySelector('[data-path]'),input=form.elements.folder;
  const req=async(k,options)=>(await a.req('/api/jianying/'+k,options)).json();
  function show(cfg){input.value=cfg.configured||'';note.textContent=cfg.effective?'当前导出目录：'+cfg.effective:'尚未发现可用目录，可以选择本机已有文件夹。';}
  let touched=false;input.oninput=()=>{touched=true};
  req('config').then(c=>{if(!touched)show(c)}).catch(report);
  form.onsubmit=async ev=>{ev.preventDefault();touched=true;try{show(await req('config',a.json('PUT',{folder:input.value.trim()})));a.notify('剪映草稿目录已保存。')}catch(err){report(err)}};
  section.querySelector('[data-detect]').onclick=async()=>{touched=true;try{const cfg=await req('config');if(!cfg.detected.length){note.textContent='没有检测到剪映草稿库；可自行选择专用目录。';return;}input.value=cfg.detected[0];note.textContent='检测到 '+cfg.detected.join('、')+'。请点击保存目录。';}catch(err){report(err)}};
  section.querySelector('[data-pick]').onclick=async ev=>{touched=true;const b=ev.currentTarget;b.disabled=true;try{show(await req('pick',{method:'POST'}));}catch(err){report(err)}finally{b.disabled=false}};
 }
 function select(id){
  active=id;sessionStorage.setItem(stateID,id);for(const b of nav.querySelectorAll('button[data-section]')){const on=b.dataset.section===id;b.classList.toggle('active',on);b.setAttribute('aria-current',on?'page':'false')}
  for(const [name,p] of Object.entries(panes))p.hidden=name!==id;
  local.hidden=id!=='system';model.hidden=id!=='text'&&id!=='image';const route=detail.querySelector('#text-model-channels'),plugin=detail.querySelector('#provider-area');if(route)route.hidden=id!=='route';if(plugin)plugin.hidden=id!=='plugins';
  model.classList.toggle('salt-image-settings',id==='image');model.classList.toggle('salt-text-settings',id==='text');const modelHead=model.querySelector('.settings-head');if(modelHead)modelHead.remove();else model.querySelector('h2')?.remove();model.insertAdjacentHTML('afterbegin',heading(id==='image'?'image':'text',id==='image'?'生图模型渠道':'文本模型'));detail.dataset.section=id;
  if(id==='system')mountJianying();if(id==='theme')window.StudioAppearance.open(body('theme'),a);if(id==='video')mountVideo();if(id==='hosting')mountHosting();if(id==='prompt')mountTextPrompt();if(id==='safety')mountSafety();if(id==='library')mountLibrary();if(id==='extract')mountExtract();
  if(id==='status')mountStatus().catch(report);if(id==='cost')mountCosts().catch(report);
 }
 nav.onclick=e=>{const b=e.target.closest('[data-section]');if(b)select(b.dataset.section)};
 local.querySelector('h2').outerHTML=heading('system','系统与诊断');extra(local.querySelector('.actions'),['logs','本机调用日志']);select(active);
 return ()=>select(active);
}
window.SettingsSections={open,guard};
})();
