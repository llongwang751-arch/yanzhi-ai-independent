(function ProductionQueue(){
  'use strict';
async function imageConfig(a){const c=await request(a,'/api/ai/config');return {baseURL:c.imageEffectiveBaseURL||c.baseURL,imageModel:c.imageEffectiveModel||c.imageModel}}
  const types={check:'分镜检查',speech:'本机配音',image:'补齐缺图',element:'元素资料配图'};
  const states={running:'执行中',waiting:'等待中',paused:'已暂停',failed:'失败',cancelled:'已取消',done:'已完成'};
  const uid=()=>crypto.randomUUID(), iso=()=>new Date().toISOString();
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const option=(id,text,selected)=>`<option value="${esc(id)}" ${selected?'selected':''}>${esc(text)}</option>`;
  const action=(name,label,cls='',extra='')=>`<button type="button" class="cq-btn ${cls}" data-q="${name}" ${extra}>${esc(label)}</button>`;
  const jobs=a=>Array.isArray(a.state.settings.productionJobs)?a.state.settings.productionJobs:(a.state.settings.productionJobs=[]);
  const projects=a=>a.state.projects.filter(p=>(p.status||'active')==='active');
  const request=async(a,url,body)=> (await a.req(url,body===undefined?{cache:'no-store'}:a.json('POST',body))).json();
  let screen=null,runner=null;
  const lockName='yanzhi-studio-production-queue';
  const withLock=fn=>navigator.locks?.request?navigator.locks.request(lockName,{ifAvailable:true},lock=>fn(!!lock)):fn(true);
  function close(){if(screen){screen.abort.abort();clearInterval(screen.timer)}screen=null;}
  function touch(a){if(screen?.a.state===a.state)drawRows(screen);}
  function locate(a,job){
    const project=projects(a).find(p=>p.id===job.projectId);
    if(job.kind==='element'){
      const asset=project?.assets?.find(x=>x.id===job.assetId);
      if(!asset)throw Error('元素已被移除或项目已归档。');
      return {project,asset};
    }
    const ep=project?.episodes?.find(x=>x.id===job.episodeId);
    const shot=ep?.shots?.find(x=>x.id===job.shotId);
    if(!project||!ep||job.kind==='image'&&!shot)throw Error('原项目、剧集或镜头已被移除或归档。');
    return {project,ep,shot};
  }
  function checkEpisode(ep){
    const issues=[];
    if(!String(ep.script||'').trim())issues.push('剧本正文为空');
    if(!ep.shots?.length)issues.push('未建立分镜');
    (ep.shots||[]).forEach((sh,i)=>{
      const tag=`镜 ${i+1} ${sh.title||''}`;
      if(!sh.image&&!sh.video)issues.push(tag+' 缺少画面');
      if(!String(sh.description||'').trim())issues.push(tag+' 尚无动作描述');
      if(!Number.isFinite(+sh.duration)||+sh.duration<=0)issues.push(tag+' 时长无效');
    });
    if(ep.shots?.some(sh=>String(sh.dialogue||'').trim())&&!ep.audio)issues.push('有台词、尚无本集音轨');
    return issues;
  }
  async function execute(a,job){
    const {project,ep,shot,asset}=locate(a,job);
    if(job.kind==='check'){
      const notes=checkEpisode(ep);
      return {detail:notes.length?`检查出 ${notes.length} 项：${notes.join('；')}`:`已检查 ${ep.shots?.length||0} 镜，剧本、画面与时长齐全。`};
    }
    if(job.kind==='speech'){
      if(ep.audio)return {detail:'本集已有音轨，已跳过。'};
      const lines=()=>ep.shots.map(x=>({dialogue:x.dialogue||'',duration:Number(x.duration)||3}));
      const input=lines();
      const result=await request(a,'/api/speech',{shots:input});
      if(!result.url)throw Error('语音服务没有返回音轨。');
      return {url:result.url,detail:'已生成剧集音轨。',apply:()=>{
        if(ep.audio||JSON.stringify(input)!==JSON.stringify(lines()))return '配音已生成；剧集在运行中有编辑，未覆盖音轨。';
        ep.audio=result.url;ep.audioName=`${ep.title} · 台词配音.wav`;return '已将配音写入剧集音轨。';
      }};
    }
    if(job.kind!=='image'&&job.kind!=='element')throw Error('不支持的任务类型。');
    if(asset?.image||shot?.image||shot?.video)return {detail:'已经有图，已跳过。'};
    const config=await imageConfig(a);
    if(!config.baseURL||!config.imageModel)throw Error('请在设置中配置图片模型和服务地址。');
    if(job.model!==config.imageModel||job.endpoint!==config.baseURL)throw Error('图片模型配置已改变。请在当前配置下重新创建任务。');
    if(asset){
      const snapshot=JSON.stringify([asset.type,asset.name,asset.description]);
      const prompt=[`为《${project.title}》绘制独立的${asset.type}资料图。`,`名称：${asset.name}`,asset.description||'',project.description||'','突出可辨识特征。画面内不要出现标题、文字说明或其他无关元素。'].filter(Boolean).join('\n');
      const result=await request(a,'/api/ai/image',{prompt});
      if(!result.url)throw Error('图片服务没有返回资料图。');
      return {url:result.url,apply:()=>{
        if(asset.image||snapshot!==JSON.stringify([asset.type,asset.name,asset.description]))return '生成期间资料已修改，图片保存在任务结果中。';
        asset.image=result.url;return '已将图片写入元素资料卡。';
      }};
    }
    const source=String(shot.description||shot.title||'').trim();
    if(!source)throw Error('请先填写镜头的画面描述。');
    const prompt=[`漫剧《${project.title}》，${ep.title}，镜头《${shot.title||''}》。`,source,shot.angle?`景别：${shot.angle}`:'',project.description?`作品背景：${project.description}`:'','请生成单幅画面，不叠加标题或字幕。'].filter(Boolean).join('\n');
    const ids=new Set(shot.assetIds||[]),referenceImages=[...new Set([...(shot.referenceImages||[]),...(project.assets||[]).filter(v=>ids.has(v.id)).flatMap(v=>AssetVariants.resolve(v,shot).map(item=>item.image))].filter(v=>a.assetUrl(v)))];
    if(referenceImages.length>9)throw Error('本镜绑定了超过 9 张参考图，请在分镜中选择要使用的图片。');
    const result=await request(a,'/api/ai/image',{prompt,referenceImages,ratio:project.ratio});
    if(!result.url)throw Error('图片服务没有返回画面。');
    return {url:result.url,detail:'已生成分镜图。',apply:()=>{
      if(shot.image||shot.video||source!==String(shot.description||shot.title||'').trim())return '画面已生成；分镜在运行中有编辑，未覆盖现有画面。';
      shot.image=result.url;return '已将生成图写入对应镜头。';
    }};
  }
  async function start(a,ids=null){
    if(runner){
      if(runner.a.state===a.state&&runner.ids){if(ids)ids.forEach(id=>runner.ids.add(id));else runner.ids=null;}
      return;
    }
    runner={a,ids:ids?new Set(ids):null};
    try{
      await withLock(async allowed=>{
        if(!allowed){a.notify('另一窗口正在处理任务。');return;}
        let item;
        while((item=jobs(a).find(j=>j.status==='waiting'&&(!runner.ids||runner.ids.has(j.id))))){
          item.status='running';item.startedAt=iso();item.finishedAt='';item.attempts=(item.attempts||0)+1;item.detail='';touch(a);
          // Persist the transition before issuing a model request.
          await a.save();
          try{
            if(!jobs(a).includes(item)||item.status!=='running')continue;
            const result=await execute(a,item);
            if(jobs(a).includes(item)&&item.status==='running'){
              const loc=locate(a,item);item.url=result.url||'';item.detail=result.apply?result.apply():result.detail;
              if(result.apply)loc.project.updatedAt=iso();item.status='done';
              a.log(`任务完成：${item.title} · ${types[item.kind]}`);
            }
          }catch(err){
            if(jobs(a).includes(item)&&item.status==='running'){item.status='failed';item.detail=err.message||'任务失败';a.log(`任务失败：${item.title} · ${types[item.kind]}`);}
          }
          if(jobs(a).includes(item)){item.finishedAt=iso();await a.save();touch(a);}
        }
      });
    }catch(error){a.notify(error.message||'任务队列写入失败。');}
    finally{runner=null;touch(a);}
  }
  function candidates(s){
    const p=projects(s.a).find(x=>x.id===s.projectId);
    if(!p)return [];
    if(s.kind==='element')return (p.assets||[]).filter(x=>!x.image).map(x=>({key:x.id,assetId:x.id,title:`${p.title} / ${x.type} · ${x.name}`}));
    const out=[];
    for(const ep of p.episodes||[]){
      if(s.kind==='check'||(s.kind==='speech'&&!ep.audio&&ep.shots?.some(sh=>String(sh.dialogue||'').trim())))out.push({key:ep.id,episodeId:ep.id,title:`${p.title} / ${ep.title}`});
      if(s.kind==='image')(ep.shots||[]).forEach((sh,i)=>{if(!sh.image&&!sh.video)out.push({key:`${ep.id}/${sh.id}`,episodeId:ep.id,shotId:sh.id,title:`${p.title} / ${ep.title} / 镜 ${i+1} ${sh.title||''}`});});
    }
    return out;
  }
  function paint(s){
    const {root,a}=s,available=projects(a);
    if(!available.some(x=>x.id===s.projectId))s.projectId=available[0]?.id;
    root.innerHTML=`<section class="tasks-dashboard" aria-labelledby="task-center-title">
      <div class="task-hero"><div class="task-hero-copy"><div class="eyebrow">Task Center</div><h2 id="task-center-title">任务调度台</h2><p class="muted">任务持久保存；重启后本地中断任务标记为可恢复，云端已提交任务继续追踪，不重复提交。</p></div>
      <div class="task-hero-pulse" aria-live="polite"><span class="pulse-ring"></span><strong>0</strong><small>当前空闲</small></div>
      <div class="task-toolbar-actions">${toolbar(s,'remove-all','强制移除所有任务','trash','el-button--danger is-plain')}${toolbar(s,'clear','清理已结束','trash')}${toolbar(s,'refresh','刷新','rotate-clockwise')}</div></div>
      <p data-qerror class="muted" role="status" hidden></p>
      <div class="task-board"><aside class="task-status-rail" aria-label="任务状态筛选"></aside><section class="task-feed" data-qrows aria-live="polite"></section></div>
      <details data-production class="queue-production"><summary>生产队列</summary><div class="cq-work"><form class="cq-create"><label>项目<select data-qf="project">${available.map(p=>option(p.id,p.title,p.id===s.projectId)).join('')}</select></label><label>任务类型<select data-qf="kind">${Object.entries(types).map(([k,n])=>option(k,n,s.kind===k)).join('')}</select></label><label>范围<select data-qf="target"></select></label>
      <button class="cq-btn cq-primary" type="submit">加入队列</button><p data-qhint></p></form><div class="cq-bulk">${action('pause-all','暂停等待项')}${action('start','执行等待项','cq-primary')}</div></div></details></section>`;
    fixTargets(s);drawRows(s);
  }
  function fixTargets(s){
    const rows=candidates(s);
    const select=s.root.querySelector('[data-qf=target]');
    select.innerHTML=option('*',`全部符合条件的${s.kind==='image'?'镜头':s.kind==='element'?'资料卡':'剧集'}（${rows.length}）`,true)+rows.map(r=>option(r.key,r.title,false)).join('');
    select.disabled=!rows.length;s.root.querySelector('.cq-create button[type=submit]').disabled=!rows.length;
    s.root.querySelector('[data-qhint]').textContent=s.kind==='image'?'仅处理没有图片和视频的镜头。执行等待项时将逐镜调用设置中的图片模型。':s.kind==='element'?'仅处理没有图片的元素资料卡，每张卡调用图片模型一次。':s.kind==='speech'?'使用 Windows 本机语音，只处理有台词且没有音轨的剧集。':'在本机检查正文、镜头画面、时长与配音。';
  }
  const cloudState={PENDING:'waiting',RUNNING:'running',SUCCEEDED:'done',FAILED:'failed',CANCELED:'cancelled',UNKNOWN:'failed'};
  const cloudJobs=a=>Array.isArray(a.state.settings.videoJobs)?a.state.settings.videoJobs:[];
  const finished=status=>['done','failed','cancelled'].includes(status);
  const styleState=k=>k==='waiting'?'queued':k;
  function toolbar(s,act,label,icon,cls='',attrs=''){
    return `<button type="button" class="el-button ${cls}" data-q="${act}" ${attrs}><i class="el-icon" aria-hidden="true">${s.a.icon(icon)}</i><span>${esc(label)}</span></button>`;
  }
  function rowView(s,j,cloud){
    const status=cloud?(cloudState[j.status]||'waiting'):j.status;
    const key=cloud?'video':'local',tag=`data-id="${esc(j.id)}" data-lane="${key}"`,buttons=[];
    const button=(act,label,icon,cls='')=>toolbar(s,act,label,icon,'el-button--small is-plain '+cls,tag);
    if(j.episodeId||j.assetId)buttons.push(button('locate',j.assetId?'定位元素':j.shotId?'定位分镜':'定位剧集','folder-open','task-locate-action el-button--primary'));
    if(!cloud){
      if(status==='waiting')buttons.push(button('pause','暂停','clock'));
      if(status==='paused')buttons.push(button('resume','恢复','player-play'));
      if(['failed','cancelled'].includes(status))buttons.push(button('retry','重试','rotate-clockwise','el-button--primary'));
      if(['waiting','paused','running'].includes(status))buttons.push(button('cancel','取消','x','el-button--warning'));
    }
    buttons.push(button('remove','移除','trash','el-button--danger'));
    const p=s.a.state.projects.find(x=>x.id===j.projectId),ep=p?.episodes?.find(x=>x.id===j.episodeId);
    const shotIndex=ep?.shots?.findIndex(x=>x.id===j.shotId);
    const meta=[cloud?'动态镜头':types[j.kind]||j.kind,j.model,p?'项目 '+p.title:'',ep?.title,shotIndex>=0?'镜头 '+(shotIndex+1):'',j.batchLabel];
    const date=j.finishedAt||j.startedAt||j.createdAt,stamp=date&&Number.isFinite(new Date(date).valueOf())?new Date(date).toLocaleString('zh-CN',{hour12:false}):'';
    const url=/^\/media\/[a-f0-9]{64}\.[a-z0-9]+$/.test(j.url||'')?j.url:'';
    const tagStyle={done:'success',running:'warning',paused:'warning',failed:'danger'}[status]||'info';
    return {status,stamp:Date.parse(date)||0,row:`<article class="task-row status-${esc(styleState(status))}"><span class="task-status-bar" aria-hidden="true"></span><div class="task-main">
      <div class="task-title-row"><strong>${esc(j.title||'动态镜头')}</strong><span class="el-tag el-tag--small el-tag--light el-tag--${tagStyle}">${esc(states[status]||status)}</span><small class="task-time">${esc(stamp)}</small></div>
      <p>${esc((cloud?j.message:j.detail)||'暂无详情')}</p>${url?`<a href="${esc(url)}" target="_blank" rel="noopener">打开生成结果</a>`:''}<div class="task-meta">${meta.filter(Boolean).map(x=>`<span>${esc(x)}</span>`).join('')}</div></div><div class="task-actions">${buttons.join('')}</div></article>`};
  }
  function drawRows(s){
    const feed=s.root.querySelector('[data-qrows]');if(!feed)return;
    const rows=[...jobs(s.a).map(j=>rowView(s,j,false)),...cloudJobs(s.a).map(j=>rowView(s,j,true))].sort((x,y)=>y.stamp-x.stamp);
    const counts=Object.fromEntries(Object.keys(states).map(k=>[k,0]));rows.forEach(x=>counts[x.status]++);
    const pulse=s.root.querySelector('.task-hero-pulse');
    pulse.querySelector('strong').textContent=counts.running;pulse.querySelector('small').textContent=counts.running?'任务执行中':'当前空闲';pulse.querySelector('span').classList.toggle('live',counts.running>0);
    s.root.querySelector('[data-q="remove-all"]').disabled=!rows.length;
    s.root.querySelector('[data-q="start"]').disabled=!jobs(s.a).some(j=>j.status==='waiting');
    s.root.querySelector('[data-q="pause-all"]').disabled=!jobs(s.a).some(j=>j.status==='waiting');
    s.root.querySelector('.task-status-rail').innerHTML=[['all','全部'],...Object.entries(states)].map(([k,n])=>`<button type="button" class="task-status-item is-${styleState(k)} ${s.filter===k?'on':''}" aria-pressed="${s.filter===k}" data-q="filter" data-k="${k}"><strong>${k==='all'?rows.length:counts[k]}</strong><span>${n}</span></button>`).join('');
    const filtered=rows.filter(x=>s.filter==='all'||x.status===s.filter);
    feed.innerHTML=filtered.length?filtered.map(x=>x.row).join(''):`<div class="empty-state"><i class="el-icon">${s.a.icon('list')}</i><span>${s.filter==='all'?'暂无任务，生成剧本 / 出图 / 视频时会在这里排队':'该状态下暂无任务'}</span></div>`;
  }
  async function refresh(s,manual=false){
    if(s.syncing)return;s.syncing=true;
    const notice=s.root.querySelector('[data-qerror]');
    try{
      if(manual){const recent=await request(s.a,'/api/state');if(recent.revision!==s.a.state.revision){if(runner){s.a.notify('另一个窗口更新了片库，当前队列结束后可重新载入。');return}location.reload();return}}
      let changed=false;
      for(const j of [...cloudJobs(s.a)]){
        if(screen!==s)return;
        if(!['PENDING','RUNNING'].includes(j.status))continue;
        const updated=await request(s.a,'/api/video/jobs/'+encodeURIComponent(j.id));
        if(!cloudJobs(s.a).includes(j))continue;
        if(['status','url','message'].some(k=>updated[k]!==undefined&&j[k]!==updated[k])){Object.assign(j,updated);delete j.pollError;changed=true;await s.a.save()}
      }
      if(screen===s){notice.hidden=true;if(manual||changed)drawRows(s);if(manual)s.a.notify('已刷新任务。')}
    }catch(e){if(screen===s){notice.hidden=false;notice.textContent='刷新失败，显示上次结果：'+e.message}}
    finally{s.syncing=false}
  }
  async function enqueue(s){
    const rows=candidates(s),target=s.root.querySelector('[data-qf=target]').value;
    const selected=target==='*'?rows:rows.filter(r=>r.key===target);
    if(s.kind==='element'){
      const added=await enqueueElements(s.a,s.projectId,selected.map(r=>r.assetId),false);
      s.filter='all';if(screen===s)drawRows(s);return s.a.notify(`已加入 ${added} 个元素任务。`);
    }
    const existing=jobs(s.a);
    const unique=selected.filter(r=>!existing.some(j=>['waiting','running','paused'].includes(j.status)&&j.kind===s.kind&&j.projectId===s.projectId&&j.episodeId===r.episodeId&&j.shotId===r.shotId));
    if(!unique.length)return s.a.notify('没有新的可加入任务。');
    let config;
    if(s.kind==='image'){config=await imageConfig(s.a);if(!config.baseURL||!config.imageModel)throw Error('请先在设置里配置图片服务地址与图片模型。');}
    const batch=uid(),createdAt=iso();unique.forEach((r,i)=>existing.push({id:uid(),batch,kind:s.kind,projectId:s.projectId,episodeId:r.episodeId,...(r.shotId?{shotId:r.shotId}:{}),title:r.title,createdAt,status:'waiting',attempts:0,batchLabel:unique.length>1?`批次 ${i+1}/${unique.length}`:'',...(config?{model:config.imageModel,endpoint:config.baseURL}:{})}));
    s.a.log(`加入${unique.length}项${types[s.kind]}任务`);await s.a.save();s.filter='all';if(screen===s)drawRows(s);s.a.notify(`已加入 ${unique.length} 项任务。`);
  }
  async function handle(s,n){
    const act=n.dataset.q,all=jobs(s.a),cloud=n.dataset.lane==='video',lane=cloud?cloudJobs(s.a):all,job=lane.find(j=>j.id===n.dataset.id);
    if(act==='refresh')return refresh(s,true);
    if(act==='filter'){s.filter=n.dataset.k;drawRows(s);return;}
    if(act==='start'){if(!all.some(j=>j.status==='waiting'))return s.a.notify('没有等待的任务。');return start(s.a);}
    if(act==='pause-all'){all.filter(j=>j.status==='waiting').forEach(j=>j.status='paused');}
    else if(act==='clear'){s.a.state.settings.productionJobs=all.filter(j=>!finished(j.status));s.a.state.settings.videoJobs=cloudJobs(s.a).filter(j=>!finished(cloudState[j.status]));}
    else if(act==='remove-all'){
      if(!window.confirm('强制移除所有本地任务，并停止跟踪视频结果？已发送的云端请求可能继续生成和计费。'))return;
      for(const j of all){if(j.status==='running')j.status='cancelled'}
      s.a.state.settings.productionJobs=[];s.a.state.settings.videoJobs=[];
    }else if(act==='remove'&&job){
      if(!window.confirm('移除「'+job.title+'」的任务记录？已发送的请求可能继续执行。'))return;
      if(!cloud&&job.status==='running')job.status='cancelled';lane.splice(lane.indexOf(job),1);
    }
    else if(!job)return;
    else if(act==='locate')return s.a.openProject(job.projectId,{tab:job.kind==='element'?'assets':job.kind==='speech'?'preview':job.shotId?'shots':'script',episodeId:job.episodeId,shotId:job.shotId});
    else if(act==='pause'&&job.status==='waiting')job.status='paused';
    else if((act==='resume'&&job.status==='paused')||(act==='retry'&&['failed','cancelled'].includes(job.status))){
      if(runner&&job.startedAt&&!job.finishedAt)return s.a.notify('上一次请求仍在结束。');
      job.status='waiting';job.detail='';job.finishedAt='';
    }else if(act==='cancel'&&['running','waiting','paused'].includes(job.status)){
      job.detail=job.status==='running'?'已停止本地回填；已发送的请求可能仍在服务端运行。':'已取消。';job.status='cancelled';if(!job.startedAt)job.finishedAt=iso();
    }else return;
    await s.a.save();if(screen===s)drawRows(s);
  }
  function open(root,a){
    close();const arg=a.activeId;const s=screen={root,a,abort:new AbortController(),projectId:typeof arg==='string'?arg:arg?.projectId,kind:arg?.projectId?'image':'check',filter:'all'};const opts={signal:s.abort.signal};
    paint(s);refresh(s);s.timer=setInterval(()=>{if(!document.hidden)refresh(s)},15000);
    root.addEventListener('click',e=>{const n=e.target.closest('[data-q]');if(n&&!n.disabled)handle(s,n).catch(err=>a.notify(err.message));},opts);
    root.addEventListener('change',e=>{const k=e.target.dataset.qf;if(k==='project')s.projectId=e.target.value;if(k==='kind')s.kind=e.target.value;if(['kind','project'].includes(k))fixTargets(s);},opts);
    root.addEventListener('submit',async e=>{if(!e.target.matches('.cq-create'))return;e.preventDefault();const n=e.submitter;n.disabled=true;try{await enqueue(s);}catch(err){a.notify(err.message);}finally{if(screen===s)fixTargets(s);}},opts);
    if(!runner&&jobs(a).some(j=>j.status==='running'))withLock(async ok=>{
      if(!ok)return;
      for(const j of jobs(a).filter(x=>x.status==='running')){j.status='paused';j.finishedAt=iso();j.detail='上次运行中断。请先核对已有结果，再决定是否恢复。';}
      await a.save();if(screen===s)drawRows(s);
    }).catch(err=>a.notify(err.message));
  }
  async function enqueueElements(a,projectId,ids,immediate){
    const cfg=await imageConfig(a);
    if(!cfg.baseURL||!cfg.imageModel)throw Error('请先在设置里配置图片服务地址与图片模型。');
    const project=projects(a).find(p=>p.id===projectId), all=jobs(a), wanted=new Set(ids);
    const assets=(project?.assets||[]).filter(x=>wanted.has(x.id)&&!x.image&&!all.some(j=>j.kind==='element'&&j.projectId===projectId&&j.assetId===x.id&&['waiting','paused','running'].includes(j.status)));
    const batch=uid(),createdAt=iso(),keys=[];
    assets.forEach((x,i)=>{const id=uid();keys.push(id);all.push({id,batch,kind:'element',projectId,assetId:x.id,title:`${project.title} / ${x.type} · ${x.name}`,model:cfg.imageModel,endpoint:cfg.baseURL,createdAt,status:'waiting',attempts:0,batchLabel:assets.length>1?`批次 ${i+1}/${assets.length}`:''});});
    if(keys.length){a.log(`加入 ${keys.length} 张元素配图任务`);await a.save();touch(a);if(immediate)start(a,keys);}
    return keys.length;
  }
  window.StudioQueue={open,close,working:()=>!!runner,enqueueElements};
})();
