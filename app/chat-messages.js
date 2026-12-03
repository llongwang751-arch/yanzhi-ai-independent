(function ChatMessagesModule(){
'use strict';
const escapeHtml=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function external(value){try{const u=new URL(value);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password?u.href:''}catch{return ''}}
function inline(text){
 const token=/\x60([^\x60]+)\x60|\*\*([^*]+)\*\*|__([^_]+)__|~~([^~]+)~~|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|\*([^*]+)\*|\$([^$\n]+)\$/g;
 let result='',end=0;
 for(const m of text.matchAll(token)){
   result+=escapeHtml(text.slice(end,m.index));end=m.index+m[0].length;
   if(m[1])result+='<code class="chat-inline-code">'+escapeHtml(m[1])+'</code>';
   else if(m[2]||m[3])result+='<strong>'+escapeHtml(m[2]||m[3])+'</strong>';
   else if(m[4])result+='<del>'+escapeHtml(m[4])+'</del>';
   else if(m[5]){const url=external(m[6]);result+=url?'<a href="'+escapeHtml(url)+'" target="_blank" rel="noopener noreferrer">'+escapeHtml(m[5])+'</a>':escapeHtml(m[0])}
   else if(m[7])result+='<em>'+escapeHtml(m[7])+'</em>';
   else result+='<span class="chat-math-inline">'+escapeHtml(m[8])+'</span>';
 }
 return result+escapeHtml(text.slice(end));
}

function tableBlock(lines) {
  if (lines.length < 2 || !/^\s*\|?\s*:?-+/.test(lines[1])) return '';
  const rows = lines.map((line) => line.trim().replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim()));
  const head = rows[0];
  const body = rows.slice(2);
  return `<div class="chat-table-wrap"><table><thead><tr>${head.map((cell) => `<th>${inline(cell)}</th>`).join('')}</tr></thead><tbody>${body.map((row) => `<tr>${row.map((cell) => `<td>${inline(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

function renderChatMarkdown(source = '') {
  const codeBlocks = [];
  let text = String(source || '').replace(/```([^\n]*)\n([\s\S]*?)```/g, (_, language, code) => {
    const index = codeBlocks.length;
    codeBlocks.push(`<div class="chat-code-block"><header><span>${escapeHtml(language.trim() || 'code')}</span><button type="button" class="chat-code-copy">复制代码</button></header><pre><code>${escapeHtml(code.replace(/\n$/, ''))}</code></pre></div>`);
    return `\n@@CHAT_CODE_${index}@@\n`;
  });
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const output = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const codeMatch = line.match(/^@@CHAT_CODE_(\d+)@@$/);
    if (codeMatch) { output.push(codeBlocks[Number(codeMatch[1])] || ''); i++; continue; }
    if (!line.trim()) { i++; continue; }
    if (/^\s*\|/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-+/.test(lines[i + 1])) {
      const block = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) block.push(lines[i++]);
      output.push(tableBlock(block)); continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) { const level = heading[1].length; output.push(`<h${level}>${inline(heading[2])}</h${level}>`); i++; continue; }
    if (/^>\s?/.test(line)) {
      const block = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) block.push(lines[i++].replace(/^>\s?/, ''));
      output.push(`<blockquote>${block.map(inline).join('<br>')}</blockquote>`); continue;
    }
    if (/^[-*+]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i])) items.push(lines[i++].replace(/^[-*+]\s+/, ''));
      output.push(`<ul>${items.map((item) => `<li>${inline(item)}</li>`).join('')}</ul>`); continue;
    }
    if (/^\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i])) items.push(lines[i++].replace(/^\d+\.\s+/, ''));
      output.push(`<ol>${items.map((item) => `<li>${inline(item)}</li>`).join('')}</ol>`); continue;
    }
    if (/^---+$/.test(line.trim())) { output.push('<hr>'); i++; continue; }
    const paragraph = [line]; i++;
    while (i < lines.length && lines[i].trim() && !/^(#{1,6})\s+|^>\s?|^[-*+]\s+|^\d+\.\s+|^@@CHAT_CODE_/.test(lines[i])) paragraph.push(lines[i++]);
    output.push(`<p>${paragraph.map(inline).join('<br>')}</p>`);
  }
  return output.join('');
}

const answerKeys=['content','image','model','routeName','attempts','sources','modelReplies','selectedRoute','createdAt','durationMs','replyMode','imageSize','status','error','rating'];
function snapshot(m){return Object.fromEntries(answerKeys.filter(k=>m[k]!==undefined).map(k=>[k,structuredClone(m[k])]))}
function originalOrder(m){
 const values=[...(m.originalAlternatives||[]),m];
 if(values.every(v=>Number.isInteger(v.originalVersionIndex)))values.sort((a,b)=>a.originalVersionIndex-b.originalVersionIndex);
 return values;
}
function versions(m){
 if(Array.isArray(m.replyVersions)&&m.replyVersions.length)return m.replyVersions;
 return originalOrder(m).map(snapshot);
}
function chosen(m){return Array.isArray(m.replyVersions)&&Number.isInteger(m.selectedVersion)?m.selectedVersion:originalOrder(m).indexOf(m)}
function materialize(m){
 const index=chosen(m),list=versions(m);list[index]=snapshot(m);m.replyVersions=list;m.selectedVersion=index;
 delete m.originalAlternatives;delete m.originalVersionIndex;return list;
}
function activate(m,target){
 const list=materialize(m);if(!list[target])return;
 for(const key of answerKeys)delete m[key];
 Object.assign(m,structuredClone(list[target]));m.selectedVersion=target;
}
function addVersion(m,response){
 const list=materialize(m);list.push(snapshot(response));activate(m,list.length-1);
}
function timeLabel(value){
 if(!value)return '';const date=new Date(value);return Number.isFinite(date.valueOf())?date.toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false}):'';
}
function quoteRecord(m){return {id:m.id,role:m.role,content:String(m.content||'').slice(0,4000),...(m.image?{image:m.image}:{})}}
function contextText(m){
 const q=m.quote;
 return [q?`【引用历史消息 · ${q.role==='assistant'?'盐值AI':'你'}】\n${q.content}\n【引用结束】`:'',m.content,m.attachmentText].filter(Boolean).join('\n\n');
}
function render(conversation,a,view){
 const esc=a.esc,icon=a.icon,rows=conversation.messages;
 const result=rows.map((m,index)=>{
  m.id ||= crypto.randomUUID();
  const isUser=m.role==='user',assistant=m.role==='assistant',id=esc(m.id),editing=view.edit?.id===m.id;
  const mine=isUser?'user':assistant?'assistant':'system';
  const displayName=isUser?'你':assistant?'盐值AI':'系统';
  const avat=assistant?'<span class="assistant-avatar"><img src="/assets/ui/avatar.png" alt=""></span>':`<span class="user-avatar">${isUser?'你':'系'}</span>`;
  const route=m.modelReplies?.find(x=>x.channelId===m.selectedRoute),model=route?.model||m.model||'';
  const safeImg=a.assetUrl(m.image),allVersions=assistant?versions(m):[];
  const current=assistant?chosen(m):0;
  const action=(act,text,image='',selected=false)=>`<button type="button" data-message-action="${act}" aria-label="${esc(text)}" class="${act==='delete'?'danger':''} ${selected?'selected':''}" ${['regen','editor','delete','activate'].includes(act)&&view.busy?'disabled':''}>${image?a.icon(image):''}${esc(text)}</button>`;
  const attachments=(m.attachmentNames||[]).map(x=>`<span>${icon('file-text')}${esc(x)}</span>`).join('');
  const sources=(m.sources||[]).filter(r=>r&&external(r.url));
  const text=assistant?(m.modelReplies?.length?ModelDesk.render(m,a,index):`<div class="chat-message-markdown">${renderChatMarkdown(m.content)}</div>`):`<div class="chat-message-text">${esc(m.content)}</div>`;
  const editor=`<textarea class="chat-message-editor" data-edit-message="${id}" aria-label="编辑历史消息" maxlength="30000">${esc(view.edit?.text||'')}</textarea><div class="chat-edit-actions"><button data-message-action="cancel-edit">取消</button><button class="primary" data-message-action="submit-edit">保存并重新发送</button></div>${rows.length>index+1?'<small class="chat-edit-note">从这条消息建立分支，保留原对话。</small>':''}`;
  return `<article class="chat-message ${mine} ${m.starred?'starred':''} ${m.status==='error'?'error':''}" data-message-id="${id}">
   <div class="chat-message-avatar">${avat}</div><div class="chat-message-body"><div class="chat-message-meta"><b>${displayName}</b>${m.createdAt?`<span title="${esc(m.createdAt)}">${esc(timeLabel(m.createdAt))}</span>`:''}${model&&assistant?`<em>${esc(model)}</em>`:''}${m.starred?'<i aria-label="已收藏">★</i>':''}</div>
   ${m.quote?`<button class="chat-quoted-source" data-message-action="goto-quote">引用了${m.quote.role==='assistant'?'盐值AI':'你'}的消息 · ${esc(String(m.quote.content||'图片').slice(0,70))}</button>`:''}
   ${editing?editor:text}
   ${safeImg?`<figure class="chat-generated-image"><img alt="生成画面" loading="lazy" src="${esc(safeImg)}"><figcaption><span>${esc(m.imageSize||'AI Generated')}</span><a download href="${esc(safeImg)}">下载原图</a><button type="button" data-rework="${index}">以此图继续编辑</button></figcaption></figure>`:''}
   ${attachments||m.referenceImages?.length?`<div class="chat-message-files">${(m.referenceImages||[]).filter(r=>a.assetUrl(r)).map(r=>`<a href="${esc(a.assetUrl(r))}" target="_blank" rel="noopener"><img loading="lazy" alt="参考图" src="${esc(a.assetUrl(r))}"></a>`).join('')}${attachments}</div>`:''}
   ${sources.length?`<div class="chat-web-sources"><span>联网来源</span>${sources.map((r,i)=>`<a target="_blank" rel="noreferrer noopener" href="${esc(external(r.url))}">${i+1} · ${esc(r.title||r.url)}</a>`).join('')}</div>`:''}
   ${m.status==='error'?`<div class="chat-message-error">${esc(m.error||'生成失败')}</div>`:m.status==='stopped'?'<div class="chat-response-stats">已停止生成</div>':''}
   ${assistant&&m.durationMs?`<div class="chat-response-stats">${(m.durationMs/1000).toFixed(1)} 秒${m.routeName?' · '+esc(m.routeName):''}</div>`:''}
   ${allVersions.length>1?`<div class="chat-version-row">${action('versions','回答版本 '+(current+1),'clock')}</div>${view.versionsId===m.id?`<div class="chat-version-picker">${allVersions.map((v,i)=>`<button type="button" data-message-action="activate" data-version="${i}" aria-pressed="${i===current}" class="${i===current?'active':''}" ${view.busy?'disabled':''}>版本 ${i+1}<small>${esc(timeLabel(v.createdAt))}</small></button>`).join('')}</div>`:''}`:''}
   ${editing?'':`<div class="chat-message-actions">${action('copy','复制','copy')}${action('quote','引用','messages')}${action('star',m.starred?'取消收藏':'收藏','bookmark',m.starred)}${isUser?action('editor','编辑','pencil'):''}${assistant?action('regen','重新生成','rotate-clockwise'):''}${assistant&&(m.status==='stopped'||String(m.content).length>500)?action('continue','继续','arrow-right'):''}${assistant?action('up','👍','',m.rating==='up')+action('down','👎','',m.rating==='down'):''}${action('fork','创建分支','folders')}${action('delete','删除','trash')}</div>`}
   </div></article>`;
 }).join('');
 return `<div class="chat-message-stream">${result}${view.busy?'<article class="chat-message assistant"><div class="chat-message-avatar"><span class="assistant-avatar"><img src="/assets/ui/avatar.png" alt=""></span></div><div class="chat-message-body"><div class="chat-message-meta"><b>盐值AI</b></div><div class="chat-generating-state" role="status"><span class="chat-typing-caret"></span>正在生成</div></div></article>':''}</div>`;
}
window.ChatMessages={render,activate,addVersion,quoteRecord,contextText};
})();
