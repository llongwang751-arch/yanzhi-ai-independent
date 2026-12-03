(function SekoDeskModule(){
'use strict';
let timer=0,visit=0;
function close(){clearInterval(timer);visit++}
function open(root,a,rows,selection){
 close();const epoch=visit;
 const host=document.createElement('section');host.className='panel section-gap';host.id='seko-works';
 host.innerHTML=`<div class="section-title"><h2>Seko 在线制作</h2><a href="https://seko.sensetime.com/learn/script-to-storyboard" target="_blank" rel="noopener noreferrer">官网分镜指南 ↗</a></div><p>使用上方选中的分镜和画面描述，用常用 Google Chrome 中已登录的商汤账号填写视频节点、关联作品并下载。模型、时长和积分在官网确认。</p><div class="actions"><label>官网窗口 <select data-mode><option value="existing-chrome">常用 Google Chrome（沿用当前登录）</option><option value="dedicated-chrome">专用 Google Chrome（独立登录）</option></select></label><button class="btn primary" data-create ${rows.length?'':'disabled'}>打开此分镜的 Seko 工作记录</button><button class="btn" data-list>刷新作品</button></div><input data-video-file type="file" accept="video/mp4,video/webm,.mp4,.webm" hidden><div aria-live="polite" data-jobs></div>`;
 root.append(host);const list=host.querySelector('[data-jobs]');
 const call=(path,body)=>a.req('/api/seko/'+path,body?a.json('POST',body):{}).then(r=>r.json());
 let jobs=[],loading=false,running=false;
 const lock=busy=>{running=busy;list.querySelectorAll('button').forEach(x=>x.disabled=busy)};
 function item(j){return rows.find(x=>x.p.id===j.projectId&&x.ep.id===j.episodeId&&x.shot.id===j.shotId)}
 function paint(){if(epoch!==visit)return;list.innerHTML=jobs.map(j=>{
  const target=item(j),video=a.assetUrl(j.video),esc=a.esc;
  const existing=j.browserMode==='existing-chrome';
  const actions=[['open','打开官网窗口'],['prepare',existing?(j.workURL?'继续填写分镜':'新建画布并填写分镜'):'填写批量分镜'],['node','填写选中视频节点'],...(!existing&&j.refs.length?[['refs','填写参考图']]:[]),['bind','关联当前作品'],...(j.workURL?[['status','同步官网状态'],...(!video?[['download','下载官网成片'],['receive','选择已下载成片']]:[])]:[]),...(video&&target?[['apply','应用到原分镜']]:[])];
  return `<article class="seko-job" data-id="${esc(j.id)}"><div class="section-title"><b>${esc(target?.label||j.story)}</b><small>${existing?'常用 Chrome':'专用 Chrome'} · ${esc(j.phase)}</small></div><p>${esc(j.note)}</p>${j.workURL?`<p class="muted">${esc(j.workURL)}</p>`:''}${video?`<video controls preload="metadata" src="${esc(video)}"></video>`:''}${existing&&j.refs.length?`<div class="seko-step">${j.refs.map((u,i)=>a.assetUrl(u)?`<a class="btn" href="${esc(a.assetUrl(u))}" download>保存参考图 ${i+1}</a>`:'').join('')}</div>`:''}<div class="seko-step">${actions.map(([k,v])=>`<button type="button" class="btn" data-action="${k}" ${running?'disabled':''}>${v}</button>`).join('')}</div></article>`}).join('')}
 async function refresh(force=false){if(loading)return;loading=true;try{const next=(await call('jobs')).jobs;if(epoch===visit&&(force||JSON.stringify(jobs)!==JSON.stringify(next))){jobs=next;paint()}}finally{loading=false}}
 host.querySelector('[data-list]').onclick=()=>refresh(true).catch(err=>a.notify(err.message));
 host.querySelector('[data-create]').onclick=async e=>{const b=e.currentTarget;b.disabled=true;try{const {row,...fields}=selection();if(!row)throw Error('请先在项目内添加分镜');await a.save();const j=await call('jobs',{projectId:row.p.id,episodeId:row.ep.id,shotId:row.shot.id,...fields,browserMode:host.querySelector('[data-mode]').value});await refresh(true);await call('open',{id:j.id});a.notify('已打开官网。可以填写新画布，或关联 Chrome 当前显示的已有作品。')}catch(err){a.notify(err.message)}finally{b.disabled=!rows.length}};
 let pendingFile=null;
 const picker=host.querySelector('[data-video-file]');
 picker.onchange=async()=>{const f=picker.files[0],job=pendingFile;pendingFile=null;picker.value='';if(!f||!job)return;lock(true);try{const mime=/\.mp4$/i.test(f.name)?'video/mp4':/\.webm$/i.test(f.name)?'video/webm':'';if(!mime||f.size>128*1024*1024)throw Error('请选择 128 MB 以内的 MP4 或 WebM');const {url}=await(await a.req('/api/media',{method:'POST',headers:{'Content-Type':mime},body:f})).json();await call('receive',{id:job.id,workURL:job.workURL,video:url,filename:f.name});await refresh(true)}catch(err){a.notify(err.message)}finally{lock(false)}};
 list.onclick=async e=>{const b=e.target.closest('button[data-action]');if(!b||running)return;const job=jobs.find(j=>j.id===b.closest('[data-id]').dataset.id);if(!job)return;
 const action=b.dataset.action;lock(true);
 try{if(action==='receive'){pendingFile=job;picker.click();return}if(action==='apply'){const row=item(job);if(!row)return;if(!a.assetUrl(job.video))throw Error('成片文件不可用');if(row.shot.video&&row.shot.video!==job.video&&!window.confirm('替换原分镜当前使用的视频？'))return;row.shot.video=job.video;row.shot.videoName=job.filename||job.title;if(row.shot.capturedTail)delete row.shot.lastFrame;delete row.shot.capturedTail;const actual=b.closest('article').querySelector('video')?.duration;if(Number.isFinite(actual)&&actual>0)row.shot.duration=Math.min(3600,Math.max(.1,Math.round(actual*10)/10));row.p.updatedAt=new Date().toISOString();a.log('将 Seko 成片放回分镜《'+job.title+'》');await a.save();a.openProject(row.p.id,{tab:'shots',episodeId:row.ep.id,shotId:row.shot.id});return}
 if(action==='bind'){const found=await call('inspect',{id:job.id});if(!found.candidateURL)throw Error('请在此镜头的 Seko 窗口打开具体作品，再回来关联。');if(!window.confirm('将这个作品与「'+job.story+'」关联？\n'+found.candidateURL))return;await call('bind',{id:job.id,workURL:found.candidateURL})}else{await call(action,{id:job.id})}await refresh(true)}catch(err){a.notify(err.message)}finally{lock(false)}};
 refresh(true).catch(err=>a.notify(err.message));timer=setInterval(()=>{if(epoch!==visit||!root.contains(host)){close();return}if(!document.hidden&&!running)refresh().catch(()=>{})},4200);
}
window.SekoDesk={open,close};
})();
