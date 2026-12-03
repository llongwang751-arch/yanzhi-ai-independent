// Render the authorized storyboard panels against the current local episode.
window.ShotPanels = function mountShotPanels(s, ep, {videoOps, save, redraw, number, focus, binding, tags, ai}) {
  const {reactive,computed,ref,watch,createApp}=Vue;
  const apps=[];
  function mount(key, setup, el=s.root.querySelector('[data-shot-panel="'+key+'"]')){
    if(!el)return;
    const app=createApp({setup,render:ShotPanelRender[key]});
    app.use(ElementPlus);
    for(const [name,icon] of Object.entries(ElementPlusIconsVue))app.component(name,icon);
    app.mount(el);apps.push(app);
  }
  mount('materials',()=>createShotMaterials(s,ep,number));
  mount('mediaDialogs',()=>createShotMediaDialogs(s,ep,number,videoOps));
  if(!s.shotChannelInfo){
    const shared=s.shotChannelInfo=reactive({channels:[],clients:[]});
    s.api.req('/api/extensions/plugins').then(r=>r.json()).then(v=>shared.channels=v.channels||[]).catch(()=>{});
    s.api.req('/api/cli/config').then(r=>r.json()).then(v=>shared.clients=v.providers||[]).catch(()=>{});
    s.api.req('/api/video/config').then(r=>r.json()).then(v=>shared.videoApi=v).catch(()=>{});
  }
  const nodes=[...s.root.querySelectorAll('[data-shot-panel="video"]')];
  const records=new Map(ep.shots.map((item,i)=>[item.id,{item,no:number(item,i)}]));
  function attach(el){const {item,no}=records.get(el.dataset.owner);mount('video',()=>createShotVideoPanel(s,ep,item,no,s.shotChannelInfo,videoOps),el)}
  const observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){observer.unobserve(entry.target);attach(entry.target)}},{rootMargin:'500px'});
  nodes.forEach((el,i)=>i<2?attach(el):observer.observe(el));
  mount('settings',()=>{
    const project=s.project, prefix=ref(project.shotHeaderPrefix??'无字幕无BGM');
    const applied=ref(ep.appliedHeaderPrefix||'');
    const settings=reactive({useQVersion:project.useQVersion!==false,hideStoryboardPrompts:!!project.hideStoryboardPrompts});
    function persist(){Object.assign(project,settings);project.shotHeaderPrefix=prefix.value;save();}
    function apply(mode){
      const next=mode==='clear'?'':prefix.value.trim();
      if(mode==='add'&&applied.value){s.api.notify('本集已有前缀，请使用替换全部');return;}
      ep.shots.forEach(shot=>{shot.videoHeaderPrefix=next});
      ep.appliedHeaderPrefix=applied.value=next;persist();redraw();
    }
    return {scriptUI:{sbPanel:'brief'},scriptState:{settings},isCustomScriptPromptMode:!!project.scriptPrompt,isCustomStoryboardPromptMode:!!project.storyboardPrompt,
      scriptPromptStatusText:project.scriptPrompt?'自定义':'内置',storyboardPromptStatusText:project.storyboardPrompt?'自定义':'内置',
      storyboardPromptTemplateId:computed({get:()=>project.storyboardTemplateId||'p',set:id=>{const row=(s.api.state.settings.settingsPrompts||[]).find(x=>x.id===id&&x.kind==='storyboard');project.storyboardTemplateId=id;project.storyboardPrompt=row?.content||'';persist();redraw()}}),
      storyboardPromptTemplates:[{id:'p',name:'金牌分镜导演'},...(s.api.state.settings.settingsPrompts||[]).filter(x=>x.kind==='storyboard').map(x=>({id:x.id,name:x.name||x.title}))],shotHeaderPrefix:prefix,appliedShotHeaderPrefix:applied,
      saveSettingsDebounced:persist,onScriptSettingChange(){persist();redraw()},clearShotPromptReveals(){s.revealId=null},
      addShotHeaderPrefixToAll:()=>apply('add'),replaceShotHeaderPrefixForAll:()=>apply('replace'),clearShotHeaderPrefix:()=>apply('clear')};
  });
  mount('batch',()=>{
    const nums=ep.shots.map(number),range=()=>({fromNo:Math.min(...nums),toNo:Math.max(...nums),visible:false});
    const looks=reactive({...range(),ownerName:'',lookName:'__auto__'}),bind=reactive(range()),busy=reactive({running:false,scope:''});
    const groups=s.project.assets.filter(a=>['人物','角色','character'].includes(a.type)||a.variants?.length||a.outfits?.length).map(a=>({asset:a,name:a.id,displayName:a.name,looks:AssetVariants.list(a).map(v=>({name:v.id,displayName:v.item.name,lookLabel:v.item.name,hasImage:!!v.item.image,image:v.item.image}))}));
    const videoRangeDialog=reactive(range()),rangeSeqDialog=reactive(range()),submitting=ref(false);
    async function generate(dialog,sequential,all=false){
      const from=Number(dialog.fromNo),to=Number(dialog.toNo);
      if(!Number.isInteger(from)||!Number.isInteger(to)||from<1||to<from)return s.api.notify('请检查起始和结束镜号');
      const ids=ep.shots.filter((x,i)=>!x.locked&&nums[i]>=from&&nums[i]<=to).map(x=>x.id);
      if(!ids.length)return s.api.notify('范围内没有可生成的镜头');
      dialog.visible=false;
      submitting.value=true;
      try{await FrameSeries.generate(s.api,{p:s.project,ep},ids,sequential,all);if(s.root.isConnected&&s.root.querySelector('[data-shot-panel="batch"]'))redraw()}
      catch(err){s.api.notify(err.message)}
      finally{submitting.value=false}
    }
    s.openVideoRange=(k,from)=>{
      const sequence=k.startsWith('sequence'),d=sequence?rangeSeqDialog:videoRangeDialog;
      Object.assign(d,range());if(from!=null)d.fromNo=from;
      if(k.endsWith('all'))return generate(d,sequence,true);
      d.visible=true;
    };
    const owner=computed(()=>groups.find(g=>g.name===looks.ownerName));
    const affected=r=>ep.shots.filter((x,i)=>!x.locked&&nums[i]>=r.fromNo&&nums[i]<=r.toNo);
    async function run(scope){
      if(busy.running)return;
      const assets=s.project.assets.map(a=>({id:a.id,name:a.name,type:a.type}));
      if(!assets.length)return s.api.notify('请先在元素库中添加人物、场景或道具。');
      const targets=scope==='all'?ep.shots.filter(x=>!x.locked):affected(bind);
      if(!targets.length)return s.api.notify('没有可处理的镜头');
      busy.running=true;busy.scope=scope;bind.visible=false;
      try{
        for(const x of targets){
          const result=await ai({messages:[{role:'system',content:'为漫剧分镜绑定现有素材，仅返回匹配的素材 id JSON 数组。'},{role:'user',content:JSON.stringify({title:x.title,body:x.description,assets})}]});
          const ids=JSON.parse(String(result.text||'').trim().replace(/^```(?:json)?/i,'').replace(/```$/,''));
          if(!Array.isArray(ids)||ids.some(id=>!assets.some(a=>a.id===id)))throw Error('模型返回了无效的素材编号');
          const src=x.bindingSources||{},keep=(x.assetIds||[]).filter(id=>src[id]!=='ai');
          x.assetIds=[...new Set([...keep,...ids])];x.bindingSources=Object.fromEntries(x.assetIds.map(id=>[id,keep.includes(id)?src[id]||'manual':'ai']));await save();
        }
        redraw();
      }catch(e){s.api.notify(e.message)}finally{busy.running=false}
    }
    s.openBatch=k=>{if(k==='bind-episode')return run('all');if(k==='bind-range'){Object.assign(bind,range(),{visible:true})}else{Object.assign(looks,range(),{visible:true,ownerName:groups[0]?.name||'',lookName:'__auto__'})}};
    return {videoRangeDialog,rangeSeqDialog,batchVideoRunning:submitting,sequentialRunning:computed(()=>submitting.value&&FrameSeries.running()),confirmVideoRange:()=>generate(videoRangeDialog,false),confirmRangeSequential:()=>generate(rangeSeqDialog,true),aiBindRangeDialog:bind,aiBinding:busy,confirmAiBindRange:()=>run('range'),batchCharacterLookDialog:looks,batchCharacterLookGroups:groups,
      selectedSbEpisode:ep,sbEpisodeId:ep.sourceNumber||1,activeBatchCharacterLookGroup:owner,activeBatchCharacterLook:computed(()=>owner.value?.looks.find(l=>l.name===looks.lookName)),
      changeBatchCharacterLookOwner(){looks.lookName='__auto__'},batchCharacterLookOwnerImageUrl:g=>g.asset.image,characterLookImageUrl:l=>l.image,
      batchCharacterLookAffectedCount:computed(()=>owner.value?affected(looks).length:0),confirmBatchCharacterLook(){if(!owner.value)return;for(const x of affected(looks)){
        const a=owner.value.asset;for(const v of AssetVariants.list(a))AssetVariants.toggle(x,a.id,v.id,v.id===looks.lookName);
      }looks.visible=false;save();redraw()}};
  });
  mount('manager',()=>{
    const list=ep.shots, shots=list.map((item,i)=>({...item,no:number(item,i),item}));
    const tm=s.timelineByEpisode??=new Map();
    if(!tm.has(ep.id))tm.set(ep.id,reactive({visible:true,selected:[],anchor:'',jumpNo:'',groupByScene:true,zoom:1,cardDensity:'comfortable',reviewStatus:'draft',targetEpisodeId:'',attentionFilter:'all'}));
    const t=tm.get(ep.id);t.attentionFilter=({unmade:'missing-video',attention:'attention'})[s.shotFilter]||'all';
    const chosen=computed(()=>shots.filter(x=>t.selected.includes(x.id)));
    const filtered=computed(()=>shots.filter(x=>t.attentionFilter==='all'||(t.attentionFilter==='attention'?x.attention:!x.video)));
    const groups=computed(()=>{const g=[];for(const x of filtered.value){const scene=t.groupByScene?(x.title?.trim()||'未命名场景'):'全部镜头';if(g.at(-1)?.label!==scene)g.push({key:x.id,label:scene,shots:[]});g.at(-1).shots.push(x)}return g});
    const reviews=[{value:'draft',label:'草稿'},{value:'review',label:'待审核'},{value:'approved',label:'已通过'}];
    function select(x,e){if(e.shiftKey&&t.anchor){const a=shots.findIndex(v=>v.id===t.anchor),b=shots.indexOf(x);t.selected=shots.slice(Math.min(a,b),Math.max(a,b)+1).map(v=>v.id)}
      else if(e.ctrlKey||e.metaKey)t.selected=t.selected.includes(x.id)?t.selected.filter(id=>id!==x.id):[...t.selected,x.id];else t.selected=[x.id];t.anchor=x.id;}
    function edit(fn){if(!chosen.value.length)return;if(chosen.value.some(x=>x.item.locked)){s.api.notify('请先解锁所选镜头');return}fn();save();redraw()}
    function shift(delta){edit(()=>{const seq=delta<0?[...list]:[...list].reverse();for(const x of seq){const i=list.indexOf(x),j=i+delta;if(t.selected.includes(x.id)&&list[j]&&!list[j].locked&&!t.selected.includes(list[j].id))[list[i],list[j]]=[list[j],list[i]]}})}
    function lock(v){chosen.value.forEach(x=>x.item.locked=v);save();redraw()}
    function transfer(move){const dst=s.project.episodes.find(x=>x.id===t.targetEpisodeId);if(!dst)return;edit(()=>{for(const x of chosen.value){const copy=structuredClone(x.item);copy.id=crypto.randomUUID();delete copy.sourceNumber;dst.shots.push(copy)}if(move)ep.shots=list.filter(x=>!t.selected.includes(x.id));t.selected=[]})}
    function jump(x){if(x)focus(x.id)}
    function step(delta){const a=shots.filter(x=>x.attention);if(!a.length)return;const i=a.findIndex(x=>x.id===t.activeAttentionId),x=a[(i+delta+a.length)%a.length];t.activeAttentionId=x.id;jump(x)}
    function preview(url,video){const d=document.createElement('dialog'),el=document.createElement(video?'video':'img');el.src=url;el.style='max-width:80vw;max-height:75vh';if(video)el.controls=true;const b=document.createElement('button');b.textContent='关闭';b.onclick=()=>d.close();d.append(el,b);document.body.append(d);d.onclose=()=>d.remove();d.showModal()}
    function changeFilter(v){s.shotFilter=({'missing-video':'unmade',attention:'attention'})[v]||'all';redraw()}
    return {shotTimeline:t,currentShots:shots,sbEpisodeId:ep.id,shotTimelineSelectedShots:chosen,shotTimelineSelectedCount:computed(()=>chosen.value.length),
      shotTimelineTotalDuration:shots.reduce((a,v)=>a+Number(v.duration||3),0),shotTimelineGroups:groups,shotTimelineMissingVideoCount:shots.filter(v=>!v.video).length,
      shotTimelineAttentionShots:shots.filter(v=>v.attention),shotTimelineAttentionCount:shots.filter(v=>v.attention).length,shotTimelineReviewOptions:reviews,
      shotCardDensityOptions:[{value:'comfortable',label:'标准'},{value:'compact',label:'紧凑'},{value:'wall',label:'看片墙'}],
      shotTimelineTargetEpisodes:s.project.episodes.filter(e=>e!==ep),shotTimelineStyle:x=>({width:Math.round(Math.min(360,Math.max(132,Number(x.duration||3)*22*t.zoom)))+'px'}),
      setShotCardDensity:v=>{t.cardDensity=v;const list=s.root.querySelector('.shot-list');if(list){list.classList.remove('density-comfortable','density-wall','density-compact');list.classList.add('density-'+v)}},shotTimelineDuration:x=>x.duration,shotTimelineVideoUrl:x=>x.video,
      shotTimelineVideoStatus:x=>x.video?'done':'none',shotTimelineVideoStatusLabel:x=>x.video?'已生成':'未生成',shotTimelineElementPreview:x=>tags(x.item).filter(a=>a.image).map(a=>({name:a.name,url:a.image,cat:a.type})),
      shotTimelineAudioCount:x=>x.audio?1:0,isShotTimelineSelected:x=>t.selected.includes(x.id),isShotLocked:x=>x.locked,isShotAttentionMarked:x=>x.attention,
      shotReviewType:x=>({approved:'success',review:'warning'})[x.reviewStatus]||'info',shotReviewLabel:x=>reviews.find(v=>v.value===x.reviewStatus)?.label||'草稿',
      selectShotInTimeline:select,selectAllShotsInTimeline:()=>t.selected=filtered.value.map(x=>x.id),clearShotTimelineSelection:()=>t.selected=[],
      setShotTimelineAttentionFilter:changeFilter,focusShotFromTimeline:jump,focusShotAttention:jump,previousShotAttention:()=>step(-1),nextShotAttention:()=>step(1),
      jumpToShotNoInput(){const x=shots.find(v=>String(v.no)===String(t.jumpNo).trim());if(x)jump(x);else s.api.notify('没有找到这个镜号')},
      toggleShotAttention(x){x.item.attention=!x.item.attention;save();redraw()},openBindingOverview:binding,applyShotTimelineReviewStatus:()=>edit(()=>chosen.value.forEach(x=>x.item.reviewStatus=t.reviewStatus)),
      lockSelectedTimelineShots:()=>lock(true),unlockSelectedTimelineShots:()=>lock(false),moveSelectedTimelineShots:shift,
      async deleteSelectedShots(){if(chosen.value.length>=list.length)return;try{await ElementPlus.ElMessageBox.confirm('确定删除选中的分镜吗？','删除所选分镜')}catch{return}edit(()=>{ep.shots=list.filter(x=>!t.selected.includes(x.id));t.selected=[]})},
      copySelectedShotsToEpisode:()=>transfer(false),moveSelectedShotsToEpisode:()=>transfer(true),
      startShotTimelineDrag(x,e){if(!t.selected.includes(x.id))select(x,{});t.dragNo=String(x.no);e.dataTransfer.setData('text/plain',x.id)},
      dragOverShotTimeline(x,e){t.dropNo=String(x.no);const r=e.currentTarget.getBoundingClientRect();t.dropAfter=e.clientX>r.left+r.width/2},
      dropShotTimeline(x){if(t.selected.includes(x.id)||x.locked)return;edit(()=>{const rest=list.filter(v=>!t.selected.includes(v.id));rest.splice(rest.indexOf(x.item)+(t.dropAfter?1:0),0,...chosen.value.map(v=>v.item));ep.shots=rest;t.dragNo=t.dropNo=''})},endShotTimelineDrag(){t.dragNo=t.dropNo=''},
      onShotTimelineWheel(e){if(Math.abs(e.deltaY)>Math.abs(e.deltaX)){e.preventDefault();e.currentTarget.scrollLeft+=e.deltaY}},
      onShotTimelineKeydown(e){if(e.target.closest('input,textarea,select'))return;if(e.altKey&&['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();shift(e.key==='ArrowLeft'?-1:1)}if(e.key.toLowerCase()==='l')lock(!chosen.value.every(x=>x.item.locked))},
      openShotTimelineVideo:x=>preview(x.video,true),lightboxSrc:computed({get:()=>'',set:u=>preview(u,false)})};
  });
  return ()=>{observer.disconnect();apps.forEach(app=>app.unmount())};
};
