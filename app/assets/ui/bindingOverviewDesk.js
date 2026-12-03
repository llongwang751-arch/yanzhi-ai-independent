import {render} from './bindingOverviewRender.js';
import {bindingOverviewMaterialKey,createBindingOverviewEntry,filterBindingOverviewEntries,summarizeBindingOverview} from './bindingOverview.js';
import {createElementCardWindow} from './elementCardWindow.js';
import {createViewportRenderDirective} from './progressiveRenderDirective.js';
import {createOverviewVideoJobs,sourceNumber} from './videoOverview.js';

export function openBindingOverview(s,ep,options) {
  if (!ep.shots.length) return s.api.notify('本集还没有可检查的分镜');
  const {computed,reactive,ref,nextTick}=Vue;
  const labels={character:'人物',group:'群像',scene:'场景',prop:'道具',effect:'特效',creature:'妖兽'};
  const category=asset=>Object.keys(labels).find(k=>labels[k]===options.type(asset.type)) || 'prop';
  const tick=ref(0), anchorIndex=ep.shots.findIndex(x=>x.id===s.shotId);
  const anchor=anchorIndex<0?'':sourceNumber(ep.shots[anchorIndex],anchorIndex+1);
  const dialog=reactive({visible:true,query:'',filter:'all',materialKeys:[],materialMin:null,replaceTarget:null,anchorShotNo:anchor || ''});
  const panel=reactive({kind:'',no:0,searchQuery:'',audioSearchQuery:'',selectedCategory:'all'});
  const ai=reactive({running:false,scope:'',activeShotNo:''});
  const videos=createOverviewVideoJobs(s,ep,options);
  const windowed=createElementCardWindow({reactive});
  const catalog=computed(()=>{
    void tick.value;
    return s.project.assets.flatMap(asset=>{
      const tag={id:asset.id,name:asset.name,displayName:asset.name,cat:category(asset),
        url:options.url(asset.image),hasImage:!!options.url(asset.image),audio:options.url(asset.audio || asset.voiceUrl)};
      return [tag,...AssetVariants.list(asset).map(r=>({...tag,variantId:r.id,name:asset.name+' · '+r.item.name,displayName:asset.name+' · '+r.item.name,
        url:options.url(r.item.image),hasImage:!!options.url(r.item.image),audio:''}))];
    });
  });
  const audioOptions=computed(()=>catalog.value.filter(x=>x.cat==='character'&&x.audio).map(x=>({...x,url:x.audio})));
  const entries=computed(()=>{
    void tick.value;
    return ep.shots.map((item,i)=>{
      const ids=new Set(item.assetIds||[]), sources=item.bindingSources||{};
      const tags=catalog.value.filter(x=>{
        if(!ids.has(x.id))return false;
        const chosen=item.assetVariantIds?.[x.id]||[];
        return x.variantId?chosen.includes(x.variantId):!chosen.length;
      }).map(x=>({...x,source:sources[x.id]||'manual',manual:sources[x.id]!=='automatic'}));
      const audios=audioOptions.value.filter(x=>(item.audioAssetIds||[]).includes(x.id));
      return createBindingOverviewEntry({item,no:sourceNumber(item,i+1),title:item.title,body:[item.description,item.dialogue].filter(Boolean).join('\n')},tags,audios);
    });
  });
  const filtered=computed(()=>filterBindingOverviewEntries(entries.value,dialog));
  const summary=computed(()=>summarizeBindingOverview(entries.value));
  const materials=computed(()=>{
    const out=new Map();
    for(const entry of entries.value)for(const tag of entry.tags){
      const key=bindingOverviewMaterialKey(tag);
      if(!out.has(key))out.set(key,{...tag,key,shotCount:0});
      out.get(key).shotCount++;
    }
    return [...out.values()].sort((a,b)=>Object.keys(labels).indexOf(a.cat)-Object.keys(labels).indexOf(b.cat)||a.name.localeCompare(b.name,'zh-CN'));
  });
  const additions=computed(()=>{
    const grouped=Object.fromEntries(Object.keys(labels).map(k=>[k,[]])), q=panel.searchQuery.trim().toLowerCase();
    for(const tag of catalog.value)if((panel.selectedCategory==='all'||tag.cat===panel.selectedCategory)&&tag.name.toLowerCase().includes(q))grouped[tag.cat].push(tag);
    return grouped;
  });
  const row=sh=>videos.rows.value.find(r=>r.item.id===sh.item.id);
  const entryAt=no=>entries.value.find(e=>e.shot.no===no);
  const missing=computed(()=>filtered.value.map(e=>row(e.shot)).filter(r=>r.missing));
  const status=sh=>row(sh).pending ? (row(sh).status==='queued'?'已提交':'生成中') : (row(sh).src||row(sh).status==='failed'?'重新生成视频':'生成视频');
  let target=null,disposed=false,changed=false;
  const mount=document.createElement('div');s.root.append(mount);
  const locked=sh=>!!(sh.item.locked || sh.item.isLocked);
  function onEdit(){
    changed=true;tick.value++;
    return s.api.save().catch(e=>s.api.notify(e.message));
  }
  function saveTags(entry,ids,sources){
    if(locked(entry.shot))return;
    const sh=entry.shot.item;
    sh.assetIds=[...new Set(ids)];sh.bindingSources=Object.fromEntries(sh.assetIds.map(id=>[id,sources[id]||'manual']));
    if(sh.assetVariantIds)for(const id of Object.keys(sh.assetVariantIds))if(!sh.assetIds.includes(id))delete sh.assetVariantIds[id];
    return onEdit();
  }
  function setPicker(entry,kind,visible){
    if(!visible){if(panel.kind===kind&&panel.no===entry.shot.no){panel.kind='';dialog.replaceTarget=null;}return;}
    if(locked(entry.shot))return;
    panel.kind=kind;panel.no=entry.shot.no;
  }
  function addTag(entry,cat,name){
    const next=catalog.value.find(x=>x.cat===cat&&x.name===name);
    if(!next||locked(entry.shot))return;
    const sh=entry.shot.item,sources={...sh.bindingSources},old=dialog.replaceTarget;
    let ids=[...(sh.assetIds||[])];
    if(old?.variantId){AssetVariants.toggle(sh,old.id,old.variantId,false);setPicker(entry,'tag',false);}
    if(next.variantId){
      if(old&&!old.variantId&&old.id!==next.id)ids=ids.filter(id=>id!==old.id);
      const has=sh.assetVariantIds?.[next.id]?.includes(next.variantId);
      AssetVariants.toggle(sh,next.id,next.variantId,!!old||!has);
      if(!ids.includes(next.id))ids.push(next.id);
      sources[next.id]='manual';setPicker(entry,'tag',false);
      return saveTags(entry,ids,sources);
    }
    if(old){ids=ids.filter(id=>id!==old.id);setPicker(entry,'tag',false);}
    if(!old&&ids.includes(next.id)){ids=ids.filter(id=>id!==next.id);}
    else {ids.push(next.id);sources[next.id]='manual';}
    return saveTags(entry,ids,sources);
  }
  function removeTag(entry,tag){
    const sh=entry.shot.item;
    if(tag.variantId){AssetVariants.toggle(sh,tag.id,tag.variantId,false);return onEdit();}
    return saveTags(entry,(sh.assetIds||[]).filter(id=>id!==tag.id),sh.bindingSources||{});
  }
  function toggleAudio(sh,name){
    if(locked(sh))return;
    const audio=audioOptions.value.find(a=>a.name===name);if(!audio)return;
    const ids=new Set(sh.item.audioAssetIds||[]);
    if(ids.has(audio.id))ids.delete(audio.id);else ids.add(audio.id);
    sh.item.audioAssetIds=[...ids];return onEdit();
  }
  async function review({shot,scope}){
    if(ai.running)return;
    const targets=shot?[entries.value.find(e=>e.shot.item.id===shot.item.id)]:entries.value;
    const assets=catalog.value.filter(x=>!x.variantId).map(x=>({id:x.id,type:labels[x.cat],name:x.name}));
    if(!assets.length)return s.api.notify('请先在元素库中添加人物、场景或道具。');
    Object.assign(ai,{running:true,scope,activeShotNo:String(shot?.no||'')});
    try{
      for(const entry of targets){
        if(disposed||locked(entry.shot))continue;
        const result=await options.ai({messages:[
          {role:'system',content:'为漫剧分镜绑定已存在的素材。只返回由素材 id 组成的 JSON 数组。仅选择与正文匹配的素材，无匹配时返回 []。'},
          {role:'user',content:JSON.stringify({title:entry.shot.title,body:entry.shot.body,assets})}
        ]});
        if(disposed)break;
        const ids=JSON.parse(String(result.text||'').trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,''));
        if(!Array.isArray(ids)||ids.some(id=>!assets.some(a=>a.id===id)))throw Error('模型未返回有效的素材编号清单。');
        const sh=entry.shot.item,sources={...sh.bindingSources};
        const kept=(sh.assetIds||[]).filter(id=>sources[id]!=='ai');
        for(const id of ids)if(!kept.includes(id))sources[id]='ai';
        await saveTags(entry,[...kept,...ids],sources);
      }
    }catch(e){s.api.notify(e.message);}finally{ai.running=false;}
  }
  function finish(){
    if(disposed)return;disposed=true;videos.stop();s.events.signal.removeEventListener('abort',finish);
    app.unmount();mount.remove();
    if(!s.events.signal.aborted&&(target||changed))options.finish(target);
  }
  const app=Vue.createApp({setup(){
    Vue.watch(()=>[dialog.query,dialog.filter,dialog.materialMin,dialog.materialKeys.join('\n')],()=>windowed.reset());
    return {
      bindingOverviewDialog:dialog,bindingOverviewReady:true,bindingOverviewSummary:summary,sbEpisodeId:sourceNumber(ep,s.project.episodes.indexOf(ep)+1),
      bindingOverviewMaterials:materials,bindingOverviewFilteredEntries:filtered,bindingOverviewCardWindow:windowed,catLabel:labels,
      bindingOverviewMaterialSummary:computed(()=>dialog.materialKeys.length?'已选 '+dialog.materialKeys.length+' 种素材，匹配 '+filtered.value.length+' 个分镜；可直接定位或重新生成视频':'按素材反查：当前集共 '+materials.value.length+' 种已绑定素材'),
      bindingOverviewHasScope:computed(()=>!!(dialog.query.trim()||dialog.filter!=='all'||dialog.materialKeys.length||String(dialog.materialMin??''))),
      bindingOverviewStatusLabel:e=>e.status==='unbound'?'未绑定元素':e.status==='missing'?e.missingImageCount+' 项未出图':'绑定素材齐全',
      bindingOverviewSourceLabel:tag=>tag.source==='ai'?'AI':tag.manual?'手动':'自动',
      bindingOverviewMissingVideoCount:computed(()=>missing.value.length),videoOverviewMissingCount:computed(()=>videos.rows.value.filter(x=>x.missing).length),
      batchVideoRunning:videos.busy,bindingOverviewGenerateMissingVideos:()=>videos.submit(missing.value),bindingOverviewGenerateVideo:e=>videos.submit([row(e.shot)]),
      bindingOverviewVideoBusy:sh=>row(sh).pending,bindingOverviewVideoStatus:status,shotVideoUrl:no=>row(entryAt(no).shot).src,shotVideoStatus:no=>row(entryAt(no).shot).status,
      inspectBindingOverviewTag:tag=>{if(tag.hasImage)options.inspect(tag);else{target={asset:tag.id};dialog.visible=false;}},
      addTagPanel:panel,filteredAddTagElements:additions,isShotLocked:locked,aiBinding:ai,runAiElementBinding:review,
      isBindingOverviewPickerVisible:e=>panel.kind==='tag'&&panel.no===e.shot.no,setBindingOverviewPickerVisible:(e,on)=>setPicker(e,'tag',on),
      openBindingOverviewPicker:(e,tag)=>{if(tag!==undefined)dialog.replaceTarget=tag;panel.searchQuery='';panel.selectedCategory='all';setPicker(e,'tag',true);},
      isBindingOverviewTagBound:(e,c,n)=>e.tags.some(t=>t.cat===c&&t.name===n),
      isBindingOverviewTagManual:(e,c,n)=>e.tags.some(t=>t.cat===c&&t.name===n&&t.manual),addBindingOverviewTag:addTag,removeBindingOverviewTag:removeTag,
      filteredShotAudioOptions:computed(()=>audioOptions.value.filter(x=>x.name.includes(panel.audioSearchQuery.trim()))),
      isBindingOverviewAudioPickerVisible:e=>panel.kind==='audio'&&panel.no===e.shot.no,setBindingOverviewAudioPickerVisible:(e,on)=>setPicker(e,'audio',on),
      openBindingOverviewAudioPicker:e=>{panel.audioSearchQuery='';setPicker(e,'audio',true);},toggleBindingOverviewAudio:(e,n)=>toggleAudio(e.shot,n),
      isShotAudioBound:(no,name)=>entryAt(no).audios.some(a=>a.name===name),removeShotAudioTag:(no,n)=>toggleAudio(entryAt(no).shot,n),
      focusShotFromBindingOverview:e=>{target={shot:e.shot.item.id};dialog.visible=false;},closeBindingOverview:()=>{dialog.visible=false;},finished:finish,
      scrollBindingOverviewToAnchor:()=>nextTick(()=>document.querySelector('.storyboard-binding-overview-dialog [data-binding-overview-shot-no="'+anchor+'"]')?.scrollIntoView({block:'nearest'}))
    };
  },render});
  app.use(ElementPlus);for(const [name,icon] of Object.entries(ElementPlusIconsVue))app.component(name,icon);
  app.directive('viewport-render',createViewportRenderDirective());
  app.mount(mount);s.events.signal.addEventListener('abort',finish,{once:true});
}
