(function assistantDesk() {
  'use strict';
  let session;
  const e = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const trimmed=value=>String(value??'').trim();
  const clip=(value,max)=>String(value??'').slice(0,max);
  const choice=(value,label,selected)=>`<option value="${e(value)}"${selected?' selected':''}>${e(label)}</option>`;
  const timestamp=value=>{if(!value)return '—';const at=new Date(value);return Number.isFinite(at.valueOf())?at.toLocaleString('zh-CN',{hour12:false}):String(value);};
  const search=(s,q)=>s.view.querySelector(q);
  const activeProjects=s=>s.a.state.projects.filter(p=>(p.status||'active')==='active');
  const selected=s=>activeProjects(s).find(p=>p.id===s.projectId);
  const context=(ep,shot,tab)=>({tab,episodeId:ep?.id,shotId:shot?.id});
  const history=p=>Array.isArray(p.agentHistory)?p.agentHistory:(p.agentHistory=[]);
  const icon=(a,name)=>a.icon?.(name)||'';
  const btn=(act,text,klass='',extra='')=>`<button type="button" class="ad-btn ${klass}" data-ad="${act}" ${extra}>${e(text)}</button>`;
  const actual=s=>session===s && !s.controller.signal.aborted;
  function close(){if(!session)return;const old=session;session=null;old.controller.abort();clearInterval(old.timer);old.drawer?.remove();}
  function diagnostics(p){
    const rows=[];
    const item=(tag,title,detail,where,route)=>rows.push({tag,title,detail,where,route});
    if(!p.episodes?.length)item('剧本','新增第一集','新建一集并写下开场。',p.title,{tab:'script'});
    for(const episode of p.episodes || []){
      const shots=episode.shots||[];
      if(!trimmed(episode.script))item('剧本','剧本正文为空','可以粘贴小说原文，或写下人物、地点和行动。',episode.title,context(episode,null,'script'));
      if(!shots.length)item('分镜','本集尚未拆镜','按剧本段落拆分，或手工建立第一镜。',episode.title,context(episode,null,'shots'));
      shots.forEach((shot,i)=>{
        const where=`${episode.title} · 镜 ${String(i+1).padStart(2,'0')} · ${shot.title||'未命名'}`,dest=context(episode,shot,'shots');
        if(!shot.video&&!shot.image)item('画面','镜头还没有画面','导入图片、视频，或在分镜台生成画面。',where,dest);
        if(!trimmed(shot.description))item('动作','缺少画面描述','写明谁在画面里，以及这个镜头发生了什么。',where,dest);
        if(!trimmed(shot.dialogue))item('对白参考','这个镜头没有台词','若需要旁白或字幕，可以在镜头中补写。无对白镜头可直接保留。',where,dest);
      });
      if(shots.some(sh=>trimmed(sh.dialogue))&&!episode.audio)item('音轨','本集尚未配音','可以在成片预览生成台词配音，或导入录音。',episode.title,context(episode,null,'preview'));
    }
    return rows;
  }
  const fieldNames={description:'项目简介',script:'剧本正文',action:'画面与动作',dialogue:'镜头台词'};
  function targets(p){
    const rows=[{object:p,field:'description',id:'project',type:'description',label:'项目简介',route:{tab:'script'}}];
    (p.episodes||[]).forEach(ep=>{
      rows.push({object:ep,field:'script',id:`ep-${ep.id}`,type:'script',label:`${ep.title} / 剧本正文`,route:context(ep,null,'script')});
      (ep.shots||[]).forEach((sh,i)=>{
        const label=`${ep.title} / 镜 ${i+1} ${sh.title||''}`;
        for(const [type,field] of [['action','description'],['dialogue','dialogue']]){
          rows.push({object:sh,field,id:`sh-${ep.id}-${sh.id}-${field}`,type,label:`${label} / ${fieldNames[type]}`,route:context(ep,sh,'shots')});
        }
      });
    });
    return rows;
  }
  function overview(p){
    const eps=p.episodes||[], shots=eps.flatMap(x=>x.shots||[]), assets=p.assets||[];
    return [['剧集',eps.length],['镜头',shots.length],['人物',assets.filter(x=>['人物','角色','character','person'].includes(x.type)).length],['素材',assets.length]];
  }
  function sourceDetails(source){
    if(!source)return '';
    const parts=source.text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
    const speech=parts.filter(x=>/^[^：:“”「」]{1,14}[：:]|[“「][^”」]+[”」]/.test(x));
    const transitions=parts.filter(x=>/^(?:第.{1,8}[章幕场集]|清晨|夜晚|次日|翌日|傍晚|黄昏|深夜|与此同时|另一边|内景|外景)/.test(x));
    return `<details class="ad-source"><summary>原文分析 · ${parts.length} 段 · ${source.text.replace(/\s/g,'').length} 字</summary>
      <p>按换行识别段落，找到 ${speech.length} 段可能的对白、${transitions.length} 处章节或换场标记。</p>
      ${transitions.length?`<b>章节与换场片段</b><pre>${e(transitions.slice(0,6).map(x=>clip(x,100)).join('\n'))}</pre>`:''}
      <b>正文开头</b><pre>${e(clip(source.text,1000))}</pre>${source.text.length>20000?'<p>模型问答会读取原文的前 20,000 字；添加为剧集时保留全文。</p>':''}
      <div class="ad-actions">${btn('source-question','拟定改编问题')}${btn('new-episode','将原文添加为新剧集')}</div></details>`;
  }
  function renderAgent(s){
    const projects=activeProjects(s);const p=selected(s)||projects[0];
    if(p)s.projectId=p.id;const checks=p?diagnostics(p):[],options=p?targets(p):[];s.checks=checks;
    const categories=['全部',...new Set(checks.map(x=>x.tag))];if(!categories.includes(s.filter))s.filter='全部';
    const missing=checks.filter(c=>c.tag==='画面').length,entries=p?history(p):[],logs=(s.a.state.logs||[]).filter(r=>p&&(r.message||'').includes(p.title)).slice(0,30);
    s.view.innerHTML=`<header class="el-drawer__header"><div class="agent-drawer-head"><div><div class="eyebrow">Agent Console</div><strong>全权控制</strong></div><div class="agent-drawer-head-actions"><span class="ad-agent-status">${s.busy?'执行中':'待命'}</span>${btn('pet','回到桌宠')}<button data-ad="close" class="ad-agent-close" aria-label="关闭 Agent">×</button></div></div></header>
    <div class="agent-shell"><section class="agent-status"><div class="agent-status-main"><div class="eyebrow">Current Project</div><strong>${e(p?.title||'未打开项目')}</strong><span>${p?'可编辑项目数据、分镜、素材与提示词配置':'打开项目后可执行完整控制动作'}</span></div><div class="agent-status-metrics"><span><b>${entries.length}</b>对话</span><span><b>${(s.source?1:0)+s.attachments.length}</b>附件</span><span><b>${logs.length}</b>日志</span></div></section>
      <div class="agent-main"><section class="agent-chat-panel"><div class="agent-panel-head"><div class="section-title">${icon(s.a,'adjustments')} 指令对话</div></div><div class="agent-chat">${entries.length?entries.map(r=>`<div class="agent-msg user"><small>你 · ${e(timestamp(r.at))}</small><p>${e(r.question)}</p></div><div class="agent-msg assistant"><small>Agent · ${e(timestamp(r.at))}</small><p>${e(r.answer)}</p>${btn('history',r.kind==='proposal'?(r.applied?'查看已采纳修改':'审阅建议'):'查看回答','',`data-id="${e(r.id)}"`)}</div>`).join(''):`<div class="agent-empty">${icon(s.a,'adjustments')}<span>等待指令</span></div>`}<div data-ad-answer></div></div></section>
      <aside class="agent-rail"><section class="agent-source"><div class="agent-panel-head"><div class="section-title">${icon(s.a,'file-text')} 小说原文</div></div><div class="agent-source-main"><p data-ad-filename>${e(s.source?.name||'未载入 TXT')}</p>${s.source?`<span>${s.source.text.length} 字</span>`:''}</div><div class="agent-source-actions"><label class="ad-btn">↑ TXT<input type="file" class="ad-visually-hidden" data-ad-txt accept=".txt,.md,text/plain,text/markdown"></label>${s.source?btn('drop-source','清空'):''}</div>${sourceDetails(s.source)}</section>
      <section class="agent-context"><div class="agent-panel-head"><div class="section-title">${icon(s.a,'folders')} 项目上下文</div></div><div class="agent-context-grid">${(p?overview(p):[['剧集',0],['镜头',0],['人物',0],['资产',0]]).map(([label,v])=>`<span><b>${v}</b>${e(label)}</span>`).join('')}</div>${projects.length?`<label class="ad-field">切换项目<select data-ad-project>${projects.map(x=>choice(x.id,x.title,x===p)).join('')}</select></label>`:btn('home','返回项目')}</section>
      <section class="agent-log"><div class="agent-panel-head"><div class="section-title">${icon(s.a,'list-details')} 执行日志</div></div><div class="agent-log-list">${logs.map(r=>`<div><small>${e(timestamp(r.at))}</small><p>${e(r.message)}</p></div>`).join('')||'<p class="ad-placeholder">暂无执行日志</p>'}</div></section>
      ${p?`<details class="agent-context ad-project-checks" ${s.keepChecks?'open':''}><summary>分镜检查 · ${checks.length}</summary><div class="ad-actions">${btn('queue',missing?`补 ${missing} 个缺图镜头`:'任务中心')}</div><div class="ad-chips">${categories.map(k=>`<button type="button" data-ad="filter" data-value="${e(k)}" aria-pressed="${s.filter===k}">${e(k)}</button>`).join('')}</div><div class="ad-checks">${checks.map((c,i)=>s.filter!=='全部'&&s.filter!==c.tag?'':`<button class="ad-check" data-ad="locate" data-index="${i}"><b>${e(c.title)}</b><small>${e(c.where)}</small></button>`).join('')||'<p>分镜检查已完成</p>'}</div></details>`:''}</aside></div>
      <section class="agent-input"><div class="agent-composer-main"><textarea data-ad-prompt rows="3" maxlength="4000" placeholder="例如：把第 5 个分镜改成俯拍，人物站在门口，氛围更压抑。">${e(s.question||'')}</textarea><div class="agent-file-actions"><label class="ad-btn">附件<input type="file" class="ad-visually-hidden" data-agent-files multiple accept=".txt,.md,.csv,.json,.srt,image/png,image/jpeg,image/webp"></label>${s.attachments.map((f,i)=>btn('remove-attached',f.name+' ×','','data-index="'+i+'"')).join('')}${options.length?`<select aria-label="处理对象" data-ad-target>${options.map(t=>choice(t.id,t.label,t.id===s.target)).join('')}</select>`:''}</div><span class="ad-feedback" role="status">${e(s.busy?'文本模型正在处理…':s.error||'')}</span></div><div class="agent-composer-side">${btn('ask','执行','ad-primary',!p||s.busy?'disabled':'')}${btn('suggest','生成修改建议','',!p||s.busy?'disabled':'')}</div></section></div>`;
    const group=search(s,'.ad-project-checks');if(group)group.ontoggle=()=>{if(group.isConnected)s.keepChecks=group.open;};
    drawHistory(s);
  }
  function drawHistory(s){
    const p=selected(s);if(!p)return;
    const entries=history(p);
    const out=search(s,'[data-ad-answer]'),record=s.review&&entries.find(x=>x.id===s.review);
    if(out){
      if(!record)out.innerHTML='';
      else if(record.kind==='proposal'&&!record.applied){
      const found=targets(p).find(t=>t.id===record.target);
        out.innerHTML=`<article class="ad-review"><div class="ad-heading"><h3>审阅修改建议</h3>${btn('dismiss','收起')}</div><small>${e(record.label)}</small><details><summary>查看生成时的原文</summary><pre>${e(record.before||'（空白）')}</pre></details><label class="ad-field">拟采用的文字<textarea rows="5" data-ad-replacement>${e(s.pendingText??record.answer)}</textarea></label><div class="ad-actions">${btn('adopt','采纳到项目','ad-primary',found?'':'disabled')}</div></article>`;
      }else out.innerHTML=`<article class="ad-review"><div class="ad-heading"><h3>${record.applied?'已采纳的修改':'项目回答'}</h3>${btn('dismiss','收起')}</div><pre>${e(record.answer)}</pre></article>`;
    }
    const list=search(s,'[data-ad-history]');
    if(list)list.innerHTML=entries.length?`<div class="ad-historyrows">${[...entries].reverse().map(rec=>`<button type="button" data-ad="history" data-id="${e(rec.id)}"><span><b>${e(rec.question||rec.label)}</b><small>${e(rec.label||'项目问答')} · ${e(timestamp(rec.at))}</small></span><i>${rec.kind==='proposal'?(rec.applied?'已采纳':'待审阅'):'问答'}</i></button>`).join('')}</div>`:'<p class="ad-placeholder">生成的回答和审阅过的修改会保存在这个项目中。</p>';
  }
  function makeContext(p,target){
    const rows=(p.episodes||[]).map(ep=>({title:ep.title,script:clip(ep.script,2600),shots:(ep.shots||[]).slice(0,45).map((sh,i)=>({index:i+1,title:sh.title,action:clip(sh.description,280),dialogue:clip(sh.dialogue,240),duration:sh.duration,hasPicture:!!(sh.image||sh.video)}))}));
    return clip(JSON.stringify({title:p.title,summary:p.description,assets:(p.assets||[]).slice(0,60).map(a=>[a.type,a.name,clip(a.description,200)]),episodes:rows,target:target.label}),30000);
  }
  function resetProject(s,id){
    s.projectId=id;s.attachments=[];s.filter='全部';s.target='project';s.question='';s.source=null;s.review=null;s.pendingText=null;s.error='';renderAgent(s);
  }
  async function callAgent(s,mode){
    if(s.busy)return;
    const p=selected(s), opts=targets(p),target=opts.find(x=>x.id===search(s,'[data-ad-target]').value)||opts[0];
    const question=trimmed(search(s,'[data-ad-prompt]').value)||(s.attachments.length?'阅读附件，结合项目给出改编建议。':'');
    if(!question)return s.a.notify('请先写下问题或希望修改的内容。');
    s.question=question;s.target=target.id;s.error='';s.busy=true;
    const source=s.source, before=String(target.object[target.field]||'');
    const recent=history(p).slice(-4).map(x=>[clip(x.question,550),clip(x.answer,750)]);
    const instructions=mode==='ask'?'根据作者提供的材料，用中文具体回答问题。若给出的内容不足，请指出缺少哪项材料。':'依照作者要求改写选中的文字字段。只返回拟采用的文字，不要解释。剧本保留段落；台词可直接作为字幕。';
    const payload=`项目资料\n${makeContext(p,target)}\n最近对话\n${JSON.stringify(recent)}\n选中字段\n${target.label}\n当前文字\n${clip(before,14000)}\n附加原文\n${source?clip(source.text,20000):'无'}\n作者要求\n${question}`;
    renderAgent(s);
    try{
      const attached=s.attachments.filter(f=>f.text).map(f=>f.name+'\n'+f.text).join('\n\n'),referenceImages=s.attachments.filter(f=>f.url).map(f=>f.url);
      const result=await(await s.a.req('/api/ai/chat',{...s.a.json('POST',{task:'agent',messages:[{role:'system',content:instructions},{role:'user',content:attached?payload+'\n用户选择的附件\n'+clip(attached,10000):payload,referenceImages}]}),signal:s.controller.signal})).json();
      const answer=trimmed(result.text);if(!answer)throw Error('文本模型返回了空结果，可修改要求后再试。');
      if(!actual(s))return;
      const record={id:crypto.randomUUID(),at:new Date().toISOString(),kind:mode==='ask'?'answer':'proposal',target:target.id,label:target.label,question,answer,applied:false};
      if(mode!=='ask')record.before=before;
      history(p).push(record);s.a.log(`Agent ${mode==='ask'?'回答':'生成修改建议'}《${p.title}》`);await s.a.save();
      if(actual(s)&&s.projectId===p.id){s.review=record.id;s.pendingText=null;}
    }catch(err){
      if(actual(s)){s.error=err.message||'模型调用失败。';s.a.notify(s.error);}
    }finally{
      s.busy=false;if(actual(s))renderAgent(s);
    }
  }
  async function agentAction(s,n){
    const action=n.dataset.ad, p=selected(s);
    if(action==='home')return s.a.home();if(action==='close'){return s.drawer?close():s.a.home();}if(action==='pet')return s.a.openTool('pet');
    if(!p)return;
    if(action==='filter'){s.filter=n.dataset.value;renderAgent(s);return;}
    if(action==='locate'){const c=s.checks[Number(n.dataset.index)];if(c)s.a.openProject(p.id,c.route);return;}
    if(action==='queue')return s.a.openTool('activity',{projectId:p.id});
    if(action==='remove-attached'){s.attachments.splice(Number(n.dataset.index),1);renderAgent(s);return;}
    if(action==='drop-source'){s.source=null;renderAgent(s);return;}
    if(action==='source-question'){
      s.question='结合附加原文和当前项目，列出最适合改编成第一场戏的三个动作，说明各自对应的原文依据和镜头安排。';
      const box=search(s,'[data-ad-prompt]');box.value=s.question;box.focus();return;
    }
    if(action==='new-episode'&&s.source){
      const title=s.source.name.replace(/\.(txt|md)$/i,'')||'导入的原文';
      p.episodes||=[];p.episodes.push({id:crypto.randomUUID(),title,script:s.source.text,shots:[]});p.updatedAt=new Date().toISOString();
      s.a.log(`Agent 将原文《${title}》添加到《${p.title}》`);s.source=null;await s.a.save();if(actual(s))renderAgent(s);s.a.notify('原文已添加为新剧集。');return;
    }
    if(action==='ask'||action==='suggest')return callAgent(s,action);
    if(action==='history'){s.review=n.dataset.id;s.pendingText=null;drawHistory(s);search(s,'[data-ad-answer]')?.scrollIntoView({block:'nearest'});return;}
    if(action==='dismiss'){s.review=null;s.pendingText=null;drawHistory(s);return;}
    if(action==='adopt'){
      const rec=history(p).find(x=>x.id===s.review&&x.kind==='proposal'&&!x.applied);
      if(!rec)return;
      const dest=targets(p).find(t=>t.id===rec.target);
      if(!dest)return s.a.notify('原剧集或镜头已移除。');
      if(String(dest.object[dest.field]||'')!==rec.before)return s.a.notify('该字段在生成建议后已被修改，请基于最新文字重新生成。');
      const text=trimmed(search(s,'[data-ad-replacement]').value);
      if(!text)return s.a.notify('请输入要采纳的文字。');
      dest.object[dest.field]=text;rec.answer=text;rec.applied=true;p.updatedAt=new Date().toISOString();
      s.a.log(`Agent 已更新《${p.title}》${dest.label}`);await s.a.save();if(actual(s))renderAgent(s);s.a.notify('修改已保存到对应位置。');
    }
  }
  const callStatus={running:'进行中',queued:'排队中',pending:'排队中',success:'成功',failed:'失败',interrupted:'中断'};
  function category(message){
    const t=String(message||'');
    if(/模型连接|设置|主题|桌宠|偏好/.test(t))return '工作室';
    if(/AI|Agent|对话|模型|动态镜头|配音/.test(t))return '模型与助手';
    if(/导出|导入|备份|恢复|切片/.test(t))return '文件操作';
    if(/分镜|剧本|封面|素材|画面|剧集|镜头/.test(t))return '剧集制作';
    return '项目管理';
  }
  function logRows(s){
    if(s.logMode==='calls')return (s.records||[]).map(r=>({name:r.label||'模型调用',tag:callStatus[r.status]||String(r.status||'未知'),date:r.startedAt,extra:r.error||(r.finishedAt?`完成于 ${timestamp(r.finishedAt)}`:'请求处理中'),elapsed:Number.isFinite(r.elapsedMs)?`${(r.elapsedMs/1000).toFixed(1)} 秒`:'',raw:r}));
    return (s.a.state.logs||[]).map(r=>({name:r.message||'',tag:category(r.message),date:r.at,extra:'',elapsed:'',raw:r}));
  }
  function renderLogs(s){
    const calls=s.logMode==='calls',active=s.logFilter;
    const tags=calls?['全部','进行中','排队中','成功','失败']:['全部','工作室','模型与助手','文件操作','剧集制作','项目管理'];
    const filters=tags.map(t=>`<button type="button" class="builtin-log-filter ${active===t?'active':''}" data-ad="log-filter" data-tag="${e(t)}" aria-pressed="${active===t}">${e(t)}</button>`).join('');
    const tools=(act,text,i,cls='')=>`<button type="button" class="el-button el-button--small ${cls}" data-ad="${act}"><i class="el-icon">${icon(s.a,i)}</i><span>${text}</span></button>`;
    s.view.classList.add('builtin-logs-page');
    s.view.innerHTML=`<div class="settings-head builtin-logs-page-head"><div><div class="eyebrow">Built-in Model Logs</div><h2>内置模型日志</h2><p>查看本机实际发起的模型调用记录。</p></div><div class="inline-actions">${calls?tools('clear','清空已完成','trash','el-button--danger is-plain'):''}${tools('refresh','刷新日志','rotate-clockwise')}</div></div>
      <section class="builtin-log-card" aria-label="${calls?'内置模型任务日志':'本地操作记录'}"><div class="builtin-log-toolbar"><div class="builtin-log-filters">${filters}</div><span class="builtin-log-updated" data-ad-count aria-live="polite"></span></div><div data-ad-logrows></div></section>
      <details class="builtin-log-extra" ${!calls||s.more?'open':''}><summary>查询与导出</summary><div class="ad-actions">${btn('mode-calls','模型调用',calls?'ad-on':'')}${btn('mode-actions','本地操作',calls?'':'ad-on')}${btn('download','导出筛选结果')}</div><div class="ad-log-tools"><label class="ad-find">搜索记录<input data-ad-logsearch placeholder="名称、错误信息或日期" value="${e(s.logSearch)}"></label><label class="ad-find">${calls?'状态':'类别'}<select data-ad-logfilter>${[...tags,...(calls?['中断']:[])].map(t=>choice(t,t,t===active)).join('')}</select></label></div></details>`;
    drawLogs(s);
  }
  function filtered(s){
    const q=s.logSearch.toLocaleLowerCase().trim();
    return logRows(s).filter(r=>(s.logFilter==='全部'||s.logFilter===r.tag)&&(!q||[r.name,r.tag,r.extra,timestamp(r.date)].join(' ').toLocaleLowerCase().includes(q)));
  }
  function drawLogs(s){
    const records=filtered(s),calls=s.logMode==='calls';
    const count=search(s,'[data-ad-count]');if(!count)return;
    count.textContent=calls?(s.logError||(!s.loaded?'正在读取…':`更新于 ${new Date(s.lastSync).toLocaleTimeString('zh-CN',{hour12:false})}`)):`${records.length} 条操作记录`;
    const clear=search(s,'[data-ad=clear]');if(clear)clear.disabled=!(s.records||[]).some(r=>!['running','pending','queued'].includes(r.status));
    for(const button of s.view.querySelectorAll('.builtin-log-filter')){const on=button.dataset.tag===s.logFilter;button.classList.toggle('active',on);button.setAttribute('aria-pressed',String(on))}
    const select=search(s,'[data-ad-logfilter]');if(select)select.value=s.logFilter;
    search(s,'[data-ad-logrows]').innerHTML=records.length?`<div class="builtin-log-list">${records.map(r=>{
      const st=r.raw.status||'',kind=/视频/.test(r.name)?'视频':/图/.test(r.name)?'图片':/配音/.test(r.name)?'音频':calls?'文本':r.tag;
      return `<article class="builtin-log-row"><div class="builtin-log-row-main"><div class="builtin-log-title"><strong>${e(r.name)}</strong><span class="builtin-log-kind">${e(kind)}</span></div><div class="builtin-log-meta"><span>${e(timestamp(r.date))}</span>${calls&&r.raw.id?`<code>${e(r.raw.id)}</code>`:''}</div></div><div class="builtin-log-progress">${e(r.raw.error?'':r.extra)}</div><div class="builtin-log-status is-${e(st)}"><span>${e(r.tag)}</span>${r.elapsed?`<small>${e(r.elapsed)}</small>`:''}</div>${r.raw.error?`<p class="builtin-log-error">${e(r.raw.error)}</p>`:''}</article>`;
    }).join('')}</div>`:`<div class="builtin-log-empty">${s.logFilter!=='全部'||s.logSearch?'没有符合筛选条件的记录。':calls?'暂无内置模型调用记录':'暂无本地操作记录。'}</div>`;
  }
  async function refreshLogs(s){
    if(s.sync)return;
    s.sync=true;
    try{
      const result=await(await s.a.req('/api/calls',{cache:'no-store',signal:s.controller.signal})).json();
      if(actual(s)){s.records=Array.isArray(result.records)?result.records:[];s.loaded=true;s.lastSync=Date.now();s.logError='';}
    }catch(err){if(actual(s))s.logError=err.message||'记录读取失败。';}
    finally{s.sync=false;if(actual(s))drawLogs(s);}
  }
  function confirmClear(s){
    return new Promise(resolve=>{
      const d=document.createElement('dialog');d.className='ad-confirm';s.view.append(d);
      d.innerHTML=`<form method="dialog"><h2>清理已结束的模型调用？</h2><p>将删除已完成、失败和中断的调用记录。进行中的任务会继续显示。</p><div class="ad-actions"><button value="no" class="ad-btn" autofocus>取消</button><button value="yes" class="ad-btn ad-primary">清理记录</button></div></form>`;
      d.addEventListener('close',()=>{const ok=d.returnValue==='yes';d.remove();resolve(ok);},{once:true});
      s.controller.signal.addEventListener('abort',()=>{if(d.open)d.close('no');},{once:true});d.showModal();
    });
  }
  async function logsAction(s,n){
    switch(n.dataset.ad){
      case 'log-filter':s.logFilter=n.dataset.tag;drawLogs(s);return;
      case 'mode-calls':case 'mode-actions':
        s.more=true;
        s.logMode=n.dataset.ad==='mode-calls'?'calls':'actions';s.logFilter='全部';s.logSearch='';renderLogs(s);if(s.logMode==='calls')await refreshLogs(s);return;
      case 'refresh':if(s.logMode==='calls')await refreshLogs(s);else drawLogs(s);return;
      case 'download':{
        const rows=filtered(s);if(!rows.length)return s.a.notify('没有可导出的筛选结果。');
        const name=s.logMode==='calls'?'模型调用':'本地操作';const data={type:name,exportedAt:new Date().toISOString(),filter:s.logFilter,search:s.logSearch,records:rows.map(r=>r.raw)};
        s.a.download(new Blob([JSON.stringify(data,null,2)],{type:'application/json;charset=utf-8'}),`${name}-${new Date().toISOString().slice(0,10)}.json`);return;
      }
      case 'clear':{
        if(!await confirmClear(s)||!actual(s))return;
        n.disabled=true;
        try{const r=await(await s.a.req('/api/calls/clear',s.a.json('POST',{}))).json();if(actual(s)){s.records=r.records||[];s.lastSync=Date.now();s.loaded=true;drawLogs(s);s.a.notify('已清理结束的调用记录。');}}
        finally{if(actual(s))drawLogs(s);}return;
      }
    }
  }
  function open(root,page,api){
    close();const v=document.createElement('section');v.className=page==='agent'?'ad-workspace agent-drawer ad-agent-surface':'ad-workspace';root.replaceChildren(v);
    const s=session={a:api,page,view:v,attachments:[],controller:new AbortController(),projectId:typeof api.activeId==='string'?api.activeId:api.activeId?.projectId,filter:'全部',target:'project',question:'',logMode:'calls',logFilter:'全部',logSearch:'',records:[],loaded:false};
    const opts={signal:s.controller.signal};
    v.addEventListener('click',ev=>{
      const n=ev.target.closest('[data-ad]');if(!n||n.disabled)return;
      Promise.resolve(page==='agent'?agentAction(s,n):logsAction(s,n)).catch(err=>{if(actual(s))api.notify(err.message||'操作失败。');});
    },opts);
    async function attach(files){
      if(s.busy)return;
      const project=s.projectId;
      for(const f of files){
        if(!actual(s)||s.projectId!==project)return;
        if(s.attachments.length>=8)throw Error('一次最多可附 8 个文件。');
        if(['image/png','image/jpeg','image/webp'].includes(f.type)){
          if(f.size>8*1024*1024)throw Error('单张图片需要小于 8 MB。');
          const r=await(await api.req('/api/media',{method:'POST',headers:{'Content-Type':f.type},body:f})).json();
          if(actual(s)&&s.projectId===project)s.attachments.push({name:f.name,url:r.url});
        }else{
          if(!/\.(txt|md|csv|json|srt)$/i.test(f.name)||f.size>120000)throw Error('请选择 120 KB 以内的文本附件，或 PNG、JPEG、WebP 图片。');
          const text=await f.text();if(actual(s)&&s.projectId===project)s.attachments.push({name:f.name,text});
        }
      }
      if(actual(s))renderAgent(s);
    }
    v.addEventListener('dragover',ev=>{if(ev.target.closest('.agent-input,.agent-source'))ev.preventDefault();},opts);
    v.addEventListener('drop',ev=>{
      const zone=ev.target.closest('.agent-input,.agent-source');if(!zone)return;ev.preventDefault();
      if(zone.classList.contains('agent-source')){
        const f=ev.dataTransfer.files[0],input=zone.querySelector('[data-ad-txt]');if(!f||!input)return;
        if(!/\.(txt|md)$/i.test(f.name))return api.notify('原文区支持 TXT 或 Markdown。');
        const transfer=new DataTransfer();transfer.items.add(f);input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));
      }else attach(ev.dataTransfer.files).catch(err=>api.notify(err.message));
    },opts);
    v.addEventListener('change',async ev=>{
      const n=ev.target;
      if(n.hasAttribute('data-agent-files')){try{await attach(n.files);}catch(err){api.notify(err.message);}return;}
      if(n.hasAttribute('data-ad-project')){resetProject(s,n.value);return;}
      if(n.hasAttribute('data-ad-target')){s.target=n.value;return;}
      if(n.hasAttribute('data-ad-logfilter')){s.logFilter=n.value;drawLogs(s);return;}
      if(n.hasAttribute('data-ad-txt')&&n.files[0]){
        const f=n.files[0],id=s.projectId;
        try{
          if(f.size>2*1024*1024)throw Error('请选择 2 MB 以内的文本文件。');
          const raw=new Uint8Array(await f.arrayBuffer());
          let text;
          if(raw[0]===255&&raw[1]===254)text=new TextDecoder('utf-16le').decode(raw);
          else if(raw[0]===254&&raw[1]===255)text=new TextDecoder('utf-16be').decode(raw);
          else{try{text=new TextDecoder('utf-8',{fatal:true}).decode(raw);}catch{text=new TextDecoder('gb18030').decode(raw);}}
          if(!trimmed(text))throw Error('文件中没有可读文字。');
          if(actual(s)&&s.projectId===id){s.source={name:f.name,text};renderAgent(s);}
        }catch(err){if(actual(s))api.notify(err.message);}
      }
    },opts);
    v.addEventListener('input',ev=>{
      const n=ev.target;
      if(n.hasAttribute('data-ad-prompt'))s.question=n.value;
      if(n.hasAttribute('data-ad-replacement'))s.pendingText=n.value;
      if(n.hasAttribute('data-ad-logsearch')){s.logSearch=n.value;drawLogs(s);}
    },opts);
    if(page==='agent')renderAgent(s);
    else {renderLogs(s);refreshLogs(s);s.timer=setInterval(()=>{if(s.logMode==='calls'&&document.visibilityState==='visible')refreshLogs(s);},8000);}
  }
  function drawer(api,projectId){
    if(session?.drawer?.open){session.drawer.focus();return;}
    const dialog=document.createElement('dialog');dialog.className='ad-agent-drawer';dialog.setAttribute('aria-label','全权控制');document.body.append(dialog);
    const a={...api,activeId:projectId||api.activeId};
    for(const k of ['home','openTool','openProject'])a[k]=(...args)=>{close();return api[k](...args);};
    open(dialog,'agent',a);session.drawer=dialog;
    dialog.addEventListener('cancel',ev=>{ev.preventDefault();close();});
    dialog.addEventListener('click',ev=>{if(ev.target===dialog&&ev.clientX<dialog.getBoundingClientRect().left)close();});
    dialog.showModal();
  }
  window.AssistantDesk={open,close,drawer};
})();
