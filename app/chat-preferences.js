(function(){
  'use strict';
  const fallback='你是中文漫剧创作助手。请给出具体可执行的建议。';
  const styles=['完整','简洁','平衡','详细'];
  const responseStyle={完整:'逐项完成用户提出的要求。',简洁:'言简意赅，优先回答核心问题。',平衡:'给出清晰结论和必要的解释。',详细:'充分说明步骤、依据和例子。'};
  function system(s,c,prompt){
    const selected=styles.find(k=>prompt.startsWith('/'+k))||c.responseStyle||'完整';
    const preset=s.chatPresets?.find(p=>p.id===c.promptId);
    return [preset?.content||s.chatSystem||fallback,responseStyle[selected],c.memory??s.chatMemory,c.summary,
      ...(c.localSkills||[]).filter(v=>v.enabled).map(v=>'用户启用的技能 '+v.name+'\n'+v.content)].filter(Boolean).join('\n\n');
  }
  async function compress(a,c){
    const offset=Number(c.compressedCount)||0,end=c.messages.length-8;
    if(end<=offset)throw Error('最近八条消息会保留；目前没有更早的内容可压缩。');
    const records=c.messages.slice(offset,end);
    const r=await(await a.req('/api/ai/chat',a.json('POST',{requestId:crypto.randomUUID(),messages:[
      {role:'system',content:'把较早的对话整理为中文长期摘要。保留用户的创作目标、明确的设定和待办。'},
      {role:'user',content:((c.summary||'')+'\n'+records.map(m=>m.role+'：'+m.content).join('\n')).slice(-56000)}]}))).json();
    if((c.compressedCount||0)!==offset)throw Error('摘要已更新，请重新查看。');
    c.summary=r.text;c.compressedCount=end;
  }
  function open(root,a,c,handlers){
    const old=root.querySelector('.chat-settings-panel');if(old){old.remove();return}
    const s=a.state.settings,shell=root.querySelector('.chat-workspace'),panel=document.createElement('aside');
    panel.className='chat-settings-panel open';panel.setAttribute('aria-label','对话设置');shell.append(panel);
    const esc=a.esc;
    const title=(label,sub,icon)=>'<div class="chat-setting-title"><span>'+a.icon(icon)+'</span><div><b>'+label+'</b><small>'+sub+'</small></div></div>';
    const button=(name,label)=>'<button type="button" data-pref="'+name+'">'+label+'</button>';
    function draw(){
      const skills=c.localSkills||[],presets=s.chatPresets||[],preset=presets.find(p=>p.id===c.promptId);
      panel.innerHTML='<header><div><span>CHAT SETTINGS</span><b>对话设置</b></div>'+button('close','×')+'</header><div class="chat-settings-scroll">'+
        '<section class="chat-setting-card">'+title('提示词预设','每轮聊天自动使用','adjustments')+'<select class="chat-setting-select" aria-label="提示词预设" data-field="preset"><option value="">默认提示词</option>'+presets.map(p=>'<option value="'+esc(p.id)+'" '+(p.id===c.promptId?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select><div class="chat-prompt-preview"><p>'+esc(preset?.content||s.chatSystem||fallback)+'</p><div>'+button('edit','编辑')+button('new','新建')+(preset?button('remove','删除'):'')+'</div></div></section>'+
        '<section class="chat-setting-card">'+title('本地 Skill',skills.filter(x=>x.enabled).length+' 个已在本对话启用','folder')+'<div class="chat-skill-import-actions">'+button('zip','技能包')+button('folder','文件夹')+'<input data-file="zip" type="file" accept=".zip,.skill" hidden><input data-file="folder" type="file" webkitdirectory multiple hidden></div><div class="chat-skill-list">'+skills.map(x=>'<label class="chat-setting-row"><span><b>'+esc(x.name)+'</b></span><input type="checkbox" data-skill="'+esc(x.id)+'" '+(x.enabled?'checked':'')+'></label>').join('')+'</div></section>'+
        '<section class="chat-setting-card">'+title('模型与回答','当前对话独立配置','settings')+'<label class="chat-field-label">主模型</label><div class="chat-setting-buttons">'+button('models',esc(ModelDesk.label(handlers.routing)))+button('connection','模型连接')+'</div><label class="chat-field-label">回答方式</label><div class="chat-style-switch four">'+styles.map(k=>'<button data-style="'+k+'" class="'+(k===(c.responseStyle||'完整')?'active':'')+'">'+k+'</button>').join('')+'</div><label class="chat-range-label"><span>创造力</span><b data-temp>'+Math.round((c.temperature??.7)*100)+'%</b></label><input aria-label="创造力" data-field="temperature" type="range" min="0" max="1.2" step=".05" value="'+(c.temperature??.7)+'"></section>'+
        '<section class="chat-setting-card">'+title('上下文与记忆','当前会话的长期摘要','messages')+'<div class="chat-memory-stats"><span><b>'+c.messages.length+'</b>消息</span><span><b>'+(c.compressedCount||0)+'</b>已压缩</span></div><textarea class="control" data-field="memory" aria-label="长期记忆" placeholder="输入这次创作需要一直记住的设定" rows="3">'+esc(c.memory??s.chatMemory??'')+'</textarea>'+(c.summary?'<p class="muted">'+esc(c.summary)+'</p>':'')+'<div class="chat-setting-buttons">'+button('compress','立即压缩')+button('clear','清除记忆')+'</div></section>'+
        '<section class="chat-setting-card">'+title('整理与数据','对话操作及本机数据','folder')+'<div class="chat-setting-buttons">'+button('export','导出对话')+button('guide','漫剧入门')+'</div></section></div>';
    }
    draw();
    panel.oninput=e=>{if(e.target.dataset.field==='temperature')panel.querySelector('[data-temp]').textContent=Math.round(e.target.value*100)+'%'};
    panel.onchange=async e=>{
      try{
        const x=e.target,file=x.files?.[0];
        if(x.dataset.field==='preset')c.promptId=x.value;
        if(x.dataset.field==='memory')c.memory=x.value.trim().slice(0,16000);
        if(x.dataset.field==='temperature')c.temperature=Number(x.value);
        if(x.dataset.skill){const skill=c.localSkills.find(v=>v.id===x.dataset.skill);if(skill)skill.enabled=x.checked}
        if(file){
          let item;
          if(x.dataset.file==='zip')item=await(await a.req('/api/extensions/skill',{method:'POST',headers:{'Content-Type':'application/zip'},body:file})).json();
          else{
            const doc=[...x.files].filter(f=>f.name.toLowerCase()==='skill.md').sort((a,b)=>a.webkitRelativePath.length-b.webkitRelativePath.length)[0];
            if(!doc||doc.size>120000)throw Error('请选择含有 SKILL.md（不超过 120 KB）的技能文件夹。');
            item={name:doc.webkitRelativePath.split('/')[0],content:await doc.text()};
          }
          (c.localSkills??=[]).push({id:crypto.randomUUID(),name:item.name,content:item.content,enabled:true});
        }
        await handlers.save();draw();
      }catch(error){a.notify(error.message)}
    };
    panel.onclick=async e=>{
      const b=e.target.closest('button');if(!b)return;
      try{
        const op=b.dataset.pref;
        if(b.dataset.style){c.responseStyle=b.dataset.style;await handlers.save();draw();return}
        if(op==='close')return panel.remove();
        if(op==='models')return ModelDesk.choose(a,draw,handlers.routing);
        if(op==='connection')return a.openTool('settings');
        if(op==='guide')return a.guide();
        if(op==='export')return handlers.exportText();
        if(op==='folder'||op==='zip')return panel.querySelector('[data-file="'+op+'"]').click();
        if(op==='compress'){b.disabled=true;try{await compress(a,c)}finally{b.disabled=false}}
        if(op==='clear'){c.summary='';c.memory='';c.compressedCount=0}
        if(op==='remove'){s.chatPresets=(s.chatPresets||[]).filter(x=>x.id!==c.promptId);c.promptId=''}
        if(op==='new'||op==='edit'){
          const p=op==='new'?null:s.chatPresets?.find(x=>x.id===c.promptId);
          const d=a.modal('提示词预设','<form class="formgrid"><label class="field">名称<input class="control" name="name" maxlength="80" required value="'+esc(p?.name||(op==='edit'?'默认提示词':''))+'"></label><label class="field">提示词<textarea name="body" rows="7" required maxlength="12000">'+esc(p?.content||(op==='edit'?(s.chatSystem||fallback):''))+'</textarea></label><button class="btn primary">保存</button></form>');
          d.querySelector('form').onsubmit=async ev=>{ev.preventDefault();const f=ev.target.elements;const next={id:p?.id||crypto.randomUUID(),name:f.name.value.trim(),content:f.body.value.trim()};if(!next.name||!next.content)return;if(p)Object.assign(p,next);else(s.chatPresets??=[]).push(next);c.promptId=next.id;await handlers.save();d.close();draw()};return;
        }
        await handlers.save();draw();
      }catch(error){a.notify(error.message)}
    };
  }
  window.ChatPreferences={open,system};
})();