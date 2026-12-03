(function(){
  'use strict';
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const input=(name,text,value,type='text')=>`<label class="ed-label">${text}<input name="${name}" type="${type}" ${type==='number'?'min="1" max="99999"':''} value="${esc(value)}" required></label>`;
  function open(s,ep,shot,members,refresh) {
    const p=s.project, api=s.api;
    const originalNumber=(item,list)=>/^[1-9]\d{0,4}$/.test(String(item.sourceNumber))?Number(item.sourceNumber):list.indexOf(item)+1;
    const no=originalNumber(shot,ep.shots),episodeNo=originalNumber(ep,p.episodes);
    const ids=[p.id,ep.id,shot.id];
    const valid=()=>s.project.id===ids[0] && s.project.episodes.find(e=>e.id===ids[1])?.shots.find(v=>v.id===ids[2])===shot;
    const draft={projectId:p.id,episodeId:ep.id,shotId:shot.id,project:p.title,episode:ep.title,episodeNo,shotNo:no,
      title:shot.title,description:shot.description,dialogue:shot.dialogue,prompt:shot.prompt,angle:shot.angle,movement:shot.movement,
      duration:Number(shot.duration)||3,elements:members.map(a=>[a.type,a.name,a.description].filter(Boolean).join(' · ')).join('\n')};
    const call=async(action,extra={})=>(await api.req('/api/account/shot',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,draft,...extra})})).json();
    const dialog=document.createElement('dialog'); dialog.className='ed-dialog'; dialog.setAttribute('aria-label','交给原厂制作');s.root.append(dialog);
    const last=shot.officialTarget||{};
    dialog.innerHTML=`<form><h2>交给原厂制作</h2><p><b>${esc(p.title)}</b> · 第 ${episodeNo} 集《${esc(ep.title)}》 · 第 ${no} 镜 · ${esc(draft.duration)} 秒</p>
      <label class="ed-label">交接正文<textarea rows="5" readonly data-body></textarea></label>
      <div class="ed-actions"><button type="button" class="ed-btn" data-act="package">下载原厂单镜项目包</button><button type="button" class="ed-btn" data-act="txt">下载分镜 TXT</button><button type="button" class="ed-btn" data-act="copy">复制正文</button></div>
      <p>首次制作，在原厂「项目 → 导入项目包」选择下载的 ZIP。包中有本镜正文和已绑定的场景，可点场景标签出图，或在本镜视频区点「生成视频」。提交和积分确认由你在原厂操作。</p>
      <label class="ed-label">交接到<select name="mode"><option value="package">新导入的单镜项目</option><option value="existing">原厂已有项目</option></select></label>
      ${input('project','原厂项目全名','')}${input('episode','原厂集名',last.episode||ep.title)}
      <div class="ed-fields">${input('episodeNo','原厂集号',last.episodeNo||episodeNo,'number')}${input('shotNo','原厂镜号',last.shotNo||no,'number')}</div>
      <div class="ed-actions"><button type="button" data-act="inspect" class="ed-btn ed-primary">打开原厂并核对分镜</button><button hidden type="button" data-act="fill" class="ed-btn">确认填写空白正文</button></div>
      <p role="status" aria-live="polite" data-status></p>
      <hr><label class="ed-label">制作完成后，选取从原厂保存的图片或视频<input type="file" name="media" accept="image/png,image/jpeg,image/webp,video/mp4,video/webm,.mp4,.webm"></label>
      <button type="button" data-act="media" class="ed-btn">回填当前镜头</button><div data-versions></div>
      <div class="ed-dialog-actions"><button type="button" data-act="close" class="ed-btn">关闭</button></div></form>`;
    const form=dialog.querySelector('form'),field=name=>form.elements.namedItem(name), by=key=>form.querySelector('[data-act="'+key+'"]');
    const status=form.querySelector('[data-status]'), body=form.querySelector('[data-body]');
    let preview=null,ticket='',busy=false;
    function info(msg){status.textContent=msg;}
    function reset(){ticket='';by('fill').hidden=true;}
    function target(){return {project:field('project').value.trim(),episode:field('episode').value.trim(),episodeNo:+field('episodeNo').value,shotNo:+field('shotNo').value};}
    function mode(){const tmp=field('mode').value==='package',v=tmp?{}:last;
      field('project').value=tmp?(preview?.name||''):(v.project||p.title);
      field('episode').value=v.episode||ep.title;field('episodeNo').value=v.episodeNo||episodeNo;field('shotNo').value=v.shotNo||no;reset();}
    function history(){
      const area=form.querySelector('[data-versions]'),active=shot.video||shot.image;area.replaceChildren();
      for(const v of (shot.officialResults||[]).slice().reverse()){
        const row=document.createElement('p'),link=document.createElement('a');link.textContent=v.name;link.href=api.assetUrl(v.url);link.target='_blank';link.rel='noopener';
        row.append(link,document.createTextNode(' · '+(v.url===active?'已采用':'候选素材')));
        if(v.url!==active){
          const btn=document.createElement('button');btn.type='button';btn.className='ed-btn';btn.textContent='采用此版本';
          btn.addEventListener('click',async()=>{if(busy||!valid())return;
            if(!window.confirm('采用此版本作为本镜画面？当前画面会保存在本镜的候选素材中。'))return;
            busy=true;try{keepActive();apply(v);await api.save();history();info('已采用此版本，原画面可从候选素材恢复。');}catch(e){info(e.message);}finally{busy=false;}
          });row.append(' ',btn);
        }area.append(row);
      }
    }
    function keep(v){shot.officialResults ||= [];if(!shot.officialResults.some(r=>r.url===v.url))shot.officialResults.push(v);}
    function keepActive(){
      if(shot.image)keep({kind:'image',url:shot.image,name:shot.title+' · 原画面'});
      if(shot.video)keep({kind:'video',url:shot.video,name:shot.videoName||shot.title+' · 原视频'});
    }
    function apply(v){if(v.kind==='video'){shot.video=v.url;shot.videoName=v.name;}else{shot.image=v.url;delete shot.video;delete shot.videoName;}}
    async function importMedia(){
      const f=field('media').files[0];if(!f)throw Error('请先选择从原厂保存的图片或视频。');
      const mime=f.type||({'png':'image/png','jpg':'image/jpeg','jpeg':'image/jpeg','webp':'image/webp'}[f.name.split('.').pop().toLowerCase()]);
      const video=/\.(mp4|webm)$/i.test(f.name);let url;
      if(video){url=(await window.ShotVideo.importFile(f)).url;}
      else{
        if(!['image/png','image/jpeg','image/webp'].includes(mime))throw Error('请选择 PNG、JPEG、WebP、MP4 或 WebM。');
        const response=await fetch('/api/media',{method:'POST',headers:{'Content-Type':mime},body:f}),value=await response.json();
        if(!response.ok||!value.url)throw Error(value.error||'素材导入失败。');url=value.url;
      }
      if(!valid()||!dialog.open)throw Error('目标镜头已变化，请重新打开交接页。');
      const occupied=Boolean(shot.video||shot.image);
      const v={kind:video?'video':'image',url,name:f.name};keep(v);
      if(!occupied)apply(v);
      await api.save();field('media').value='';history();info(occupied?'已保存为本镜候选素材，保留当前画面。':'已回填本镜，剪辑时长保持不变。');
    }
    function paintBusy(){form.querySelectorAll('[data-act]:not([data-act="close"])').forEach(b=>b.disabled=busy||!preview);}
    field('mode').value=last.project?'existing':'package';field('mode').addEventListener('change',mode);
    form.addEventListener('input',ev=>{if(['project','episode','episodeNo','shotNo'].includes(ev.target.name))reset();});
    form.addEventListener('submit',e=>e.preventDefault());
    form.addEventListener('click',async ev=>{
      const act=ev.target.closest('[data-act]')?.dataset.act;if(!act)return;
      if(act==='close'){if(!busy)dialog.close();return;}
      if(busy||!preview||!valid())return;
      busy=true;paintBusy();
      try{
        if(act==='inspect'||act==='fill'){
          if(!form.reportValidity())return;
          const t=target(),r=await call(act,{target:t,ticket});if(!dialog.open||!valid())return;
          if(JSON.stringify(t)!==JSON.stringify(target())){reset();info('定位已修改，请重新核对。');return;}
          reset();if(r.ticket){ticket=r.ticket;by('fill').hidden=false;}
          shot.officialTarget={...t};await api.save();
          const text={same:'此镜正文与交接稿一致，可在原厂制作。',occupied:'此镜已有其他正文，已保留原内容。可下载单镜包作新版本。',ready:'已核对目标，正文为空。确认后会通过系统剪贴板写入。',written:'已在原厂写入并回读正文。可在原厂制作。'};
          info(t.project+' · 第 '+t.episodeNo+' 集《'+t.episode+'》 · 第 '+t.shotNo+' 镜：'+text[r.state]);
        }else if(act==='package'){const r=await call('package');const bytes=Uint8Array.from(atob(r.file),c=>c.charCodeAt(0));api.download(new Blob([bytes],{type:'application/zip'}),r.filename);info('在原厂「项目 → 导入项目包」选择该 ZIP，再回此处定位。');}
        else if(act==='txt'){api.download(new Blob(['\uFEFF',preview.text],{type:'text/plain;charset=utf-8'}),preview.name+'-分镜.txt');info('原厂导入 TXT 会按出现顺序编号；来源镜号和时长保存在正文中。');}
        else if(act==='copy'){await navigator.clipboard.writeText(preview.body);info('已复制正文。');}
        else if(act==='media'){await importMedia();}
      }catch(e){if(act==='inspect'||act==='fill')reset();info(e.message||String(e));}finally{busy=false;paintBusy();}
    });
    dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
    dialog.addEventListener('close',()=>{dialog.remove();refresh();},{once:true});dialog.showModal();paintBusy();history();
    call('preview').then(v=>{if(!dialog.open)return;preview=v;body.value=v.text;mode();paintBusy();}).catch(e=>info(e.message));
  }
  window.OfficialShot={open};
})();
