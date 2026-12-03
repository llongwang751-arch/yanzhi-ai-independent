(function(){
  'use strict';
  const activeJobs=new Set();
  const key=()=>crypto.randomUUID();
  const jsonCopy=value=>JSON.parse(JSON.stringify(value));
  const read=(a,url)=>a.req(url).then(r=>r.json());
  const post=(a,url,body)=>a.req(url,a.json('POST',body)).then(r=>r.json());
  function toolsOf(a){const t=a.state.settings.tools??={};t.boards??=[];t.books??=[];return t}
  const legacyColor={yellow:'gold',blue:'cyan',purple:'violet',pink:'rose'};
  function toProject(b) {
    return {...b.canvasLayout,id:b.id,name:b.title,createdAt:b.canvasLayout?.createdAt||b.createdAt||'2000-01-01T00:00:00Z',
      updatedAt:b.canvasLayout?.updatedAt||b.updatedAt||'2000-01-01T00:00:00Z',
      nodes:b.cards.map(c=>c.canvasNode?{...c.canvasNode,id:c.id}:{
        id:c.id,type:c.originalAudio?'audio':['video','image','audio','section','infer'].includes(c.kind)?c.kind:'note',
        title:c.title,content:c.body||'',result:c.kind==='infer'?c.output||'':'',mediaUrl:c.output||c.originalAudio||c.media||'',
        jobId:c.job?.id||'',status:c.job&&['RUNNING','PENDING'].includes(c.job.status)?'running':c.media||c.originalAudio||c.output?'done':'idle',
        x:c.x,y:c.y,color:legacyColor[c.color]||'gold',duration:c.duration,ratio:c.ratio
      }),edges:b.edges.map(([from,to],i)=>({...b.canvasEdges?.find(e=>e.from===from&&e.to===to),from,to}))};
  }
  function fromProject(project,prior){
    const {name,nodes,edges,...layout}=jsonCopy(project);
    const old=new Map((prior?.cards||[]).map(c=>[c.id,c]));
    const clamp=v=>Math.min(30000,Math.max(0,Number(v)||0));
    return {...prior,id:project.id,title:name,canvasLayout:layout,updatedAt:layout.updatedAt,
      cards:nodes.map(n=>({...old.get(n.id),id:n.id,kind:['image','video'].includes(n.type)?n.type:'text',
        title:n.title,body:n.content,color:Object.keys(legacyColor).find(c=>legacyColor[c]===n.color)||'yellow',
        x:clamp(n.x),y:clamp(n.y),media:['image','video'].includes(n.type)?n.mediaUrl:'',originalAudio:n.type==='audio'?n.mediaUrl:'',
        output:['image','video'].includes(n.type)&&n.status==='done'?n.mediaUrl:'',canvasNode:n})),
      edges:edges.map(e=>[e.from,e.to]),canvasEdges:edges};
  }
  async function config(a){
    const [image,video,health]=await Promise.all(['/api/ai/config','/api/video/config','/api/health'].map(u=>read(a,u)));
    return {instance:health.instance,image,video};
  }
  function setup(a,info){
    const tools=toolsOf(a),epoch=String(a.state.revision||0),jobs=a.state.settings.canvasJobs??={};
    const prefix='salt-canvas:'+info.instance+':';
    // The local backup is namespaced by library and compared with its on-disk revision.
    const storage={getItem:k=>localStorage.getItem(prefix+k),setItem:(k,v)=>localStorage.setItem(prefix+k,v)};
    const registered=[],timers=new Set();
    let alive=true, runtime, saved='';
    const scopedWindow=new Proxy(window,{get(target,prop){
      if(prop==='localStorage')return storage;
      if(prop==='addEventListener')return (name,fn,opts)=>{registered.push([name,fn,opts]);window.addEventListener(name,fn,opts)};
      if(prop==='navigator')return new Proxy(navigator,{get(n,k){if(k==='sendBeacon')return ()=>false;const value=n[k];return typeof value==='function'?value.bind(n):value}});
      if(prop==='setTimeout')return (fn,ms)=>{if(!alive)return 0;const id=setTimeout(()=>{timers.delete(id);if(alive)fn()},ms);timers.add(id);return id};
      if(prop==='clearTimeout')return id=>{timers.delete(id);clearTimeout(id)};
      const value=target[prop];return typeof value==='function'&&!(prop in {URL:1,Blob:1,File:1,Image:1})?value.bind(target):value;
    }});
    const api={
      async get(path){
        const url=new URL(path,location.href),id=url.searchParams.get('jobId');
        if(url.pathname==='/api/canvas/projects')return {projects:tools.boards.map(toProject),restoreEpoch:epoch};
        if(url.pathname==='/api/canvas/project-stats'){
          const p=runtime?.canvasLibrary.projects.find(b=>b.id===url.searchParams.get('canvasId'));
          const files=[...new Set((p?.nodes||[]).map(n=>a.assetUrl(n.mediaUrl)).filter(Boolean))];
          const sizes=await Promise.all(files.map(u=>a.req(u,{method:'HEAD'}).then(r=>Number(r.headers.get('Content-Length'))||0).catch(()=>0)));
          return {mediaCount:files.length,storageBytes:sizes.reduce((x,y)=>x+y,0)};
        }
        if(url.pathname==='/api/canvas/job'){
          const cached=jobs[id];
          if(cached&&cached.kind!=='video')return cached.status==='running'&&!activeJobs.has(id)?{...cached,status:'error',error:'上次请求在窗口关闭前尚未返回。请先核对调用记录。'}:cached;
          const r=await read(a,'/api/video/jobs/'+encodeURIComponent(id));
          const status=({PENDING:'queued',RUNNING:'running',SUCCEEDED:'done',FAILED:'error',CANCELED:'error',CANCELLED:'error'})[r.status];
          if(!status)throw Error('平台返回了未知视频状态。');
          return {...cached,jobId:id,submitId:id,status,videoPhase:status==='running'?'generating':status==='queued'?'queued':'',mediaUrl:r.url,message:r.message,error:status==='error'?r.message:''};
        }
        throw Error('当前渠道尚未连接，请在设置中配置模型。');
      },
      async post(path,b){
        if(path==='/api/canvas/projects'){
          if(!alive)return {restoreEpoch:epoch};
          await persist(b.projects);return {restoreEpoch:epoch};
        }
        if(path==='/api/canvas/open-folder')return post(a,path,b);
        if(path==='/api/canvas/video/frame'){
          const result=await post(a,'/api/video/frame',{video:b.mediaUrl,edge:b.mode==='time'&&!b.time?'first':'last',...(b.mode==='time'&&b.time?{endSeconds:b.time}:{})});
          return {ok:true,mediaUrl:result.url};
        }
        if(path==='/api/canvas/agent/plan'){
          const prompt='根据用户要求规划画布，返回 JSON 对象 reply 和 actions。每项 type 可以是 add_node（nodeType、ref、title、content）、connect（from、to）、update_node（target、content）、arrange 或 fit_view。';
          const result=await post(a,'/api/ai/chat',{messages:[{role:'system',content:prompt},...(b.history||[]),{role:'user',content:JSON.stringify({instruction:b.instruction,state:b.state})}]});
          const plan=JSON.parse(result.text.trim().replace(/^\u0060{3}(?:json)?\s*/i,'').replace(/\u0060{3}\s*$/,''));
          return {ok:true,plan};
        }
        if(!['/api/canvas/infer','/api/canvas/image','/api/canvas/video'].includes(path))throw Error('当前模型未配置。');
        const kind=path.split('/').pop();
        if(kind==='video'&&b.provider&&b.provider!=='video-api'||kind==='image'&&b.provider&&b.provider!=='api')throw Error('请在节点选择「当前工作台渠道」，并在设置中配置所用服务。');
        if((b.videoUrls||[]).length||(b.audioUrls||[]).length)throw Error('当前生成接口支持图片参考；此节点含有尚未配置的音视频参考。');
        const referenceImages=(b.imageUrls||[]).filter(Boolean);
        if(kind==='video'){
          if(referenceImages.length>2)throw Error('当前视频接口接受首帧和尾帧两张参考。');
          const r=await post(a,'/api/video/jobs',{prompt:b.prompt,ratio:b.ratio,duration:b.duration,referenceImages,firstFrame:referenceImages[0]||'',lastFrame:referenceImages[1]||''});
          jobs[r.id]={kind,canvasId:b.canvasId,nodeId:b.nodeId};await a.save();return {jobId:r.id};
        }
        const id=key(),job=jobs[id]={kind,canvasId:b.canvasId,nodeId:b.nodeId,status:'running'};
        if(kind==='infer'&&referenceImages.length>8)throw Error('一条推理消息最多可含八张参考图。');

        activeJobs.add(id);
        const operation=kind==='image'?post(a,'/api/ai/image',{prompt:b.prompt,ratio:b.ratio,referenceImages}):post(a,'/api/ai/chat',{messages:[{role:'user',content:b.prompt,referenceImages}]});
        operation.then(r=>Object.assign(job,{status:'done',progress:100,mediaUrl:r.url||'',result:r.text||''}),error=>Object.assign(job,{status:'error',error:error.message})).then(()=>a.save()).catch(e=>a.notify(e.message)).finally(()=>activeJobs.delete(id));
        return {jobId:id};
      },
      async upload(path,file,options){
        const r=await a.req('/api/media',{method:'POST',headers:{'Content-Type':options?.contentType||file.type},body:file});
        return {mediaUrl:(await r.json()).url};
      }
    };
    function persist(projects){
      const signature=JSON.stringify(projects);
      if(saved===signature)return Promise.resolve();
      const prior=new Map(tools.boards.map(b=>[b.id,b]));
      tools.boards=projects.map(p=>fromProject(p,prior.get(p.id)));
      saved=signature;
      return a.save().catch(error=>{saved='';throw error});
    }
    const label='当前工作台渠道',im=info.image,vi=info.video;
    const model=im.imageEffectiveModel||im.imageModel||'';
    const channel={id:'default',name:label,model,baseUrl:im.imageEffectiveBaseURL||im.baseURL||'',enabled:true};
    const conf={image:{provider:'api',model,baseUrl:channel.baseUrl,activeChannelId:'default',channels:[channel]},
      video:{provider:'video-api',model:vi.model,baseUrl:vi.baseURL||'',duration:5},builtinImageModels:[]};
    runtime=CreativeRuntime.createCanvasRuntime({api,vue:Vue,globals:{window:scopedWindow,document},config:conf,
      options:{imageModelOptions:model?[{label:model,value:model}]:[],videoProviderOptions:[{label,value:'video-api'}]},
      message:{error:a.notify,warning:a.notify,success:a.notify,info:a.notify}});
    const ready=Vue.nextTick().then(()=>{if(!saved)saved=JSON.stringify(runtime.canvasLibrary.projects)});
    async function close(){
      if(!alive)return;
      await ready;
      const projects=runtime.canvasLibrary.projects, signature=JSON.stringify(projects);
      const pending=saved!==signature?persist(projects):null;
      alive=false;
      registered.forEach(args=>window.removeEventListener(...args));timers.forEach(clearTimeout);timers.clear();
      if(pending)await pending;
    }
    return {...runtime,pluginEngineValue:CreativeRuntime.pluginEngineValue,pluginChannelId:CreativeRuntime.pluginChannelId,imagePluginChannels:[],videoPluginChannels:[],
      canvasImageChannelOptions:[{label,value:'api:default'}],canvasVideoProviderOptions:[{label,value:'video-api'}],
      __start:()=>ready,__close:close};
  }
  window.CanvasBridge={setup,config};
})();