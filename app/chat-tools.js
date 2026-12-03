(function SaltChatTools(){
'use strict';
const picks=[
 ['深度分析','拆解复杂问题与不同观点','chart-bar','gold','帮我深入分析这个问题，从不同角度给出结论。'],
 ['写作改进','润色、重写与结构优化','pencil','violet','请帮我把下面这段内容改写得更清晰、更有说服力：'],
 ['解释概念','从原理到实例逐层说明','book','cyan','请用通俗易懂的方式解释这个概念，并给出例子。'],
 ['生成图片','输入描述并选择画面比例','photo','rose','电影感画面，精致构图，氛围光影，细节丰富']
];
function starters(a){return `<div class="chat-starter-grid">${picks.map(([title,desc,icon,color],i)=>`<button type="button" data-starter="${i}"><span class="starter-icon ${color}">${a.icon(icon)}</span><span><b>${title}</b><small>${desc}</small></span><i>↗</i></button>`).join('')}</div><div class="chat-capability-line">${['本地数据库','长期记忆','回答分支','图片生成'].map(x=>`<span><i></i>${x}</span>`).join('')}</div>`}
function connect(root,c,select){
 root.querySelectorAll('[data-starter]').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.starter);select(picks[i][4],i===3?'image':'text')});
 const toggle=root.querySelector('#chat-find'),box=root.querySelector('.chat-inline-search'),input=box.querySelector('input'),count=box.querySelector('[data-count]');
 let hits=[],index=0;
 function show(){root.querySelectorAll('.found-message').forEach(x=>x.classList.remove('found-message'));count.textContent=hits.length?`${index+1} / ${hits.length}`:'0 / 0';const target=hits[index];if(target){target.classList.add('found-message');target.scrollIntoView({block:'nearest'})}}
 function change(){const term=input.value.trim().toLocaleLowerCase();hits=term?[...root.querySelectorAll('.chat-message[data-message-id]')].filter(x=>Array.from(x.querySelectorAll('.chat-message-text,.chat-message-markdown,.router-replies,.chat-message-files')).some(el=>el.innerText.toLocaleLowerCase().includes(term))):[];index=0;show()}
 function move(step){if(hits.length){index=(index+step+hits.length)%hits.length;show()}}
 toggle.onclick=()=>{box.hidden=!box.hidden;if(!box.hidden)input.focus();else{input.value='';change()}};
 input.oninput=change;input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();move(e.shiftKey?-1:1)}else if(e.key==='Escape')toggle.click()};box.querySelector('[data-prev]').onclick=()=>move(-1);box.querySelector('[data-next]').onclick=()=>move(1);box.querySelector('[data-close]').onclick=()=>toggle.click();
}
function context(c){const n=Math.min(32,(c?.messages||[]).filter(m=>m.role==='user'||m.content).length),pct=Math.round(100*n/32);return `<button class="chat-context-chip" type="button" id="chat-context" title="当前历史有 ${n} 条消息进入最近 32 条上下文"><span class="chat-context-ring" style="--context-pct:${pct}%"><i></i></span><span><b>${pct}%</b><small>上下文</small></span></button>`}
window.SaltChatTools={starters,connect,context};
})();
