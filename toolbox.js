(function StudioToolbox() {
  'use strict';
  let active;
  const uid = () => crypto.randomUUID();
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));
  const stamp = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
  const words = str => [...String(str || '').replace(/\s/g, '')].length;
  const opt = (id, label, chosen) => `<option value="${esc(id)}"${chosen ? ' selected' : ''}>${esc(label)}</option>`;
  const button = (action, label, kind = '', data = '') => `<button type="button" class="tb-btn ${kind}" data-act="${action}" ${data}>${esc(label)}</button>`;
  const input = (name, label, value = '', placeholder = '', type = 'text') => `<label class="tb-label">${esc(label)}<input name="${name}" type="${type}" value="${esc(value)}" placeholder="${esc(placeholder)}" required maxlength="180"></label>`;
  const summary = (name, text) => `<header class="tb-head"><h1>${esc(name)}</h1><p>${esc(text)}</p></header>`;
  const blank = (text, action, label) => `<section class="tb-empty"><h2>${esc(text)}</h2>${button(action, label, 'tb-main')}</section>`;
  function save(s) {
    clearTimeout(s.timer);
    s.timer=null;
    return s.api.save().catch(error => { s.api.notify(error.message || '保存失败'); throw error; });
  }
  function changed(s) {
    clearTimeout(s.timer);
    s.timer = setTimeout(() => save(s).catch(() => {}), 380);
  }
  function form(s, title, contents, accept = '保存') {
    return new Promise(resolve => {
      const d = document.createElement('dialog');
      d.className = 'tb-dialog';
      d.innerHTML = `<form><h2>${esc(title)}</h2>${contents}<div class="tb-actions"><button type="button" data-dismiss class="tb-btn">取消</button><button class="tb-btn tb-main">${esc(accept)}</button></div></form>`;
      s.view.append(d);
      d.querySelector('[data-dismiss]').onclick = () => d.close();
      d.querySelector('form').onsubmit = e => { e.preventDefault(); d.result = Object.fromEntries(new FormData(e.currentTarget)); d.close(); };
      d.addEventListener('close', () => { d.remove(); resolve(d.result || null); }, {once:true});
      s.signal.addEventListener('abort', () => { if (d.open) d.close(); }, {once:true});
      d.showModal();
    });
  }
  function getTools(api) {
    const t = api.state.settings.tools ||= {};
    if (!Array.isArray(t.books)) t.books = [];
    if (!Array.isArray(t.boards)) t.boards = [];
    return t;
  }
  function selections(s) {
    const book = s.data.books.find(b => b.id === s.book) || s.data.books[0];
    const volume = book?.volumes.find(v => v.id === s.volume) || book?.volumes[0];
    const chapter = volume?.chapters.find(ch => ch.id === s.chapter) || volume?.chapters[0];
    return {book, volume, chapter};
  }
  const newChapter = title => ({id:uid(), title, text:''});
  const newVolume = title => ({id:uid(), title, chapters:[newChapter('第一章')]});
  function bookText(book) {
    return [book.title,...book.volumes.flatMap(v=>[v.title,...v.chapters.flatMap(c=>[c.title,c.text])])].filter(Boolean).join('\n\n');
  }
  function pickManuscript() {
    const input=document.createElement('input');input.type='file';input.accept='.txt,.md,text/plain,text/markdown';
    return new Promise(resolve=>{input.onchange=()=>resolve(input.files[0]);input.oncancel=()=>resolve(null);input.click();});
  }
  function writing(s) {
    const {book, volume, chapter} = selections(s);
    if(!s.book || !book) {
      s.view.innerHTML=`<header class="tb-library-head"><div><small>WRITING DESK</small><h1>写作台</h1></div><div class="tb-library-actions"><input data-books-filter aria-label="搜索作品" placeholder="搜索书名或故事构想">${button('book-new','＋ 新建作品','tb-main')}</div></header><section class="tb-shelf"><h2>我的书架 <span>${s.data.books.length}</span></h2><div class="tb-shelf-grid">${s.data.books.map(b=>{
        const chapters=b.volumes.flatMap(v=>v.chapters);
        return `<button class="tb-work-tile" data-act="book-open" data-id="${esc(b.id)}">${s.api.assetUrl(b.cover)?`<img width="40" height="58" style="object-fit:cover" src="${esc(s.api.assetUrl(b.cover))}" alt="作品封面">`:'<span class="tb-book-spine" aria-hidden="true">文</span>'}<span><strong>${esc(b.title)}</strong><small>${chapters.length} 章 · ${chapters.reduce((sum,c)=>sum+words(c.text),0)} 字</small></span></button>`;
      }).join('') || '<p class="tb-library-empty">书架还是空的。新建作品后，可以按卷写作或导入原稿。</p>'}</div><p data-no-books class="tb-library-empty" hidden>没有找到匹配的作品。</p></section>`;
      return;
    }
    s.view.innerHTML = `<div class="tb-toolbar tb-deskbar">${button('book-shelf','‹ 书架')}<strong>${esc(book.title)}</strong>${button('import-manuscript','导入原稿')}${button('export-book','导出 TXT')}${button('copy-book','复制全文')}${button('book-edit','作品设定')}</div>` +
      (book ? `<div class="tb-work"><aside class="tb-contents"><div class="tb-sectionline"><b>章节目录</b>${button('volume-new', '+ 卷')}</div>${book.volumes.map(v => `<div class="tb-vol"><button class="tb-vol-title" data-act="volume-select" data-id="${esc(v.id)}">${esc(v.title)}</button>${v.chapters.map((ch,i) => `<button class="tb-ch ${chapter === ch ? 'tb-current' : ''}" data-act="chapter-select" data-volume="${esc(v.id)}" data-id="${esc(ch.id)}"><span>${String(i+1).padStart(2,'0')}</span>${esc(ch.title || '未命名章节')}</button>`).join('')}</div>`).join('')}</aside><article class="tb-manuscript"><div class="tb-sectionline"><span>${esc(volume?.title || '章节')}</span>${button('chapter-new', '+ 章节')}</div>${chapter ? `<input class="tb-ch-title" data-ch-title aria-label="章节名" placeholder="章节名" value="${esc(chapter.title)}">${chapter.outline?`<details><summary>原版章节提要</summary><p>${esc(chapter.outline)}</p></details>`:''}<textarea class="tb-prose" data-ch-body aria-label="章节正文" placeholder="第一幕发生在哪里？谁先开口？">${esc(chapter.text)}</textarea><div class="tb-tail"><span data-count>${words(chapter.text)} 字</span>${button('apply', '送入项目剧本', 'tb-main')}</div>` : ''}</article></div>` : blank('还没有作品', 'book-new', '写第一部作品'));
    if(book?.originalNotes){
      const details=document.createElement('details'),title=document.createElement('summary'),notes=document.createElement('p');
      title.textContent='原版创作蓝图与前情';notes.textContent=book.originalNotes;notes.style.whiteSpace='pre-wrap';
      details.append(title,notes);s.view.querySelector('.tb-manuscript')?.prepend(details);
    }
    if(!book)s.view.querySelector('.tb-toolbar').remove();
    if(chapter) {
      s.view.querySelector('[data-act=apply]').insertAdjacentHTML('beforebegin',button('draft',s.draftBusy?'正在起草…':'AI 起草本章','',s.draftBusy?'disabled':''));
      const body=s.view.querySelector('[data-ch-body]');
      body.insertAdjacentHTML('beforebegin',`<div class="tb-refine-bar"><span>选段精修</span>${Object.keys(refineModes).map(key=>button('refine',refineModes[key][0],'',`data-mode="${key}"`)).join('')}${button('refine-undo','撤销上次采纳','',chapter.refinements?.length?'':'disabled')}</div>`);
      s.view.querySelector('.tb-work').insertAdjacentHTML('beforeend',ledgerView(book,chapter));
    }
  }
  const refineModes={rewrite:['改写','调整表达与句式，保留叙述事实和人物视角。'],expand:['扩写','在原意上增加可感知的动作或场景细节，不续写到下一件事。'],shorten:['缩写','压缩篇幅，保留事件、核心信息与人称。'],polish:['润色','纠正病句，改善用词、衔接和节奏，保持作者的语气。']};
  function ledgerView(book,chapter){
    const entries=Array.isArray(book.ledger)?book.ledger:[],chapters=book.volumes.flatMap(v=>v.chapters);
    const anchor=(id,caption)=>{const c=chapters.find(item=>item.id===id);return c?button('ledger-go',caption+' · '+c.title,'tb-ledger-jump',`data-id="${esc(c.id)}"`):'';};
    return `<aside class="tb-ledger"><div class="tb-sectionline"><b>伏笔台账</b>${button('ledger-new','＋ 记一条')}</div><small>全书 ${entries.filter(r=>!r.closed).length} 条待回收</small>${entries.map(row=>`<article><div><strong>${esc(row.title)}</strong><span>${row.closed?'已回收':'待回收'}</span></div>${row.note?`<p>${esc(row.note)}</p>`:''}<nav>${anchor(row.planted,'埋下')}${row.closed?anchor(row.resolved,'回收'):''}</nav><div>${button('ledger-edit','编辑','',`data-id="${esc(row.id)}"`)}${button('ledger-toggle',row.closed?'重新打开':'本章回收','',`data-id="${esc(row.id)}"`)}</div></article>`).join('')||'<p>记录本章埋下的线索，写到后面的章节时回来标记回收。</p>'}</aside>`;
  }
  async function ledgerAction(s,act,node,book,chapter){
    book.ledger ||= [];
    if(act==='ledger-go'){
      const volume=book.volumes.find(v=>v.chapters.some(c=>c.id===node.dataset.id));
      if(volume){s.volume=volume.id;s.chapter=node.dataset.id;writing(s);}return;
    }
    const row=book.ledger.find(x=>x.id===node.dataset.id);
    if(act==='ledger-toggle' && row){row.closed=!row.closed;row.resolved=row.closed?chapter.id:'';}
    else if(act==='ledger-new'||(act==='ledger-edit' && row)){
      const chapters=book.volumes.flatMap(v=>v.chapters);
      const select=(name,title,selected,optional=false)=>`<label class="tb-label">${title}<select name="${name}">${optional?opt('','待回收',!selected):''}${chapters.map(c=>opt(c.id,c.title,c.id===selected)).join('')}</select></label>`;
      const f=await form(s,row?'编辑伏笔':'记一条伏笔',input('title','伏笔或线索',row?.title||'')+`<label class="tb-label">细节或回收计划<textarea name="note">${esc(row?.note||'')}</textarea></label>`+select('planted','埋下章节',row?.planted||chapter.id)+select('resolved','回收章节',row?.resolved||'',true)+(row?'<label class="tb-check"><input name="remove" type="checkbox">删除这条记录</label>':''));
      if(!f || !f.title.trim())return;
      if(f.remove)book.ledger=book.ledger.filter(x=>x!==row);
      else{
        const item=row||{id:uid()};Object.assign(item,{title:f.title.trim(),note:f.note.trim(),planted:f.planted,resolved:f.resolved,closed:!!f.resolved});
        if(!row)book.ledger.push(item);
      }
    }
    await save(s);if(!s.signal.aborted)writing(s);
  }
  async function refine(s,mode,book,chapter){
    const area=s.view.querySelector('[data-ch-body]'),start=area.selectionStart,end=area.selectionEnd,original=chapter.text;
    if(start===end || !original.slice(start,end).trim()){s.api.notify('先在章节正文中选中需要精修的文字。');area.focus();return;}
    const [label,direction]=refineModes[mode],excerpt=original.slice(start,end),d=document.createElement('dialog');
    d.className='tb-dialog tb-refine-dialog';d.setAttribute('aria-label',label+'选段');
    d.innerHTML=`<form><h2>${label}选段</h2><div class="tb-refine-pair"><label class="tb-label">原文<textarea readonly>${esc(excerpt)}</textarea></label><label class="tb-label">修改稿<textarea name="replacement" required>${esc(excerpt)}</textarea></label></div><label class="tb-label">额外要求<input name="instruction" maxlength="500" placeholder="例如，保留第一人称"></label><p class="tb-form-note" data-refine-status role="status">可以直接编辑修改稿，也可以使用已配置的文本模型。</p><div class="tb-actions"><button type="button" class="tb-btn" data-refine-gen>AI ${label}</button><button type="button" class="tb-btn" data-dismiss>取消</button><button class="tb-btn tb-main" type="submit">采纳替换</button></div></form>`;
    s.view.append(d);const controller=new AbortController(),formEl=d.querySelector('form'),draft=formEl.elements.replacement,generate=d.querySelector('[data-refine-gen]'),status=d.querySelector('[data-refine-status]');
    const abort=()=>{if(d.open)d.close();};s.signal.addEventListener('abort',abort,{once:true});
    let accepted=false;
    d.querySelector('[data-dismiss]').onclick=()=>d.close();
    generate.onclick=async()=>{
      generate.disabled=true;draft.readOnly=true;status.textContent='正在请求文本模型…';
      const ledger=(book.ledger||[]).filter(r=>!r.closed).map(r=>r.title).slice(0,12).join('、');
      const messages=[{role:'system',content:`你是中文小说编辑。${direction} 只输出选段的替换正文，不重复上下文。`},{role:'user',content:[book.title,chapter.title,ledger?'待回收伏笔：'+ledger:'','上文：'+original.slice(Math.max(0,start-650),start),'选段：'+excerpt,'下文：'+original.slice(end,end+650),formEl.elements.instruction.value].filter(Boolean).join('\n\n')}];
      try{const r=await s.api.req('/api/ai/chat',{...s.api.json('POST',{messages}),signal:controller.signal}),data=await r.json();if(!data.text?.trim())throw Error('模型没有返回修改稿。');draft.value=data.text.trim();status.textContent='请对照原文审阅，可在修改稿中继续编辑。';}
      catch(error){if(!controller.signal.aborted)status.textContent=error.message;}
      finally{draft.readOnly=false;generate.disabled=false;}
    };
    d.addEventListener('close',()=>controller.abort(),{once:true});
    const done=new Promise(resolve=>d.addEventListener('close',resolve,{once:true}));
    formEl.onsubmit=e=>{e.preventDefault();if(draft.readOnly){status.textContent='正在生成，请等结果返回或取消。';return;}accepted=true;d.close();};
    d.showModal();await done;const replacement=draft.value;d.remove();s.signal.removeEventListener('abort',abort);
    if(!accepted || s.signal.aborted || replacement===excerpt)return;
    if(chapter.text!==original)return s.api.notify('本章正文在精修期间已变化，请重新选段。');
    chapter.text=original.slice(0,start)+replacement+original.slice(end);
    chapter.refinements ||= [];chapter.refinements.push({start,old:excerpt,text:replacement});chapter.refinements=chapter.refinements.slice(-10);
    await save(s);if(!s.signal.aborted){writing(s);const a=s.view.querySelector('[data-ch-body]');a.focus();a.setSelectionRange(start,start+replacement.length);}
  }
  async function draftChapter(s, book, volume, chapter) {
    if (s.draftBusy) return;
    const reason=await form(s,'起草本章',`<label class="tb-label">接下来的情节<textarea name="direction" required placeholder="例如，主人公翻到信的背面，发现日期是明天。"></textarea></label><p class="tb-form-note">使用设置中的文本模型，结合故事构想和本章已有正文生成草稿。</p>`,'生成草稿');
    if(!reason?.direction.trim())return;
    s.draftBusy=true; const button=s.view.querySelector('[data-act=draft]');
    if(button){button.disabled=true;button.textContent='正在起草…';}
    try{
      const messages=[{role:'system',content:'你是中文小说编辑，按作者提纲接写一段不超过 600 字的小说正文。维持视角与人名，不重复已有文字，只输出草稿。'},
        {role:'user',content:[book.title,book.idea,volume.title,chapter.title,(book.ledger||[]).filter(r=>!r.closed).slice(0,15).map(r=>'待回收伏笔：'+r.title+' '+r.note).join('\n'),chapter.text.slice(-6000),reason.direction].filter(Boolean).join('\n\n')}];
      const response=await fetch('/api/ai/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages}),signal:s.signal});
      const result=await response.json(); if(!response.ok)throw Error(result.error||'生成草稿失败');
      if(s.signal.aborted)return;
      const reviewed=await form(s,`审阅「${chapter.title}」草稿`,`<label class="tb-label">可以直接修改<textarea name="text" rows="10" required>${esc(result.text)}</textarea></label>`,'追加到章末');
      if(reviewed?.text.trim()){chapter.text=[chapter.text.trimEnd(),reviewed.text.trim()].filter(Boolean).join('\n\n');await save(s);writing(s);}
    }finally{
      s.draftBusy=false;
      const current=s.view.querySelector('[data-act=draft]');
      if(current){current.disabled=false;current.textContent='AI 起草本章';}
    }
  }
  async function writeAction(s, act, node) {
    const {book,volume,chapter} = selections(s);
    const val = x => String(x || '').trim();
    let result;
    if(act.startsWith('ledger-'))return ledgerAction(s,act,node,book,chapter);
    if(act==='refine')return refine(s,node.dataset.mode,book,chapter);
    if(act==='refine-undo'){
      const row=chapter.refinements?.at(-1);if(!row)return;
      if(chapter.text.slice(row.start,row.start+row.text.length)!==row.text)return s.api.notify('采纳的片段后来已被编辑，请手动调整，避免覆盖新的正文。');
      chapter.text=chapter.text.slice(0,row.start)+row.old+chapter.text.slice(row.start+row.text.length);chapter.refinements.pop();await save(s);writing(s);return;
    }
    if(act==='book-open' || act==='book-shelf'){s.book=act==='book-open'?node.dataset.id:null;s.chapter=s.volume=null;writing(s);return;}
    if(act==='import-manuscript'){
      const file=await pickManuscript();if(!file || s.signal.aborted)return;
      const chapters=await window.StudioEditor.readChapters(file);
      if(s.signal.aborted)return;
      if(!chapters.length)return s.api.notify('原稿中没有可导入的章节。');
      if(volume.chapters.length===1 && !volume.chapters[0].text.trim() && volume.chapters[0].title==='第一章')volume.chapters.length=0;
      volume.chapters.push(...chapters);s.chapter=chapters[0].id;s.volume=volume.id;await save(s);writing(s);s.api.notify(`已导入 ${chapters.length} 章原稿。`);return;
    }
    if(act==='export-book'){s.api.download(new Blob(['\uFEFF',bookText(book)],{type:'text/plain;charset=utf-8'}),book.title.replace(/[<>:"/\\|?*]/g,'_')+'.txt');return;}
    if(act==='copy-book'){await navigator.clipboard.writeText(bookText(book));s.api.notify('已复制作品全文。');return;}
    if (act === 'draft') return draftChapter(s,book,volume,chapter);
    if (act === 'book-new' || act === 'book-edit') {
      const editing = act === 'book-edit';
      result = await form(s, editing ? '作品设定' : '新建作品', input('title','作品名称', editing ? book.title : '') + `<label class="tb-label">故事构想<textarea name="idea" placeholder="主人公遇到了什么难题？">${esc(editing ? book.idea : '')}</textarea></label>`);
      if (!result || !val(result.title)) return;
      if (editing) Object.assign(book, {title:val(result.title),idea:result.idea});
      else { const b = {id:uid(),title:val(result.title),idea:result.idea,volumes:[newVolume('第一卷')]}; s.data.books.unshift(b); s.book=b.id; }
    } else if (act === 'volume-new' || act === 'chapter-new') {
      const isVolume = act === 'volume-new';
      result = await form(s, isVolume ? '新增分卷' : '新增章节', input('title', isVolume ? '卷名' : '章节名', isVolume ? `第 ${book.volumes.length+1} 卷` : `第 ${volume.chapters.length+1} 章`));
      if (!result || !val(result.title)) return;
      if (isVolume) {const v = newVolume(val(result.title)); book.volumes.push(v); s.volume=v.id; s.chapter=v.chapters[0].id;}
      else {const ch = newChapter(val(result.title)); volume.chapters.push(ch); s.chapter=ch.id;}
    } else if (act === 'volume-select' || act === 'chapter-select') {
      s.volume = node.dataset.volume || node.dataset.id; s.chapter= act === 'chapter-select' ? node.dataset.id : null; writing(s); return;
    } else if (act === 'apply') {
      if (!chapter?.text.trim()) return s.api.notify('先写入章节正文。');
      const projects=s.api.state.projects.filter(p => !p.status || p.status==='active');
      if (!projects.length) return s.api.notify('请先在项目页新建一个项目。');
      result=await form(s, '送入项目剧本', `<label class="tb-label">将本章追加为新剧集<select name="pid">${projects.map(p=>opt(p.id,p.title)).join('')}</select></label>`, '追加到项目');
      if (!result) return;
      const p=projects.find(project=>project.id===result.pid);
      p.episodes ||= [];
      p.episodes.push({id:uid(),title:chapter.title || '未命名章节',script:chapter.text,shots:[]});
      p.updatedAt=new Date().toISOString();
      await save(s); s.api.notify(`已将「${chapter.title}」添加到「${p.title}」`); return;
    } else return;
    await save(s); writing(s);
  }

  const colors=['#fff8d9','#f9e9dd','#e4f1ea','#e7edf5'];
  const nodeKinds={text:'文本',image:'图片',video:'视频'},nodeBusy=new Set();
  const kindOf=card=>Object.hasOwn(nodeKinds,card.kind)?card.kind:'text';
  function selectedBoard(s) {return s.data.boards.find(b=>b.id===s.board) || s.data.boards[0];}
  function upstream(board,card){
    const seen=new Set([card.id]),result=[];
    function visit(id){
      for(const edge of board.edges){
        if(edge[1]!==id||seen.has(edge[0]))continue;
        const parent=board.cards.find(x=>x.id===edge[0]);
        if(!parent)continue;
        seen.add(parent.id);visit(parent.id);result.push(parent);
      }
    }
    visit(card.id);return result;
  }
  function nodeOutput(card){return card.output || card.media || '';}
  function boardCard(s,board,card){
    const id=`data-id="${esc(card.id)}"`,kind=kindOf(card),media=s.api.assetUrl(nodeOutput(card)),inputs=board.edges.filter(e=>e[1]===card.id);
    const locked=nodeBusy.has(card.id),waiting=card.job&&['PENDING','RUNNING'].includes(card.job.status);
    const action=(key,label,disable=false)=>button(key,label,'',id+(disable?' disabled':''));
    return `<article class="tb-card ${s.connect===card.id?'tb-connection':''}" data-card="${esc(card.id)}" data-paper="${Math.max(0,colors.indexOf(card.color))}" style="left:${Number(card.x)||0}px;top:${Number(card.y)||0}px"><button class="tb-grip" data-drag="${esc(card.id)}" aria-label="拖动卡片，或用方向键移动"><span></span></button><small class="tb-node-type">${nodeKinds[kind]}节点 · ${inputs.length} 个上游</small><h3>${esc(card.title)}</h3>${media&&kind==='image'?`<img class="tb-node-media" src="${esc(media)}" alt="${esc(card.title)}">`:media&&kind==='video'?`<video class="tb-node-media" src="${esc(media)}" playsinline controls preload="metadata"></video>`:''}${card.reference&&kind==='video'?`<small class="tb-node-ref">已添加首帧参考</small>`:''}${s.api.assetUrl(card.originalAudio)?`<audio controls preload="metadata" src="${esc(s.api.assetUrl(card.originalAudio))}" aria-label="迁入的音频"></audio>`:''}<p>${esc(card.body)}</p>${card.job?`<small class="tb-node-status">${esc(({PENDING:'视频任务已提交',RUNNING:'视频生成中',FAILED:'生成失败',CANCELED:'已取消',UNKNOWN:'任务已过期',SUCCEEDED:'视频已生成'})[card.job.status]||card.job.status)}${card.job.message?' · '+esc(card.job.message):''}</small>`:''}<div class="tb-node-actions">${action('card-edit','编辑',locked||waiting)}${action('connect',s.connect===card.id?'取消':'连接')}${kind!=='text'?action('node-media',kind==='image'?'导入图片':'导入视频',locked||waiting):''}${kind==='video'?action('node-ref','首帧',locked||waiting):''}${kind!=='text'?waiting?action('node-poll','查询视频',locked):action('node-generate',locked?'处理中…':'生成'+nodeKinds[kind],locked):''}</div></article>`;
  }
  function links(board) {
    return '<defs><marker id="tb-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><polygon points="0,0 10,5 0,10" fill="currentColor" stroke="none"/></marker></defs>'+board.edges.map(edge=>{
      const a=board.cards.find(c=>c.id===edge[0]), b=board.cards.find(c=>c.id===edge[1]);
      if (!a || !b) return '';
      const forward=b.x>=a.x, x1=a.x+(forward?204:0), x2=b.x+(forward?0:204), dx=(forward?1:-1)*Math.max(35,Math.abs(x2-x1)*0.4);
      return `<path marker-end="url(#tb-arrow)" d="M${x1},${a.y+55} C${x1+dx},${a.y+55} ${x2-dx},${b.y+55} ${x2},${b.y+55}"/>`;
    }).join('');
  }
  function canvasView(s) {
    const board=selectedBoard(s);
    if(!s.board || !board){
      s.view.innerHTML=`<header class="tb-library-head tb-board-head"><div><small>CANVAS STUDIO</small><h1>让想法拥有无限空间</h1><p>把灵感整理成卡片，用连线串起人物、事件与场景。</p></div>${button('board-new','＋ 新建空白画布','tb-main')}</header><section class="tb-shelf"><h2>画布项目 <span>${s.data.boards.length}</span></h2><div class="tb-shelf-grid">${s.data.boards.map(b=>`<button class="tb-work-tile tb-board-tile" data-act="board-open" data-id="${esc(b.id)}"><span class="tb-mini-board" aria-hidden="true">${b.cards.slice(0,4).map((c,i)=>`<i style="left:${9+(i%2)*45}%;top:${14+Math.floor(i/2)*43}%"></i>`).join('')}</span><span><strong>${esc(b.title)}</strong><small>${b.cards.length} 张卡片 · ${b.edges.length} 条连线</small></span></button>`).join('')||'<p class="tb-library-empty">创建第一张画布，开始整理故事。</p>'}</div></section>`;
      const header=s.view.querySelector('.tb-board-head'),init=header.querySelector('[data-act=board-new]');
      const tools=document.createElement('div');tools.className='tb-board-create';tools.innerHTML='<input maxlength="180" data-board-title aria-label="新画布名称" placeholder="给新画布起个名字……">';tools.append(init);header.firstElementChild.append(tools);
      const preview=document.createElement(board?'button':'div');
      preview.className='tb-graph-preview';
      if(board){preview.type='button';preview.dataset.act='board-open';preview.dataset.id=board.id;preview.setAttribute('aria-label','打开 '+board.title);}
      else preview.setAttribute('aria-hidden','true');
      const names=(board?.cards?.length?board.cards.slice(0,3).map(c=>c.title):['文本节点','图片节点','视频节点']);
      preview.innerHTML=names.map((n,i)=>`<span style="--i:${i}">${esc(n)}</span>`).join('');
      header.append(preview);return;
    }
    const prev=s.view.querySelector('.tb-track');
    const scroll = prev ? [prev.scrollLeft,prev.scrollTop] : [0,0];
    s.view.innerHTML=`<div class="tb-toolbar tb-deskbar">${button('board-shelf','‹ 所有画布')}<strong>${esc(board.title)}</strong><span class="tb-zoom">${button('zoom-out','−','','aria-label="缩小画布"')}<output>${s.zoom||100}%</output>${button('zoom-in','＋','','aria-label="放大画布"')}</span>${button('card-new','＋ 添加卡片','tb-main')}</div>`+
      (board ? `<div class="tb-board-hint">${s.connect ? '选择下游节点的「连接」。再选已有连线的两端可断开。' : '先点上游节点的「连接」，再点下游。生成时会读取上游的文字与图片。'}</div><div class="tb-track" tabindex="0" aria-label="画布区域"><div class="tb-plane" style="width:${Math.max(1400,...board.cards.map(c=>Number(c.x)+420))}px;height:${Math.max(800,...board.cards.map(c=>Number(c.y)+250))}px">
      <svg class="tb-wires" aria-hidden="true">${links(board)}</svg>${board.cards.map(card=>boardCard(s,board,card)).join('')}</div></div>` : blank('还没有画布','board-new','新建第一张画布'));
    if(!board)s.view.querySelector('.tb-toolbar').remove();
    s.view.querySelector('.tb-plane').style.zoom=(s.zoom||100)/100;
    const track=s.view.querySelector('.tb-track'); if (track) track.scrollTo(...scroll);
    if(!board.cards.length){
      const welcome=document.createElement('section');welcome.className='tb-canvas-welcome';
      welcome.innerHTML=`<span class="tb-canvas-symbol" aria-hidden="true">${s.api.icon('upload')}</span><small>CREATE ON CANVAS</small><h2>上传素材，或开始生成</h2><div>${button('canvas-import','图片','','data-kind="image"')}${button('canvas-import','视频','','data-kind="video"')}${button('card-new','文本节点','','data-kind="text"')}${button('card-new','视频生成','','data-kind="video"')}</div>`;
      track.after(welcome);
    }
  }
  async function boardAction(s, act, node) {
    const board=selectedBoard(s);
    if(act.startsWith('node-')){
      const card=board.cards.find(c=>c.id===node.dataset.id);
      if(card && !nodeBusy.has(card.id))await mediaAction(s,board,card,act);
      return;
    }
    if(act==='board-open' || act==='board-shelf'){s.board=act==='board-open'?node.dataset.id:null;s.connect=null;s.zoom=100;canvasView(s);return;}
    if(act==='canvas-import'){
      const kind=node.dataset.kind, file=await pickMedia(kind==='image'?'image/png,image/jpeg,image/webp':'video/mp4,video/webm,.mp4,.webm');
      if(!file||s.signal.aborted||s.board!==board.id)return;
      const uploaded=kind==='image'?await(await s.api.req('/api/media',{method:'POST',headers:{'Content-Type':file.type},body:file})).json():await window.ShotVideo.importFile(file);
      if(!s.api.assetUrl(uploaded.url))throw Error('没有收到可用的本地素材地址。');
      board.cards.push({id:uid(),kind,title:file.name,body:'',media:uploaded.url,color:colors[0],x:40+30*board.cards.length,y:40});
      await save(s);redrawBoard(board);return;
    }
    if(act==='zoom-in' || act==='zoom-out'){s.zoom=Math.min(200,Math.max(50,(s.zoom||100)+(act==='zoom-in'?10:-10)));canvasView(s);return;}
    if (act==='board-new') {
      const title=s.view.querySelector('[data-board-title]')?.value.trim();
      const res=title?{title}:await form(s,'新建画布',input('title','画布名称'));
      if (!res?.title.trim()) return;
      const b={id:uid(),title:res.title.trim(),cards:[],edges:[]}; s.data.boards.unshift(b); s.board=b.id; s.connect=null;
    } else if (act==='card-new' || act==='card-edit') {
      const card=board.cards.find(c=>c.id===node.dataset.id);
      if(card && nodeBusy.has(card.id))return;
      const kindSelect=card?'':`<label class="tb-label">节点类型<select name="kind">${Object.entries(nodeKinds).map(([key,label])=>opt(key,label,key===(node.dataset.kind||'text'))).join('')}</select></label>`;
      const res=await form(s,card?'编辑卡片':'添加卡片',kindSelect+input('title','标题',card?.title || '')+`<label class="tb-label">内容或生成提示词<textarea name="body">${esc(card?.body || '')}</textarea></label><label class="tb-label">纸色<select name="color">${colors.map((c,i)=>opt(c,['淡黄','杏色','青绿','雾蓝'][i],c===card?.color)).join('')}</select></label>${card?'<label class="tb-check"><input type="checkbox" name="remove"> 删除这张卡片及其连线</label>':''}`);
      if (!res) return;
      if (res.remove && card) {board.cards=board.cards.filter(c=>c.id!==card.id);board.edges=board.edges.filter(e=>!e.includes(card.id));if(s.connect===card.id) s.connect=null;}
      else if (res.title.trim()) {
        const track=s.view.querySelector('.tb-track'), index=board.cards.length;
        const scale=(s.zoom||100)/100;
        const dst=card || {id:uid(),kind:nodeKinds[res.kind]?res.kind:'text',x:Math.round((track?.scrollLeft||0)/scale)+32+(index%3)*235,y:Math.round((track?.scrollTop||0)/scale)+32+Math.floor(index/3)*295};
        Object.assign(dst,{title:res.title.trim(),body:res.body,color:res.color}); if(!card)board.cards.push(dst);
      } else return;
    } else if (act==='connect') {
      const id=node.dataset.id;
      if (!s.connect || id===s.connect) {s.connect=s.connect===id?null:id;canvasView(s);return;}
      const existing=board.edges.find(e=>e.includes(s.connect)&&e.includes(id));
      if(existing)board.edges=board.edges.filter(e=>e!==existing);
      else{
        const source=board.cards.find(c=>c.id===s.connect);
        if(upstream(board,source).some(c=>c.id===id)){s.connect=null;canvasView(s);return s.api.notify('这条连接会形成循环，请选择其他下游节点。');}
        board.edges.push([s.connect,id]);
      }
      s.connect=null;
    } else return;
    await save(s); canvasView(s);
  }
  function pickMedia(types){
    const el=document.createElement('input');el.type='file';el.accept=types;
    return new Promise(resolve=>{el.onchange=()=>resolve(el.files?.[0]);el.oncancel=()=>resolve(null);el.click();});
  }
  function redrawBoard(board){
    if(active?.name==='canvas' && active.board===board.id)canvasView(active);
  }
  async function pollBoardVideo(s,board,card){
    if(!card.job || !['PENDING','RUNNING'].includes(card.job.status) || nodeBusy.has(card.id))return;
    const id=card.job.id;nodeBusy.add(card.id);
    try{
      const result=await(await s.api.req('/api/video/jobs/'+encodeURIComponent(id))).json();
      if(card.job?.id!==id || !board.cards.includes(card))return;
      if(result.status!==card.job.status||result.url!==card.job.url||result.message!==card.job.message){
        card.job={...card.job,...result};
        if(result.status==='SUCCEEDED' && s.api.assetUrl(result.url))card.output=result.url;
        await save(s);
      }
      delete card.pollFailed;
    }catch(error){card.pollFailed=true;throw error;}
    finally{nodeBusy.delete(card.id);redrawBoard(board);}
  }
  async function mediaAction(s,board,card,act){
    if(act==='node-poll')return pollBoardVideo(s,board,card);
    const kind=kindOf(card),isImage=kind==='image';
    if(act==='node-media'||act==='node-ref'){
      const ref=act==='node-ref',picture=ref||isImage;
      const file=await pickMedia(picture?'image/png,image/jpeg,image/webp':'video/mp4,video/webm,.mp4,.webm');
      if(!file || s.signal.aborted || !board.cards.includes(card))return;
      nodeBusy.add(card.id);redrawBoard(board);
      try{
        const uploaded=picture?await(await s.api.req('/api/media',{method:'POST',headers:{'Content-Type':file.type},body:file})).json():await window.ShotVideo.importFile(file);
        if(!s.api.assetUrl(uploaded.url))throw Error('没有收到可播放或显示的本地素材。');
        if(ref)card.reference=uploaded.url;
        else{card.media=uploaded.url;card.output='';delete card.job;}
        await save(s);
      }finally{nodeBusy.delete(card.id);redrawBoard(board);}
      return;
    }
    if(act!=='node-generate')return;
    const inputs=upstream(board,card),parts=inputs.filter(c=>c.body||kindOf(c)==='text').map(c=>[c.title,c.body].filter(Boolean).join('：'));
    const prompt=[...parts,card.body||card.title].filter(Boolean).join('\n');
    const refs=[],addRef=(url,label)=>{if(s.api.assetUrl(url) && !refs.some(x=>x.url===url))refs.push({url,label});};
    addRef(isImage?card.media:card.reference,'本节点参考');
    const direct=board.edges.filter(e=>e[1]===card.id).map(e=>board.cards.find(c=>c.id===e[0])).filter(Boolean);
    for(const item of [...direct,...inputs])if(kindOf(item)==='image')addRef(nodeOutput(item),item.title);
    const selectFrame=(key,name,def)=>`<label class="tb-label">${name}<select name="${key}">${opt('','不使用',def<0)}${refs.map((r,i)=>opt(i,r.label,i===def)).join('')}</select></label>`;
    const refBox=isImage?`<fieldset class="tb-node-refs"><legend>参考图片（最多 9 张）</legend>${refs.map((r,i)=>`<label><input type="checkbox" name="ref${i}" ${i<9?'checked':''}><img src="${esc(r.url)}" alt="">${esc(r.label)}</label>`).join('')}</fieldset>`:selectFrame('first','首帧参考',0)+selectFrame('last','尾帧参考',-1);
    const videoSettings=`<div class="tb-cut-fields"><label class="tb-label">视频时长（秒）<input type="number" name="duration" min="2" max="15" step="1" value="${Number(card.duration)||5}" required></label><label class="tb-label">画幅<select name="ratio">${['16:9','9:16','1:1'].map(r=>opt(r,r,r===(card.ratio||'16:9'))).join('')}</select></label></div>`;
    const f=await form(s,isImage?'生成图片节点':'生成视频节点',`<label class="tb-label">生成提示词<textarea name="prompt" required maxlength="${isImage?8000:1500}" rows="5">${esc(prompt)}</textarea></label>${refs.length?refBox:''}${isImage?'':videoSettings}<p class="tb-form-note">${refs.length?'勾选或指定的参考图会发送给模型。':'此节点将使用文字生成。连接图片节点可加入视觉参考。'}提交将使用已配置的模型服务。</p>`,'提交生成');
    if(!f?.prompt.trim() || s.signal.aborted || !board.cards.includes(card))return;
    const referenceImages=isImage?refs.filter((r,i)=>f['ref'+i]).map(r=>r.url):[f.first,f.last].filter(i=>i!==''&&i!=null).map(i=>refs[Number(i)].url);
    if(referenceImages.length>9)return s.api.notify('一次最多可选 9 张参考图。');
    if(!isImage && f.last && !f.first)return s.api.notify('选尾帧时也要指定首帧。');
    const payload={prompt:f.prompt.trim(),referenceImages};
    if(!isImage)Object.assign(payload,{duration:Number(f.duration),ratio:f.ratio});
    nodeBusy.add(card.id);redrawBoard(board);
    try{
      const result=await(await s.api.req(isImage?'/api/ai/image':'/api/video/jobs',s.api.json('POST',payload))).json();
      if(!board.cards.includes(card))return;
      if(isImage){if(!s.api.assetUrl(result.url))throw Error('图像服务没有返回可用素材。');card.output=result.url;}
      else{if(!result.id)throw Error('视频服务没有返回任务编号。');card.job=result;card.duration=payload.duration;card.ratio=payload.ratio;delete card.pollFailed;}
      card.lastPrompt=payload.prompt;
      await save(s);
    }finally{nodeBusy.delete(card.id);redrawBoard(board);}
    if(!isImage)await pollBoardVideo(s,board,card);
  }
  function moveCard(s, card, x, y) {
    const plane=s.view.querySelector('.tb-plane');
    card.x=Math.min(30000,Math.max(0,Math.round(x)));card.y=Math.min(30000,Math.max(0,Math.round(y)));
    const article=[...plane.querySelectorAll('.tb-card')].find(a=>a.dataset.card===card.id);
    article.style.left=card.x+'px'; article.style.top=card.y+'px';
    plane.style.width=Math.max(plane.offsetWidth,card.x+300)+'px'; plane.style.height=Math.max(plane.offsetHeight,card.y+190)+'px';
    plane.querySelector('svg').innerHTML=links(selectedBoard(s));
  }
  function dragging(s,event) {
    const grip=event.target.closest('[data-drag]'); if(!grip || event.button!==0) return;
    const card=selectedBoard(s).cards.find(c=>c.id===grip.dataset.drag);
    const start={x:event.clientX,y:event.clientY,cx:card.x,cy:card.y}; const id=event.pointerId;
    grip.setPointerCapture(id);
    const scale=(s.zoom||100)/100;
    const move=e=>{if(e.pointerId===id)moveCard(s,card,start.cx+(e.clientX-start.x)/scale,start.cy+(e.clientY-start.y)/scale);};
    const finish=()=>{grip.removeEventListener('pointermove',move);grip.removeEventListener('lostpointercapture',finish);changed(s);};
    grip.addEventListener('pointermove',move);grip.addEventListener('lostpointercapture',finish);
  }
  function close() {
    if (!active) return;
    const s=active; active=null;clearInterval(s.videoPoll);
    if(s.timer){clearTimeout(s.timer);s.api.save().catch(e=>s.api.notify(e.message));}
    s.controller.abort();
    for(const url of s.urls)URL.revokeObjectURL(url);
  }
  function open(root,name,api) {
    close();
    const controller=new AbortController(),view=document.createElement('div');
    view.className='tb-wrap'; root.replaceChildren(view);
    const s=active={root,view,api,name,controller,signal:controller.signal,data:getTools(api),urls:new Set(),timer:null};
    const opts={signal:s.signal};
    view.addEventListener('click',e=>{
      const n=e.target.closest('[data-act]');if(!n || n.disabled)return;
      const task = name==='writing'?writeAction(s,n.dataset.act,n):name==='canvas'?boardAction(s,n.dataset.act,n):cutAction(s,n.dataset.act,n);
      Promise.resolve(task).catch(err=>{if(!s.signal.aborted)api.notify(err.message || '操作失败');});
    },opts);
    view.addEventListener('change',e=>{
      if(e.target.hasAttribute('data-book')){s.book=e.target.value;s.volume=s.chapter=null;writing(s);}
      if(e.target.hasAttribute('data-board')){s.board=e.target.value;s.connect=null;canvasView(s);}
      if(e.target.hasAttribute('data-video')){loadVideos(s,Array.from(e.target.files||[]));e.target.value='';}
    },opts);
    view.addEventListener('input',e=>{
      const {chapter}=selections(s);
      if(e.target.hasAttribute('data-books-filter')){
        const query=e.target.value.trim().toLowerCase(),tiles=[...view.querySelectorAll('[data-act="book-open"]')];
        for(const tile of tiles){const b=s.data.books.find(book=>book.id===tile.dataset.id);tile.hidden=!((b.title+' '+(b.idea||'')).toLowerCase().includes(query));}
        view.querySelector('[data-no-books]').hidden=!tiles.length || tiles.some(x=>!x.hidden);
      }
      if(e.target.hasAttribute('data-ch-title')&&chapter){chapter.title=e.target.value;const item=view.querySelector('.tb-current');if(item) item.lastChild.textContent=chapter.title || '未命名章节';changed(s);}
      if(e.target.hasAttribute('data-ch-body')&&chapter){chapter.text=e.target.value;view.querySelector('[data-count]').textContent=words(chapter.text)+' 字';changed(s);}
    },opts);
    view.addEventListener('pointerdown',e=>dragging(s,e),opts);
    view.addEventListener('keydown',e=>{
      if(e.key==='Enter' && e.target.hasAttribute('data-board-title')){e.preventDefault();view.querySelector('[data-act=board-new]').click();return;}
      const grip=e.target.closest('[data-drag]'); if(!grip || !['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
      const card=selectedBoard(s).cards.find(c=>c.id===grip.dataset.drag);e.preventDefault();
      moveCard(s,card,card.x+(e.key==='ArrowRight'?12:e.key==='ArrowLeft'?-12:0),card.y+(e.key==='ArrowDown'?12:e.key==='ArrowUp'?-12:0));changed(s);
    },opts);
    if(name==='writing')writing(s); else if(name==='canvas'){
      canvasView(s);
      s.videoPoll=setInterval(()=>{
        const b=selectedBoard(s);if(!b || !s.board)return;
        for(const c of b.cards)if(c.job && !c.pollFailed && ['PENDING','RUNNING'].includes(c.job.status))pollBoardVideo(s,b,c).catch(e=>s.api.notify(e.message));
      },10000);
    }else {
      const legacy = () => {view.className='tb-wrap';renderCutter(s);};
      import('/cut-workbench.js').then(({openCutWorkbench})=>{
        if (!s.signal.aborted) openCutWorkbench(s,legacy,()=>changed(s));
      }).catch(error=>{if(!s.signal.aborted){api.notify(error.message);legacy();}});
    }
  }

  function renderCutter(s) {
    s.view.innerHTML=summary('一键切割','选择本地视频，按目标时长拆成可单独保存的分集。')+
      `<div class="tb-cut"><div class="tb-cut-left"><section class="tb-source"><h2>视频来源</h2><label class="tb-filedrop">选择本地视频<input type="file" data-video accept="video/*,.mkv,.mov,.avi,.webm"></label><video controls playsinline preload="metadata" data-preview hidden></video><p data-source>支持 MP4、MOV、MKV、AVI 和 WebM。</p></section><section class="tb-results"><h2>分集预览</h2><div data-plan><p>选择视频后，将按切割规则显示预计分集。</p></div></section></div><section class="tb-settings"><h2>切割规则</h2><label class="tb-label">每集目标时长（秒）<input type="number" data-seconds min="1" max="86400" step="1" value="${Math.max(1,Math.min(86400,Number(s.data.cutSeconds)||30))}"></label><div class="tb-cut-fields"><label class="tb-label">从第几集开始<input type="number" data-first min="1" max="99999" step="1" value="${Math.max(1,Math.min(99999,Number(s.data.cutFirst)||1))}"></label><label class="tb-label">文件名前缀<input data-prefix maxlength="60" value="${esc(s.data.cutPrefix||'')}" placeholder="默认使用原文件名"></label></div><label class="tb-label">切割引擎<select data-engine><option value="browser">浏览器精确切片</option></select></label><p data-engine-hint>输出为 WebM，保留可播放的声音。</p>${button('split','开始切割','tb-main','disabled')}</section></div><section class="tb-results"><h2>本次结果</h2><p data-status role="status">选择视频后可开始切割。</p><div data-results></div></section>`;
    const hint=s.view.querySelector('[data-engine-hint]');
    const head=s.view.querySelector('.tb-head');head.insertAdjacentHTML('afterbegin','<small>LOCAL VIDEO TOOL</small>');
    s.view.querySelector('.tb-cut-left').append(s.view.querySelector('.tb-cut + .tb-results'));
    s.sources=[];s.rules=(s.data.cutRules||[]).map(r=>({...r}));s.first=Number(s.data.cutFirst)||1;
    const chooser=s.view.querySelector('[data-video]');chooser.multiple=true;
    chooser.parentNode.firstChild.textContent='选择本地视频（可多选或追加）';
    s.view.querySelector('[data-source]').insertAdjacentHTML('beforebegin','<div data-sources></div>');
    s.view.querySelector('[data-seconds]').parentNode.firstChild.textContent='未覆盖集数的默认时长（秒）';
    s.view.querySelector('.tb-cut-fields').insertAdjacentHTML('afterend',`<div class="tb-rule-head"><b>分集时长范围</b>${button('rule-add','＋ 增加范围')}</div><div data-rules></div><p class="tb-rule-note">范围使用实际集数。多段原片按列表顺序串接，一集可以横跨两个原文件。</p>`);
    ruleRows(s);sourceRows(s);
    hint.insertAdjacentHTML('beforebegin','<label class="tb-check" data-pause-option hidden><input type="checkbox" data-pause checked>优先在停顿处切片（最多顺延 10 秒）</label>');
    fetch('/api/cut/engine',{signal:s.signal}).then(r=>r.ok?r.json():{}).then(data=>{
      if(s.signal.aborted || !s.view.isConnected || !data.streamCopy)return;
      const choice=s.view.querySelector('[data-engine]');
      choice.insertAdjacentHTML('afterbegin','<option value="copy">原码流快速切片</option>');choice.value='copy';engineHint();
    }).catch(()=>{});
    function engineHint(){
      const copy=s.view.querySelector('[data-engine]').value==='copy';
      s.view.querySelector('[data-pause-option]').hidden=!copy;
      hint.textContent=copy?'保留原始音轨与画质，边界取下一个视频关键帧。关键帧间隔较长时，片段数量可能较少。':'输出为 WebM，保留可播放的声音。导出时请保持本页显示，处理需要约一个原片时长。';
    }
    s.view.querySelector('[data-engine]').addEventListener('change',engineHint,{signal:s.signal});
    s.view.addEventListener('input',e=>{
      const row=e.target.closest('[data-rule-row]');
      if(row && e.target.dataset.rule)s.rules[Number(row.dataset.ruleRow)][e.target.dataset.rule]=Number(e.target.value);
      if(e.target.hasAttribute('data-first') && e.target.validity.valid && e.target.value){
        const first=Number(e.target.value),delta=first-s.first;
        for(const r of s.rules){r.from+=delta;r.to+=delta;}s.first=first;ruleRows(s);
      }
      if(row||e.target.matches('[data-seconds],[data-first],[data-prefix]'))cutPlan(s);
    },{signal:s.signal});
  }
  function ruleRows(s){
    const range=(key,title,value)=>`<label>${title}<input type="number" step="1" min="1" max="${key==='seconds'?86400:999999}" data-rule="${key}" value="${Number(value)||''}"></label>`;
    s.view.querySelector('[data-rules]').innerHTML=s.rules.map((r,i)=>`<div class="tb-rule" data-rule-row="${i}">${range('from','从第几集',r.from)}${range('to','至第几集',r.to)}${range('seconds','每集秒数',r.seconds)}${button('rule-remove','移除','','data-index="'+i+'"')}</div>`).join('');
  }
  function sourceRows(s){
    const list=s.sources;
    s.view.querySelector('[data-sources]').innerHTML=list.map((item,i)=>`<div class="tb-source-row"><button class="tb-source-name" data-act="source-view" data-index="${i}"><b>${i+1}. ${esc(item.file.name)}</b><small>${item.duration?stamp(item.duration):'时长待读取'}</small></button>${button('source-up','↑','','aria-label="上移原片" data-index="'+i+'" '+(!i?'disabled':''))}${button('source-down','↓','','aria-label="下移原片" data-index="'+i+'" '+(i===list.length-1?'disabled':''))}${button('source-remove','移除','','data-index="'+i+'"')}</div>`).join('');
    s.video=list[0]?.file;s.fileURL=list[0]?.url;
    s.view.querySelector('[data-act=split]').disabled=!list.length||s.busy;
  }
  function segmentPlan(s, duration, seconds){
    const first=Number(s.view.querySelector('[data-first]').value),list=[],rules=[...s.rules].sort((a,b)=>a.from-b.from);
    if(!Number.isInteger(first)||first<1||first>99999||!Number.isInteger(seconds)||seconds<1||seconds>86400)throw Error('请填写有效的起始集数和默认时长。');
    let prev=first-1;
    for(const r of rules){
      if(![r.from,r.to,r.seconds].every(Number.isInteger)||r.from<=prev||r.to<r.from||r.to>999999||r.seconds<1||r.seconds>86400)throw Error('分集范围不能重叠或早于起始集数，每段时长须为 1 至 86400 秒。');
      prev=r.to;
    }
    for(let start=0;start<duration;){
      const ep=first+list.length,rule=rules.find(r=>r.from<=ep&&ep<=r.to);
      let end=Math.min(start+(rule?.seconds||seconds),duration);if(duration-end<.1)end=duration;
      list.push([start,end]);start=end;
      if(list.length>2000)throw Error('分集超过 2000 段，请增加每集时长。');
    }
    return list;
  }
  function clipName(s,index,ext) {
    const prefix=(s.view.querySelector('[data-prefix]').value.trim() || s.video.name.replace(/\.[^./\\]+$/,'') || '视频').replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_');
    const first=Math.max(1,Math.min(99999,Math.trunc(Number(s.view.querySelector('[data-first]').value)||1)));
    return prefix+'-'+String(first+index).padStart(3,'0')+(ext?'.'+ext:'');
  }
  function cutPlan(s) {
    const q=sel=>s.view.querySelector(sel),duration=s.sources.reduce((sum,item)=>sum+item.duration,0),seconds=Number(q('[data-seconds]').value);
    if(!s.sources.length || !Number.isFinite(duration)){q('[data-plan]').innerHTML='<p>所有原片的时长读出后将显示预估分集。无法在浏览器预览的原片可使用原码流引擎读取。</p>';return;}
    try{
      const plan=segmentPlan(s,duration,seconds);
      q('[data-plan]').innerHTML=`<p>${s.sources.length} 个原片 · 共 ${stamp(duration)} · 预计 ${plan.length} 集</p>`+plan.slice(0,10).map(([a,b],i)=>`<div class="tb-plan-row"><b>${esc(clipName(s,i,''))}</b><span>${stamp(a)} – ${stamp(b)}</span></div>`).join('')+(plan.length>10?`<p>另有 ${plan.length-10} 集</p>`:'')+'<p>原码流模式会让切点对齐关键帧。</p>';
    }catch(error){q('[data-plan]').textContent=error.message;}
  }
  function previewSource(s,item) {
    const preview=s.view.querySelector('[data-preview]');preview.hidden=!item;
    if(item){preview.src=item.url;s.view.querySelector('[data-source]').textContent='当前预览 · '+item.file.name;}
    else{preview.removeAttribute('src');preview.load();s.view.querySelector('[data-source]').textContent='支持 MP4、MOV、MKV、AVI 和 WebM。';}
  }
  async function loadVideos(s,files) {
    if(!files.length)return;
    if(s.sources.length+files.length>100)return s.api.notify('每次可选择最多 100 个原片。');
    const added=files.map(file=>{const url=URL.createObjectURL(file);s.urls.add(url);return {file,url,duration:NaN};});
    s.sources.push(...added);sourceRows(s);cutPlan(s);previewSource(s,added[0]);
    s.view.querySelector('[data-results]').replaceChildren();s.view.querySelector('[data-status]').textContent='已就绪。';
    for(const item of added){
      if(s.signal.aborted)break;
      const v=document.createElement('video');v.preload='metadata';v.muted=true;
      try{
        await eventOnce(v,'loadedmetadata',s.signal,()=>{v.src=item.url;v.load();});
        if(!Number.isFinite(v.duration))await eventOnce(v,'seeked',s.signal,()=>{v.currentTime=1e9;});
        item.duration=v.duration;
      }catch{}finally{v.removeAttribute('src');v.load();}
      if(!s.signal.aborted && s.sources.includes(item)){sourceRows(s);cutPlan(s);}
    }
  }
  function showFile(s,url,index,ext,size) {
    const filename=clipName(s,index,ext);
    const anchor=document.createElement('a');anchor.href=url;anchor.download=filename;anchor.className='tb-result';
    const title=document.createElement('strong'), meta=document.createElement('small');
    title.textContent=filename;meta.textContent=`${Math.max(.01,size/1024**2).toFixed(2)} MB · 下载`;
    anchor.append(title,meta);s.view.querySelector('[data-results]').append(anchor);
  }
  function eventOnce(el, name, signal, initiate, timeout=20000) {
    return new Promise((resolve,reject)=>{
      let timer;
      const cleanup=()=>{clearTimeout(timer);el.removeEventListener(name,ok);el.removeEventListener('error',fail);signal.removeEventListener('abort',aborted);};
      const ok=()=>{cleanup();resolve();}, fail=()=>{cleanup();reject(Error('浏览器无法读取这段视频，可尝试原码流快速切片。'));}, aborted=()=>{cleanup();reject(new DOMException('已停止','AbortError'));};
      if(signal.aborted)return aborted();
      el.addEventListener(name,ok,{once:true});el.addEventListener('error',fail,{once:true});signal.addEventListener('abort',aborted,{once:true});
      timer=setTimeout(fail,timeout);
      try{initiate();}catch(err){cleanup();reject(err);}
    });
  }
  async function browserSplit(s,seconds,status) {
    if(!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream)throw Error('浏览器没有 WebM 编码能力，请用 Edge 或 Chrome 打开。');
    const length=s.sources.reduce((n,row)=>n+row.duration,0);
    if(!Number.isFinite(length)||length<=0)throw Error('部分原片无法解码或仍在读取时长，请稍候或使用原码流引擎。');
    const plan=segmentPlan(s,length,seconds),sources=[];
    let offset=0;
    for(const row of s.sources){sources.push({...row,start:offset,end:offset+row.duration});offset+=row.duration;}
    const mime=['video/webm;codecs=vp8,opus','video/webm;codecs=vp9,opus','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
    if(!mime)throw Error('当前浏览器无法编码 WebM。');
    const video=document.createElement('video');video.playsInline=true;video.preload='auto';
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false});
    const ac=new AudioContext();let live=null,frames,stream,rec;
    async function show(source,time){
      if(live!==source){
        await eventOnce(video,'loadeddata',s.signal,()=>{video.src=source.url;video.load();});
        live=source;
      }
      if(Math.abs(video.currentTime-time)>.015)await eventOnce(video,'seeked',s.signal,()=>{video.currentTime=time;});
      if(!canvas.width || !video.videoWidth)throw Error('浏览器无法解码这个原片。');
    }
    function draw(){
      if(video.readyState>=2 && video.videoWidth){
        const scale=Math.min(canvas.width/video.videoWidth,canvas.height/video.videoHeight);
        ctx.fillStyle='black';ctx.fillRect(0,0,canvas.width,canvas.height);
        const w=video.videoWidth*scale,h=video.videoHeight*scale;ctx.drawImage(video,(canvas.width-w)/2,(canvas.height-h)/2,w,h);
      }
    }
    const animate=()=>{draw();frames=requestAnimationFrame(animate);};
    try{
      await ac.resume();await show(sources[0],0);
      const scale=Math.min(1,1280/Math.max(video.videoWidth,video.videoHeight));
      canvas.width=Math.max(2,Math.round(video.videoWidth*scale/2)*2);canvas.height=Math.max(2,Math.round(video.videoHeight*scale/2)*2);
      animate();stream=canvas.captureStream(25);
      const dst=ac.createMediaStreamDestination();ac.createMediaElementSource(video).connect(dst);
      dst.stream.getAudioTracks().forEach(t=>stream.addTrack(t));
      for(let index=0;index<plan.length;index++){
        const [begin,end]=plan[index],chunks=[];
        rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:4000000});
        const stopped=new Promise(resolve=>{rec.onstop=resolve;});
        rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
        for(const source of sources){
          const from=Math.max(begin,source.start)-source.start,to=Math.min(end,source.end)-source.start;
          if(to<=from+.002)continue;
          await show(source,from);draw();
          if(rec.state==='inactive')rec.start(250);else rec.resume();
          await video.play();
          let activeAt=performance.now(),prev=video.currentTime;
          try{
            while(!video.ended && video.currentTime<to){
              if(s.signal.aborted)throw new DOMException('已停止','AbortError');
              if(video.error || rec.state==='inactive')throw Error('原片播放或编码中断。');
              if(video.currentTime!==prev){prev=video.currentTime;activeAt=performance.now();}
              if(performance.now()-activeAt>15000)throw Error('原片播放停滞，请检查文件并保持页面可见。');
              status.textContent=`正在导出第 ${index+1} / ${plan.length} 段 · ${stamp(source.start+video.currentTime)} / ${stamp(length)}`;
              await new Promise(resolve=>setTimeout(resolve,16));
            }
          }finally{video.pause();if(rec.state==='recording')rec.pause();}
        }
        if(rec.state==='inactive')throw Error('此分集没有可编码的视频画面。');
        rec.stop();await stopped;rec=null;
        let blob=new Blob(chunks,{type:mime});
        if(!blob.size)throw Error('生成的片段为空。');
        blob=await window.StudioEditor.finalizeVideo(blob,end-begin).catch(()=>blob);
        const url=URL.createObjectURL(blob);s.urls.add(url);showFile(s,url,index,'webm',blob.size);
      }
      return plan.length;
    }finally{
      cancelAnimationFrame(frames);video.pause();if(rec && rec.state!=='inactive')rec.stop();
      stream?.getTracks().forEach(t=>t.stop());video.removeAttribute('src');video.load();await ac.close().catch(()=>{});
    }
  }
  async function cutAction(s,act,node) {
    if(s.busy)return;
    const index=Number(node.dataset.index);
    if(act.startsWith('source-')){
      const item=s.sources[index];if(!item)return;
      if(act==='source-view'){previewSource(s,item);return;}
      if(act==='source-up' && index>0)[s.sources[index-1],s.sources[index]]=[item,s.sources[index-1]];
      if(act==='source-down' && index<s.sources.length-1)[s.sources[index+1],s.sources[index]]=[item,s.sources[index+1]];
      if(act==='source-remove'){s.sources.splice(index,1);URL.revokeObjectURL(item.url);s.urls.delete(item.url);}
      sourceRows(s);previewSource(s,s.sources[0]);cutPlan(s);return;
    }
    if(act==='rule-add'||act==='rule-remove'){
      if(act==='rule-add'){
        const start=Math.max(s.first,...s.rules.map(r=>r.to+1));
        if(s.rules.length>=100)return s.api.notify('最多可设置 100 个分集范围。');
        s.rules.push({from:start,to:start,seconds:Number(s.view.querySelector('[data-seconds]').value)||30});
      }else s.rules.splice(index,1);
      ruleRows(s);cutPlan(s);return;
    }
    if(act!=='split'||!s.sources.length)return;
    const q=x=>s.view.querySelector(x),seconds=Number(q('[data-seconds]').value),mode=q('[data-engine]').value;
    if(!Number.isInteger(seconds)||seconds<1||seconds>86400)return s.api.notify('每段时长需为 1 至 86400 之间的整数。');
    const first=Number(q('[data-first]').value);
    if(!Number.isInteger(first)||first<1||first>99999)return s.api.notify('起始集数需为 1 至 99999 之间的整数。');
    const ext=s.video.name.split('.').pop().toLowerCase();
    const entries=s.sources.map(({file})=>({ext:file.name.split('.').pop().toLowerCase(),bytes:file.size}));
    if(mode==='copy'&&entries.some(row=>!['mp4','mov','webm','mkv','avi'].includes(row.ext)))return s.api.notify('这种扩展名请使用浏览器精确切片。');
    if(mode==='copy'&&entries.reduce((sum,row)=>sum+row.bytes,0)>2*1024**3-65540)return s.api.notify('原码流引擎每次最多接收 2 GB，请减少原片或使用浏览器精确切片。');
    try{segmentPlan(s,0,seconds);}catch(error){return s.api.notify(error.message);}
    const rules=[...s.rules].sort((a,b)=>a.from-b.from).map(r=>({...r}));
    Object.assign(s.data,{cutSeconds:seconds,cutFirst:first,cutRules:rules,cutPrefix:q('[data-prefix]').value.trim()});changed(s);s.busy=true;
    const controls=[...s.view.querySelectorAll('input,select,[data-act]')].filter(el=>!el.disabled);
    controls.forEach(x=>x.disabled=true);q('[data-preview]').pause();q('[data-results]').replaceChildren();
    const originals=new Set(s.sources.map(item=>item.url));
    for(const u of s.urls)if(!originals.has(u)){URL.revokeObjectURL(u);s.urls.delete(u);}
    const status=q('[data-status]');status.textContent='正在本机处理原片…';
    try{
      let count, pauseNote='';
      if(mode==='copy') {
        const wait=q('[data-pause]').checked?10:0;
        let url=`/api/cut/split?seconds=${seconds}&ext=${ext}&wait=${wait}`,body=s.video;
        if(entries.length>1 || rules.length){
          url='/api/cut/planned';
          const meta=new TextEncoder().encode(JSON.stringify({files:entries,first,seconds,rules,wait})),size=new Uint8Array(4);
          new DataView(size.buffer).setUint32(0,meta.length,true);
          body=new Blob([size,meta,...s.sources.map(r=>r.file)],{type:'application/octet-stream'});
        }
        const r=await fetch(url,{method:'POST',body,signal:s.signal,headers:{'Content-Type':'application/octet-stream'}});
        const data=await r.json();if(!r.ok)throw Error(data.error||'切片失败');count=data.files.length;
        if(wait)pauseNote=data.pauseBoundaries?`，参考 ${data.pauseBoundaries} 处音频停顿`:'，按目标时长匹配关键帧';
        data.files.forEach((file,index)=>showFile(s,file.url,index,ext,file.bytes));
      } else count=await browserSplit(s,seconds,status);
      status.textContent=`已生成 ${count} 段${pauseNote}，点击下方文件保存。`;
      s.api.log?.(`视频切片完成，共 ${count} 段`);
      await save(s);
    }catch(e){if(!s.signal.aborted)status.textContent=e.message||'切片失败。';}
    finally{s.busy=false;if(!s.signal.aborted){controls.forEach(x=>x.disabled=false);sourceRows(s);}}
  }
  window.StudioTools={open,close};
})();

