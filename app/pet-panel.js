(function(){
  'use strict';
  const params=new URLSearchParams(location.search),panel=params.get('petPanel');
  const mode=()=>['hub','picker'].includes(panel)?panel:'';
  if(mode())document.documentElement.dataset.petPanel=mode();
  async function picker(root,a){
    const partner=params.get('partner')==='1';
    document.title=(partner?'选择同伴桌宠':'选择桌宠')+' · 盐值AI独立版';
    const node=document.createElement('section');node.className='native-pet-picker';root.replaceChildren(node);
    node.innerHTML='<header><div><small>Codex Pets</small><strong>选择桌宠</strong></div><div><button data-import>导入</button><button data-close aria-label="关闭">×</button></div></header><input hidden type="file" accept=".ggpet,.zip,application/zip" data-file><div class="pet-picker-choices" aria-label="可用角色"></div><p data-status role="status"></p>';
    const q=sel=>node.querySelector(sel),status=q('[data-status]'),choices=q('.pet-picker-choices');
    let busy=false,roles=[],expanded=false,last=null;
    function paint(pet){
      last=pet;roles=pet.roles;
      const current=partner?pet.partnerRole:pet.role;
      const installed=roles.filter(r=>r.id===current||r.id==='frostveil'||r.id.startsWith('custom-'));
      choices.innerHTML=(expanded?roles:installed).map(role=>{
        const url=a.assetUrl(role.preview),id=a.esc(role.id),name=a.esc(role.name),selected=role.id===current;
        const tools=/^custom-[a-f0-9]{32}$/.test(role.id)?
          '<button type="button" class="pet-picker-export" data-export="'+id+'" title="导出 '+name+'" aria-label="导出自定义宠物：'+name+'">↗</button><button type="button" class="pet-picker-delete" data-delete="'+id+'" title="删除 '+name+'" aria-label="删除自定义宠物：'+name+'">×</button>':'';
        return '<div class="pet-picker-card'+(selected?' selected':'')+'"><button type="button" class="pet-picker-option" data-role="'+id+'" aria-pressed="'+selected+'" title="'+a.esc(role.description||role.name)+'" aria-label="选择宠物：'+name+'">'+(url?'<img src="'+a.esc(url)+'" alt="">':'')+'<span>'+name+'</span></button>'+tools+'</div>';
      }).join('')+(installed.length<roles.length?'<button type="button" class="extra-pet-catalog" data-catalog>'+(expanded?'收起角色库':'更多角色 ('+(roles.length-installed.length)+')')+'</button>':'');
    }
    async function choose(role){
      const changes=partner?{partnerRole:role,partnerEnabled:true}:{role,image:'',enabled:true};
      const pet=await(await a.req('/api/pet',a.json('PUT',changes))).json();
      paint(pet);
      status.textContent='已切换为 '+(roles.find(x=>x.id===role)?.name||'所选桌宠');
    }
    q('[data-close]').onclick=()=>window.close();
    q('[data-import]').onclick=()=>q('[data-file]').click();
    choices.onclick=async e=>{
      const button=e.target.closest('button');if(!button||busy)return;
      if(button.hasAttribute('data-catalog')){expanded=!expanded;paint(last);return;}
      if(button.dataset.delete&&!window.confirm('确认删除自定义宠物“'+roles.find(r=>r.id===button.dataset.delete)?.name+'”？'))return;
      busy=true;button.disabled=true;
      try{
        if(button.dataset.role){
          await choose(button.dataset.role);
          if(params.get('desktop')==='1')window.close();
        }else if(button.dataset.export){
          const r=roles.find(r=>r.id===button.dataset.export);
          const response=await a.req('/api/pet/packages/export/'+encodeURIComponent(r.id));
          a.download(await response.blob(),filename(r.name));
          status.textContent='桌宠已导出，可以分享 .ggpet 宠物包。';
        }else if(button.dataset.delete){
          const pet=await(await a.req('/api/pet/packages/delete',a.json('POST',{role:button.dataset.delete}))).json();
          paint(pet);status.textContent='已删除自定义桌宠。';
        }
      }catch(error){status.textContent=error.message}finally{busy=false;button.disabled=false}
    };
    q('[data-file]').onchange=async e=>{
      const f=e.target.files?.[0];if(!f||busy)return;busy=true;q('[data-import]').disabled=true;
      try{
        if(f.size>80*1024*1024)throw Error('请选择 80 MB 以内的宠物包。');
        const r=await(await a.req('/api/pet/packages/import',{method:'POST',headers:{'Content-Type':'application/zip'},body:f})).json();
        await choose(r.id);
        status.textContent='已导入 '+r.name+'。';
      }catch(error){status.textContent=error.message}
      finally{busy=false;e.target.value='';q('[data-import]').disabled=false}
    };
    try{paint(await(await a.req('/api/pet')).json())}catch(error){status.textContent=error.message}
  }
  function filename(name,extension='ggpet'){
    return (String(name).replace(/[<>:"/\\|?*]/g,'_').slice(0,80)||'桌宠')+'.'+extension;
  }
  window.PetPanel={mode,picker,filename};
})();
