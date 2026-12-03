(function AssetVariants(){
  'use strict';
  const keys={variants:'造型',outfits:'服装',areas:'子区域',looks:'造型'};
  function list(asset){
    return Object.entries(keys).flatMap(([key,label])=>(Array.isArray(asset[key])?asset[key]:[])
      .filter(x=>x && typeof x==='object')
      .map(item=>({key,label,item,id:item.id||key+':'+String(item.name||'')})));
  }
  function selected(asset,shot){
    const ids=new Set(shot.assetVariantIds?.[asset.id]||[]);
    return list(asset).filter(r=>ids.has(r.id));
  }
  function resolve(asset,shot){
    const choices=selected(asset,shot);
    return choices.length?choices.map(({id,item})=>({...asset,variantId:id,name:asset.name+' · '+item.name,
      description:[asset.description,item.desc||item.description,item.clothing].filter(Boolean).join('；'),image:item.image||''})):[asset];
  }
  function toggle(shot,owner,id,on){
    if(on && !(shot.assetIds||[]).includes(owner))shot.assetIds=[...(shot.assetIds||[]),owner];
    const mapped=shot.assetVariantIds||{},ids=new Set(mapped[owner]||[]);
    if(on)ids.add(id);else ids.delete(id);
    if(ids.size)mapped[owner]=[...ids];else delete mapped[owner];
    shot.assetVariantIds=mapped;
  }
  function manage(s,asset,kind,{uploadFile,generate,refresh}){
    const e=s.api.esc, scene=kind==='areas', name=scene?'子区域':'造型';
    let query='',working=false,changed=false;
    for(const row of list(asset)){
      if(row.item.id)continue;
      const id=crypto.randomUUID();
      for(const ep of s.project.episodes)for(const shot of ep.shots||[]){
        const picked=shot.assetVariantIds?.[asset.id];
        if(picked?.includes(row.id))shot.assetVariantIds[asset.id]=picked.map(x=>x===row.id?id:x);
      }
      row.item.id=id;changed=true;
    }
    if(changed)s.api.save().catch(e=>s.api.notify(e.message));
    let active=list(asset)[0]?.id||'';
    const d=document.createElement('dialog');
    d.className='el-dialog wardrobe-dialog ed-variant-dialog';d.setAttribute('aria-label',asset.name+' · '+name+'管理');
    const host=s.root.querySelector('.ed-assets-drawer[open]') || s.root;
    host.append(d);
    const btn=(act,label,cl='',disabled=false)=>`<button type="button" class="el-button el-button--small ${cl}" data-var="${act}" ${disabled?'disabled':''}><span>${label}</span></button>`;
    function state(){return list(asset).find(r=>r.id===active);}
    function draw(){
      const rows=list(asset),cur=state(),v=cur?.item;
      d.innerHTML=`<header class="el-dialog__header"><span class="el-dialog__title">${e(asset.name)} · ${scene?'场景子区域':'人物造型管理'}</span><button type="button" class="el-dialog__headerbtn" data-var="close" aria-label="关闭">×</button></header>
        <div class="el-dialog__body"><div class="wardrobe-layout"><aside class="wardrobe-browser"><div class="wardrobe-browser-head"><div><strong>${name}</strong><span>${rows.length} 个</span></div><div class="wardrobe-add-actions">${btn('add','添加'+name,'el-button--primary is-plain')}${scene?'':btn('outfit','添加服装')}</div></div>
        <input type="search" class="control" data-var-search aria-label="搜索${name}" placeholder="搜索${name}" value="${e(query)}"><div class="wardrobe-items">${rows.map(r=>`<button type="button" class="wardrobe-item ${r.id===active?'active':''}" data-var-pick="${e(r.id)}" data-name="${e(r.item.name)}"><span class="wardrobe-item-thumb">${r.item.image?`<img src="${e(s.api.assetUrl(r.item.image))}" alt="">`:'<span class="image-placeholder mini">◇</span>'}</span><span class="wardrobe-item-copy"><strong>${e(r.item.name)}</strong><small>${r.label} · ${r.item.image?'已有图片':'尚未生成'}</small></span></button>`).join('')||`<div class="wardrobe-no-results">暂无${name}</div>`}</div></aside>
        ${v?`<section class="wardrobe-editor"><header class="wardrobe-editor-head"><div><small>第 ${rows.findIndex(r=>r.id===active)+1} 个</small><strong>${e(v.name)}</strong></div><span class="wardrobe-status ${v.image?'ready':''}">${v.image?'图片已就绪':'尚未生成'}</span></header>
        <div class="wardrobe-editor-main"><div class="wardrobe-preview uploadable-image">${v.image?`<img src="${e(s.api.assetUrl(v.image))}" alt="${e(v.name)}">`:`<div class="image-placeholder"><span>尚未生成${name}图</span></div>`}</div>
        <div class="wardrobe-fields"><label><span>${cur.label}名称</span><input class="control" data-vfield="name" maxlength="120" value="${e(v.name)}" required></label><label><span>${cur.label}描述</span><textarea class="control" data-vfield="desc" rows="4" placeholder="${scene?'该区域的空间结构、陈设与视角重点':'描述整体外观、服装、妆发或状态'}">${e(v.desc||v.description||'')}</textarea></label>
        ${scene?'':`<label><span>服装造型</span><textarea class="control" data-vfield="clothing" rows="2">${e(v.clothing||'')}</textarea></label>`}
        ${cur.key==='variants'?`<div class="wardrobe-reference-panel"><strong>服饰与 Logo 参考</strong><div class="wardrobe-reference-grid">${[['clothingReferenceImage','服饰'],['logoReferenceImage','衣服图案 / Logo']].map(([k,t])=>`<label><span>${t}</span>${v[k]?`<img class="ed-variant-reference" alt="${t}参考" src="${e(s.api.assetUrl(v[k]))}">`:''}<input aria-label="上传${t}参考" type="file" accept="image/png,image/jpeg,image/webp" data-variant-ref="${k}"></label>`).join('')}</div></div>`:''}</div></div>
        <div class="wardrobe-editor-actions">${btn('save','保存','el-button--primary')}${btn('upload','上传图片')}${btn('generate',v.image?'重生成':'生成图片','is-plain',scene&&!asset.image)}${btn('delete','删除','el-button--danger is-plain')}<input hidden type="file" accept="image/png,image/jpeg,image/webp" data-variant-image></div></section>`:`<section class="wardrobe-editor wardrobe-editor-empty"><div class="empty-state"><span>暂无${name}</span>${btn('add','添加'+name,'el-button--primary')}</div></section>`}</div></div>`;
      d.querySelector('[data-var-search]').oninput=ev=>{query=ev.target.value;filter();};filter();
      const file=d.querySelector('[data-variant-image]');if(file)file.onchange=()=>{if(file.files[0])picture(file.files[0]);};
      for(const input of d.querySelectorAll('[data-variant-ref]'))input.onchange=()=>{if(input.files[0])picture(input.files[0],input.dataset.variantRef);};
      const preview=d.querySelector('.wardrobe-preview');if(preview){preview.ondragover=ev=>ev.preventDefault();preview.ondrop=ev=>{ev.preventDefault();if(ev.dataTransfer.files[0])picture(ev.dataTransfer.files[0]);};}
    }
    function filter(){for(const b of d.querySelectorAll('[data-var-pick]'))b.hidden=!b.dataset.name.toLowerCase().includes(query.trim().toLowerCase());}
    function applyFields(v){
      if(!v)return true;
      const fields=Object.fromEntries([...d.querySelectorAll('[data-vfield]')].map(el=>[el.dataset.vfield,el.value.trim()]));
      if(!fields.name){s.api.notify('请先填写名称。');return false;}
      if(Object.keys(fields).some(k=>fields[k]!== (v[k]||''))){Object.assign(v,fields);changed=true;}
      return true;
    }
    async function save(){changed=true;await s.api.save();}
    function valid(cur){return !s.events.signal.aborted && s.project.assets.includes(asset)&&list(asset).some(r=>r.item===cur.item);}
    async function picture(file,field='image'){
      if(working || !state())return;const cur=state();if(!applyFields(cur.item))return;
      working=true;
      try{const image=await uploadFile(file);if(!valid(cur))return;if(field==='image')ElementDesk.setImage(cur.item,image);else cur.item[field]=image;await save();draw();}
      catch(err){s.api.notify(err.message);}finally{working=false;}
    }
    d.onclick=async ev=>{
      const b=ev.target.closest('[data-var],[data-var-pick]');if(!b||working)return;
      const cur=state(),action=b.dataset.var;
      if(action==='upload'){d.querySelector('[data-variant-image]').click();return;}
      if(action!=='delete'&&cur&&!applyFields(cur.item))return;
      working=true;
      try{
        if(b.hasAttribute('data-var-pick')){if(changed)await save();active=b.dataset.varPick;}
        else if(action==='close'){if(changed)await save();d.close();return;}
        else if(action==='add'||action==='outfit'){
          const key=scene?'areas':action==='outfit'?'outfits':'variants',items=asset[key]||=[];let n=items.length+1;
          while(items.some(x=>x.name===keys[key]+n))n++;
          const item={id:crypto.randomUUID(),name:keys[key]+n,desc:'',image:''};items.push(item);asset[key]=items;active=item.id;query='';await save();
        }else if(action==='delete'){
          if(!cur||!confirm('删除「'+cur.item.name+'」及其分镜绑定？'))return;
          asset[cur.key]=asset[cur.key].filter(x=>x!==cur.item);
          for(const ep of s.project.episodes)for(const shot of ep.shots||[])if(shot.assetVariantIds?.[asset.id])toggle(shot,asset.id,cur.id,false);
          active=list(asset)[0]?.id||'';await save();
        }else if(action==='generate'&&cur){
          const result=await generate({prompt:[asset.name,asset.description,cur.item.name,cur.item.desc,cur.item.clothing].filter(Boolean).join('。'),referenceImages:[asset.image,cur.item.clothingReferenceImage,cur.item.logoReferenceImage].filter(Boolean),ratio:s.project.ratio||'1:1'});
          if(!valid(cur)||!s.api.assetUrl(result.url))return;ElementDesk.setImage(cur.item,result.url);await save();
        }else if(action==='save'){await save();s.api.notify('已保存'+name+'。');}
        draw();
      }catch(error){s.api.notify(error.message);}finally{working=false;}
    };
    const close=()=>d.close();s.events.signal.addEventListener('abort',close,{once:true});
    d.addEventListener('cancel',ev=>{if(working){ev.preventDefault();return;}const cur=state();if(cur&&!applyFields(cur.item)){ev.preventDefault();return;}if(changed)s.api.save().catch(e=>s.api.notify(e.message));});
    d.addEventListener('close',()=>{s.events.signal.removeEventListener('abort',close);d.remove();if(changed&&!s.events.signal.aborted)refresh();},{once:true});
    draw();d.showModal();
    return d;
  }
  window.AssetVariants={list,selected,resolve,toggle,manage};
})();
