(function(){
  'use strict';
  let active;
  const labels={PENDING:'等待中',RUNNING:'进行中',SUCCEEDED:'已完成',FAILED:'失败',CANCELED:'已取消'};
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const opt=(v,t,on=false)=>'<option value="'+esc(v)+'" '+(on?'selected':'')+'>'+esc(t)+'</option>';
  function close(){if(active){clearInterval(active.timer);active=null;}}
  async function call(s,path,method,body){return (await s.api.req('/api/cli/'+path,body?s.api.json(method,body):{})).json();}
  function current(s){return s.config?.providers.find(x=>x.id===s.provider);}
  async function reload(s,paint=true){
    const config=await call(s,'config');
    if(active!==s)return;
    s.config=config;if(!current(s))s.provider=config.providers[0]?.id;
    if(paint)render(s);else jobs(s);
  }
  async function upload(s,input){
    const arr=[];
    for(const f of Array.from(input?.files||[])){
      const data=await(await s.api.req('/api/media',{method:'POST',headers:{'Content-Type':f.type||'application/octet-stream'},body:f})).json();
      arr.push(data.url);
    }
    return arr;
  }
  function render(s){
    const c=current(s);if(!c){s.root.textContent='尚无可用的官方 CLI 适配器。';return;}
    const neo=c.id==='neowow';
    s.root.innerHTML=`<div class="page-head"><div><h1>官方 CLI 渠道</h1><p>在独立工作区使用自己的官方账号，提交生成后按各平台规则消耗积分。</p></div></div><div class="split-layout"><section class="panel"><form class="formgrid" data-cli-settings><label class="field">渠道<select name="provider">${s.config.providers.map(x=>opt(x.id,x.name,x===c)).join('')}</select></label><p class="muted">${esc(c.available?'已找到本机客户端。':'请选择已安装的官方客户端路径。')} ${esc((c.modes||[]).join(' · '))}</p>
    <label class="field">官方客户端路径<input name="path" value="${esc(c.path||'')}" placeholder="${esc(c.detectedPath||c.resolvedPath||'留空自动查找本机安装')}" autocomplete="off"></label>
    ${neo?`<label class="field">Neowow API Key<input name="apiKey" type="password" autocomplete="new-password" placeholder="${c.hasKey?'已保存，留空沿用':'填入自己的官方密钥'}"></label><label class="field">画布 ID<input name="canvasId" value="${esc(c.canvasId||'')}" placeholder="留空可创建专用独立画布"></label><label class="field">图像质量<input name="imageQuality" value="${esc(c.imageQuality||'')}" placeholder="依官方模型要求填写，选填"></label>`:''}
    ${['image','video'].map(kind=>`<label class="field">${kind==='image'?'图像':'视频'}模型<input name="${kind}Model" value="${esc(c[kind+'Model']||'')}" list="cli-${kind}-models" placeholder="官方模型名或默认模型"><datalist id="cli-${kind}-models"></datalist></label><div><button type="button" class="btn" data-cli-models="${kind}">查看可用${kind==='image'?'图像':'视频'}模型</button></div>`).join('')}
    <label><input type="checkbox" name="imageDefault" ${s.config.imageDefault===c.id?'checked':''}> 作为默认图像渠道</label><label><input type="checkbox" name="videoDefault" ${s.config.videoDefault===c.id?'checked':''}> 作为默认视频渠道</label><div class="actions"><button class="btn primary">保存渠道设置</button>${neo?'':'<button type="button" class="btn" data-cli-login>打开官方登录窗口</button>'}</div><p class="muted">${neo?'可在 Neowow 官方用户中心的 CLI 页生成 API Key。':'即梦及小云雀登录由各自的官方客户端完成。若官方要求网页确认，请按窗口指引操作。'} 网页端专属的画布编辑和 Agent 浏览器操作可在官方页面使用。</p></form></section>
    <section class="panel"><h2>手动提交任务</h2><form data-cli-generate class="formgrid"><label class="field">任务类型<select name="kind"><option value="image">生成图片</option><option value="video">生成视频</option></select></label>${!neo?`<label class="field" data-mode-row hidden>视频模式<select name="mode"><option value="auto">文生视频 / 自动按参考生成</option><option value="reference">全能／多媒体参考</option>${c.id==='dreamina'?'<option value="multiframe">多帧叙事（每行一条过渡说明）</option>':'<option value="short-drama">短剧 Agent（文字指令）</option>'}</select></label>`:''}<label class="field">提示词<textarea name="prompt" rows="4" maxlength="12000" required></textarea></label>
    <label class="field" data-ref-row>本机参考图<input name="images" type="file" accept="image/png,image/jpeg,image/webp" multiple></label><small class="muted">图片按选择顺序提交。首尾帧视频请依次选择开场与结束画面。</small>
    <div class="actions"><label class="field">画幅<select name="ratio"><option>16:9</option><option>9:16</option><option>1:1</option></select></label><label class="field" data-seconds-row hidden>秒数<input type="number" name="duration" value="5" min="1" max="30" step="1"></label></div>
    ${!neo?'<div data-extra-row hidden><label class="field">视频参考<input type="file" name="videos" accept="video/mp4,video/webm" multiple></label><label class="field">声音参考<input type="file" name="audio" accept="audio/*" multiple></label></div>':''}<button class="btn primary">提交到 ${esc(c.name)}</button></form></section></div><section class="panel section-gap"><div class="section-title"><h2>本机 CLI 任务</h2><button type="button" class="btn" data-cli-refresh>刷新列表</button></div><div data-cli-jobs></div></section>`;
    const get=q=>s.root.querySelector(q),settings=get('[data-cli-settings]'),gen=get('[data-cli-generate]');
    settings.elements.provider.onchange=e=>{s.provider=e.target.value;render(s);};
    settings.onsubmit=async e=>{
      e.preventDefault();const btn=e.submitter;btn.disabled=true;
      try{const f=Object.fromEntries(new FormData(settings));f.imageDefault=settings.elements.imageDefault.checked;f.videoDefault=settings.elements.videoDefault.checked;if(!f.apiKey)delete f.apiKey;
        await call(s,'config','PUT',f);if(active===s){await reload(s);s.api.notify('官方 CLI 渠道设置已保存。');}
      }catch(error){s.api.notify(error.message);}finally{btn.disabled=false;}
    };
    get('[data-cli-login]')?.addEventListener('click',async e=>{const btn=e.currentTarget;btn.disabled=true;try{const r=await call(s,'login','POST',{provider:c.id});s.api.notify(r.message);}catch(err){s.api.notify(err.message);}finally{btn.disabled=false;}});
    for(const el of s.root.querySelectorAll('[data-cli-models]'))el.onclick=async()=>{
      try{el.disabled=true;const k=el.dataset.cliModels,r=await call(s,'models','POST',{provider:c.id,kind:k});const options=(r.models||[]).map(x=>typeof x==='string'?{id:x,name:x}:x);
        if(!options.length)return s.api.notify('当前官方 CLI 未列出可用模型。');
        const d=get('#cli-'+k+'-models');if(!d)return;d.innerHTML=options.map(x=>opt(x.id,x.name||x.id)).join('');
        const i=settings.elements[k+'Model'];i.focus();try{i.showPicker();}catch{}s.api.notify('已读取 '+options.length+' 个模型，可从输入框选择。');
      }catch(err){s.api.notify(err.message);}finally{el.disabled=false;}
    };
    function adjust(){const isVideo=gen.elements.kind.value==='video',short=isVideo&&gen.elements.mode?.value==='short-drama';
      get('[data-seconds-row]').hidden=!isVideo||short;get('[data-ref-row]').hidden=short;
      if(get('[data-mode-row]'))get('[data-mode-row]').hidden=!isVideo;
      if(get('[data-extra-row]'))get('[data-extra-row]').hidden=!isVideo||short||gen.elements.mode?.value==='multiframe';
    }
    gen.elements.kind.onchange=adjust;if(gen.elements.mode)gen.elements.mode.onchange=adjust;adjust();
    gen.onsubmit=async e=>{
      e.preventDefault();const btn=e.submitter;btn.disabled=true;
      try{const kind=gen.elements.kind.value,mode=kind==='video'?gen.elements.mode?.value||'auto':'auto',isDrama=mode==='short-drama';
        const data={provider:c.id,kind,mode,prompt:gen.elements.prompt.value.trim(),ratio:gen.elements.ratio.value,duration:Number(gen.elements.duration.value),referenceImages:isDrama?[]:await upload(s,gen.elements.images)};
        if(kind==='video'&&!neo&&!isDrama&&mode!=='multiframe'){data.referenceVideos=await upload(s,gen.elements.videos);data.referenceAudio=await upload(s,gen.elements.audio);}
        await call(s,'jobs','POST',data);if(active===s){s.api.notify('任务已保存，可在下方查看进度。');await reload(s,false);}
      }catch(err){s.api.notify(err.message);}finally{btn.disabled=false;}
    };
    get('[data-cli-refresh]').onclick=()=>reload(s,false).catch(e=>s.api.notify(e.message));jobs(s);
  }
  function jobs(s){
    const area=s.root.querySelector('[data-cli-jobs]');if(!area)return;
    const names=Object.fromEntries(s.config.providers.map(p=>[p.id,p.name]));
    area.innerHTML=(s.config.jobs||[]).map(job=>{
      const url=s.api.assetUrl(job.url),when=job.createdAt?new Date(job.createdAt*1000).toLocaleString():'';
      return `<article class="panel section-gap"><div class="section-title"><h3>${esc(names[job.provider]||job.provider)} · ${job.kind==='image'?'图片':'视频'}</h3><small>${esc(labels[job.status]||job.status)}</small></div><small class="muted">${esc(when)}</small>${job.message?`<p>${esc(job.message)}</p>`:''}${url?(job.kind==='image'?`<img alt="生成结果" src="${esc(url)}" style="display:block;max-width:100%;max-height:240px">`:`<video controls preload="metadata" src="${esc(url)}" style="display:block;max-width:100%;max-height:240px"></video>`):''}<div class="actions">${job.needsConfirmation?`<button class="btn primary" data-cli-confirm="${esc(job.id)}">确认提交并使用官方积分</button>`:['RUNNING','PENDING'].includes(job.status)?`<button class="btn" data-cli-poll="${esc(job.id)}">查询并下载结果</button>`:''}${url?`<a class="btn" download href="${esc(url)}">保存本地文件</a>`:''}</div></article>`;
    }).join('')||'<p class="muted">本机尚未提交官方 CLI 任务。</p>';
    for(const b of area.querySelectorAll('button'))b.onclick=async()=>{
      b.disabled=true;try{if(b.dataset.cliConfirm)await call(s,'confirm','POST',{id:b.dataset.cliConfirm});else await call(s,'jobs/'+encodeURIComponent(b.dataset.cliPoll));if(active===s)await reload(s,false);}catch(err){s.api.notify(err.message);}finally{b.disabled=false;}
    };
  }
  function open(root,api){
    close();const s=active={root,api,provider:'dreamina',cycle:0};root.innerHTML='<p>正在读取本机 CLI 渠道…</p>';
    reload(s).catch(e=>{if(active===s)root.textContent=e.message;});
    s.timer=setInterval(async()=>{
      if(active!==s||s.refreshing||document.hidden)return;
      const pending=(s.config?.jobs||[]).filter(j=>['PENDING','RUNNING'].includes(j.status)&&!j.needsConfirmation);
      if(!pending.length)return;s.refreshing=true;
      try{const job=pending[s.cycle++%pending.length];const now=await call(s,'jobs/'+encodeURIComponent(job.id));if(active===s&&(now.status!==job.status||now.url!==job.url||now.message!==job.message))await reload(s,false);}
      catch{}finally{s.refreshing=false;}
    },12000);
  }
  window.CliDesk={open,close};
})();

