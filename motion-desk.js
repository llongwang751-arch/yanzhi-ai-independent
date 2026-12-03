(function MotionDesk(){
 const titles={PENDING:'排队中',RUNNING:'生成中',SUCCEEDED:'已完成',FAILED:'失败',CANCELED:'已取消',UNKNOWN:'已过期'};
 const busy=new Set();let clock,visit=0;
 const fieldChoices=[['wan2.7-i2v','万相 2.7'],['wan2.6-i2v','万相 2.6'],['wan2.6-i2v-flash','万相 2.6 Flash']];
 async function uploadFrame(a,file){
   if(!file || !['image/png','image/jpeg','image/webp'].includes(file.type) || file.size>8*1024*1024)throw Error('请选 8 MB 以内的 PNG、JPEG 或 WebP。');
   return (await(await a.req('/api/media',{method:'POST',headers:{'Content-Type':file.type},body:file})).json()).url;
 }
 function frameField(edge,label){
   return `<fieldset class="field" id="v-${edge}-box"><legend>${label}</legend><div class="actions"><img id="v-${edge}-preview" alt="${label}预览" width="84" height="68" style="object-fit:contain" hidden><label>镜头素材<select id="v-${edge}-source"></select></label></div><label>或上传本机图片<input type="file" id="v-${edge}-file" accept="image/png,image/jpeg,image/webp"></label></fieldset>`;
 }
 function close(){clearInterval(clock);SekoDesk.close();visit++}
 function open(root,a){
 close();const me=visit;
 const jobs=Array.isArray(a.state.settings.videoJobs)?a.state.settings.videoJobs:(a.state.settings.videoJobs=[]);
 const rows=a.state.projects.filter(p=>(p.status||'active')==='active'||p.id===a.activeId?.projectId).flatMap(p=>(p.episodes||[]).flatMap(ep=>(ep.shots||[]).map((shot,i)=>({p,ep,shot,label:`${p.title} / ${ep.title} / 镜 ${i+1} ${shot.title||''}`}))));
 const get=s=>root.querySelector(s);
 root.innerHTML=`<div class="page-head"><div><h1>动态镜头</h1><p>将分镜的画面描述交给视频模型，生成后可以试播并放回时间线。</p></div><button class="btn" id="v-config">${a.icon('settings')}视频服务设置</button></div><div class="split-layout"><section class="panel"><form id="v-form" class="formgrid"><label class="field">目标分镜<select id="v-shot">${rows.map((x,i)=>`<option value="${i}">${a.esc(x.label)}</option>`).join('')||'<option>请先在项目里添加分镜</option>'}</select></label><label class="field">生成方式<select id="v-mode"><option value="text">文生视频</option><option value="first">首帧图生视频</option><option value="pair">首尾帧图生视频</option></select></label>${frameField('first','开场首帧')}${frameField('last','结束尾帧')}<label class="field">画面与动作<textarea id="v-prompt" maxlength="1500" rows="5" required placeholder="主体做了什么？镜头如何运动？"></textarea></label><div class="actions"><label class="field">生成秒数<input id="v-seconds" required type="number" min="2" max="15" step="1" value="5"></label><label class="field">画幅<select id="v-ratio"><option>16:9</option><option>9:16</option><option>1:1</option></select></label></div><p class="muted">只向已配置的视频服务提交描述与所选图片。图生视频沿用首帧比例，输出 720P。云端生成按服务商规则计费。</p><div><button class="btn primary" ${rows.length?'':'disabled'}>${a.icon('video')}提交生成任务</button></div></form></section><section class="panel"><h2>本机等待与成片</h2><div class="optiongrid section-gap" id="v-jobs"></div></section></div>`;
 const handoff=document.createElement('details');handoff.className='panel section-gap';handoff.innerHTML='<summary>用 Seko 网页制作这个镜头</summary><div class="actions section-gap"><button type="button" id="v-kit" class="btn">导出镜头素材包</button><a class="btn" href="https://seko.sensetime.com/" target="_blank" rel="noopener noreferrer">打开 Seko 官网</a><label class="btn">导入完成的视频<input hidden type="file" accept="video/mp4,video/webm" id="v-external"></label></div>';SekoDesk.open(root,a,rows,()=>({row:rows[+get('#v-shot').value],prompt:get('#v-prompt').value.trim(),duration:+get('#v-seconds').value,ratio:get('#v-ratio').value,firstFrame:get('#v-mode').value==='text'?'':chosen.first,lastFrame:get('#v-mode').value==='pair'?chosen.last:''}));root.append(handoff);FrameSeries.open(root,a,rows);
 get('#v-kit').onclick=async()=>{try{const r=rows[+get('#v-shot').value];if(!r)return a.notify('请先选择项目里的分镜。');await a.save();const res=await a.req('/api/extensions/shot-kit',a.json('POST',{projectId:r.p.id,episodeId:r.ep.id,shotId:r.shot.id,prompt:get('#v-prompt').value,firstFrame:chosen.first,lastFrame:chosen.last}));a.download(await res.blob(),(r.shot.title||'镜头')+'-素材.zip')}catch(e){a.notify(e.message)}};
 get('#v-external').onchange=async e=>{const f=e.target.files[0],r=rows[+get('#v-shot').value];if(!f||!r)return a.notify('请先选择分镜及视频。');if(!['video/mp4','video/webm'].includes(f.type))return a.notify('请选择 MP4 或 WebM。');try{if(r.shot.video&&!window.confirm('替换这条分镜当前使用的视频？'))return;const {url}=await(await a.req('/api/media',{method:'POST',headers:{'Content-Type':f.type},body:f})).json();r.shot.video=url;r.shot.videoName=f.name;r.p.updatedAt=new Date().toISOString();a.log('导入平台生成的视频《'+(r.shot.title||'分镜')+'》');await a.save();a.notify('视频已放回原分镜')}catch(err){a.notify(err.message)}finally{e.target.value=''}};
 let chosen={first:'',last:''};
 const frameRequests={first:0,last:0};let pendingUploads=0;
 function updateFrames(){
   const mode=get('#v-mode').value;
   get('#v-first-box').hidden=mode==='text';get('#v-last-box').hidden=mode!=='pair';
   get('#v-ratio').disabled=mode!=='text';
   for(const edge of ['first','last']){
     const im=get('#v-'+edge+'-preview'),path=a.assetUrl(chosen[edge]);
     im.hidden=!path;if(path)im.src=path;else im.removeAttribute('src');
   }
 }
 for(const edge of ['first','last']){
   const source=get('#v-'+edge+'-source'),file=get('#v-'+edge+'-file');
   source.onchange=()=>{frameRequests[edge]++;chosen[edge]=source.value;file.value='';updateFrames()};
   file.onchange=async()=>{
     const f=file.files[0];if(!f)return;
     const serial=++frameRequests[edge];pendingUploads++;
     try{const url=await uploadFrame(a,f);if(me!==visit||serial!==frameRequests[edge])return;chosen[edge]=url;source.value='';updateFrames()}
     catch(err){if(serial===frameRequests[edge]){file.value='';a.notify(err.message)}}
     finally{pendingUploads--}
   };
 }
 get('#v-mode').onchange=updateFrames;
 function select(){const x=rows[+get('#v-shot').value];if(!x)return;get('#v-prompt').value=[x.shot.videoHeaderPrefix,x.p.useQVersion?'Q版视觉':'',x.shot.angle,x.shot.description||x.shot.title,x.shot.movement].filter(Boolean).join('。');get('#v-ratio').value=['16:9','9:16','1:1'].includes(x.p.ratio)?x.p.ratio:'16:9';get('#v-seconds').value=Math.max(2,Math.min(15,Math.round(Number(x.shot.duration)||5)));
 const options=[];
 function add(url,label){if(url && a.assetUrl(url) && /\.(?:png|jpe?g|webp)$/i.test(url) && !options.some(item=>item.url===url))options.push({url,label})}
 add(x.shot.firstFrame,'本镜开场首帧');for(const ref of x.shot.referenceFrames||[])add(ref.url,ref.name||'镜头参考图');add(x.shot.lastFrame,'本镜结束尾帧');add(x.shot.image,'本镜画面');
 for(const asset of x.p.assets||[])add(asset.image,asset.name);
 chosen={first:x.shot.firstFrame||x.shot.image||'',last:x.shot.lastFrame||''};
 for(const edge of ['first','last']){
   frameRequests[edge]++;
   const el=get('#v-'+edge+'-source');el.innerHTML='<option value="">选择图片…</option>'+options.map(o=>`<option value="${a.esc(o.url)}">${a.esc(o.label)}</option>`).join('');
   el.value=chosen[edge];chosen[edge]=el.value;get('#v-'+edge+'-file').value='';
 }
 get('#v-mode').value=chosen.first ? (chosen.last?'pair':'first') : 'text';updateFrames();
 }
 const target=a.activeId;const initial=rows.findIndex(x=>x.p.id===target?.projectId&&x.ep.id===target?.episodeId&&x.shot.id===target?.shotId);if(initial>=0)get('#v-shot').value=String(initial);
 get('#v-shot').onchange=select;select();if(target?.provider==='seko'&&initial>=0){const area=get('#seko-works');area.scrollIntoView({block:'start'});area.querySelector('[data-create]')?.click()}
 async function connect(){
 const c=await(await a.req('/api/video/config')).json();if(me!==visit)return;
 const d=a.modal('连接万相视频服务',`<form id="vc-form" class="formgrid"><label class="field">百炼工作空间 API 根地址<input id="vc-base" type="url" required value="${a.esc(c.baseURL)}" placeholder="https://工作空间域名/api/v1"></label><label class="field">视频服务 API 密钥<input id="vc-key" type="password" autocomplete="new-password" placeholder="${c.hasKey?'已保存，可留空沿用':'输入工作空间的密钥'}"></label>${c.hasKey?'<label><input type="checkbox" id="vc-clear"> 删除已保存的视频密钥</label>':''}<label class="field">首帧视频模型<select id="vc-i2v">${fieldChoices.map(([v,n])=>`<option value="${v}" ${v===c.i2vModel?'selected':''}>${n}</option>`).join('')}</select></label><p class="muted">文生视频使用 wan2.6-t2v。首尾帧使用 wan2.7-i2v。根地址以 /api/v1 结尾。 <a href="https://www.alibabacloud.com/help/en/model-studio/image-to-video-general-api-reference" target="_blank" rel="noreferrer">查看接口说明 ↗</a></p><div class="actions"><button class="btn primary">保存视频连接</button></div></form>`);
 d.querySelector('form').onsubmit=async e=>{e.preventDefault();const btn=e.submitter;btn.disabled=true;try{const body={baseURL:d.querySelector('#vc-base').value.trim(),i2vModel:d.querySelector('#vc-i2v').value},key=d.querySelector('#vc-key').value.trim();if(d.querySelector('#vc-clear')?.checked)body.apiKey='';else if(key)body.apiKey=key;await a.req('/api/video/config',a.json('PUT',body));d.close();a.notify('视频服务设置已保存')}catch(err){a.notify(err.message)}finally{btn.disabled=false}};
 }
 get('#v-config').onclick=()=>connect().catch(e=>a.notify(e.message));
 function paint(){if(me!==visit)return;const host=get('#v-jobs');host.innerHTML=jobs.map((j,i)=>`<article class="panel"><div class="section-title"><h3>${a.esc(j.title)}</h3><small>${a.esc(titles[j.status]||j.status)}</small></div>${j.url&&a.assetUrl(j.url)?`<video controls preload="metadata" style="width:100%;max-height:235px" src="${a.esc(a.assetUrl(j.url))}"></video>`:''}${j.message?`<p class="muted">${a.esc(j.message)}</p>`:''}<small class="muted">${a.esc(j.duration)} 秒 · ${j.firstFrame ? '随首帧画幅' : a.esc(j.ratio)}</small><div class="actions">${['PENDING','RUNNING'].includes(j.status)?`<button class="btn" data-refresh="${i}">查询进度</button>`:''}${j.url?`<button class="btn" data-apply="${i}">应用到原分镜</button><a class="btn" download="动态镜头.mp4" href="${a.esc(a.assetUrl(j.url))}">下载 MP4</a>`:''}</div></article>`).join('')||'<p class="muted">尚未提交生成任务。离线学习时，也可以在项目的分镜页导入本地视频。</p>';
 host.querySelectorAll('[data-refresh]').forEach(b=>b.onclick=()=>poll(jobs[+b.dataset.refresh],true));host.querySelectorAll('[data-apply]').forEach(b=>b.onclick=async()=>{const job=jobs[+b.dataset.apply],item=rows.find(x=>x.p.id===job.projectId&&x.ep.id===job.episodeId&&x.shot.id===job.shotId);if(!item)return a.notify('原分镜已移除，可下载视频后手动导入另一分镜。');const d=a.modal('应用动态镜头',`<p>将「${a.esc(item.label)}」的动态画面设为本次结果，时长调整为 ${a.esc(job.duration)} 秒。</p><div class="formfoot"><button class="btn primary" id="use-clip">应用到分镜</button></div>`);d.querySelector('#use-clip').onclick=async e=>{e.target.disabled=true;item.shot.video=job.url;item.shot.videoName='动态镜头 · '+job.title;
 if(item.shot.capturedTail) delete item.shot.lastFrame;
 delete item.shot.capturedTail;
 if(job.firstFrame)item.shot.firstFrame=job.firstFrame;
 if(job.lastFrame)item.shot.lastFrame=job.lastFrame;item.shot.duration=job.duration;item.p.updatedAt=new Date().toISOString();a.log('应用生成的动态镜头《'+job.title+'》');await a.save();d.close();a.openProject(item.p.id,{tab:'shots',episodeId:item.ep.id,shotId:item.shot.id})}})}
 async function poll(job,manual=false){
 if(busy.has(job.id))return;busy.add(job.id);try{const result=await(await a.req('/api/video/jobs/'+encodeURIComponent(job.id))).json();const changed=job.status!==result.status||job.url!==result.url||job.message!==result.message;Object.assign(job,result);delete job.pollError;if(changed){a.log('动态镜头《'+job.title+'》'+(titles[job.status]||'更新'));await a.save();paint()}else if(manual)a.notify(titles[job.status]||'状态已更新')}
 catch(err){if(manual||!job.pollError){a.notify(err.message);job.pollError=true}}finally{busy.delete(job.id)}}
 get('#v-form').onsubmit=async e=>{e.preventDefault();const r=rows[+get('#v-shot').value],prompt=get('#v-prompt').value.trim();if(!r||!prompt)return;const btn=e.submitter;btn.disabled=true;try{
 if(pendingUploads)throw Error('请等图片上传完成后再提交。');
 const mode=get('#v-mode').value,firstFrame=mode==='text'?'':chosen.first,lastFrame=mode==='pair'?chosen.last:'';
 if(mode!=='text'&&!firstFrame)throw Error('请选择开场首帧。');
 if(mode==='pair'&&!lastFrame)throw Error('请选择结束尾帧。');
 const duration=+get('#v-seconds').value,ratio=get('#v-ratio').value;
 const result=await(await a.req('/api/video/jobs',a.json('POST',{prompt,duration,ratio,firstFrame,lastFrame,referenceImages:[firstFrame,lastFrame].filter(Boolean)}))).json();
 jobs.unshift({...result,projectId:r.p.id,episodeId:r.ep.id,shotId:r.shot.id,title:r.shot.title||'动态镜头',duration,ratio,firstFrame,lastFrame});a.log('提交动态镜头《'+r.shot.title+'》');await a.save();a.notify('任务已提交，可在此查看结果');paint()
 }catch(err){a.notify(err.message)}finally{btn.disabled=false}};
 paint();clock=setInterval(()=>{if(document.visibilityState==='visible')for(const j of jobs)if(['PENDING','RUNNING'].includes(j.status)&&!j.pollError)poll(j)},15000);
 }
 window.MotionDesk={open,close};
})();
