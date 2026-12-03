(function FrameSeries(){
'use strict';
let running=null,currentView=null;
function open(root,a,rows){
 const panel=document.createElement('details');panel.className='panel section-gap';panel.open=Boolean(a.activeId?.range);panel.innerHTML='<summary>一键首尾帧 · 连续生成分镜</summary><div class="formgrid section-gap"><p class="muted">沿用已有镜头的视频。从第二镜起，将上一镜末帧传给下一镜作为开场参考。</p><div class="actions"><label>起始镜号 <input type="number" value="1" min="1" data-from style="width:5em"></label><label>结束镜号 <input type="number" min="1" data-to style="width:5em"></label><button type="button" class="btn primary" data-run>生成此范围</button><button type="button" class="btn" data-pause>暂停</button></div><p role="status" data-status></p></div>';
 root.append(panel);const select=root.querySelector('#v-shot'),q=x=>panel.querySelector(x),sel=()=>rows[+select.value],runs=a.state.settings.frameSeries??={};
 function episodeChanged(){const item=sel();q('[data-to]').value=item?.ep.shots.length||1;q('[data-from]').value=1;show()}
 function show(){if(!panel.isConnected)return;const item=sel(),stored=item&&runs[item.p.id+'/'+item.ep.id],busy=!!running;const status=stored?`第 ${stored.from}–${stored.to} 镜 · ${stored.items.filter(x=>x.done).length}/${stored.items.length} 已就绪。${stored.message||''}`:'选择目标剧集和镜号范围后开始。';q('[data-status]').textContent=status;q('[data-run]').disabled=busy||!item;q('[data-pause]').disabled=!busy;q('[data-run]').textContent=stored?.items.some(x=>!x.done)?'继续此范围':'生成此范围'}
 currentView=show;select.addEventListener('change',episodeChanged);episodeChanged();
 q('[data-pause]').onclick=()=>{if(running){running.pause=true;q('[data-status]').textContent='正在暂停，已提交的平台任务会保留。'}};
 async function begin(){if(running)return;const row=sel();if(!row)return;const from=Number(q('[data-from]').value),to=Number(q('[data-to]').value),shots=row.ep.shots;if(!Number.isInteger(from)||!Number.isInteger(to)||from<1||to<from||to>shots.length)throw Error('镜号范围应在 1 到 '+shots.length+' 之间。');
 return generate(a,row,shots.slice(from-1,to).map(x=>x.id),true,true);
 }
 q('[data-run]').onclick=()=>begin().catch(e=>a.notify(e.message))
}
async function generate(a,row,ids,sequential,confirmAll){
 if(running)throw Error('已有镜头正在生成，请稍后继续。');
 const shots=row.ep.shots,runs=a.state.settings.frameSeries??={};
 const from=shots.findIndex(x=>x.id===ids[0])+1,to=shots.findIndex(x=>x.id===ids.at(-1))+1;
 if(!from||!to||!ids.length)throw Error('当前范围已发生变化。');
 const seriesKey=row.p.id+'/'+row.ep.id;let plan=runs[seriesKey];
 const same=plan&&(plan.sequential??true)===sequential&&plan.from===from&&plan.to===to&&JSON.stringify(plan.items.map(x=>x.id))===JSON.stringify(ids);
 if(!same&&plan?.items.some(x=>x.task&&!x.done))throw Error('已有未回填的平台任务，请先继续原范围。');
 if(!same)plan={from,to,sequential,items:ids.map(id=>({id})),message:''};
 const fresh=plan.items.filter(it=>!it.done&&!it.task&&!shots.find(s=>s.id===it.id)?.video).length;
 if(confirmAll&&!window.confirm(`处理第 ${from} 至 ${to} 镜。最多将新提交 ${fresh} 个视频任务，费用按当前视频服务计算。已有视频将直接沿用。`))return;
 runs[seriesKey]=plan;const session={pause:false};running=session;currentView?.();
 async function status(v){plan.message=v;await a.save();currentView?.()}
 try{
  for(const [i,it] of plan.items.entries()){
   if(session.pause)break;
   const shot=row.ep.shots.find(x=>x.id===it.id);if(!shot)throw Error('分镜已移除，请重新检查范围。');
   if(shot.video){it.done=true;continue}
   if(shot.locked){it.done=true;continue}
   const jobs=a.state.settings.videoJobs??=[];
   const tracked=jobs.find(j=>j.projectId===row.p.id&&j.episodeId===row.ep.id&&j.shotId===shot.id&&!['FAILED','CANCELED'].includes(j.status));
   if(!it.task&&tracked){it.task=tracked.id;it.result=tracked.url||''}

   if(it.done)it.done=false;
   if(it.sending&&!it.task)throw Error('上次提交结果未知，请先在供应商或平台客户端查询该镜，将结果导回后继续。');
   const index=row.ep.shots.indexOf(shot);
   if(!it.task){
    const previous=row.ep.shots[index-1];let first=shot.firstFrame||shot.image||'';
    if(sequential&&previous?.video){await status('正在提取前一镜的尾帧…');const frame=await(await a.req('/api/video/frame',a.json('POST',{video:previous.video,edge:'last'}))).json();first=frame.url}
    if(session.pause)break;
    const prompt=[shot.videoHeaderPrefix,shot.description||shot.title].filter(Boolean).join('\n').trim();if(!prompt)throw Error('第 '+(index+1)+' 镜缺少画面描述。');
    it.sending=true;it.firstFrame=first;await status('正在提交第 '+(index+1)+' 镜…');
    try{const job=await(await a.req('/api/video/jobs',a.json('POST',{...(shot.videoSettings?.provider?{provider:shot.videoSettings.provider,model:shot.videoSettings.model,channelId:shot.videoSettings.channel}:{}),prompt,ratio:row.p.ratio||'16:9',duration:Math.max(2,Math.min(15,Math.round(+shot.duration||5))),...(first?{firstFrame:first}:{}),...(shot.lastFrame?{lastFrame:shot.lastFrame}:{})}))).json();it.task=job.id;it.result=job.url||'';if(job.id)jobs.unshift({...job,projectId:row.p.id,episodeId:row.ep.id,shotId:shot.id,title:shot.title||'动态镜头',duration:+shot.duration||5});if(!it.task)throw Error('平台未提供任务编号。');it.sending=false}
    catch(err){if(err.status===400||err.status===422||err.message.includes('没有提交'))it.sending=false;throw err}
    await status('第 '+(index+1)+' 镜已提交。')
   }
   let result=it.result;
   while(!result&&!session.pause){const job=await(await a.req('/api/video/jobs/'+encodeURIComponent(it.task))).json();const tracked=jobs.find(j=>j.id===it.task);if(tracked)Object.assign(tracked,job);if(job.status==='SUCCEEDED'&&job.url){result=job.url;break}if(['FAILED','CANCELED'].includes(job.status)){it.sending=false;delete it.task;throw Error(job.message||'平台报告本镜生成失败，请核对后重试。')}if(job.status==='UNKNOWN')throw Error('平台暂未确认结果，任务号已保留。');await new Promise(ok=>setTimeout(ok,1300))}
   if(result){const tracked=jobs.find(j=>j.id===it.task);if(tracked)Object.assign(tracked,{url:result,status:'SUCCEEDED'});if(!shot.video){shot.video=result;shot.videoName='连续生成 · '+(shot.title||'镜头');if(it.firstFrame)shot.firstFrame=it.firstFrame}it.done=true;it.result=result;row.p.updatedAt=new Date().toISOString();await status('第 '+(index+1)+' 镜已完成。')}
  }
  await status(session.pause?'已暂停，可继续此范围。':'所选分镜已就绪。')
 }catch(err){await status(err.message);a.notify(err.message)}finally{running=null;currentView?.()}
 }
window.FrameSeries={open,generate,running:()=>!!running,close(){currentView=null}};
})();
