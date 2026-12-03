// Use the same card template for active and inactive shots. Every action captures its owner.
window.createShotVideoPanel = function(s, ep, item, no, shared, ops) {
  const {reactive,computed,ref}=Vue,opts=ShotVideoOptions;
  const cfg=reactive({...item.videoSettings}), busy=ref(false),version=ref(0);
  const providers=[...opts.videoProviderOptions,{value:'video-plugin',label:'视频插件'}];
  const defaults=()=>ep.videoSettings||{}, provider=()=>cfg.provider||defaults().provider||'dreamina-cli';
  const label=id=>providers.find(x=>x.value===id)?.label||id;
  const channels=()=>shared.channels.filter(x=>x.kind==='video');
  const modelList=()=>{
    const lists={'dreamina-cli':opts.dreaminaModelOptions,'dreamina-canvas':opts.dreaminaModelOptions,xiaoyunque:opts.xiaoyunqueModelOptions,'libtv-cli':opts.libtvModelOptions,updream:opts.updreamModelOptions,neowow:opts.neowowModelOptions,runninghub:opts.runningHubModelOptions,'video-api':opts.videoApiModelOptions,comfyui:[{label:'MiniMax H3',value:'MiniMax-H3'}]};
    if(provider()==='video-plugin')return channels().filter(x=>x.id===cfg.channel).map(x=>({value:x.model,label:x.model}));
    if(provider()==='video-api'&&shared.videoApi?.hasKey)return [...new Set([shared.videoApi.model,shared.videoApi.i2vModel,shared.videoApi.keyframeModel].filter(Boolean))].map(x=>({value:x,label:x}));
    return (lists[provider()]||[]).filter(x=>x.value);
  };
  const defaultModel=()=>defaults().model||({'dreamina-cli':'CLI 默认',xiaoyunque:'Seedance 2.0 Mini Lite（普通）'})[provider()]||'默认模型';
  const summary=()=>[cfg.provider||cfg.model?'':'本集默认',label(provider()),modelList().find(x=>x.value===cfg.model)?.label||cfg.model||defaultModel()].filter(Boolean).join(' · ');
  function persist(){item.videoSettings={...cfg};return ops.save()}
  function reset(){for(const k of Object.keys(cfg))delete cfg[k];persist()}
  function select(shot,value){for(const k of Object.keys(cfg))delete cfg[k];if(value){cfg.provider=value;if(value==='video-plugin')cfg.channel=channels()[0]?.id||'';}persist()}
  const jobs=s.api.state.settings.videoJobs??=[];
  const job=()=>{void version.value;return jobs.find(j=>j.projectId===s.project.id&&j.episodeId===ep.id&&j.shotId===item.id)};
  const status=()=>busy.value?'generating':({PENDING:'queued',RUNNING:'generating',FAILED:'failed',CANCELED:'failed',UNKNOWN:'failed'})[job()?.status]||'none';
  const notify=e=>s.api.notify(e.message||String(e));
  async function generate(){
    if(busy.value||item.locked)return;
    if(!await ops.confirm('生成视频','将按「'+summary()+'」提交本镜，是否继续？'))return;
    if(provider()==='seko'){await ops.seko(item);return}
    busy.value=true;
    try{
      const duration=Math.max(2,Math.min(15,Number(item.duration)||5));
      const body={provider:provider(),model:cfg.model||defaults().model,channelId:cfg.channel,prompt:[item.videoHeaderPrefix,item.description||item.title].filter(Boolean).join('\n'),duration,ratio:s.project.ratio||'16:9',firstFrame:item.firstFrame||item.image||'',lastFrame:item.lastFrame||''};
      if(!body.prompt)throw Error('请先填写本镜分镜正文');
      const result=await(await s.api.req('/api/video/jobs',s.api.json('POST',body))).json();
      jobs.unshift({...result,projectId:s.project.id,episodeId:ep.id,shotId:item.id,title:item.title,duration});
      if(result.url)await ops.apply(item,result.url,item.title);else await ops.save();
      version.value++;
    }catch(e){notify(e)}finally{busy.value=false}
  }
  async function refresh(){const j=job();if(!j)return;try{const r=await(await s.api.req('/api/video/jobs/'+encodeURIComponent(j.id))).json();Object.assign(j,r);if(j.url)await ops.apply(item,j.url,item.title);else await ops.save();version.value++}catch(e){notify(e)}}
  let polling=false;
  const timer=setInterval(async()=>{if(polling||document.hidden||!['queued','generating'].includes(status())||!job()?.id)return;polling=true;try{await refresh()}finally{polling=false}},15000);
  Vue.onUnmounted(()=>clearInterval(timer));
  async function cancel(){const j=job();if(!j||!await ops.confirm('强制移除','移除本地追踪？平台已接收的生成可能继续。'))return;jobs.splice(jobs.indexOf(j),1);version.value++;await ops.save()}
  const shot={...item,no}, localUrl=()=>s.api.assetUrl(item.video);
  function videoClass(c){const canvas=s.root.querySelector('[data-shot-id="'+CSS.escape(item.id)+'"] .video-canvas');if(canvas){canvas.classList.remove('is-video-ready','is-video-error');canvas.classList.add(c)}}
  const accounts=()=>shared.clients.find(c=>c.id==='neowow')?.accounts||[];
  return {shot,shotTimeline:{busy:false},videoBar:{apiModel:''},pluginVideoProviderOptions:providers,currentVideoProviderLabel:label(defaults().provider||'dreamina-cli'),
    effectiveShotVideoProvider:()=>provider()==='video-plugin'?'video-api':provider(),shotVideoEngineValue:()=>cfg.provider,selectShotVideoEngine:select,
    shotPluginModel:()=>cfg.channel||'',pluginChannelId:v=>v||'',videoPluginChannels:computed(()=>channels().map(c=>({value:c.id,label:c.name}))),
    selectShotPluginChannel:(_,v)=>{cfg.channel=v;delete cfg.model;persist()},scopedPluginModelOptions:rows=>rows,
    cfg:computed(()=>({video:{dreaminaAgentAccounts:[],neowowAccounts:accounts()}})),neowowEpisodeAccountLabel:()=>accounts().length?'自动分配':'自动分配（暂无可用账号）',neowowAccountOptionLabel:a=>a.name||a.id,
    shotVideoAccountId:()=>cfg.accountId||'',setShotVideoAccountId:(_,v)=>{cfg.accountId=v;persist()},
    shotVideoModel:()=>cfg.model,shotVideoDefaultModelLabel:()=>'跟随默认（'+defaultModel()+'）',shotVideoModelOptions:modelList,shotVideoAllowCreateModel:()=>provider()==='video-api',
    setShotVideoModel:(_,v)=>{if(v){cfg.model=v;cfg.provider=provider()}else delete cfg.model;persist()},hasShotVideoSettings:()=>Object.keys(cfg).length>0,resetShotVideoSettings:reset,
    shotVideoSettingsSummary:summary,shotVideoUrl:localUrl,shotTimelineElementPreview:()=>[],shotVideoStatus:status,shotVideoFailureReason:()=>job()?.message||'请检查视频渠道',
    shotVideoPointsText:()=>'',shotVideoProgress:()=>Number(job()?.progress)||0,shotVideoProgressText:()=>job()?.message||'等待平台返回结果',shotVideoPendingLabel:()=>'排队中',
    shotVideoNeedsReconciliation:()=>false,shotCanvasDraftQuote:()=>false,shotVideoRetrievalPending:()=>false,sequentialRunning:FrameSeries.running(),
    isShotAttentionMarked:()=>item.attention,toggleShotAttention:()=>{item.attention=!item.attention;ops.save();ops.redraw()},
    onPickShotVideo:async(e)=>{const f=e.target.files[0];if(!f)return;try{const clip=await ShotVideo.importFile(f);await ops.apply(item,clip.url,f.name,clip.duration,f.size)}catch(err){notify(err)}},
    clearShotVideo:async()=>{if(await ops.confirm('清除视频','清除本镜当前预览？'))await ops.apply(item,'','')},
    markShotVideoLoaded:()=>videoClass('is-video-ready'),markShotVideoLoadFailed:()=>videoClass('is-video-error'),
    startShotVideoDrag:e=>{e.dataTransfer.setData('text/uri-list',new URL(localUrl(),location.href).href)},
    openTailFramePickerFromShot:()=>ops.frames(item),openVideoHistory:()=>ops.history(item),project:s.project,sbEpisodeId:ep.id,
    refetchShotVideo:refresh,cancelShotQueue:cancel,generateShotVideo:generate,openRangeSequentialDialog:()=>s.openVideoRange('sequence-range',no)};
};

