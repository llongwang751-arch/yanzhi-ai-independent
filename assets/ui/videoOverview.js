import {dialogRender, cardRender} from './videoOverviewRender.js';
import {createElementCardWindow} from './elementCardWindow.js';
import {createProgressiveRenderDirective,createViewportRenderDirective} from './progressiveRenderDirective.js';

export function sourceNumber(item,fallback){
  const value=String(item?.sourceNumber ?? '').trim();
  return /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value)>0 ? Number(value) : fallback;
}

export function createOverviewVideoJobs(s, ep, options) {
  const {ref,computed} = Vue;
  const jobs = s.api.state.settings.videoJobs ||= [];
  const tick = ref(0);
  const busy = ref(false);
  const rows = computed(() => {
    void tick.value;
    const byShot = new Map();
    for (const job of jobs) {
      if (job.projectId === s.project.id && job.episodeId === ep.id && !byShot.has(job.shotId)) byShot.set(job.shotId,job);
    }
    return ep.shots.map((item,i) => {
      const job = byShot.get(item.id);
      const src = options.url(item.video || job?.url);
      const status = ({PENDING:'queued',RUNNING:'generating',FAILED:'failed',CANCELLED:'failed',CANCELED:'failed',UNKNOWN:'failed'})[job?.status] || (src ? 'done' : 'idle');
      const pending = status === 'queued' || status === 'generating';
      return {item,i,no:sourceNumber(item,i+1),title:item.title,src,job,status,pending,missing:!src && !pending};
    });
  });
  function recentIds() {
    const latest = jobs.find(j => j.projectId === s.project.id && j.episodeId === ep.id && j.url);
    if (!latest) return new Set();
    return new Set(latest.batchId ? jobs.filter(j => j.batchId === latest.batchId && j.url).map(j => j.shotId) : [latest.shotId]);
  }
  let disposed = false, polling = false;
  const submitted = new Set();
  async function submit(chosen) {
    if (busy.value || !chosen.length) return;
    busy.value = true;
    const batchId = crypto.randomUUID();
    try {
      for (const row of chosen) {
        if (disposed || row.pending || submitted.has(row.item.id)) continue;
        const sh = row.item, prompt = String(sh.description || sh.title || '').trim();
        if (!prompt) throw Error('镜头 '+row.no+' 缺少画面描述。');
        const firstFrame = sh.firstFrame || sh.image || '', lastFrame = firstFrame ? sh.lastFrame || '' : '';
        const duration = Math.max(2,Math.min(15,Math.round(options.duration(sh))));
        const ratio = s.project.ratio || '16:9';
        const result = await (await s.api.req('/api/video/jobs',s.api.json('POST',{prompt,duration,ratio,firstFrame,lastFrame,referenceImages:[firstFrame,lastFrame].filter(Boolean)}))).json();
        if (!result.id) throw Error('视频服务未返回任务编号。');
        const job = {...result,batchId,projectId:s.project.id,episodeId:ep.id,shotId:sh.id,title:sh.title,duration,ratio,firstFrame,lastFrame,previousVideo:sh.video || ''};
        jobs.unshift(job);
        submitted.add(sh.id);
        if (result.url) {sh.video=result.url;sh.videoName=sh.title;}
        tick.value++;
        await s.api.save();
      }
    } catch (err) {s.api.notify(err.message || String(err));}
    finally {submitted.clear();busy.value=false;}
  }
  async function poll() {
    if (disposed || polling || document.hidden) return;
    polling = true;
    try {
      for (const row of rows.value.filter(r => r.pending)) {
        if (disposed) break;
        const result = await (await s.api.req('/api/video/jobs/'+encodeURIComponent(row.job.id))).json();
        if (result.status === row.job.status && result.url === row.job.url) continue;
        Object.assign(row.job,result);
        if (result.url && (row.item.video || '') === (row.job.previousVideo || '')) {row.item.video=result.url;row.item.videoName=row.title;}
        tick.value++;
        await s.api.save();
      }
    } catch (err) {if (!disposed) s.api.notify(err.message || String(err));}
    finally {polling=false;}
  }
  const timer=setInterval(poll,15000);
  return {rows,tick,busy,recentIds,submit,stop(){disposed=true;clearInterval(timer);}};
}

