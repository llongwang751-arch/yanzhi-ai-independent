(function SaltChat(){
'use strict';
const pending=new Map(),temporary=[],drafts=new Map(),attachmentDrafts=new Map(),quoteDrafts=new Map();
let repaint=null,hotkey=null;
function close(){repaint=null;if(hotkey)document.removeEventListener('keydown',hotkey);hotkey=null}
function open(root,a){
 const s=a.state.settings;s.chats??=[];let current=s.chats.find(c=>c.id===s.currentChat&&(c.status||'active')==='active')||null;
 let edit=null,versionsId='',scrollTarget='',sendFromHistory=null;
 let tab='active',filter='',mode='text',size='1024x1024',collapsed=matchMedia('(max-width:900px)').matches;
 const q=sel=>root.querySelector(sel),icon=a.icon,esc=a.esc;
 const routing=c=>c?(c.modelPreferences??={chatModelId:s.chatModelId||'',chatCompareIds:[...(s.chatCompareIds||[])]}):s;
 const records=()=>[...temporary,...s.chats],save=()=>a.save().catch(e=>a.notify(e.message));
 function select(c){edit=null;versionsId='';current=c;s.currentChat=c&&!c.temp?c.id:'';tab=c?.status||'active';draw();save()}
 function create(temp=false,render=true){const c={id:crypto.randomUUID(),title:'新对话',messages:[],status:'active',temp,modelPreferences:{chatModelId:s.chatModelId||'',chatCompareIds:[...(s.chatCompareIds||[])]}};(temp?temporary:s.chats).unshift(c);if(render)select(c);return c}
 function preferences(){
  if(!current){current=create(false,false);s.currentChat=current.id;save()}
  ChatPreferences.open(root,a,current,{routing:routing(current),refresh:draw,save,exportText:()=>a.download(new Blob([current.messages.map(m=>m.content).join('\n\n')],{type:'text/plain;charset=utf-8'}),current.title+'.txt')});
 }

 function menu(c){let moves=(c.status||'active')==='active'?[['archive','archive','归档'],['trash','trash','移入回收站']]:[['restore','folder','恢复到对话']];const dialog=a.modal(c.title,[['rename','pencil','重命名'],['copy','folders','复制对话'],['export','download','导出对话'],...moves].map(x=>a.choice(...x)).join(''));a.handleChoices(k=>{if(k==='rename'){a.modal('重命名对话',`<form class="formgrid"><input autofocus required class="control" maxlength="120" value="${esc(c.title)}"><button class="btn primary">保存</button></form>`);dialog.querySelector('form').onsubmit=e=>{e.preventDefault();c.title=e.target.querySelector('input').value.trim()||'新对话';save();draw();dialog.close()};return}if(k==='export')a.download(new Blob([c.messages.map(m=>(m.role==='user'?'你':'助手')+'\n'+m.content).join('\n\n')],{type:'text/plain;charset=utf-8'}),c.title+'.txt');else if(k==='copy'){const duplicate=create(false,false);duplicate.messages=structuredClone(c.messages);duplicate.modelPreferences=structuredClone(routing(c));duplicate.title=c.title+' · 副本';select(duplicate)}else{c.status={archive:'archived',trash:'trash',restore:'active'}[k];if(c===current){current=null;s.currentChat=''}save();draw()}dialog.close()})}
 function lists(){
  const list=q('#chat-list');list.replaceChildren();
  const rows=records().filter(c=>(c.status||'active')===tab&&(!filter||[c.title,...c.messages.map(m=>m.content)].join(' ').toLowerCase().includes(filter.toLowerCase()))).sort((x,y)=>Number(!!y.pinned)-Number(!!x.pinned));
  q('[data-chat-count]').textContent=rows.length;
  for(const c of rows){
   const item=document.createElement('div');item.className='chat-thread-item'+(c===current?' active':'');item.tabIndex=0;item.setAttribute('role','button');
   item.innerHTML='<span class="chat-thread-icon">'+icon('messages')+'</span><span class="chat-thread-copy"><b>'+esc(c.title)+'</b><small>'+(c.temp?'临时 · ':'')+c.messages.length+' 条消息</small></span><span class="chat-thread-actions"><button data-pin aria-label="置顶" title="置顶">⌁</button><button data-more aria-label="对话操作" title="更多操作">⋯</button></span>';
   item.onclick=e=>{if(e.target.closest('[data-pin]')){c.pinned=!c.pinned;save();lists()}else if(e.target.closest('[data-more]'))menu(c);else select(c)};item.onkeydown=e=>{if(e.target===item&&e.key==='Enter')select(c)};list.append(item);
  }
  if(!rows.length)list.innerHTML='<div class="chat-list-empty">这里还没有对话</div>';
 }

 function clearSummaryIfNeeded(c,index){if(index<(c.compressedCount||0)){c.compressedCount=0;c.summary=''}}
 function branch(c,index){
   const copy=create(!!c.temp,false);
   for(const key of ['modelPreferences','temperature','responseStyle','memory','localSkills','promptId','summary','compressedCount'])if(c[key]!==undefined)copy[key]=structuredClone(c[key]);
   copy.messages=structuredClone(c.messages.slice(0,index+1));copy.title=c.title+' · 分支';copy.parentId=c.id;
   clearSummaryIfNeeded(copy,copy.messages.length);return copy;
 }
 async function copyText(text){if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(String(text||''));else throw Error('浏览器未允许复制。');a.notify('已复制')}
 function draw(){const c=current,busy=!!c&&pending.has(c.id);root.innerHTML=`<section class="chat-workspace chat-v2 ${collapsed?'local-history-hidden':''}"><aside class="chat-history ${collapsed?'collapsed':''}"><div class="chat-history-head"><button class="chat-brand-button" id="chat-fold"><span class="chat-brand-orb"><img alt="" src="/assets/ui/avatar.png"></span><span><b>盐值AI Chat</b><small>LOCAL INTELLIGENCE</small></span></button><div class="chat-new-row"><button class="chat-new-button" id="chat-new">${icon('plus')}<span>新建对话</span><kbd>Ctrl N</kbd></button><button class="chat-temp-button" id="chat-temp" title="临时聊天">◷</button></div></div><label class="chat-search">${icon('search')}<input id="chat-search" placeholder="搜索所有对话和消息" value="${esc(filter)}"></label><div class="chat-status-tabs">${[['active','对话'],['archived','归档'],['trash','回收站']].map(([id,text])=>`<button data-chat-tab="${id}" class="${tab===id?'active':''}">${text}</button>`).join('')}</div><div class="chat-history-label"><span>${tab==='active'?'最近对话':tab==='archived'?'已归档':'已删除'}</span><b data-chat-count></b></div><div class="chat-thread-list" id="chat-list"></div><div class="chat-history-foot"><div class="chat-database-state"><span>${icon('database')}</span><div><b>本地片库</b><small>对话已自动保存到本机</small></div><i></i></div></div></aside>
 <section class="chat-stage"><header class="chat-topbar"><div class="chat-topbar-left"><button ${collapsed?'':'hidden'} class="chat-icon-button" aria-label="切换对话列表" id="chat-unfold">${icon('messages')}</button><div class="chat-title-block"><div><span class="chat-live-dot"></span><small>${c?.temp?'临时聊天':busy?'正在生成':'已保存到本地'}</small></div><h2>${esc(c?.title||'盐值AI Chat')}</h2></div></div><div class="chat-topbar-tools"><div class="chat-model-select"><span class="chat-model-spark">✦</span><button class="btn" id="chat-models">${ModelDesk.label(routing(c))}</button></div>${SaltChatTools.context(c)}<button class="chat-icon-button" aria-label="搜索当前对话" id="chat-find">${icon("search")}</button><button class="chat-icon-button" aria-label="对话设置" id="chat-prefs">${icon('settings')}</button></div></header>
 <div class="chat-inline-search" hidden>${icon("search")}<input aria-label="搜索当前对话" placeholder="搜索当前对话"><span data-count>0 / 0</span><button data-prev aria-label="上一个结果">↑</button><button data-next aria-label="下一个结果">↓</button><button data-close aria-label="关闭搜索">×</button></div><div class="chat-conversation" id="chat-scroll">${!c?.messages.length?`<div class="chat-welcome"><div class="chat-hero-orb"><div class="chat-orb-core"><img src="/assets/ui/avatar.png" alt=""></div><i class="orbit orbit-a"></i><i class="orbit orbit-b"></i><i class="orbit orbit-c"></i></div><div class="chat-welcome-copy"><span class="chat-kicker">${c?'盐值AI CHAT · READY':'PRIVATE · LOCAL · YOURS'}</span><h1>${c?'有什么想聊的？':'开始一段新的对话'}</h1><p>${c?'可以直接提问、深入讨论、读取附件，或者切换图片模式生成画面。':'对话、提示词、分支和长期记忆都保存在这台电脑上。'}</p></div>${c?SaltChatTools.starters(a):`<button class="chat-welcome-new" id="chat-start">${icon("plus")} 新建对话</button>`}</div>`:ChatMessages.render(c,a,{edit,versionsId,busy})}</div><footer class="chat-composer-zone"><form class="chat-composer"><div data-quote-draft></div><div class="attach-strip" id="chat-attachments"></div><textarea rows="1" id="chat-input" maxlength="30000" placeholder="${mode==='image'?'描述你想生成的图片…':'输入消息，或使用 /完整 /简洁 /详细 等快捷指令…'}">${esc(drafts.get(c?.id||'')||'')}</textarea><div class="chat-composer-toolbar"><div class="actions"><label class="chat-attach" title="添加图片、文字或 Skill ZIP">＋<input hidden id="chat-file" type="file" multiple accept=".txt,.md,.json,.csv,.zip,image/jpeg,image/png,image/webp"></label><button type="button" id="chat-web" class="chat-query-toggle" aria-pressed="${!!s.chatWebSearch}" ${mode==='image'?'hidden':''}>联网搜索</button><div class="chat-mode-switch"><button type="button" data-mode="text" class="${mode==='text'?'active':''}">对话</button><button type="button" data-mode="image" class="${mode==='image'?'active':''}">图片</button></div>${mode==='image'?`<select aria-label="图片尺寸" id="chat-size">${['1024x1024','1536x1024','1024x1536'].map(x=>`<option ${x===size?'selected':''}>${x}</option>`).join('')}</select>`:''}</div><button class="chat-send" data-busy="${busy}" aria-label="${busy?'停止生成':'发送消息'}">${busy?'停止':icon('send')}</button></div></form><p>Enter 发送 · Shift + Enter 换行 · 消息保存在本机</p></footer></section></section>`;
 lists();q('#chat-new').onclick=()=>create();q('#chat-temp').onclick=()=>create(true);q('#chat-fold').onclick=q('#chat-unfold').onclick=()=>{collapsed=!collapsed;draw()};q('#chat-prefs').onclick=preferences;q('#chat-models').onclick=()=>ModelDesk.choose(a,draw,routing(c)).catch(err=>a.notify(err.message));q('#chat-start')?.addEventListener('click',()=>{if(!current)create();q('#chat-input').focus()});q('#chat-search').oninput=e=>{filter=e.target.value;lists()};root.querySelectorAll('[data-chat-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.chatTab;draw()});root.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;draw()});q('#chat-size')?.addEventListener('change',e=>size=e.target.value);
 const feed=q('#chat-scroll');
 feed.onclick=async event=>{
   const codeBtn=event.target.closest('.chat-code-copy');
   if(codeBtn){try{await copyText(codeBtn.closest('.chat-code-block').querySelector('code').textContent)}catch(e){a.notify(e.message)}return}
   const target=event.target.closest('[data-message-action]');if(!target||target.disabled||!c)return;
   const host=target.closest('[data-message-id]'),m=c.messages.find(v=>v.id===host?.dataset.messageId);if(!m)return;
   const k=target.dataset.messageAction,index=c.messages.indexOf(m);
   try{
     if(k==='copy'){await copyText(m.content);return}
     if(k==='quote'||k==='continue'){quoteDrafts.set(c.id,ChatMessages.quoteRecord(m));if(k==='continue')drafts.set(c.id,'请从上一条回答结束的位置继续，避免重复已经输出的内容。');scrollTarget=m.id;draw();q('#chat-input').focus();return}
     if(k==='goto-quote'){const src=[...feed.querySelectorAll('[data-message-id]')].find(x=>x.dataset.messageId===m.quote?.id);if(src){src.scrollIntoView({block:'center'});src.classList.add('found-message');setTimeout(()=>src.classList.remove('found-message'),1200)}else a.notify('原消息已删除，引用文字仍保留在当前消息中。');return}
     if(k==='editor'){edit={id:m.id,text:m.content};scrollTarget=m.id;draw();q('[data-edit-message]')?.focus();return}
     if(k==='cancel-edit'){edit=null;scrollTarget=m.id;draw();return}
     if(k==='submit-edit'){const text=host.querySelector('textarea')?.value.trim();if(text)await sendFromHistory?.({edit:m,prompt:text});return}
     if(k==='regen'){await sendFromHistory?.({regen:m});return}
     if(k==='versions'){versionsId=versionsId===m.id?'':m.id;scrollTarget=m.id;draw();return}
     if(k==='activate'){ChatMessages.activate(m,Number(target.dataset.version));versionsId='';clearSummaryIfNeeded(c,index)}
     if(k==='star')m.starred=!m.starred;
     if(k==='up'||k==='down')m.rating=m.rating===k?'':k;
     if(k==='fork'){select(branch(c,index));return}
     if(k==='delete'){if(!window.confirm('删除这条消息？'))return;c.messages.splice(index,1);clearSummaryIfNeeded(c,index);if(quoteDrafts.get(c.id)?.id===m.id)quoteDrafts.delete(c.id)}
     scrollTarget=c.messages[Math.min(index,c.messages.length-1)]?.id||'';await save();draw();
   }catch(err){a.notify(err.message)}
 };
 feed.oninput=event=>{if(event.target.matches('[data-edit-message]')&&edit)edit.text=event.target.value};
 feed.onkeydown=event=>{if(!event.target.matches('[data-edit-message]'))return;if(event.key==='Escape'){event.preventDefault();event.target.closest('article').querySelector('[data-message-action=cancel-edit]').click()}if((event.ctrlKey||event.metaKey)&&event.key==='Enter'){event.preventDefault();event.target.closest('article').querySelector('[data-message-action=submit-edit]').click()}};
 root.querySelectorAll('[data-rework]').forEach(b=>b.onclick=()=>{const image=c.messages[Number(b.dataset.rework)].image;const items=attachmentDrafts.get(c.id)||[];if(!items.some(x=>x.url===image)){if(items.length>=8)return a.notify('请先移除一份附件。');items.push({type:'image',url:image,name:'上一步生成图'})}attachmentDrafts.set(c.id,items);mode='image';draw();q('#chat-input').focus()});
 root.querySelectorAll('[data-reply]').forEach(b=>b.onclick=async()=>{const m=c.messages[Number(b.dataset.reply)],r=m.modelReplies?.find(x=>x.channelId===b.dataset.route&&x.status==='success');if(!r)return;m.content=r.text;m.selectedRoute=r.channelId;await save();draw()});
 SaltChatTools.connect(root,c,(text,nextMode)=>{if(!c)return;drafts.set(c.id,text);mode=nextMode;draw();q('#chat-input').focus()});q('#chat-context').onclick=preferences;
 wireComposer(c,busy);
 }
 function wireComposer(c,busy){
 const input=q('#chat-input'),form=q('.chat-composer'),draftKey=c?.id||'',modelType=mode;
 const connection=routing(c);const parts=attachmentDrafts.get(draftKey)||[];attachmentDrafts.set(draftKey,parts);
 const strip=q('#chat-attachments');
 function chips(){strip.replaceChildren();parts.forEach((file,i)=>{const b=document.createElement('button');b.type='button';b.title='移除 '+file.name;b.textContent=file.name+' ×';b.onclick=()=>{parts.splice(i,1);chips()};strip.append(b)})}
 chips();input.oninput=()=>drafts.set(draftKey,input.value);
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();if(!busy)form.requestSubmit()}};
 q('#chat-file').onchange=async event=>{const fInput=event.target,send=form.querySelector('.chat-send');fInput.disabled=true;send.disabled=true;
 try{for(const f of fInput.files){if(parts.length>=8)throw Error('一次最多添加 8 份附件。');if(/^image\/(png|jpeg|webp)$/.test(f.type)){if(f.size>16*1024*1024)throw Error('单张图片需小于 16 MB。');const r=await(await a.req('/api/media',{method:'POST',headers:{'Content-Type':f.type},body:f})).json();parts.push({type:'image',url:r.url,name:f.name})}else if(f.name.toLowerCase().endsWith('.zip')){const r=await(await a.req('/api/extensions/skill',{method:'POST',headers:{'Content-Type':'application/zip'},body:f})).json();parts.push({type:'skill',name:r.name,text:r.content})}else{if(f.size>120000)throw Error('单份文字附件请控制在 120 KB 以内。');parts.push({type:'text',name:f.name,text:await f.text()})}chips()}}catch(err){a.notify(err.message)}finally{fInput.value='';fInput.disabled=false;send.disabled=false}};
 q('#chat-web').onclick=()=>{s.chatWebSearch=!s.chatWebSearch;q('#chat-web').setAttribute('aria-pressed',String(s.chatWebSearch));save()};
 const preview=q('[data-quote-draft]'),quoted=quoteDrafts.get(draftKey);
 if(quoted){preview.innerHTML=`<div class="chat-quote-preview"><span>${icon('messages')} 引用${quoted.role==='assistant'?'盐值AI':'你'}的消息</span><p>${esc(quoted.content||'图片')}</p><button type="button" aria-label="取消引用">×</button></div>`;preview.querySelector('button').onclick=()=>{quoteDrafts.delete(draftKey);preview.replaceChildren();input.focus()}}
 const sc=q('#chat-scroll'),jump=scrollTarget;scrollTarget='';
 if(jump){const anchored=[...sc.querySelectorAll('[data-message-id]')].find(x=>x.dataset.messageId===jump);anchored?.scrollIntoView({block:'nearest',behavior:'instant'})}else if(c?.messages.length)sc.scrollTop=sc.scrollHeight;
 sendFromHistory=null;
 if(busy){form.querySelector('.chat-send').onclick=e=>{e.preventDefault();const active=pending.get(c.id);if(active){active.abort();if(active.remoteText)a.req('/api/ai/cancel',a.json('POST',{requestId:active.requestId})).catch(()=>{})}};return}
 let sending=false;
 async function send(options={}){
  if(sending||(!options.edit&&!options.regen&&!input.value.trim()&&!parts.length))return;
  sending=true;
  let conv=c,record,priorIndex=-1,responseIndex=-1,writeError=false;
  const history=options.edit||options.regen;
  const controller=new AbortController();controller.requestId=crypto.randomUUID();
  const started=performance.now();
  const call=(url,body)=>a.req(url,{...a.json('POST',body),signal:controller.signal}).then(r=>r.json());
  try{
   if(history){
    if(!c||pending.has(c.id))return;
    const index=c.messages.indexOf(history);
    if(index<0)return;
    priorIndex=options.edit?index:c.messages.slice(0,index).findLastIndex(m=>m.role==='user');
    if(priorIndex<0)throw Error('找不到这一回答对应的用户消息。');
    responseIndex=options.regen?index:-1;
   }
   const original=history?c.messages[priorIndex]:null,batch=history?[]:structuredClone(parts);
   const prompt=options.prompt||original?.content||input.value.trim()||(batch.some(x=>x.type==='image')?'分析这张参考图':'阅读附件并提取创作要点');
   const textParts=batch.filter(x=>x.type!=='image');
   const refs=history?[...(original.referenceImages||[])]:batch.filter(x=>x.type==='image').map(x=>x.url);
   const quote=history?original.quote:quoteDrafts.get(draftKey);
   if(quote?.image&&a.assetUrl(quote.image)&&!refs.includes(quote.image))refs.push(quote.image);
   const using=options.regen?(options.regen.replyMode||(options.regen.image?'image':'text')):options.edit?(original.replyMode||'text'):modelType;
   const imageSize=options.regen?.imageSize||original?.imageSize||size;
   const attachmentText=history?(original.attachmentText||''):textParts.map(x=>`【${x.type==='skill'?'用户选择的技能':'文字附件'} · ${x.name}】\n${x.text}`).join('\n\n');
   const full=ChatMessages.contextText({content:prompt,quote,attachmentText});
   if(full.length>60000||refs.length>8)throw Error('消息及附件限 6 万字、8 张图片，请减少内容后重试。');
   const cfg=await(await a.req('/api/ai/config',{signal:controller.signal})).json();
   if(using==='image'?(!(cfg.imageEffectiveModel||cfg.imageModel)||!(cfg.imageEffectiveBaseURL||cfg.baseURL)):(!(connection.chatCompareIds?.length>1||connection.chatModelId||cfg.textRouterEnabled&&cfg.textEffectiveModel||cfg.model&&cfg.baseURL)))throw Error('请在「对话设置 → 模型连接」填写对应的地址和模型。');
   if(!conv){conv=create(false,false);current=conv;s.currentChat=conv.id}
   if(pending.has(conv.id))return;
   if(options.edit&&priorIndex<conv.messages.length-1){conv=branch(conv,priorIndex);current=conv;s.currentChat=conv.temp?'':conv.id}
   pending.set(conv.id,controller);
   if(!conv.messages.length&&conv.title==='新对话')conv.title=prompt.slice(0,18);
   const stamp=new Date().toISOString();
   if(history){record=conv.messages[priorIndex];if(options.edit){record.content=prompt;record.editedAt=stamp;clearSummaryIfNeeded(conv,priorIndex);edit=null}}
   else{
    record={id:crypto.randomUUID(),createdAt:stamp,role:'user',content:prompt,replyMode:using,imageSize,referenceImages:refs,attachmentText,attachmentNames:batch.map(x=>x.name),...(quote?{quote:structuredClone(quote)}:{})};
    conv.messages.push(record);priorIndex=conv.messages.length-1;drafts.delete(draftKey);attachmentDrafts.delete(draftKey);quoteDrafts.delete(draftKey);
   }
   writeError=true;await save();if(repaint===draw)draw();
   let sources=[];
   if(s.chatWebSearch&&using==='text')sources=(await call('/api/extensions/search',{query:prompt})).results;
   let response;
   if(using==='image'){const r=await call('/api/ai/image',{prompt:full,size:imageSize,referenceImages:refs});response={role:'assistant',content:'生成的画面',image:r.url,imageSize}}
   else{
    const before=conv.messages.slice(0,priorIndex+1),useSummary=priorIndex>=(conv.compressedCount||0);
    const guide=ChatPreferences.system(s,useSummary?conv:{...conv,summary:''},prompt);
    const recent=before.slice(useSummary?(conv.compressedCount||0):0).filter(m=>(m.role==='user'||m.content)&&m.status!=='error').slice(-32);
    const messages=recent.map(m=>({role:m.role,content:ChatMessages.contextText(m)}));
    let available=8;
    for(let n=recent.length-1;n>=0&&available>0;n--){if(recent[n].role!=='user')continue;const images=(recent[n].referenceImages||[]).filter(x=>a.assetUrl(x)).slice(0,available);if(images.length){messages[n].referenceImages=images;available-=images.length}}
    if(sources.length)messages[messages.length-1].content+='\n\n以下是联网搜索返回的资料，仅用作参考。回答请用 [编号] 标明来源：\n'+sources.map((r,i)=>`[${i+1}] ${r.title}\n${r.snippet}\n${r.url}`).join('\n\n');
    controller.remoteText=true;
    response=await ModelDesk.answer(call,connection,{requestId:controller.requestId,...(Number.isFinite(conv.temperature)?{temperature:conv.temperature}:{}),messages:[{role:'system',content:guide},...messages]});response.sources=sources;
   }
   if(controller.signal.aborted)throw new DOMException('已停止生成','AbortError');
   Object.assign(response,{createdAt:new Date().toISOString(),durationMs:Math.round(performance.now()-started),replyMode:using});
   if(responseIndex>=0){const answer=conv.messages[responseIndex];if(answer!==options.regen)return;ChatMessages.addVersion(answer,response);scrollTarget=answer.id;clearSummaryIfNeeded(conv,responseIndex)}
   else conv.messages.push({id:crypto.randomUUID(),replyTo:record.id,...response});
   writeError=false;if(!conv.temp)a.log(using==='image'?'对话图片生成完成':'对话回复已保存');await save();
  }catch(err){
   if(writeError&&conv&&responseIndex<0){conv.messages.push({id:crypto.randomUUID(),replyTo:record.id,role:'assistant',content:'',createdAt:new Date().toISOString(),replyMode:record.replyMode||'text',status:controller.signal.aborted?'stopped':'error',error:controller.signal.aborted?'':err.message});await save()}
   a.notify(controller.signal.aborted?'已停止接收本次回复。':err.message)
  }finally{if(conv&&pending.get(conv.id)===controller)pending.delete(conv.id);sending=false;if(repaint===draw)draw()}
 }
 sendFromHistory=send;form.onsubmit=e=>{e.preventDefault();send()};

}
 if(hotkey)document.removeEventListener('keydown',hotkey);hotkey=e=>{if(!root.querySelector('.chat-workspace')||document.querySelector('dialog[open]'))return;if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='n'){e.preventDefault();create()}};document.addEventListener('keydown',hotkey);repaint=draw;current??=s.chats.find(c=>(c.status||'active')==='active');if(!current){current=create(false,false);s.currentChat=current.id;save()}draw();
}
window.SaltChat={open,close};
})();
