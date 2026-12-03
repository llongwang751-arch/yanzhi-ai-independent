(function ModelDeskModule(){
'use strict';
const byOrder=cfg=>cfg.order.map(id=>cfg.channels.find(c=>c.id===id)).filter(Boolean);
async function settings(root,a){
 const box=document.createElement('section');box.className='panel section-gap';box.id='text-model-channels';root.append(box);
 async function load(){
  const cfg=await(await a.req('/api/ai/router')).json(),rows=byOrder(cfg);
  const direct=await(await a.req('/api/ai/config')).json();
  box.innerHTML=`<div class="settings-head routing-settings-head"><div><div class="eyebrow">Model Routing</div><h2>多模型路由与自动降级</h2></div><button type="button" class="el-button el-button--primary" data-new>＋ 新增 Profile</button></div><p class="muted">为创作任务指定主模型和备用模型。主模型遇到限流或服务暂不可用时，可按设置重试并降级。</p>
  <form class="formgrid"><div class="routing-switches">
    <section class="system-setting-card"><div><strong>启用多模型路由</strong><p>关闭时继续使用“文本模型”页的单一模型配置。</p></div><input class="router-switch" type="checkbox" role="switch" aria-label="启用多模型路由" name="routing" ${cfg.enabled?'checked':''}></section>
    <section class="system-setting-card"><div><strong>自动降级</strong><p>主模型失败后按备用顺序切换。</p></div><input class="router-switch" type="checkbox" role="switch" aria-label="自动降级" name="fallback" ${cfg.autoFallback?'checked':''}></section>
    <section class="system-setting-card routing-retry-card"><div><strong>单模型重试次数</strong><p>服务限流或暂时不可用时，按退避间隔重试。</p></div><input name="retries" aria-label="单模型重试次数" type="number" min="0" max="3" step="1" required value="${cfg.retryCount||0}"></section>
  </div><div class="model-profile-list" data-list></div><div class="routing-matrix"><h3>任务路由</h3><div data-routing-matrix></div></div><div class="actions"><button class="btn primary">保存模型渠道</button><button type="button" class="btn" data-refresh>重新载入</button></div></form>`;
  const f=box.querySelector('form'),list=f.querySelector('[data-list]');
  let primary=cfg.defaultId;
  const tasks={novel:'小说创作',extraction:'元素提取',adaptation:'改编规划',script:'剧本生成',storyboard:'分镜生成',binding:'元素绑定',agent:'Agent'};
  const routes=structuredClone(cfg.taskRoutes||{});
  const matrix=f.querySelector('[data-routing-matrix]');
  function drawRoutes(){
   const enabled=rows.filter(r=>r.enabled),optionName=r=>a.esc(r.name||r.model||'未命名模型');
   matrix.innerHTML=Object.entries(tasks).map(([task,label])=>{
    const route=routes[task]||{},candidates=enabled.filter(r=>r.id!==route.primary),backups=route.fallbacks;
    const description=backups==null?'跟随渠道顺序':candidates.filter(c=>backups.includes(c.id)).map(optionName).join('、')||'无备用模型';
    return `<article class="routing-row" data-task="${task}"><div class="routing-task"><strong>${label}</strong></div><select aria-label="${label}主模型" data-primary ${f.elements.routing.checked?'':'disabled'}><option value="">默认主模型</option>${enabled.map(c=>`<option value="${a.esc(c.id)}" ${route.primary===c.id?'selected':''}>${optionName(c)}</option>`).join('')}</select>
    <details class="router-fallback"><summary>${description}</summary><fieldset ${f.elements.routing.checked&&f.elements.fallback.checked?'':'disabled'}><label><input type="checkbox" data-order ${backups==null?'checked':''}> 跟随渠道顺序</label>${candidates.map(c=>`<label><input data-backup type="checkbox" value="${a.esc(c.id)}" ${backups?.includes(c.id)?'checked':''}> ${optionName(c)}</label>`).join('')}</fieldset></details></article>`;
   }).join('');
  }
  matrix.onchange=event=>{
   const row=event.target.closest('[data-task]');if(!row)return;
   const task=row.dataset.task,route=routes[task]||={primary:'',fallbacks:null};
   if(event.target.matches('[data-primary]')){route.primary=event.target.value;if(route.fallbacks)route.fallbacks=route.fallbacks.filter(id=>id!==route.primary);drawRoutes();return;}
   route.fallbacks=event.target.hasAttribute('data-order')&&event.target.checked?null:
     [...row.querySelectorAll('[data-backup]:checked')].map(el=>el.value);
   drawRoutes();matrix.querySelector('[data-task="'+task+'"] details').open=true;
  };
  f.elements.fallback.onchange=drawRoutes;
  function switches(){f.elements.fallback.disabled=!f.elements.routing.checked;f.elements.retries.disabled=!f.elements.routing.checked;drawRoutes();}
  f.elements.routing.onchange=switches;switches();
  function inputs(){for(const field of list.querySelectorAll('fieldset[data-id]')){const row=rows.find(c=>c.id===field.dataset.id);for(const key of ['name','baseURL','model'])row[key]=field.querySelector(`[name="${key}"]`).value.trim();const key=field.querySelector('[name="key"]').value;if(field.querySelector('[name="clear"]').checked)row.apiKey='';else if(key)row.apiKey=key;else delete row.apiKey;row.enabled=field.querySelector('[name="enabled"]').checked;if(field.querySelector('[name="primary"]').checked)primary=row.id}}
  function draw(){list.innerHTML=rows.map((r,i)=>`<fieldset class="router-channel model-profile-card" data-id="${a.esc(r.id)}"><div class="model-profile-head"><div class="model-profile-title"><span class="model-profile-index">${i+1}</span><div><strong>${a.esc(r.name||r.model||'未命名模型')}</strong><small>${a.esc(r.id)}</small></div></div><div class="model-profile-actions"><button type="button" class="el-button el-button--small" data-duplicate title="复制连接参数">复制</button></div></div><div class="router-fields model-profile-grid">${[['name','渠道名称','创作主模型'],['baseURL','API 根地址','https://…/v1'],['model','模型 ID','服务商提供的模型 ID']].map(([key,label,ph])=>`<label class="field">${label}<input name="${key}" required ${key==='baseURL'?'type="url"':''} value="${a.esc(r[key]||'')}" placeholder="${ph}"></label>`).join('')}<label class="field">密钥<input name="key" type="password" autocomplete="new-password" placeholder="${r.hasKey?'已保存，留空沿用':'本机服务可留空'}"></label></div><div class="actions"><label><input type="checkbox" name="enabled" ${r.enabled?'checked':''}> 启用</label><label><input type="radio" name="primary" ${r.id===primary?'checked':''}> 首选</label><label ${r.hasKey?'':'hidden'}><input type="checkbox" name="clear" ${r.apiKey===''?'checked':''}> 清除密钥</label><button class="btn" type="button" data-move="-1" ${i?'':'disabled'}>上移</button><button class="btn" type="button" data-move="1" ${i+1<rows.length?'':'disabled'}>下移</button><button class="textbtn" type="button" data-remove>移除</button></div></fieldset>`).join('')||`<article class="model-profile-card"><header class="model-profile-head"><div class="model-profile-title"><span class="model-profile-index">1</span><div><strong>主文本模型</strong><small>primary</small></div></div><button type="button" data-direct class="el-button el-button--small">配置</button></header><p>${a.esc(direct.model||'未配置模型')}</p></article>`;
  drawRoutes();
  list.querySelector('[data-direct]')?.addEventListener('click',()=>root.closest('.settings-layout')?.querySelector('[data-section=text]')?.click());
  for(const [i,field] of Array.from(list.querySelectorAll('fieldset')).entries()){field.querySelector('[data-duplicate]').onclick=()=>{if(rows.length>=24)return a.notify('最多保存 24 个渠道');inputs();const {name,model,baseURL,enabled}=rows[i];rows.splice(i+1,0,{id:crypto.randomUUID(),name:(name||'模型')+' 副本',model,baseURL,enabled});draw();};field.querySelector('[name="key"]').value=rows[i].apiKey||'';for(const b of field.querySelectorAll('[data-move]'))b.onclick=()=>{inputs();const dest=i+Number(b.dataset.move);[rows[i],rows[dest]]=[rows[dest],rows[i]];draw()};field.querySelector('[data-remove]').onclick=()=>{inputs();rows.splice(i,1);draw()}}
  }
  draw();box.querySelector('[data-new]').onclick=()=>{if(rows.length>=24)return a.notify('最多保存 24 个渠道');inputs();const id=crypto.randomUUID();if(!rows.length)primary=id;rows.push({id,enabled:true});draw();list.lastElementChild.querySelector('input').focus()};
  f.querySelector('[data-refresh]').onclick=()=>load().catch(e=>a.notify(e.message));
  f.onsubmit=async e=>{e.preventDefault();inputs();const submit=e.submitter;submit.disabled=true;try{await a.req('/api/ai/router',a.json('PUT',{revision:cfg.revision,enabled:f.elements.routing.checked,autoFallback:f.elements.fallback.checked,retryCount:Number(f.elements.retries.value),taskRoutes:routes,defaultId:rows.find(r=>r.id===primary&&r.enabled)?.id||rows.find(r=>r.enabled)?.id||'',channels:rows,order:rows.map(r=>r.id)}));await load();a.notify('模型渠道已保存')}catch(err){a.notify(err.message)}finally{submit.disabled=false}};
 }
 try{await load()}catch(err){box.textContent=err.message}
}
function label(s){return s.chatCompareIds?.length>1?'多模型对比':s.chatModelId?'指定模型':'模型选择'}
async function choose(a,redraw,s=a.state.settings){
 const cfg=await(await a.req('/api/ai/router')).json(),rows=byOrder(cfg).filter(c=>c.enabled);
 const d=a.modal('对话使用的模型',`<form class="formgrid"><label class="field">回答方式<select name="mode"><option value="auto">默认连接或自动路由</option><option value="one">指定一个渠道</option><option value="compare">并排比较 2–4 个回答</option></select></label><label class="field" data-one>模型渠道<select name="one">${rows.map(c=>`<option value="${a.esc(c.id)}">${a.esc(c.name)} · ${a.esc(c.model)}</option>`).join('')}</select></label><div data-compare>${rows.map(c=>`<label class="router-choice"><input type="checkbox" value="${a.esc(c.id)}" ${(s.chatCompareIds||[]).includes(c.id)?'checked':''}> ${a.esc(c.name)} · ${a.esc(c.model)}</label>`).join('')}<small>每个选中的渠道各接收一次相同的消息。后续对话使用你采纳的回答。</small></div><div class="actions"><button class="btn primary">应用</button><button class="btn" type="button" data-settings>管理模型渠道</button></div></form>`),f=d.querySelector('form');
 f.elements.mode.value=s.chatCompareIds?.length>1?'compare':s.chatModelId?'one':'auto';if(s.chatModelId)f.elements.one.value=s.chatModelId;
 const update=()=>{f.querySelector('[data-one]').hidden=f.elements.mode.value!=='one';f.querySelector('[data-compare]').hidden=f.elements.mode.value!=='compare'};update();f.elements.mode.onchange=update;
 f.querySelector('[data-settings]').onclick=()=>{d.close();a.openTool('settings')};
 f.onsubmit=async e=>{e.preventDefault();const mode=f.elements.mode.value,ids=[...f.querySelectorAll('[data-compare] input:checked')].map(x=>x.value);if(mode==='compare'&&(ids.length<2||ids.length>4))return a.notify('请勾选 2 至 4 个已启用的渠道');if(mode==='one'&&!f.elements.one.value)return a.notify('请先添加并启用模型渠道');s.chatCompareIds=mode==='compare'?ids:[];s.chatModelId=mode==='one'?f.elements.one.value:'';try{await a.save();d.close();redraw()}catch(err){a.notify(err.message)}};
}
async function answer(call,s,body){
 if(s.chatCompareIds?.length>1){const {results}=await call('/api/ai/compare',{...body,modelIds:s.chatCompareIds});const first=results.find(x=>x.status==='success');return {role:'assistant',content:first?.text||'',modelReplies:results,selectedRoute:first?.channelId||''}}
 const r=await call('/api/ai/chat',{...body,modelId:s.chatModelId||''});return {role:'assistant',content:r.text,routeName:r.channelName,model:r.model,attempts:r.attempts}
}
function render(m,a,i){const e=a.esc;if(m.modelReplies?.length)return `<div class="router-replies">${m.modelReplies.map(r=>`<section class="router-answer"><b>${e(r.channelName)}</b><small>${e(r.model)}</small><p>${e(r.status==='success'?r.text:r.error||'请求失败')}</p>${r.status==='success'?`<button class="btn" data-reply="${i}" data-route="${e(r.channelId)}" ${m.selectedRoute===r.channelId?'disabled':''}>${m.selectedRoute===r.channelId?'已采纳':'采纳回答'}</button>`:''}</section>`).join('')}</div>`;return `<p>${e(m.content)}</p>${m.routeName?`<small>${e([m.routeName,m.model].filter(Boolean).join(' · '))}${m.attempts?.length>1?' · 已依次尝试 '+e(m.attempts.map(x=>x.channelName).join(' → ')):''}</small>`:''}`}
function layout(root,a){
 const old=root.querySelector('.split-layout'),[model,local]=old.children;
 const wrap=document.createElement('section');wrap.className='settings-layout local-settings-layout';const nav=document.createElement('aside');nav.className='settings-nav';nav.setAttribute('aria-label','设置分区');
 const details=document.createElement('section');details.className='settings-detail';model.id='settings-model';local.id='settings-local';
 const groups=[['界面',[['theme','sun','主题外观']]],['模型接入',[['settings-model','messages','文本模型'],['text-model-channels','adjustments','模型路由'],['imagemodel','photo','图片模型'],['provider-area','stack-2','生成平台与插件'],['motion','video','视频模型'],['logs','history','内置模型日志']]],['运行环境',[['settings-local','settings','本机工作区'],['cli','terminal','平台客户端'],['pet','camera','桌宠中心']]]];
 nav.innerHTML=`<div class="settings-nav-head"><div class="eyebrow">Settings</div><h2>系统配置</h2></div>`+groups.map(([title,items])=>`<div class="settings-nav-group"><span class="settings-nav-label">${title}</span>${items.map(([id,icon,label])=>`<button type="button" data-section="${id}" class="${id==='settings-model'?'active':''}">${a.icon(icon)}<span>${label}</span></button>`).join('')}</div>`).join('');
 nav.onclick=e=>{const b=e.target.closest('button');if(!b)return;const dest=b.dataset.section;if(['theme','motion','logs','cli','pet'].includes(dest)){a.openTool(dest);return}const target=root.querySelector('#'+dest);if(!target)return;target.scrollIntoView({block:'start'});if(target.matches('input'))target.focus({preventScroll:true});for(const other of nav.querySelectorAll('button'))other.classList.toggle('active',other===b)};
 old.replaceWith(wrap);details.append(model,local);wrap.append(nav,details);root.querySelector(':scope > .page-head')?.remove();return details;
}
window.ModelDesk={settings,choose,label,answer,render,layout};
})();
