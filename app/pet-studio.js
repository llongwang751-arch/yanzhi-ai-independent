(function PetStudioDesk(){
  'use strict';
  const rows=[['idle','待命'],['running-right','向右移动'],['running-left','向左移动'],['waving','挥手'],['jumping','庆祝'],['failed','受挫'],['waiting','等待确认'],['running','专注工作'],['review','审阅'],['happy','开心互动'],['sleeping','睡觉陪伴'],['eating','吃东西'],['surprised','惊喜反应'],['special','隐藏彩蛋'],['petting','摸头反馈'],['gift','收到礼物'],['comfort','委屈安慰'],['signature','专属动作'],['inputting','键鼠联动']];
  const labels={queued:'等待',generating:'请求中',local:'本地动作',model:'模型动作',fallback:'本地备用'};
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function open(parent,a,onInstalled,{inline=false}={}){
    const root=document.createElement('section');root.className='pet-studio';parent.replaceChildren(root);
    const prefs=a.state.settings.companionDesk||={};
    let referenceFile=null,preview='',busy=false,timer=0,last=null,requestId=null;
    const $=sel=>root.querySelector(sel),notify=msg=>{$('[data-message]').textContent=msg;};
    root.innerHTML=`<style>.pet-studio{color:var(--ink);width:100%}.pet-studio [hidden]{display:none!important}.pet-studio h3{margin:0 0 8px}.pet-studio fieldset{border:1px solid var(--line);border-radius:8px;padding:10px;margin:10px 0}.pet-studio .ps-row{display:flex;justify-content:space-between;align-items:center;gap:9px;flex-wrap:wrap;margin:8px 0}.pet-studio p,.pet-studio small{color:var(--muted);font-size:12px}.pet-studio label{font-size:13px}.pet-studio .ps-field{display:grid;gap:5px;margin:8px 0}.pet-studio input[type=text],.pet-studio select,.pet-studio input[type=number]{border:1px solid var(--line);border-radius:6px;padding:8px;background:var(--paper);color:var(--ink);font:inherit;max-width:100%}.pet-studio input[type=file]{max-width:100%}.pet-studio .ps-rows{display:grid;grid-template-columns:repeat(auto-fit,minmax(122px,1fr));gap:4px}.pet-studio .ps-row-result{display:grid;grid-template-columns:1fr auto;align-items:center;padding:3px 6px;border-bottom:1px solid var(--line);font-size:12px;gap:6px}.pet-studio .ps-row-result small{grid-column:1/-1;overflow-wrap:anywhere}.pet-studio .ps-results{max-height:210px;overflow:auto}.pet-studio button{cursor:pointer}.pet-studio progress{width:100%;accent-color:var(--accent)}.pet-studio [data-preview]{width:70px;height:70px;object-fit:contain;border:1px solid var(--line);border-radius:8px;background:var(--nav)}.pet-studio .ps-cost{border-left:3px solid var(--accent);padding-left:10px}</style>
      <div data-form><h3>从立绘制作动画桌宠</h3><div class="ps-row"><label class="ps-field">参考 PNG<input type="file" accept="image/png,.png" data-source></label><img data-preview hidden alt="待制作立绘"></div><p>透明或纯色背景、四周留白的全身图最适合。动作图集共有 19 行。</p>
      <label class="ps-field">角色名称<input type="text" data-name maxlength="32" autocomplete="off" placeholder="给新伙伴起一个名字"></label>
      <label class="ps-field">动作制作方式<select data-mode><option value="local">本机动作 · 免费</option><option value="model">用图像模型绘制选中的动作</option></select></label>
      <fieldset data-cloud hidden><legend>选择模型要绘制的动作</legend><small data-channel>正在读取当前图像渠道…</small><div class="ps-row"><button type="button" data-all class="cq-btn">全选</button><button type="button" data-none class="cq-btn">清空</button></div><div class="ps-rows">${rows.map(([key,name])=>`<label><input type="checkbox" data-action="${key}"> ${name}</label>`).join('')}</div><p class="ps-cost" data-cost></p><label><input type="checkbox" data-approve> 我已核对以上动作、请求次数和当前渠道的收费规则</label></fieldset>
      <div class="ps-row"><small data-note>本机动作仅使用上传的立绘，无需模型。</small><button type="button" class="cq-btn cq-primary" data-start>制作桌宠</button></div></div>
      <div data-progress hidden><div class="ps-row"><h3 data-title></h3><b data-percent></b></div><progress max="100" value="0"></progress><p role="status" data-summary></p><div class="ps-results" data-results></div><div class="ps-row"><button type="button" class="cq-btn" data-another hidden>继续制作</button><button type="button" class="cq-btn cq-primary" data-use hidden>使用新角色</button></div></div><p role="status" aria-live="polite" data-message></p>`;
    if(inline){
      const form=$('[data-form]'),mode=$('[data-mode]').closest('label'),cloud=$('[data-cloud]'),note=$('[data-note]'),start=$('[data-start]'),file=$('[data-source]'),name=$('[data-name]'),image=$('[data-preview]');
      const extra=document.createElement('details');extra.className='studio-extra';extra.innerHTML='<summary>动作制作方式</summary>';
      extra.append(mode,cloud,note);
      form.innerHTML='<div class="studio-reference"><button class="reference-picker" type="button"><span>选择角色图</span></button><div class="studio-fields"><label><span>名字</span></label><label><span>风格</span><select data-style><option value="auto">自动匹配</option><option value="pixel">像素</option><option value="plush">毛绒</option><option value="clay">黏土</option><option value="sticker">贴纸</option><option value="flat-vector">扁平矢量</option><option value="3d-toy">3D 玩具</option><option value="painterly">绘本</option></select></label></div></div><div class="studio-actions"></div>';
      form.querySelector('.studio-fields label').append(name);name.placeholder='新伙伴';file.hidden=true;
      const picker=form.querySelector('.reference-picker');picker.append(image);form.append(file);picker.onclick=()=>file.click();
      start.className='hub-primary-button';start.textContent='生成原本造型的十九套动作并安装';start.disabled=true;form.querySelector('.studio-actions').append(start);form.append(extra);
      const ready=()=>{start.disabled=!name.value.trim()||!file.files[0]};name.addEventListener('input',ready);file.addEventListener('change',()=>{queueMicrotask(ready);picker.querySelector('span').hidden=!!file.files[0]});
      $('[data-style]').onchange=()=>{if($('[data-style]').value!=='auto'){extra.open=true;$('[data-mode]').value='model';chooseAll(true)}};
    }
    const checkboxes=[...root.querySelectorAll('[data-action]')];
    function costs(){
      if(inline&&$('[data-mode]').value==='local')$('[data-style]').value='auto';
      const selected=checkboxes.filter(el=>el.checked),cloud=$('[data-mode]').value==='model';$('[data-cloud]').hidden=!cloud;$('[data-approve]').checked=false;
      $('[data-cost]').textContent=`每个勾选动作发送一次参考图，最多 ${selected.length} 次图像请求；其余 ${19-selected.length} 行使用本机动作。渠道未提供统一单价，金额或积分以你在该渠道看到的报价为准。遇到失败保留本地动作，不追加请求。`;
      $('[data-note]').textContent=cloud?'已选收费请求需先确认。':'本机动作仅使用上传的立绘，无需模型。';
    }
    function chooseAll(value){checkboxes.forEach(el=>el.checked=value);costs();}
    $('[data-all]').onclick=()=>chooseAll(true);$('[data-none]').onclick=()=>chooseAll(false);$('[data-mode]').onchange=costs;checkboxes.forEach(el=>el.onchange=costs);costs();
    $('[data-source]').onchange=e=>{const f=e.target.files[0];if(preview)URL.revokeObjectURL(preview);preview='';referenceFile=null;$('[data-preview]').hidden=true;if(!f)return;if(f.type!=='image/png'&&!/\.png$/i.test(f.name))return notify('请选择 PNG 图片。');referenceFile=f;preview=URL.createObjectURL(f);$('[data-preview]').src=preview;$('[data-preview]').hidden=false;if(!$('[data-name]').value)$('[data-name]').value=f.name.replace(/\.png$/i,'').slice(0,32);requestId=null;notify('');};
    function show(job){
      last=job;$('[data-form]').hidden=true;$('[data-progress]').hidden=false;$('[data-title]').textContent=job.name+' · 制作进度';$('[data-percent]').textContent=job.progress+'%';$('progress').value=job.progress;
      const done=job.status!=='running',fallback=job.rows.filter(r=>r.status==='fallback').length;
      $('[data-summary]').textContent=job.status==='failed'?job.error:done?`19 组动作已安装，其中 ${fallback} 行使用本地备用动作。`:`已发起 ${job.requestedCalls} / ${job.maxCalls} 次图像请求。关闭此面板后，制作可在工作台继续。`;
      $('[data-results]').innerHTML=job.rows.map(r=>`<div class="ps-row-result"><span>${esc(r.label)} · ${r.frames} 帧</span><b>${esc(labels[r.status]||r.status)}</b>${r.status==='fallback'?`<small>${esc(r.message)}</small>`:''}</div>`).join('');
      $('[data-use]').hidden=job.status!=='succeeded';$('[data-another]').hidden=!done;
    }
    async function poll(id){
      if(!root.isConnected)return;
      try{const job=await(await a.req('/api/pet/studio/jobs/'+encodeURIComponent(id))).json();if(!root.isConnected)return;show(job);notify('');if(job.status==='running')timer=setTimeout(()=>poll(id),850);}
      catch(error){if(!root.isConnected)return;notify(error.message);if(error.status===404){delete prefs.studioLastJob;await a.save().catch(()=>{});reset();}else timer=setTimeout(()=>poll(id),3000);}
    }
    function reset(){clearTimeout(timer);last=null;requestId=null;busy=false;$('[data-start]').disabled=false;$('[data-form]').hidden=false;$('[data-progress]').hidden=true;$('[data-approve]').checked=false;notify('');}
    $('[data-another]').onclick=()=>{delete prefs.studioLastJob;a.save().catch(()=>{});reset();};
    $('[data-use]').onclick=async()=>{if(!last?.role)return;const button=$('[data-use]');button.disabled=true;try{await onInstalled?.(last.role);}catch(e){notify(e.message);button.disabled=false;}};
    $('[data-start]').onclick=async()=>{
      if(busy)return;const name=$('[data-name]').value.trim(),mode=$('[data-mode]').value,actions=mode==='model'?checkboxes.filter(e=>e.checked).map(e=>e.dataset.action):[];
      if(!name||!referenceFile)return notify('请填写角色名称并选择 PNG 立绘。');if(mode==='model'&&(!actions.length||!$('[data-approve]').checked))return notify('请选择要绘制的动作，核对请求数并勾选收费确认。');
      busy=true;$('[data-start]').disabled=true;notify('正在上传立绘…');
      try{
        const upload=await(await a.req('/api/media',{method:'POST',headers:{'Content-Type':'image/png'},body:referenceFile})).json();if(!root.isConnected)return;
        const style=$('[data-style]')?.value||'auto';const fingerprint=JSON.stringify([name,upload.url,mode,actions,style]);if(requestId?.key!==fingerprint)requestId={key:fingerprint,id:crypto.randomUUID()};
        const payload={requestId:requestId.id,name,reference:upload.url,mode,style,actions,confirmedCalls:actions.length};
        const job=await(await a.req('/api/pet/studio/jobs',a.json('POST',payload))).json();prefs.studioLastJob=job.id;await a.save().catch(()=>{});if(!root.isConnected)return;show(job);notify('');if(job.status==='running')timer=setTimeout(()=>poll(job.id),450);
      }catch(error){if(root.isConnected)notify(error.message);}finally{busy=false;if(root.isConnected)$('[data-start]').disabled=false;}
    };
    a.req('/api/ai/config').then(v=>v.json()).then(cfg=>{if(root.isConnected)$('[data-channel]').textContent='当前图像渠道：'+(cfg.imageDefaultPlugin||cfg.imageEffectiveModel||cfg.imageModel||'尚未配置');}).catch(()=>{if(root.isConnected)$('[data-channel]').textContent='未读取到图像渠道，可先使用本机动作。';});
    if(prefs.studioLastJob){$('[data-form]').hidden=true;notify('正在查看上一次制作…');poll(prefs.studioLastJob);}
    const stop=new MutationObserver(()=>{if(!root.isConnected){stop.disconnect();clearTimeout(timer);if(preview)URL.revokeObjectURL(preview);}});stop.observe(document.body,{childList:true,subtree:true});
    return root;
  }
  window.PetStudioUI={open};
})();