export function openVideoOverview(s, ep, options) {
  if (!ep.shots.length) return s.api.notify('本集还没有可查看的分镜');
  const {ref,computed,reactive,nextTick}=Vue;
  const {rows,tick,busy,recentIds,submit,stop}=createOverviewVideoJobs(s,ep,options);
  const limit=ref(24), anchor=ep.shots.findIndex(x=>x.id===s.shotId);
  const dialog=reactive({visible:true,filter:'all',anchorShotNo:anchor<0?'':rows.value[anchor].no});
  const predicates = {all:() => true,done:r => !!r.src,pending:r => r.pending,missing:r => r.missing,
    attention:r => !!r.item.attention,recent:r => recentIds().has(r.item.id)};
  const filtered = computed(() => rows.value.filter(predicates[dialog.filter]));
  const count = key => computed(() => rows.value.filter(predicates[key]).length);
  const statusLabel = row => row.status === 'queued' ? '已提交' : row.status === 'generating' ? '生成中' : row.src ? '已出片' : row.status === 'failed' ? '失败' : '未生成';
  let focusId=null,disposed=false;
  const mount = document.createElement('div');
  s.root.append(mount);
  function dispose() {
    if (disposed) return;
    disposed=true;
    stop();
    s.events.signal.removeEventListener('abort',dispose);
    app.unmount();
    mount.remove();
    if (focusId && !s.events.signal.aborted) options.focus(focusId);
  }
  const more = () => {
    if (limit.value >= filtered.value.length) return false;
    limit.value=Math.min(filtered.value.length,limit.value+24);
    return true;
  };
  function locate() {
    if (anchor < 0) return;
    limit.value=Math.max(limit.value,anchor+1);
    nextTick(() => document.querySelector('.storyboard-video-overview-dialog [data-video-overview-shot-no="'+dialog.anchorShotNo+'"]')?.scrollIntoView({block:'nearest'}));
  }
  function drag(event, row) {
    if (!event.dataTransfer || !row.src) return;
    const name=(row.title || '镜头'+row.no).replace(/[<>:"/\\|?*]/g,'_')+'.mp4';
    event.dataTransfer.setData('DownloadURL','video/mp4:'+name+':'+row.src);
    event.dataTransfer.setData('text/uri-list',row.src);
  }
  const windowed=createElementCardWindow({reactive});
  const card = {
    videoOverviewDialog:dialog, shotTimeline:{busy:false},
    videoOverviewCardWindow:{...windowed,binding:(row,index)=>windowed.binding(row,index,row.no===dialog.anchorShotNo)},
    shotVideoUrl:no=>rows.value.find(r=>r.no===no)?.src,shotVideoStatus:no=>rows.value.find(r=>r.no===no)?.status,
    videoOverviewStatusLabel:statusLabel,shotTimelineDuration:row=>options.duration(row.item),
    videoOverviewActionLabel:row=>row.pending ? (row.status==='queued'?'等待出片':'生成中') : row.src || row.status==='failed' ? '重新生成视频':'生成视频',
    isShotAttentionMarked:row=>{void tick.value;return !!row.item.attention;},
    async toggleShotAttention(row) {
      row.item.attention=!row.item.attention; tick.value++;
      try {await s.api.save();} catch(err) {s.api.notify(err.message);}
    },
    focusShotFromVideoOverview:row=>{focusId=row.item.id;dialog.visible=false;},
    generateShotVideo:row=>submit([row]),startShotVideoDrag:drag
  };
  const app = Vue.createApp({
    setup() {
      Vue.watch(()=>dialog.filter,()=>{limit.value=24;windowed.reset();});
      return {...card, sbEpisodeId:sourceNumber(ep,s.project.episodes.indexOf(ep)+1), currentShots:rows, videoOverviewShots:filtered,
        videoOverviewDoneCount:count('done'),videoOverviewPendingCount:count('pending'),videoOverviewMissingCount:count('missing'),
        videoOverviewRecentCount:count('recent'),videoOverviewAttentionCount:count('attention'),batchVideoRunning:busy,
        videoOverviewRenderedShots:computed(()=>filtered.value.slice(0,limit.value)),videoOverviewHasMore:computed(()=>limit.value<filtered.value.length),
        loadMoreVideoOverviewShots:more, scrollVideoOverviewToAnchor:locate,closeVideoOverview:()=>{dialog.visible=false;},finished:dispose,
        openMaterialScreenshots:()=>options.materials(rows.value.filter(r=>r.src)),
        generateAllShotVideos:()=>submit(rows.value.filter(r=>r.missing))};
    },render:dialogRender
  });
  app.component('video-overview-card',{props:['shot','position'],setup:()=>card,render:cardRender});
  app.directive('viewport-render',createViewportRenderDirective());
  app.directive('progressive-render',createProgressiveRenderDirective());
  app.use(ElementPlus);
  for(const [key,value] of Object.entries(ElementPlusIconsVue)) app.component(key,value);
  app.mount(mount);
  s.events.signal.addEventListener('abort',dispose,{once:true});
}