// Dialogs share one owner per episode so saving another shot never targets the selected card by mistake.
window.createShotMediaDialogs=function(s,ep,number,ops){
  const {reactive,ref,computed}=Vue,video=ref(null);
  const picker=reactive({visible:false,frames:[],openerIndex:0,saving:false,capturing:false});
  const hist=reactive({visible:false,versions:[],stats:null,loading:false,restoring:false,shotTitle:''});
  const targets=()=>ep.shots.map((x,i)=>({value:number(x,i),label:'镜头 '+number(x,i)+' · '+(x.title||'')}));
  const target=()=>ep.shots.find((x,i)=>number(x,i)===picker.targetShotNo);
  let owner=null;
  ops.frames=item=>{
    const i=ep.shots.indexOf(item),next=ep.shots[i+1];
    Object.assign(picker,{visible:true,fromShotNo:number(item,i),targetShotNo:next?number(next,i+1):null,saveMode:'replace',videoUrl:s.api.assetUrl(item.video),frames:[],currentTime:0,duration:0,openerIndex:0,frameName:'开场参考图'});
  };
  const stamp=t=>Math.floor(t/60)+':'+(t%60).toFixed(2).padStart(5,'0');
  function shotFrame(){
    const v=video.value;if(!v||v.readyState<2||!v.videoWidth)throw Error('请等待视频加载完成');
    const canvas=document.createElement('canvas');canvas.width=v.videoWidth;canvas.height=v.videoHeight;
    canvas.getContext('2d').drawImage(v,0,0);picker.frames.push({imageDataUrl:canvas.toDataURL('image/png'),time:v.currentTime,name:picker.frameName.trim()||'开场参考图'});v.pause();
  }
  async function saveFrames(){
    const dst=target();if(!dst||dst.locked)return s.api.notify('请选择未锁定的目标分镜');
    if(picker.saving)return;picker.saving=true;
    try{
      if(!picker.frames.length)shotFrame();
      const stored=[];
      for(const frame of picker.frames){
        const blob=await new Promise((resolve,reject)=>{const img=new Image();img.onerror=reject;img.onload=()=>{const c=document.createElement('canvas');c.width=img.width;c.height=img.height;c.getContext('2d').drawImage(img,0,0);c.toBlob(resolve,'image/png')};img.src=frame.imageDataUrl});
        const r=await(await s.api.req('/api/media',{method:'POST',headers:{'Content-Type':'image/png'},body:blob})).json();
        stored.push({url:r.url,name:frame.name,fromShotNo:picker.fromShotNo,time:frame.time});
      }
      if(!ep.shots.includes(dst)||dst.locked)throw Error('目标分镜已变更');
      const existing=picker.saveMode==='append'?[...(dst.referenceFrames||[])]:[];
      if(picker.saveMode==='append'&&dst.firstFrame&&!existing.some(f=>f.url===dst.firstFrame))existing.unshift({url:dst.firstFrame,name:'原开场帧'});
      dst.referenceFrames=[...existing,...stored];dst.firstFrame=stored[picker.openerIndex]?.url||stored[0].url;
      await ops.save();picker.visible=false;s.api.notify('已保存 '+stored.length+' 张到镜头 '+picker.targetShotNo);
    }catch(e){s.api.notify(e.message||'保存失败')}finally{picker.saving=false}
  }
  function loadHistory(){
    hist.versions=(owner.videoHistory||[]).filter(x=>s.api.assetUrl(x.url)).map(x=>({...x,timestamp:x.url,sizeFormatted:x.bytes?Math.ceil(x.bytes/1024)+' KB':''}));
    const bytes=hist.versions.reduce((sum,x)=>sum+(x.bytes||0),0);
    hist.stats={count:hist.versions.length,maxCount:5,totalSizeFormatted:bytes?Math.ceil(bytes/1024)+' KB':'大小未知'};
  }
  ops.history=item=>{owner=item;hist.shotTitle='镜头 '+number(item,ep.shots.indexOf(item))+(item.title?'：'+item.title:'');loadHistory();hist.visible=true};
  async function remove(ver){
    if(!await ops.confirm(ver?'删除历史版本':'清空全部历史版本','确定删除所选历史视频记录？'))return;
    owner.videoHistory=ver?owner.videoHistory.filter(x=>x.url!==ver.url):[];await ops.save();loadHistory()
  }
  function preview(url){
    const d=document.createElement('dialog'),im=new Image();im.src=url;im.style='max-width:88vw;max-height:80vh';
    d.append(im);d.onclick=()=>d.close();d.onclose=()=>d.remove();document.body.append(d);d.showModal()
  }
  return {tailFramePicker:picker,tailFramePickerVideo:video,tailFrameTargetOptions:targets,changeTailFrameTarget(){},
    onTailFramePickerLoaded(){const v=video.value;if(v)picker.duration=v.duration},onTailFramePickerTimeUpdate(){if(video.value)picker.currentTime=video.value.currentTime},
    seekTailFramePicker:t=>{if(video.value)video.value.currentTime=t},formatTailFrameTime:stamp,captureTailFramePicker(){try{shotFrame()}catch(e){s.api.notify(e.message)}},
    removeTailFramePicker:i=>{picker.frames.splice(i,1);picker.openerIndex=Math.max(0,Math.min(picker.frames.length-1,picker.openerIndex-(i<picker.openerIndex?1:0)))},
    lightboxSrc:computed({get:()=>'',set:preview}),saveTailFramePicker:saveFrames,historyDialog:hist,historyVideoUrl:v=>s.api.assetUrl(v.url),
    formatDateTime:t=>t?new Date(t).toLocaleString():'',prepareHistoryPreview(){},startHistoryVideoDrag:(e,v)=>e.dataTransfer?.setData('text/uri-list',new URL(v.url,location.href).href),
    async restoreHistoryVersion(ver){if(!await ops.confirm('恢复视频历史版本','将本镜视频切换到此版本？'))return;await ops.apply(owner,ver.url,ver.name,ver.duration,ver.bytes)},
    deleteHistoryVersion:remove,clearAllHistory:()=>remove(null),closeVideoHistory:()=>hist.visible=false};
};