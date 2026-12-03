(function ProjectLibrary(){
  'use strict';
  const types=[
    ['人物',['人物','角色','character','person','role']],
    ['群像',['群像','group']],
    ['场景',['场景','scene','location']],
    ['道具',['道具','prop','item']],
    ['特效',['特效','effect','vfx']],
    ['妖兽',['妖兽','生物','creature','monster']]
  ];
  let sizes={},loadedRevision=-1;
  const projectTime=value=>value?new Date(value).toLocaleString():'暂无';
  function sizeText(value){
    if(!Number.isFinite(value))return '统计中';
    if(value<1024)return value+' B';
    const unit=Math.min(Math.floor(Math.log(value)/Math.log(1024)),4);
    const scaled=value/1024**unit;
    return scaled.toFixed(scaled>=100?0:scaled>=10?1:2)+' '+['','KB','MB','GB','TB'][unit];
  }
  async function measure(req,version,root){
    if(loadedRevision===version)return;
    try{
      const data=await(await req('/api/project-sizes')).json();
      if(data.revision<loadedRevision)return;
      sizes=data.sizes;loadedRevision=data.revision;
      if(root.isConnected)for(const el of root.querySelectorAll('[data-storage]'))el.textContent='占用 '+sizeText(sizes[el.dataset.storage]);
    }catch{if(root.isConnected)for(const el of root.querySelectorAll('[data-storage]'))el.textContent='占用暂不可用';}
  }
  function counts(p){
    const assets=p.assets||[];
    return types.map(([,kinds])=>assets.filter(a=>kinds.includes(a.type)).length);
  }
  function poster(p,{esc,icon,assetUrl,selecting,selected}){
    const id=esc(p.id),name=esc(p.title||p.id),img=assetUrl(p.cover),ep=p.episodes||[],c=counts(p);
    const archived=p.status==='archived';
    const quick=[['rename','pencil','重命名'],['duplicate','copy','复制项目'],['export','download','导出项目包'],['history','clock','版本历史'],[archived?'restore':'archive','archive',archived?'取消归档':'归档'],['trash','trash','移入回收站']];
    const stats=[[ep.length,'剧集'],[ep.reduce((n,e)=>n+(e.shots?.length||0),0),'分镜'],[c[0],'人物'],[c[2]+c[3]+c[4],'资产']];
    const letter=esc(Array.from((p.title||p.id||'?').trim())[0]?.toUpperCase()||'?');
    return '<article class="poster-card project-open'+(selecting?' is-selecting':'')+(selected.has(p.id)?' is-selected':'')+'" tabindex="0" role="'+(selecting?'checkbox':'button')+'" '+(selecting?'aria-checked="'+selected.has(p.id)+'" ':'')+'aria-label="'+(selecting?'选择项目：':'打开项目：')+name+'" data-open="'+id+'">'+
      '<div class="poster-cover'+(img?' has-image':'')+'">'+(selecting?'<label class="poster-selector"><input type="checkbox" tabindex="-1" aria-label="选择项目：'+name+'" '+(selected.has(p.id)?'checked':'')+'></label>':'')+(img?'<img class="poster-cover-img" src="'+esc(img)+'" alt="" loading="lazy">':'')+
      '<span class="poster-monogram'+(img?' poster-monogram-badge':'')+'" aria-hidden="true">'+letter+'</span><span class="poster-beam" aria-hidden="true"></span>'+
      (archived?'<span class="poster-flag el-tag el-tag--info el-tag--small">已归档</span>':'')+
      (selecting?'':'<div class="poster-quick">'+quick.map(([key,ic,label])=>'<button type="button" class="poster-quick-btn'+(key==='trash'?' is-danger':'')+'" title="'+label+'" aria-label="'+label+'" data-lib-act="'+key+'">'+icon(ic)+'</button>').join('')+'</div><div class="poster-open-hint">'+icon('folder-open')+'<span>进入片场</span></div>')+
      '</div><div class="poster-body"><div class="poster-heading"><h3>'+name+'</h3><p class="poster-desc'+(p.description?'':' poster-desc-id')+'">'+esc(p.description||p.id)+'</p></div>'+
      '<div class="poster-stats">'+stats.map(([n,t])=>'<span class="'+(n?'':'is-zero')+'"><b>'+n+'</b>'+t+'</span>').join('')+'</div>'+
      '<div class="poster-foot"><span class="poster-foot-time">更新 '+esc(projectTime(p.updatedAt||p.createdAt))+'</span><span class="poster-storage" data-storage="'+id+'">占用 '+sizeText(sizes[p.id])+'</span>'+
      (p.lastOpenedAt?'<span class="poster-foot-recent">打开 '+esc(projectTime(p.lastOpenedAt))+'</span>':'')+
      (selecting?'':'<button type="button" class="poster-more" data-menu="'+id+'" title="更多项目操作" aria-label="'+name+'的操作">'+icon('dots')+'</button>')+'</div></div></article>';
  }
  function trashRows(projects){
    const rows=[];
    for(const p of projects){
      if(p.status==='trash')rows.push({p,ep:null,deleted:p.updatedAt});
      else for(const entry of p.deletedEpisodes||[])if(entry?.episode?.id)rows.push({p,ep:entry.episode,index:entry.index,deleted:entry.deletedAt});
    }
    return rows.sort((a,b)=>String(b.deleted||'').localeCompare(String(a.deleted||'')));
  }
  function trashItem({p,ep,index,deleted},{esc,icon}){
    const id=esc(p.id),name=esc(ep?.title||p.title),c=counts(p);
    return '<article class="trash-project-row" data-trash-project="'+id+'" '+(ep?'data-trash-episode="'+esc(ep.id)+'"':'')+'><div class="trash-project-main"><div class="project-icon small">'+icon('folder')+'</div>'+
      '<div><strong>【'+(ep?'单集':'项目')+'】'+name+'</strong><p>'+id+' · 删除于 '+esc(projectTime(deleted))+'</p><small>'+
      (ep?'第 '+(Number(index)+1)+' 集 · 含剧本、分镜及已保存媒体 · 恢复到原项目':types.map(([n],i)=>n+' '+c[i]).join(' · '))+'</small>'+
      (!ep?'<small class="trash-project-size" data-storage="'+id+'">占用 '+sizeText(sizes[p.id])+'</small>':'')+'</div></div>'+
      '<div class="trash-project-actions"><button class="el-button el-button--primary is-plain" data-lib-act="restore">'+icon('restore')+'<span>恢复</span></button><button class="el-button el-button--danger is-plain" data-lib-act="delete">'+icon('trash')+'<span>永久删除</span></button></div></article>';
  }
  window.ProjectLibrary={poster,trashRows,trashItem,measure,counts};
})();