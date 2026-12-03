(() => {
  'use strict';

  let current = null;
  const steps = [['script', '剧本'], ['assets', '人物与场景'], ['shots', '分镜'], ['preview', '预览与成片']];
  const assetTypes = ['人物', '场景', '道具', '群像', '特效', '妖兽'];
  const angles = ['远景', '全景', '中景', '近景', '特写'];
  const movements = ['固定', '缓推', '缓拉', '向左平移', '向右平移'];
  const imageCache = new Map();
  const uid = () => globalThis.crypto?.randomUUID?.() || (Date.now().toString(36) + Math.random().toString(36).slice(2));
  const esc = text => String(text ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const option = (value, label, selected) => `<option value="${esc(value)}" ${selected ? 'selected' : ''}>${esc(label)}</option>`;
  const choose = (values, selected) => [...new Set([...(selected ? [selected] : []), ...values])].map(s => option(s, s, s === selected)).join('');
  const duration = shot => Math.min(120, Math.max(0.5, Number(shot?.duration) || 3));
  const total = shots => shots.reduce((seconds, shot) => seconds + duration(shot), 0);
  const fmtTime = seconds => `${Math.floor(Math.max(0, seconds) / 60).toString().padStart(2, '0')}:${Math.floor(Math.max(0, seconds) % 60).toString().padStart(2, '0')}`;
  const newEpisode = title => ({id:uid(), title, script:'', shots:[]});
  const newShot = () => ({id:uid(), title:'新镜头', description:'', dialogue:'', duration:3, image:'', angle:'中景', movement:'固定'});
  const typeName = value => ({character:'人物', person:'人物', role:'人物', '角色':'人物', location:'场景', scene:'场景', prop:'道具', item:'道具'}[value] || (assetTypes.includes(value) ? value : '道具'));
  const textCount = text => [...String(text || '').replace(/\s/g, '')].length;

  function urlOf(s, raw) {
    if (!raw) return '';
    let source;
    try {
      source = s.api.assetUrl ? s.api.assetUrl(raw) : raw;
      if (typeof source !== 'string' || !source.trim()) return '';
      const value = new URL(source, document.baseURI);
      return value.origin === location.origin || /^data:(image|audio)\//i.test(source) ? value.href : '';
    } catch { return ''; }
  }

  function imageTag(s, source, alt, cls = '') {
    const url = urlOf(s, source);
    return url ? `<img class="${cls}" src="${esc(url)}" alt="${esc(alt)}" loading="lazy">` : '';
  }
  function setShotImage(shot, url) {
    shot.image = url; shot.video = ''; shot.videoName = ''; delete shot.generatedPrompt;
    if (shot.capturedTail) delete shot.lastFrame;
    delete shot.capturedTail;
  }

  function dirty(s, immediate = false) {
    if (s.timer) clearTimeout(s.timer);
    s.pending = true;
    if (immediate) return flush(s);
    s.timer = setTimeout(() => flush(s), 350);
  }

  async function flush(s) {
    clearTimeout(s.timer);
    if (!s.pending) return;
    s.pending = false;
    try { await s.api.save(); }
    catch (error) {
      s.pending = true;
      s.api.notify('保存失败，请稍后再试：' + (error.message || error));
    }
  }

  function displayNumber(item,index) {
    return /^[1-9]\d{0,4}$/.test(String(item.sourceNumber))?Number(item.sourceNumber):index+1;
  }

  function markAttentionNumbers(s) {
    const ep=episode(s),numbers=new Set(),unrecognized=[],missing=[];
    const tokens=(s.attentionInput||'').trim().replace(/\s*([-~～])\s*/g,'$1').split(/[\s,，、;；]+/).filter(Boolean);
    for(const token of tokens){
      const match=token.replace(/^(?:分镜|镜头|#)/,'').match(/^(\d+)(?:[-~～](\d+))?$/);
      const from=Number(match?.[1]),to=Number(match?.[2]??match?.[1]);
      if(!match||!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||from<1||to<1||Math.abs(to-from)>=5000){
        unrecognized.push(token);continue;
      }
      const step=from<=to?1:-1;
      for(let n=from;numbers.size<5000;n+=step){numbers.add(n);if(n===to)break}
    }
    const byNumber=new Map();
    ep.shots.forEach((item,i)=>{
      const no=displayNumber(item,i);
      if(!byNumber.has(no))byNumber.set(no,[]);
      byNumber.get(no).push(item);
    });
    const matched=[];
    for(const no of numbers){
      if(byNumber.has(no))matched.push(...byNumber.get(no));
      else missing.push(no);
    }
    const details=[];
    if(missing.length)details.push('未找到 '+missing.join('、'));
    if(unrecognized.length)details.push('无法识别 '+unrecognized.join('、'));
    if(!matched.length)return s.api.notify(details.join('；')||'请输入要加入待处理的镜号，例如 13,19,18');
    const changed=matched.filter(item=>!item.attention);
    for(const item of changed)item.attention=true;
    s.shotFilter='attention';s.shotId=matched[0].id;s.attentionInput='';
    if(changed.length)dirty(s,true);
    render(s);
    s.api.notify([changed.length?`已将 ${changed.length} 个镜头加入待处理`:'这些镜头已经在待处理列表中',...details].join('；'));
  }

  function episode(s) {
    return s.project.episodes.find(item => item.id === s.episodeId) || s.project.episodes[0];
  }
  function selected(s) {
    return episode(s).shots.find(shot => shot.id === s.shotId) || episode(s).shots[0];
  }
  function logAction(s, text) {
    s.api.log?.(`《${s.project.title}》${text}`);
  }
  function notifyError(s, error) {
    s.api.notify(error?.message || String(error));
  }

  function dialog(s, title, body, confirm = '保存', danger = false, setup = null) {
    return new Promise(resolve => {
      const d = document.createElement('dialog');
      d.className = 'ed-dialog';
      d.setAttribute('aria-label', title);
      d.innerHTML = `<form><h2>${esc(title)}</h2>${body}<div class="ed-dialog-actions"><button class="ed-btn" type="button" data-dismiss>取消</button><button class="ed-btn ${danger ? 'ed-danger' : 'ed-primary'}" type="submit">${esc(confirm)}</button></div></form>`;
      s.root.append(d);
      let result = null;
      d.querySelector('form').addEventListener('submit', event => {
        event.preventDefault();
        if (!d.querySelector('form').reportValidity()) return;
        const values = new FormData(d.querySelector('form'));
        result = Object.fromEntries(values);
        if (values.has('referenceFiles')) result.referenceFiles = values.getAll('referenceFiles').filter(file => file.size);
        d.close();
      });
      d.querySelector('[data-dismiss]').onclick = () => d.close();
      d.addEventListener('close', () => { d.remove(); resolve(result); }, {once:true});
      d.addEventListener('click', event => {
        if (event.target !== d) return;
        const r = d.getBoundingClientRect();
        if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) d.close();
      });
      setup?.(d);
      d.showModal();
    });
  }

  function splitScript(script, baseSeconds = 3) {
    const src = String(script).replace(/\r/g, '').trim();
    if (!src) return [];
    const speaker = /^([^：:\n]{1,14})[：:]\s*(.{1,})$/;
    const heading = /^(?:镜头\s*[\d一二三四五六七八九十]+|场景\s*[\d一二三四五六七八九十]+|第[\d一二三四五六七八九十]+[场幕镜]|(?:内景|外景)(?:[\s．.·：:、/]|$)|(?:INT|EXT)\.)/i;
    let blocks = src.split(/\n\s*\n/).map(b => b.trim()).filter(Boolean);
    if (blocks.length === 1 && !src.includes('\n') && textCount(src) > 70) {
      blocks = src.match(/[^。！？!?]+[。！？!?]*|[。！？!?]+/g) || blocks;
    }
    const parsed = [];
    for (const block of blocks) {
      let title = '', descriptions = [], lines = [];
      function emit() {
        if (!title && !descriptions.length && !lines.length) return;
        const basis = title || descriptions[0] || lines[0];
        const name = [...basis.replace(/^[#\s]+/, '')];
        const shot = newShot();
        shot.title = name.slice(0, 18).join('') + (name.length > 18 ? '…' : '');
        shot.description = descriptions.join('\n');
        shot.dialogue = lines.join('\n');
        shot.duration = Math.min(120, Math.max(baseSeconds, Math.ceil(textCount(shot.dialogue) / 4.5)));
        parsed.push(shot);
        title = ''; descriptions = []; lines = [];
      }
      for (const item of block.split('\n').map(s => s.trim()).filter(Boolean)) {
        if (heading.test(item) || /^#{1,4}\s/.test(item)) {
          emit();
          title = item.replace(/^#{1,4}\s*/, '');
        } else if (/^(?:大远景|远景|全景|中景|近景|特写|空镜|画面|动作|运镜|转场)[：:]/.test(item)) {
          if (lines.length) emit();
          descriptions.push(item);
        } else if (speaker.test(item) || /^[「“『]/.test(item)) {
          lines.push(item);
        } else {
          if (lines.length) emit();
          descriptions.push(item.replace(/^[△▲]\s*/, ''));
        }
      }
      emit();
    }
    return parsed;
  }

  function header(s) {
    const ep = episode(s), p = s.project;
    const badge=(key,no,label,count)=>`<button class="stage-tab pipeline-node ${s.tab===key?'active':''}" data-ed="tab" data-value="${key}" ${s.tab===key?'aria-current="step"':''}><span class="stage-tab-no">${no}</span><span class="pipeline-node-info"><b>${label}</b><small>${count}</small></span></button>`;
    return `<nav class="stage-tabs" aria-label="制作步骤"><div class="stage-tabs-group pipeline-flow"><div class="pipeline-node is-static src-metric"><span class="pipeline-node-icon">${s.api.icon('file-text')}</span><span class="pipeline-node-info"><b data-ed-source-total>${p.chapters.reduce((n,c)=>n+textCount(c.text),0)}</b><small>原文 · 字</small></span></div><span class="pipeline-link ${p.episodes.length?'lit':''}"></span>${badge('script',1,'剧本',p.episodes.length+' 集')}<span class="pipeline-link ${p.episodes.some(e=>e.shots.length)?'lit':''}"></span>${badge('shots',2,'分镜',p.episodes.filter(e=>e.shots.length).length+' 份')}</div>
    <div class="stage-tabs-actions">${s.tab==='script'?`<span class="prompt-status-chip">${s.api.icon('pencil')}<span>${p.scriptPrompt?'自定义':'内置'}</span></span><button class="el-button el-button--small" data-ed="generation-settings">${s.api.icon('settings')}生成设置</button><button class="el-button el-button--small" data-ed="script-prompt">${s.api.icon('adjustments')}提示词</button>`:''}<button class="asset-dock" data-ed="tab" data-value="assets"><span class="asset-dock-icon">${s.api.icon('stack-2')}</span><span class="asset-dock-copy"><b>元素库</b><small>${p.assets.length} 项资产 · 提取与出图</small></span><span aria-hidden="true">›</span></button></div></nav>`;

  }

  function chapterReel(s) {
    const p=s.project,ep=episode(s),selected=s.chapterId,only=s.onlyUnfinished===true;
    const command=(name,label,icon,cls='',disabled=false)=>`<button class="el-button el-button--small ${cls}" data-ed="${name}" ${disabled?'disabled':''}>${s.api.icon(icon)}<span>${label}</span></button>`;
    function frame(item){
      const active=!selected&&ep===item,stale=item.adaptedSource!==undefined&&item.chapterId&&sourceFor(s,item).text!==item.adaptedSource;
      return `<button class="film-frame ${active?'active':''} ${stale?'stale':item.script?'done':''}" data-ed="select-episode" data-value="${esc(item.id)}" aria-pressed="${active}"><span class="film-frame-holes"></span><span class="film-frame-no">${p.episodes.indexOf(item)+1}</span><span class="film-frame-title">${esc(item.title)}</span><span class="film-frame-status">${stale?'原文已改':item.script?'已完成':'待生成'}</span><span class="film-frame-holes"></span></button>`;
    }
    const linked=new Set(p.chapters.map(c=>c.id)),orphan=p.episodes.filter(e=>!linked.has(e.chapterId));
    return `<section class="ep-reel-shell"><div class="ep-reel-toolbar"><div class="ep-reel-title"><strong>剧集胶片带</strong><span class="ep-reel-count">${p.chapters.length} 章 · ${p.episodes.length} 集</span></div><div class="ep-reel-actions"><label class="rail-batch-opt"><input type="checkbox" data-ed-field="only-unfinished" ${only?'checked':''}>只生成未完成</label>${command('adapt-book','整本改编','wand','el-button--success is-plain',!p.chapters.length||s.aiBusy)}${s.batch?command('stop-script-batch','停止 '+s.batch.completed+'/'+s.batch.total,'player-stop','el-button--danger'):command('batch-scripts',only?'补齐未完成':'全部生成','wand','el-button--primary',s.aiBusy)}${command('append-chapter','追加章节','plus')}${command('import-book','导入整本 TXT','upload')}${command('import-script','导入剧本','upload')}</div></div><div class="ep-reel" aria-label="剧集胶片带">
      ${p.chapters.map(c=>`<div class="reel-chapter-group"><button class="reel-chapter-tab ${selected===c.id?'active':''}" data-ed="select-chapter" data-value="${esc(c.id)}"><span class="reel-ch-name">${esc(c.title)}</span><span class="reel-ch-len">${textCount(c.text)} 字</span></button><div class="reel-frames">${p.episodes.filter(item=>item.chapterId===c.id).map(frame).join('')||'<span class="reel-empty-hint">未分集</span>'}</div></div>`).join('')}
      ${!p.chapters.length?'<div class="reel-empty">片盘是空的 —— 点「导入整本 TXT」或「追加章节」装上第一卷胶片</div>':orphan.map(frame).join('')}</div></section>`;
  }

  function sourceFor(s,ep){
    const chapter=s.project.chapters.find(c=>c.id===ep.chapterId);
    if(!chapter)return {chapter,text:ep.adaptedSource||''};
    const whole=chapter.text||'',start=Math.max(0,Math.min(whole.length,ep.startOffset||0)),end=Math.max(start,Math.min(whole.length,ep.endOffset??whole.length));
    return {chapter,text:whole.slice(start,end),start,end,length:whole.length};
  }

  function cutEditor(s,ep,src){
    if(s.focusWriting)return '';
    const chooseChapter=`<label class="cut-field"><span>关联章节</span><select data-ed-field="source-chapter"><option value="">未关联章节</option>${s.project.chapters.map(c=>option(c.id,c.title,c===src.chapter)).join('')}</select></label>`;
    if(!src.chapter)return s.project.chapters.length?`<div class="cut-editor">${chooseChapter}</div>`:'';
    return `<div class="cut-editor"><span class="cut-editor-title">${s.api.icon('scissors')}本集在原文中的切片范围</span><label class="cut-field"><span>起始字符</span><input data-cut-start type="number" min="0" max="${src.length}" value="${src.start}"></label><label class="cut-field"><span>结束字符</span><input data-cut-end type="number" min="0" max="${src.length}" value="${src.end}"></label><span class="cut-len">共 ${src.text.length} 字 / 全章 ${src.length} 字</span><button class="el-button el-button--primary is-plain el-button--small" data-ed="save-cut">${s.api.icon('check')}保存切点</button>${chooseChapter}</div>`;
  }

  function settingsPanel(s){
    if(!s.panel||s.tab==='script'&&s.panel==='shot-settings'||s.tab==='shots'&&s.panel!=='shot-settings')return '';
    if(s.panel==='script-prompt'){
      const library=s.api.state.settings.settingsPrompts||[];
      function chooser(key,title){
        const entries=library.filter(x=>(x.kind||'script')===key),field=key==='script'?'scriptPrompt':'storyboardPrompt',value=s.project[field]||'',selected=entries.find(x=>x.content===value);
        return `<section class="prompt-library-block ${value?'is-custom-active':''}"><div class="prompt-library-head"><span>${title}</span><small>${value?'自定义':'内置'}</small></div><div class="prompt-mode-cards"><button class="prompt-mode-card ${value?'':'active'}" data-ed="prompt-builtin" data-value="${key}">${s.api.icon('wand')}<span>使用内置</span><small>${key==='script'?'启用冷开场、精准提纯等内置开关':'按剧本段落拆分镜头'}</small></button><button class="prompt-mode-card ${value?'active':''}" data-ed="prompt-custom" data-value="${key}" ${entries.length||value?'':'disabled'}>${s.api.icon('file-text')}<span>使用自定义</span><small>${esc(selected?.title|| (value?'项目提示词':'先到提示词库新增或导入'))}</small></button></div><select aria-label="选择${title}" data-ed-field="choose-prompt" data-kind="${key}" ${entries.length?'':'disabled'}><option value="">选择${title}</option>${entries.map(e=>option(e.id,e.title,e===selected)).join('')}</select>${value?`<div class="prompt-library-preview"><pre>${esc(value)}</pre></div>`:'<p class="muted">前往「设置 → 提示词库」添加，这里仅选择。</p>'}</section>`;
      }
      return `<section class="custom-prompt-panel" data-ed-settings><div class="section-title">${s.api.icon('pencil')}<span>选择提示词</span></div><div class="custom-prompt-grid">${chooser('script','剧本提示词')}${chooser('storyboard','分镜提示词')}</div><div class="ed-actions"><button class="el-button el-button--small" data-ed="prompt-library">打开提示词库</button><details><summary>直接编辑剧本提示词</summary><textarea name="prompt" rows="4">${esc(s.project.scriptPrompt||defaultPrompt)}</textarea><button class="ed-btn" data-ed="reset-prompt">恢复内置</button><button class="ed-btn" data-ed="save-settings">保存提示词</button></details></div></section>`;
    }
    if(s.panel==='generation-settings'){
      const p=s.project;
      return `<section class="settings-panel-inline" data-ed-settings><div class="section-title">${s.api.icon('settings')}<span>剧本生成设置</span></div>${p.scriptPrompt?'<p class="muted">当前使用自定义剧本提示词。可在「提示词」里切回内置。</p>':`<div class="gen-settings-grid"><label class="gen-field"><span class="gen-field-label">改编强度</span><select name="adaptation" data-ed-field="adapt-strength">${Object.entries(adaptationModes).map(([key,label])=>option(key,label,key===(p.adaptation||'faithful'))).join('')}</select><p class="adaptation-strength-hint">${esc(adaptationModes[p.adaptation||'faithful'])}</p></label><div class="gen-switches">${scriptFlags.map(([id,label,_,defaultOn])=>`<label><input type="checkbox" role="switch" data-ed-field="script-flag" value="${id}" ${(p.scriptFlags?.[id]??defaultOn)?'checked':''}><span>${label}</span></label>`).join('')}</div></div>`}</section>`;
    }
    return s.panel==='shot-settings'?'<div data-shot-panel="settings"></div>':'';

  }

  function scriptPage(s) {
    const ep=episode(s),chapter=s.project.chapters.find(c=>c.id===s.chapterId),reel=settingsPanel(s)+chapterReel(s);
    if(chapter)return reel+`<section class="ed-paper ed-manuscript"><div class="ed-panel-title"><div><div class="ed-meta">章节原文</div><h2>${esc(chapter.title)}</h2></div><span class="ed-count" data-ed-word>${textCount(chapter.text)} 字</span></div><label class="ed-label" for="ed-script">章节正文</label><textarea class="ed-script" id="ed-script" data-ed-field="chapter-text">${esc(chapter.text)}</textarea><div class="ed-actions ed-end"><button class="ed-btn" data-ed="rename-chapter">章节名称</button><button class="ed-btn ed-primary" data-ed="chapter-to-episode">按本章新建分集</button></div></section>`;
    const index=s.project.episodes.indexOf(ep),src=sourceFor(s,ep),stale=!!(src.chapter&&ep.adaptedSource!==undefined&&src.text!==ep.adaptedSource);
    return reel+`<section class="editor-deck"><div class="editor-cockpit ed-paper ed-script-cockpit ${s.focusWriting?'focus-writing':''}"><header class="cockpit-head"><button class="cockpit-nav ed-btn" data-ed="script-prev" aria-label="上一集" ${index?'':'disabled'}>‹</button><div class="cockpit-title"><div class="eyebrow">EP ${String(index+1).padStart(2,'0')}</div><h2>${esc(ep.title)}</h2></div><button class="cockpit-nav ed-btn" data-ed="script-next" aria-label="下一集" ${index+1<s.project.episodes.length?'':'disabled'}>›</button><div class="cockpit-actions"><button class="ed-btn" data-ed="focus-writing" aria-pressed="${!!s.focusWriting}">${s.focusWriting?'退出专注':'专注写作'}</button><button class="ed-btn ed-primary" data-ed="ai-script">${stale?'原文已改·重生成':ep.script?'重生成':'生成剧本'}</button><button class="el-button el-button--small is-text" data-ed="export-script" ${ep.script?'':'disabled'}>${s.api.icon('download')}导出</button><button class="el-button el-button--small el-button--danger is-plain" data-ed="delete-episode" ${s.project.episodes.length<2?'disabled':''}>${s.api.icon('trash')}删除本集</button></div></header>${cutEditor(s,ep,src)}<div class="duo-grid">
      <section class="duo-col ed-source-col" ${s.focusWriting?'hidden':''}><div class="duo-head"><b>本集原文</b><small>${textCount(src.text)} 字</small></div><pre class="duo-text">${esc(src.text||'（无切片）')}</pre></section>
      <section class="duo-col duo-col-script"><div class="duo-head"><label for="ed-script">剧本</label><small data-ed-word>${textCount(ep.script)} 字</small></div><textarea class="ed-script" id="ed-script" data-ed-field="script" placeholder="剧本正文">${esc(ep.script)}</textarea></section></div><div class="ed-actions ed-end cockpit-status"><button class="el-button el-button--small is-text" data-ed="episode-menu">管理剧集</button><span>原文 <b>${src.text.length}</b> 字 → 剧本 <b data-cockpit-count>${ep.script.length}</b> 字</span><span class="cockpit-status-fill"></span><button class="ed-btn" data-ed="tab" data-value="shots">去分镜 →</button><button class="ed-btn ed-primary" data-ed="split">生成分镜</button></div></div></section>`;
  }

  function assetsPage(s) { return window.ElementDesk.gallery(s); }

  function linkedAssets(project,shot) {
    const ids = new Set(Array.isArray(shot.assetIds) ? shot.assetIds : []);
    return project.assets.filter(asset => ids.has(asset.id)).flatMap(asset=>AssetVariants.resolve(asset,shot));
  }

  function imagePrompt(project,shot) {
    const refs = linkedAssets(project,shot).map(a =>
      [typeName(a.type) + '「' + a.name + '」',a.description].filter(Boolean).join('：'));
    return [
      `原创中文漫剧分镜，${shot.angle || '中景'}，${ratioOf(project.ratio)} 构图。`,
      shot.title,shot.description,shot.prompt,
      refs.length ? '本镜元素：\n' + refs.join('\n') : '',
      '保持画面主体清晰，不添加文字或字幕。'
    ].filter(Boolean).join('\n');
  }

  function shotAssets(s,shot) {
    const linked = new Set(linkedAssets(s.project,shot).map(a => a.id));
    return `<fieldset class="ed-refs"><legend>本镜元素 <small data-ed-ref-count>已选 ${linked.size}</small></legend>
      ${s.project.assets.length ? `<p>勾选出镜的人物、场景或道具，绘图时会带上资料卡里的描述。</p><div class="ed-ref-list">${s.project.assets.map(a => `<label title="${esc(a.description || a.name)}"><input type="checkbox" data-ed-field="asset-link" value="${esc(a.id)}" ${linked.has(a.id) ? 'checked' : ''}><span>${esc(a.name)}</span><small>${esc(typeName(a.type))}</small></label>`).join('')}</div>` : '<button class="ed-link" data-ed="tab" data-value="assets">为本剧建立第一份元素资料 ↗</button>'}
    </fieldset>`;
  }

  function continuity(s, shot, index, length) {
    const frame = (key, label) => `<div class="ed-frame"><span>${shot[key] ? imageTag(s,shot[key],label) : '▧'}</span><b>${label}</b><button class="ed-link" data-ed="choose-frame" data-value="${key}">${shot[key] ? '替换' : '选图'}</button>${shot[key] ? `<button class="ed-link" data-ed="clear-frame" data-value="${key}">清除</button>` : ''}</div>`;
    return `<fieldset class="ed-refs ed-continuity"><legend>镜头衔接</legend><div class="ed-frame-grid">${frame('firstFrame','开场首帧')}${frame('lastFrame','结束尾帧')}</div><div class="ed-actions">${index ? '<button class="ed-btn" data-ed="previous-tail">沿用上镜尾帧</button>' : ''}${shot.video ? '<button class="ed-btn" data-ed="capture-frame" data-value="first">提取视频首帧</button><button class="ed-btn" data-ed="capture-frame" data-value="last">提取视频尾帧</button>' : ''}${index+1<length && (shot.video || shot.lastFrame || shot.image) ? '<button class="ed-btn" data-ed="next-first">将尾帧交给下一镜</button>' : ''}</div></fieldset>`;
  }

  async function sourceFrame(shot, edge) {
    if (!shot.video) {
      const url = (edge === 'last' ? shot.lastFrame : shot.firstFrame) || shot.image;
      if (!url) throw Error('这个镜头需要先添加画面或导入视频。');
      return url;
    }
    const endSeconds = duration(shot), video = shot.video;
    if (edge === 'last' && shot.capturedTail?.video === video && shot.capturedTail.endSeconds === endSeconds && shot.lastFrame === shot.capturedTail.url) return shot.lastFrame;
    const response = await fetch('/api/video/frame',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({video,edge,endSeconds})});
    const result = await response.json();
    if (!response.ok || !result.url) throw Error(result.error || '读取视频帧失败。');
    if (shot.video !== video || duration(shot) !== endSeconds) throw Error('镜头已修改，请重新提取帧。');
    if (edge === 'last') shot.capturedTail = {video,endSeconds,url:result.url};
    return result.url;
  }

  const panelIconCache=new Map();
  function panelIcon(s,name){
    const names={user:'Avatar',link:'Connection',movie:'Film',video:'VideoCamera',camera:'Camera',settings:'Setting',list:'List',adjustments:'Switch',upload:'Upload',folder:'FolderOpened',refresh:'Refresh',x:'Close',wand:'MagicStick',flag:'WarningFilled',pause:'VideoPause','arrow-up':'ArrowUp','arrow-down':'ArrowDown',top:'Top',bottom:'Bottom'};
    if(!names[name])return s.api.icon(name);
    if(!panelIconCache.has(name)){const el=document.createElement('span');Vue.render(Vue.h(ElementPlusIconsVue[names[name]]),el);panelIconCache.set(name,el.innerHTML);Vue.render(null,el)}
    return panelIconCache.get(name);
  }
  function storyboardCards(s,ep,shots,active) {
    const localIcon=name=>`<i class="el-icon">${panelIcon(s,name)}</i>`;
    const command=(action,label,icon,attr='')=>`<button type="button" class="el-button el-button--small" data-ed="${action}" ${attr}>${icon?localIcon(icon):''}<span>${label}</span></button>`;
    const ready=shots.filter(item=>item.video).length;
    const flagged=shots.filter(item=>item.attention).length;
    const group=s.shotFilter||'all';
    const matches=item=>group==='all'||(group==='unmade'?!item.video:item.attention);
    const tally=[['all','全部',shots.length],['unmade','未生成',shots.length-ready],['attention','待处理',flagged]];
    const attentionEntry=`<form class="shot-custom-attention-group" data-attention-form><label class="shot-timeline-tool-label" for="ed-attention-numbers">按镜号加入</label><span class="el-input el-input--small shot-custom-attention-input"><span class="el-input__wrapper"><input id="ed-attention-numbers" class="el-input__inner" data-attention-numbers aria-label="按镜号加入待处理列表" placeholder="如 13,19,18" autocomplete="off" value="${esc(s.attentionInput||'')}"></span></span><button class="el-button el-button--warning el-button--small is-plain ${s.attentionInput?.trim()?'':'is-disabled'}" type="submit" ${s.attentionInput?.trim()?'':'disabled'}>${localIcon('flag')}<span>加入待处理</span></button></form>`;
    const filters=`<div class="shot-quick-filter-bar"><div class="shot-quick-filter-copy">${localIcon('list')}<strong>分镜列表</strong><span>快速查看未生成或待处理镜头</span></div><div class="shot-attention-filter" role="group" aria-label="分镜快捷列表">${tally.map(([id,label,n])=>`<button data-ed="shot-filter" data-value="${id}" class="${group===id?'active':''}" aria-pressed="${group===id}">${id==='all'?'':localIcon(id==='unmade'?'pause':'flag')}<span>${label} ${n}</span></button>`).join('')}</div>${attentionEntry}${command('manage-shots',s.shotManager?'收起管理':'高级管理','settings')}</div>`;
    const attentionList=flagged&&group!=='unmade'?`<section class="shot-quick-attention-list"><div class="shot-quick-attention-head"><span>${localIcon('flag')}<strong>待处理分镜</strong><small>${flagged} 个</small></span><div><button type="button" data-ed="clear-attention" aria-label="清空本集待处理">清空待处理</button></div></div><div class="shot-quick-attention-items">${shots.map((item,i)=>item.attention?`<button type="button" data-ed="focus-attention" data-value="${esc(item.id)}" class="${item===active?'active':''}"><b>#${displayNumber(item,i)}</b><span>${esc(item.title||'镜头 '+displayNumber(item,i))}</span></button>`:'').join('')}</div></section>`:'';
    const tools=s.shotTools?`<section class="atelier-panel sb-export-tools"><div><strong>导出</strong><div class="ed-actions">${command('export-shot-txt','导出分镜 TXT','download')}${command('jianying','导出到剪映','download')}${command('batch-shots','按镜头导出','list')}</div></div><div><strong>文件</strong><div class="ed-actions">${command('tab','预览与成片','player-play','data-value="preview"')}</div></div></section>`:'';
    const manager=s.shotManager?'<div data-shot-panel="manager"></div>':'';
    const card=(item,i)=>{
      const current=item===active;
      const activate=`data-ed="select-shot" data-value="${esc(item.id)}"`;
      const field=(key,label,placeholder='')=>`<label class="sb-inline-field"><span>${label}</span><input data-ed-field="shot.${key}" aria-label="${label}" value="${esc(item[key]||'')}" placeholder="${esc(placeholder)}"></label>`;
      const detail=(key,label)=>`<div class="sb-inline-field"><span>${label}</span>${esc(item[key]||'—')}</div>`;
      const refs=linkedAssets(s.project,item).map(a=>`<span class="el-tag-chip">${esc(a.name)}</span>`).join('');
      return `<article data-shot-id="${esc(item.id)}" class="shot-card ed-native-shot ${current?'ed-shot-active':''} video-${item.video?'done':'none'}" ${current?'data-current-card':''}><div class="shot-slate" aria-hidden="true">${'<span class="slate-hole"></span>'.repeat(5)}</div>
        <div class="shot-left"><div class="shot-head"><span class="shot-no">${displayNumber(item,i)}</span>${current?`<input class="shot-title" aria-label="镜头标题" maxlength="180" data-ed-field="shot.title" value="${esc(item.title||'')}">`:`<button class="shot-title" ${activate}>${esc(item.title||'镜头 '+(i+1))}</button>`}
        <span class="shot-duration-control">${current?`<input data-ed-field="shot.duration" type="number" aria-label="镜头时长" min=".5" max="120" step=".1" value="${duration(item)}">`:duration(item)} s</span><span class="el-tag el-tag--small el-tag--plain">${item.attention?'待处理':item.video?'已出片':'草稿'}</span>
        <span class="shot-head-acts"><button class="shot-iconbtn" data-ed="flag-shot" data-value="${esc(item.id)}" aria-pressed="${!!item.attention}" title="${item.attention?'移出待处理':'标注为待处理'}">${localIcon('flag')}</button>${current?`${command('move-up','↑','','title="前移镜头"')}${command('move-down','↓','','title="后移镜头"')}`:''}</span></div>
        <pre class="shot-body" data-shot-body="${esc(item.id)}" role="textbox" aria-label="分镜 ${displayNumber(item,i)} 正文" aria-multiline="true" spellcheck="false" contenteditable="${item.locked?'false':'plaintext-only'}">${s.project.hideStoryboardPrompts?'点击查看本镜提示词':window.renderLocalShotBody(item.description||'',{characterNames:linkedAssets(s.project,item).map(a=>a.name)})}</pre>
        <details class="shot-field-details"><summary>镜头参数与台词</summary><div class="shot-body sb-editable-body" ${current?'':activate}>${current?`<label class="sb-inline-field"><span>镜头</span><select data-ed-field="shot.angle" aria-label="景别">${choose(angles,item.angle||'中景')}</select><select data-ed-field="shot.movement" aria-label="运镜">${choose(movements,item.movement||'固定')}</select></label><label class="sb-inline-field"><span>画面与动作</span><textarea data-ed-field="shot.description" rows="3" aria-label="画面与动作" placeholder="谁在哪里，正在做什么？">${esc(item.description)}</textarea></label><label class="sb-inline-field"><span>台词</span><textarea data-ed-field="shot.dialogue" rows="2" aria-label="台词 / 字幕">${esc(item.dialogue)}</textarea></label>${field('prompt','绘图提示')}`:`${detail('angle','镜头')}${detail('description','画面与动作')}${detail('dialogue','台词')}`}</div></details>
        <div class="shot-tags">${refs}${current?`<details class="sb-element-picker"><summary class="el-tag-chip add-tag-chip">＋ 补元素</summary>${shotAssets(s,item)}</details><button class="el-tag-chip add-tag-chip" data-ed="shot-variants" data-value="character">人物造型</button><button class="el-tag-chip add-tag-chip" data-ed="shot-variants" data-value="scene">场景子区域</button><details class="sb-element-picker"><summary class="el-tag-chip add-tag-chip">＋ 参考帧</summary>${continuity(s,item,i,shots.length)}</details>`:''}${!refs?'<span class="shot-tags-empty">未匹配到元素</span>':''}</div></div>
        <div class="shot-video"><div class="shot-video-sticky"><div data-shot-panel="video" data-owner="${esc(item.id)}"></div>
        ${current?`<details class="sb-more-shot"><summary>更多操作</summary><div class="ed-actions">${command('shot-image',item.image?'替换画面':'上传画面','photo')}${command('ai-image','绘制画面','pencil')}${command('official-shot','交给原厂制作','arrow-right')}</div><label>从资料选图<select data-ed-field="library"><option value="">请选择</option>${s.project.assets.filter(a=>a.image).map(a=>option(a.id,a.name,false)).join('')}</select></label></details>`:''}</div></div></article>`;
    };
    const visible=shots.map((item,i)=>matches(item)?card(item,i):'').join('');
    return tools+filters+attentionList+manager+`<div class="shot-list ed-shot-stack density-${s.timelineByEpisode?.get(ep.id)?.cardDensity||'comfortable'}">${visible||'<div class="ed-empty">没有符合条件的镜头</div>'}</div><div class="ed-end"><small>本集总时长 <b data-ed-total>${fmtTime(total(shots))}</b></small>${command('add-shot','在末尾添加镜头','plus')}</div><nav class="shot-jump-dock" aria-label="分镜卡片快速跳转">${[['look-range','批量人物造型','user'],['bindings','绑定总览','link'],['video-overview','视频总览','movie'],['materials','一键截图','camera'],['jump-top','回到页面顶部','top'],['jump-prev','上一个分镜卡片','arrow-up'],['jump-number',shots.length,''],['jump-next','下一个分镜卡片','arrow-down'],['jump-bottom','跳到最后一个分镜卡片','bottom']].map(([k,t,i])=>`<button class="${({'look-range':'shot-jump-dock-look',bindings:'shot-jump-dock-binding','video-overview':'shot-jump-dock-video',materials:'shot-jump-dock-screenshot','jump-number':'shot-jump-dock-count'})[k]||''}" title="${t}" aria-label="${k==='jump-number'?'按镜号跳转':t}" data-ed="${k}">${i?localIcon(i):esc(t)}</button>`).join('')}</nav>`;
  }

  function shotsPage(s) {
    const ep = episode(s), shots = ep.shots, active = selected(s);
    const pills=`<div class="sb-ep-pills"><div class="sb-ep-scroll" aria-label="集数列表">${s.project.episodes.map((item,i)=>`<span class="sb-ep-item ${item===ep?'active':''}"><button class="sb-ep-pill ${item===ep?'active':''} ${item.shots.length?'has-sb':''}" data-ed="select-episode" data-value="${esc(item.id)}" aria-pressed="${item===ep}"><i class="dot"></i>${displayNumber(item,i)} · ${esc(item.title)}</button>${item===ep?'<span class="sb-ep-actions"><button class="sb-ep-action is-danger" data-ed="delete-episode" aria-label="删除本集">×</button></span>':''}</span>`).join('')}<button class="sb-ep-pill sb-ep-add" data-ed="episode-new">＋ 新增集数</button></div></div>`;
    if (!active) return `<div class="ed-paper">${pills}<div class="ed-empty"><h3>准备第一格画面</h3><p>按剧本段落拆分，或从一张空白分镜开始。</p><div class="ed-actions"><button class="ed-btn" data-ed="import-shots">导入分镜</button><button class="ed-btn" data-ed="add-shot">手动添加</button><button class="ed-btn ed-primary" data-ed="split">生成分镜</button></div></div></div>`;
    const done=shots.filter(k=>k.video).length;
    const glyph=(name)=>`<i class="el-icon">${panelIcon(s,name)}</i>`;
    const command=(k,label,icon,cls='')=>`<button type="button" class="el-button el-button--small ${cls}" data-ed="${k}">${glyph(icon)}<span>${label}</span></button>`;
    const toggle=(k,label,icon,on=false)=>`<button type="button" class="atelier-toggle ${on?'on':''}" data-ed="${k}" aria-pressed="${on}">${glyph(icon)}<span>${label}</span>${k==='ai-video'?'<small class="sb-toggle-mark">'+esc(ShotVideoOptions.videoProviderOptions.find(v=>v.value===ep.videoSettings?.provider)?.label||'即梦 CLI')+'</small>':''}</button>`;
    const consoleBar=`<section class="sb-console"><div class="sb-console-row">${pills}<div class="sb-console-side"><div class="sb-progress-orbit"><svg viewBox="0 0 44 44" aria-hidden="true"><circle class="orbit-track" cx="22" cy="22" r="18"></circle><circle class="orbit-fill" cx="22" cy="22" r="18" stroke-dasharray="${done/shots.length*113.1} 113.1"></circle></svg><div class="sb-progress-copy"><b>${done}/${shots.length}</b><small>已出片</small></div></div>
    <div class="sb-side-group">${command('split','重生成分镜','video')}</div><div class="sb-side-group">${command('video-all','一键生成本集视频','movie','el-button--primary')}${command('video-range','自定义范围','movie','is-plain')}</div><div class="sb-side-group">${command('video-overview','视频总览 '+done+'/'+shots.length,'movie','el-button--primary is-plain')}${command('bindings','绑定总览','link')}</div><div class="sb-side-group">${command('refresh-tracking','一键重新抓取','refresh','is-plain')}${command('clear-tracking','一键强制移除','x','el-button--danger is-plain')}</div></div></div>
    <div class="sb-console-row sb-console-foot"><div class="atelier-toggles">${toggle('shot-settings','分镜设置','settings',s.panel==='shot-settings')}${toggle('manage-shots','镜头管理','list',!!s.shotManager)}${toggle('ai-video','视频引擎','video')}${toggle('script-prompt','提示词','adjustments')}${toggle('import-shots','导入分镜','upload')}${toggle('shot-tools','导出与工具','folder',!!s.shotTools)}</div><div class="sb-console-batch">${command('bind-episode','AI绑定全部','wand')}${command('bind-range','范围绑定','wand')}${command('look-range','批量造型','user')}${command('sequence-all','一键首尾帧','movie')}${command('sequence-range','范围首尾帧','movie')}</div></div></section>`;
    return `<section class="storyboard-stage"><div data-shot-panel="batch" style="display:contents"></div><div data-shot-panel="materials" style="display:contents"></div><div data-shot-panel="mediaDialogs" style="display:contents"></div>${consoleBar}${settingsPanel(s)}${storyboardCards(s,ep,shots,active)}</section>`;
  }

  function encoderFor(format, withAudio) {
    if (typeof MediaRecorder === 'undefined') return '';
    const audioCodec = withAudio ? ',mp4a.40.2' : '';
    const types = format === 'mp4'
      ? ['avc1.42001F','avc1.42E01F','avc1'].map(codec => 'video/mp4;codecs='+codec+audioCodec)
      : ['video/webm;codecs=vp9'+(withAudio ? ',opus' : ''),'video/webm;codecs=vp8'+(withAudio ? ',opus' : ''),'video/webm'];
    return types.find(t => MediaRecorder.isTypeSupported(t)) || '';
  }

  function previewPage(s) {
    const ep = episode(s), shots = ep.shots;
    if (!shots.length) return `<section class="ed-paper"><h2>成片预览</h2><div class="ed-empty"><h3>本集还没有镜头</h3><p>先添加一张分镜，再来调整画幅、音轨和字幕。</p><button class="ed-btn ed-primary" data-ed="tab" data-value="shots">去分镜台</button></div></section>`;
    return `<div class="ed-work ed-preview"><section class="ed-paper"><div class="ed-panel-title"><div><div class="ed-meta">${esc(ep.title)}</div><h2>成片预览</h2></div><span class="ed-count">${shots.length} 镜 · ${fmtTime(total(shots))}</span></div>
      <div class="ed-screen"><canvas aria-label="分镜视频画面"></canvas></div><div class="ed-player"><button data-ed="play" class="ed-btn ed-primary">▶ 播放</button><input data-ed-field="seek" aria-label="视频进度" type="range" min="0" max="${total(shots)}" step="0.01" value="${s.time}"><output data-ed-time></output></div>
      <div class="ed-strip">${shots.map((shot,i) => `<button data-ed="seek-shot" data-value="${i}" title="${esc(shot.title)}">镜 ${String(i+1).padStart(2,'0')}</button>`).join('')}</div></section>
      <aside class="ed-paper ed-export"><div class="ed-meta">交片设置</div><h3>画面与声音</h3><label class="ed-label">画幅<select data-ed-field="ratio">${[['16:9','横屏 · 16:9'],['9:16','竖屏 · 9:16'],['1:1','方形 · 1:1']].map(([value, label]) => option(value,label,ratioOf(s.project.ratio) === value)).join('')}</select></label>
      <label class="ed-check"><input type="checkbox" data-ed-field="subtitles" ${ep.subtitles !== false ? 'checked' : ''}> 显示镜头字幕</label>
      <div class="ed-audio"><strong>本集音轨</strong><p>${esc(ep.audio ? ep.audioName || '已添加音频' : '可以用镜头台词生成配音，也可导入录音或配乐。')}</p><div class="ed-actions"><button class="ed-btn" data-ed="speech" ${s.voiceJob ? 'disabled' : ''}>${s.voiceJob?.episode === ep ? '正在生成配音…' : '用镜头台词生成配音'}</button><button class="ed-btn" data-ed="upload-audio">${ep.audio ? '替换音轨' : '导入音频'}</button>${ep.audio ? '<button class="ed-link" data-ed="remove-audio">移除</button>' : ''}</div><p data-ed-voice-status role="status">${esc(s.voiceJob?.episode === ep ? '正在本机按镜头时长合成。' : s.voiceError?.episode === ep ? s.voiceError.text : '')}</p></div>
      <label class="ed-label">导出格式<select data-ed-field="format">${option('webm','WebM',s.format !== 'mp4')}<option value="mp4" ${s.format === 'mp4' ? 'selected' : ''} ${encoderFor('mp4',!!ep.audio) ? '' : 'disabled'}>MP4 · H.264${ep.audio ? ' / AAC' : ''}${encoderFor('mp4',!!ep.audio) ? '' : '（此浏览器不可用）'}</option></select></label>
      <button data-ed="export" class="ed-btn ed-primary ed-wide">↓ 导出视频</button><p class="ed-sub" data-ed-export-status>按镜头时长录制。导出期间请保持本窗口可见。</p><button data-ed="batch-shots" class="ed-link ed-list-export">导出分镜表或 SRT 字幕</button></aside></div>`;
  }

  function render(s) {
    if (current !== s) return;
    pause(s);
    const views = {script:scriptPage, assets:assetsPage, shots:shotsPage, preview:previewPage};
    if(s.root.querySelector('.ed-assets-drawer')?.open)s.root.querySelector('.ed-assets-drawer').close();
    s.dock?.remove();s.dock=null;s.unmountPanels?.();s.unmountPanels=null;
    s.root.innerHTML = `<section class="ed-studio workspace-stage-shell" aria-label="项目制作编辑器">${header(s)}<div class="ed-body">${views[s.tab](s)}</div></section>`;
    if(s.tab==='shots'){
      const ep=episode(s);
      const dock=s.root.querySelector('.shot-jump-dock');
      if(dock){s.dock=dock;document.body.append(dock);dock.onclick=e=>click(s,e).catch(err=>notifyError(s,err));}
      const ops={
        save:()=>dirty(s,true),redraw:()=>render(s),confirm:async(title,text)=>!!await dialog(s,title,'<p>'+esc(text)+'</p>','确定'),
        async apply(item,url,name,seconds,bytes){
          if(!ep.shots.includes(item))return;
          if(item.video && item.video!==url){item.videoHistory??=[];if(!item.videoHistory.some(x=>x.url===item.video))item.videoHistory.unshift({url:item.video,name:item.videoName||item.title,duration:item.duration,bytes:item.videoBytes,createdAt:new Date().toISOString()});item.videoHistory=item.videoHistory.filter(x=>x.url!==url).slice(0,5);}
          item.video=url;item.videoName=name;item.videoBytes=bytes||0;delete item.capturedTail;
          if(seconds)item.duration=Math.min(120,Math.max(.5,Math.round(seconds*10)/10));
          await dirty(s,true);render(s);
        },
        async seko(item){await dirty(s,true);s.api.openTool('motion',{projectId:s.project.id,episodeId:ep.id,shotId:item.id,provider:'seko'})}
      };
      s.unmountPanels=window.ShotPanels(s,ep,{videoOps:ops,save:()=>dirty(s,true),redraw:()=>render(s),number:displayNumber,
        focus(id){s.shotId=id;s.shotFilter='all';render(s);s.root.querySelector('[data-current-card]')?.scrollIntoView({block:'center'})},
        ai:body=>aiCall(s,'chat',{...body,task:'binding'}),binding:()=>s.root.querySelector('[data-ed="bindings"]').click(),tags:item=>linkedAssets(s.project,item)});
      for(const body of s.root.querySelectorAll('[data-shot-body]')){
        const item=ep.shots.find(x=>x.id===body.dataset.shotBody);
        if(item.locked){for(const el of body.closest('article').querySelectorAll('[data-ed-field], [data-ed="remove-shot"],[data-ed="move-up"],[data-ed="move-down"]'))el.disabled=true;}
        let before;
        body.onfocus=()=>{before=item.description||'';body.textContent=before;};
        body.oninput=()=>{if(!item.locked){item.description=body.innerText;dirty(s)}};
        body.onkeydown=e=>{if(e.key==='Escape'){item.description=before;dirty(s);body.blur();}};
        body.onblur=()=>{body.innerHTML=s.project.hideStoryboardPrompts?'点击查看本镜提示词':window.renderLocalShotBody(item.description||'');const detail=body.closest('article').querySelector('[data-ed-field="shot.description"]');if(detail)detail.value=item.description||'';};
      }
    }
    if(s.assetsOpen){
      const drawer=document.createElement('dialog');drawer.className='ed-assets-drawer elements-drawer';drawer.setAttribute('aria-label','选角与资产工坊');
      drawer.innerHTML=`<header class="el-drawer__header"><span class="el-drawer__title">选角与资产工坊 · ${esc(s.project.title)}</span><button class="el-drawer__close-btn" autofocus data-ed="close-assets" aria-label="关闭元素库">×</button></header><div class="el-drawer__body">${assetsPage(s)}</div>`;
      s.root.append(drawer);drawer.addEventListener('cancel',ev=>{ev.preventDefault();s.assetsOpen=false;render(s);});
      drawer.addEventListener('click',ev=>{if(ev.target===drawer&&ev.clientX<drawer.getBoundingClientRect().left){s.assetsOpen=false;render(s);}});
      const search=drawer.querySelector('.ed-asset-query'),imageFilter=drawer.querySelector('[data-gallery-img]');
      function filterGallery(){
        const query=search.value.trim().toLowerCase(),cards=[...drawer.querySelectorAll('[data-asset-search]')];
        for(const card of cards)card.hidden=!card.dataset.assetSearch.toLowerCase().includes(query)||!!imageFilter?.value&&card.dataset.hasImg!==imageFilter.value;
        const count=cards.filter(c=>!c.hidden).length;
        drawer.querySelector('[data-ed-search-none]').hidden=!cards.length||!!count;
        drawer.querySelector('[data-gallery-count]').textContent=count;
      }
      search.oninput=()=>{s.assetSearch=search.value;filterGallery();};
      if(imageFilter)imageFilter.onchange=filterGallery;
      drawer.ondragover=ev=>{if(ev.target.closest('[data-drop-asset]'))ev.preventDefault();};
      drawer.ondrop=async ev=>{
        const id=ev.target.closest('[data-drop-asset]')?.dataset.dropAsset;if(!id)return;ev.preventDefault();
        const file=ev.dataTransfer?.files?.[0],item=s.project.assets.find(a=>a.id===id);
        if(!file||!item)return;
        try{const url=await uploadReference(file);if(current!==s||!s.project.assets.includes(item))return;window.ElementDesk.setImage(item,url);await dirty(s,true);render(s);}catch(e){notifyError(s,e);}
      };
      filterGallery();drawer.showModal();
    }
    if (s.tab === 'preview' && episode(s).shots.length) {
      s.time = Math.max(0, Math.min(s.time, total(episode(s).shots)));
      draw(s);
      preload(s).then(() => { if (s === current && s.tab === 'preview') draw(s); });
    }
  }

  function pick(accept) {
    return new Promise(resolve => {
      const input = document.createElement('input');
      input.type = 'file'; input.accept = accept;
      input.addEventListener('change', () => resolve(input.files[0] || null), {once:true});
      input.addEventListener('cancel', () => resolve(null), {once:true});
      input.click();
    });
  }

  async function upload(s, kind, callback) {
    const file = await pick(kind === 'image' ? 'image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp' : 'audio/mpeg,audio/wav,audio/ogg,audio/mp4,audio/webm,.m4a,.mp3,.wav,.oga');
    if (!file || s !== current) return;
    const extension = file.name.split('.').pop().toLowerCase();
    const mime = file.type || ({mp3:'audio/mpeg', wav:'audio/wav', m4a:'audio/mp4', oga:'audio/ogg', jpg:'image/jpeg', png:'image/png'}[extension]);
    if (!mime?.startsWith(kind + '/')) throw Error('所选文件的格式不受支持。');
    const response = await fetch('/api/media', {method:'POST', headers:{'Content-Type':mime}, body:file});
    if (!response.ok) {
      const detail = await response.json().catch(() => ({}));
      throw Error(detail.error || `上传失败（${response.status}）`);
    }
    const {url} = await response.json();
    if (!url) throw Error('未收到素材地址。');
    callback(url, file.name);
    dirty(s, true);
    if (s === current) render(s);
  }

  async function uploadReference(file) {
    if (!file || !['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 8*1024*1024) throw Error('请选择 8 MB 以内的 PNG、JPEG 或 WebP 参考图。');
    const response = await fetch('/api/media',{method:'POST',headers:{'Content-Type':file.type},body:file});
    const result = await response.json();
    if (!response.ok || !result.url) throw Error(result.error || '参考图保存失败。');
    return result.url;
  }

  async function editAsset(s, a) {
    const item = a || {id:uid(), type:s.assetType || '人物', name:'', description:'', image:''};
    const result = await dialog(s, a ? '编辑资料' : '新建资料', `<label class="ed-label">名称<input name="name" required maxlength="120" value="${esc(item.name)}" autofocus></label><label class="ed-label">类别<select name="type">${choose(assetTypes,typeName(item.type))}</select></label><label class="ed-label">描述<textarea name="description" rows="3" placeholder="记录外观、特征或参考细节">${esc(item.description)}</textarea></label>${a ? '<button type="button" class="ed-link ed-delete-asset" data-ed="remove-asset" data-value="'+esc(a.id)+'">删除这份资料</button>' : ''}`);
    if (!result || !result.name.trim() || current !== s) return;
    Object.assign(item, {name:result.name.trim(), type:result.type, description:result.description});
    if (!a) s.project.assets.push(item);
    if (s.assetType) s.assetType = item.type;
    dirty(s,true); render(s);
  }

  async function manageEpisodes(s,mode=null) {
    const ep = episode(s), result = mode?{mode}:await dialog(s, '管理剧集', `<label class="ed-label">操作<select name="mode"><option value="new">添加一集</option><option value="rename">重命名当前剧集</option>${s.project.episodes.length > 1 ? '<option value="delete">删除当前剧集</option>' : ''}</select></label><label class="ed-label">新名称<input name="title" maxlength="150" placeholder="当前：${esc(ep.title)}"></label>`, '确定');
    if (!result || s !== current) return;
    if (result.mode === 'delete') {
      if (!await dialog(s,'删除这一集？', `<p>《${esc(ep.title)}》的正文和 ${ep.shots.length} 个镜头将一起移入回收站。</p>`, '移入回收站', true)) return;
      s.project.deletedEpisodes ??= [];
      s.project.deletedEpisodes.push({episode:ep,index:s.project.episodes.indexOf(ep),deletedAt:new Date().toISOString()});
      s.project.episodes = s.project.episodes.filter(item => item !== ep);
      s.episodeId = s.project.episodes[0].id;
    } else if (result.mode === 'new') {
      const next = newEpisode(result.title.trim() || '第 ' + (s.project.episodes.length+1) + ' 集');
      s.project.episodes.push(next); s.episodeId = next.id;
    } else if (result.title.trim()) ep.title = result.title.trim();
    else return s.api.notify('请填写新的剧集名称。');
    s.chapterId = null; s.shotId = null; s.time = 0; dirty(s,true); render(s);
  }

  async function split(s) {
    const ep=episode(s),base=duration({duration:s.project.defaultShotSeconds||3}),original=ep.script;
    let list=splitScript(original,base);
    if(list.length&&s.project.storyboardPrompt){
      if(s.aiBusy)return s.api.notify('已有生成任务进行中。');
      const consent=await dialog(s,'生成分镜',`<p>使用所选的自定义分镜提示词将本集剧本提交给文本模型。</p>`,'生成分镜');
      if(!consent||s!==current||s.aiBusy)return;s.aiBusy=true;
      try{
        const result=await aiCall(s,'chat',{task:'storyboard',messages:[{role:'system',content:s.project.storyboardPrompt+'\n逐镜输出，每镜以「分镜1：」这样的独立标题开始。'},{role:'user',content:original}]});
        if(s!==current||!s.project.episodes.includes(ep))return;if(ep.script!==original)return s.api.notify('生成期间剧本已修改，请重新生成。');
        if(!result.text?.trim())throw Error('文本模型未返回分镜');
        list=storyboardBlocks(result.text).map((body,i)=>importedShot(body,i,base));
      }finally{s.aiBusy=false}
    }
    if (!list.length) { s.tab = 'script'; render(s); s.root.querySelector('#ed-script')?.focus(); return s.api.notify('请先写一段剧本。'); }
    let existing = [];
    if (ep.shots.length) {
      const choice = await dialog(s,'重新拆分分镜', `<p>从当前剧本识别出 ${list.length} 个镜头。</p><label class="ed-label">保存方式<select name="how"><option value="append">接在已有 ${ep.shots.length} 镜之后</option><option value="replace">替换已有分镜（含配图与字幕）</option></select></label>`, '拆分');
      if (!choice || current !== s) return;
      if (choice.how === 'append') existing = ep.shots;
    }
    ep.shots = [...existing, ...list]; s.shotId = list[0].id; s.time = 0; s.tab = 'shots';
    logAction(s,`从《${ep.title}》拆出 ${list.length} 个镜头`);
    dirty(s,true); render(s); s.api.notify(`已拆成 ${list.length} 个镜头，可逐镜调整。`);
  }

  function storyboardBlocks(text,marker='分镜'){
    const source=String(text||'').replace(/\r\n?/g,'\n').trim();
    if(!source)return [];
    const escaped=(marker.trim()||'分镜').replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    const boundaries=[...source.matchAll(new RegExp('^[ \\t]*'+escaped+'\\s*(\\d+)\\s*[：:、.\\s]?','gm'))];
    const bodies=boundaries.length?boundaries.map((m,i)=>source.slice(m.index+m[0].length,boundaries[i+1]?.index??source.length).trim()):[source];
    return bodies.map(body=>body.replace(/[【\[](?:分镜|镜头)\s*(\d+)\s*[】\]]/g,'（镜头$1）').replace(/[（(〔](?:分镜|镜头)\s*(\d+)\s*[）)〕]/g,'（镜头$1）').replace(/^[ \t]*(?:分镜|镜头)\s*(\d+)\s*[：:][ \t]*/gm,'镜头$1：'));
  }

  function importedShot(body,index,baseSeconds){
    const item=newShot(),fields=new Map(),notes=[];
    const parts=body.split(/^(?=【[^】\n]{1,24}】)/m);
    for(const part of parts){
      const m=/^【([^】\n]+)】[ \t]*([\s\S]*)$/.exec(part);
      if(!m){if(part.trim())notes.push(part.trim());continue;}
      const key=m[1],value=m[2].trim();
      if(['标题','场景','时长','镜头时长','持续时间','景别','运镜','景别与运镜','对白','台词','画面与动作','画面','出图提示词'].includes(key))fields.set(key,[fields.get(key),value].filter(Boolean).join('\n'));
      else notes.push(part.trim());
    }
    item.title=fields.get('标题')||fields.get('场景')||'镜头 '+(index+1);
    const seconds=(fields.get('时长')||fields.get('镜头时长')||fields.get('持续时间')||'').match(/^(\d+(?:\.\d+)?)/);
    item.duration=duration({duration:seconds?seconds[1]:baseSeconds});
    const camera=fields.get('景别与运镜')||'';
    item.angle=fields.get('景别')||angles.find(a=>camera.includes(a))||'中景';
    item.movement=fields.get('运镜')||movements.find(m=>camera.includes(m))||'固定';
    item.dialogue=fields.get('对白')||fields.get('台词')||'';
    item.prompt=fields.get('出图提示词')||'';
    if(camera)notes.unshift('【景别与运镜】'+camera);
    if(fields.has('场景')&&fields.has('标题'))notes.unshift('【场景】'+fields.get('场景'));
    item.description=[fields.get('画面与动作')||fields.get('画面'),...notes].filter(Boolean).join('\n');
    return item;
  }

  async function importShots(s){
    const ep=episode(s);
    const form=await dialog(s,'导入分镜',`<label class="ed-label">分镜标记<input name="marker" value="分镜" maxlength="40"></label><label class="ed-label">打开本机 TXT<input type="file" data-storyboard-file accept=".txt,.md,text/plain"></label><label class="ed-label">分镜正文<textarea name="content" rows="8" required placeholder="分镜1：&#10;【时长】4秒&#10;【画面与动作】门口的雨停了。"></textarea></label><label class="ed-label">导入到《${esc(ep.title)}》<select name="mode"><option value="append">追加到现有 ${ep.shots.length} 镜之后</option>${ep.shots.length?'<option value="replace">替换本集现有分镜及其配图</option>':''}</select></label><p data-board-summary aria-live="polite"></p>`,'导入',false,d=>{
      const area=d.querySelector('[name=content]'),marker=d.querySelector('[name=marker]'),file=d.querySelector('[data-storyboard-file]'),submit=d.querySelector('[type=submit]');
      let ticket=0;function preview(){const blocks=storyboardBlocks(area.value,marker.value),valid=blocks.length&&blocks.every(b=>b.trim());submit.disabled=!valid;
        const out=d.querySelector('[data-board-summary]');if(!valid){out.textContent=blocks.length?'空白分镜缺少正文，请补全后导入。':'粘贴分镜正文或选择 TXT 以预览。';return;}
        const shots=blocks.map((body,i)=>importedShot(body,i,s.project.defaultShotSeconds||3));out.textContent='识别 '+shots.length+' 镜 · '+total(shots)+' 秒 · '+shots.slice(0,3).map(x=>x.title).join(' / ');
      }
      file.onchange=async()=>{const f=file.files[0],n=++ticket;if(!f)return;if(f.size>8*1024*1024){s.api.notify('请选择小于 8 MB 的 TXT。');return;}
        try{const text=await readSourceFile(f);if(!d.isConnected||n!==ticket)return;area.value=text;preview()}catch(e){notifyError(s,e)}};
      area.oninput=()=>{ticket++;preview()};marker.oninput=preview;preview();
    });
    if(!form||current!==s||!s.project.episodes.includes(ep))return;
    const blocks=storyboardBlocks(form.content,form.marker),newShots=blocks.map((body,i)=>importedShot(body,i,s.project.defaultShotSeconds||3));if(!newShots.length)return;
    ep.shots=form.mode==='replace'?newShots:[...ep.shots,...newShots];s.shotId=newShots[0].id;s.time=0;s.tab='shots';s.panel=null;
    logAction(s,'导入《'+ep.title+'》'+newShots.length+'个分镜');await dirty(s,true);render(s);s.api.notify('已导入 '+newShots.length+' 个分镜。');
  }

  function storyboardText(shot,number){
    const fields=[['标题',shot.title],['时长',duration(shot)+'秒'],['景别',shot.angle],['运镜',shot.movement],['对白',shot.dialogue],['出图提示词',shot.prompt],['画面与动作',shot.description]];
    return '分镜'+number+'：\n'+fields.filter(([,v])=>String(v||'').trim()).map(([name,v])=>'【'+name+'】'+v).join('\n');
  }

  function cueTime(ms) {
    const pad = n => String(n).padStart(2,'0');
    return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${String(ms % 1000).padStart(3,'0')}`;
  }

  function csvCell(value) {
    let text = String(value ?? '');
    if (/^\s*[=+@-]/u.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g,'""') + '"';
  }

  async function exportJianying(s,ep,picked,wholeEpisode=false){
    if(s.jianyingBusy)return s.api.notify('本集剪映草稿正在导出。');
    const a=s.api,request=async(path,options)=>(await a.req('/api/jianying/'+path,options)).json();
    const missing=picked.filter(row=>!row.shot.video&&!row.shot.image);if(missing.length)return a.notify('镜头 '+missing.map(r=>r.number).join('、')+' 缺少视频或配图。请补齐，或取消勾选。');
    s.jianyingBusy=true;
    try{
      const cfg=await request('config');
      if(current!==s)return;let chosen=cfg.effective;
      let confirm;
      if(wholeEpisode&&chosen){
        const number=displayNumber(ep,s.project.episodes.indexOf(ep));
        try{await ElementPlus.ElMessageBox.confirm(`确定将第${number}集的所有视频导出到剪映草稿吗？`,'导出到剪映',{type:'info',confirmButtonText:'确定导出',cancelButtonText:'取消'});}
        catch{return;}
        confirm={folder:chosen};
      }else confirm=await dialog(s,'导出到剪映',`<p>将按镜序导出 ${picked.length} 镜，共 ${picked.reduce((n,r)=>n+Math.round(duration(r.shot)*1000),0)/1000} 秒。草稿和视频素材会放在新的子文件夹。</p><label class="ed-label">剪映草稿目录<input name="folder" required value="${esc(cfg.effective)}" placeholder="选择或填写本机已有的专用文件夹"></label><button type="button" class="ed-btn" data-jy-pick>选择文件夹</button><p class="ed-sub">${ep.audio?'使用本集音轨，按所选镜头的原始时间切取。':'视频素材保留原声，静态配图按镜头时长转为视频。'}短视频停在末帧。剪映可继续编辑每段。</p>`,'创建新草稿',false,d=>{
        d.querySelector('[data-jy-pick]').onclick=async ev=>{const b=ev.currentTarget;b.disabled=true;try{const val=await request('pick',{method:'POST'});if(val.effective){chosen=val.effective;d.querySelector('[name=folder]').value=chosen}}catch(err){a.notify(err.message)}finally{b.disabled=false}};
      });
      if(!confirm||current!==s)return;
      if(confirm.folder.trim()!==chosen)await request('config',a.json('PUT',{folder:confirm.folder.trim()}));
      await a.save();a.notify('正在制作剪映草稿…');
      const out=await request('export',a.json('POST',{projectId:s.project.id,episodeId:ep.id,shotIds:picked.map(r=>r.shot.id),expectedFolder:confirm.folder.trim()}));
      logAction(s,'导出剪映草稿《'+out.name+'》');await a.save();
      if(current===s){const d=a.modal('剪映草稿已导出',`<p>${out.shots} 镜 · ${out.duration} 秒</p><label class="field">新草稿文件夹<input readonly value="${esc(out.path)}"></label><p class="ed-sub">在剪映专业版中打开此草稿。素材保存在草稿的 materials 文件夹中。</p><button type="button" class="btn" data-jy-copy>复制草稿路径</button>`);d.querySelector('[data-jy-copy]').onclick=()=>navigator.clipboard.writeText(out.path).then(()=>a.notify('草稿路径已复制')).catch(()=>{d.querySelector('input').focus();d.querySelector('input').select()});}else a.notify('剪映草稿已导出：'+out.path);
    }finally{s.jianyingBusy=false;}
  }
  async function exportShots(s,format='csv') {
    const ep = episode(s);
    if (!ep.shots.length) return s.api.notify('请先添加要导出的分镜。');
    let cursor = 0;
    const rows = ep.shots.map((shot,i) => {
      const start = cursor;
      cursor += Math.round(duration(shot)*1000);
      return {shot,number:i+1,start,end:cursor};
    });
    if(format==='jianying')return exportJianying(s,ep,rows,true);
    const form = await dialog(s,'批量导出分镜',`<label class="ed-label">文件格式<select name="format"><option value="csv">CSV 分镜表</option><option value="txt">分镜 TXT（可再次导入）</option><option value="srt">SRT 字幕</option><option value="jianying">剪映专业版草稿</option></select></label><p>勾选要导出的镜头。保留本集时间轴，SRT 自动跳过无对白的镜头。</p>
      <label class="ed-check ed-all-shots"><input type="checkbox" data-ed-all checked> 全选本集镜头 <small data-ed-picked></small></label>
      <div class="ed-export-list">${rows.map(r => `<label><input type="checkbox" name="take${r.number}" data-ed-take checked><span>镜 ${String(r.number).padStart(2,'0')} · ${esc(r.shot.title || '未命名镜头')}</span><small>${duration(r.shot)} 秒</small></label>`).join('')}</div>`,'导出文件',false,d => {
      d.querySelector('[name=format]').value=format;
      const all = d.querySelector('[data-ed-all]'), picks = [...d.querySelectorAll('[data-ed-take]')];
      const refresh = () => {
        const count = picks.filter(input => input.checked).length;
        all.checked = count === picks.length;
        all.indeterminate = count > 0 && count < picks.length;
        d.querySelector('[data-ed-picked]').textContent = `${count} / ${picks.length}`;
        d.querySelector('[type="submit"]').disabled = !count;
      };
      d.addEventListener('change',e => { if (e.target === all) picks.forEach(input => { input.checked = all.checked; }); refresh(); });
      refresh();
    });
    if (!form || s !== current) return;
    const picked = rows.filter(r => form['take'+r.number]);
    if (!picked.length) return;
    if(form.format==='jianying')return exportJianying(s,ep,picked);
    let contents, mime, suffix;
    if(form.format==='txt'){contents=picked.map(({shot,number})=>storyboardText(shot,number)).join('\r\n\r\n');mime='text/plain';suffix='分镜.txt';} else if (form.format === 'srt') {
      const cues = [];
      for (const row of picked) {
        const dialogue = String(row.shot.dialogue || '').replace(/\r\n?/g,'\n').split('\n').map(line => line.trim()).filter(Boolean).join('\r\n');
        if (dialogue) cues.push(`${cues.length+1}\r\n${cueTime(row.start)} --> ${cueTime(row.end)}\r\n${dialogue}`);
      }
      if (!cues.length) return s.api.notify('所选镜头没有对白。填写台词后即可导出字幕。');
      contents = cues.join('\r\n\r\n')+'\r\n\r\n'; mime = 'application/x-subrip'; suffix = '字幕.srt';
    } else {
      const values = [['镜号','镜头标题','起始时间','结束时间','时长（秒）','景别','运镜','对白','画面说明','本镜元素','出图提示词']];
      const usedPrompt = picked.some(({shot}) => shot.generatedPrompt);
      if (usedPrompt) values[0].push('当前配图生成时的提示词');
      for (const {shot,number,start,end} of picked) {
        const row = [number,shot.title,cueTime(start),cueTime(end),duration(shot),shot.angle || '中景',shot.movement || '固定',shot.dialogue,shot.description,
          linkedAssets(s.project,shot).map(a => typeName(a.type)+' · '+a.name).join(' / '),imagePrompt(s.project,shot)];
        if (usedPrompt) row.push(shot.generatedPrompt);
        values.push(row);
      }
      contents = values.map(row => row.map(csvCell).join(',')).join('\r\n')+'\r\n'; mime = 'text/csv'; suffix = '分镜表.csv';
    }
    const name = [s.project.title,ep.title,suffix].join('-').replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_');
    s.api.download(new Blob(['\uFEFF',contents],{type:mime+';charset=utf-8'}),name);
    logAction(s,'导出《'+ep.title+'》'+suffix);
    dirty(s,true); s.api.notify('已导出'+suffix);
  }

  async function aiCall(s,path,body) {
    const response = await s.api.req('/api/ai/' + path, body === undefined ? {} : {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Error(typeof data.error === 'string' ? data.error : `模型请求失败（${response.status}）。请检查模型设置。`);
    return data;
  }

  async function generateScripts(s,book){
    if(s.aiBusy)return;
    const p=s.project,only=s.onlyUnfinished===true;
    const plans=book?p.chapters.map(chapter=>({chapter,ep:p.episodes.find(e=>e.chapterId===chapter.id),original:chapter.text})):p.episodes.map(ep=>({ep,original:sourceFor(s,ep).text||ep.script}));
    const tasks=plans.filter(x=>x.original?.trim()&&(!only||!x.ep?.script?.trim()));
    if(!tasks.length)return s.api.notify('没有需要生成的剧集，请先填写章节原文或调整生成范围。');
    const ok=await dialog(s,book?'整本改编':'批量生成剧本',`<p>将向当前文本模型逐次提交 ${tasks.length} 个剧本请求。${only?'已完成的剧集会保留。':'生成结果将更新所选剧集的正文。'}</p>`,'开始生成');
    if(!ok||current!==s||s.aiBusy)return;
    const batch=s.batch={total:tasks.length,completed:0,stop:false};s.aiBusy=true;
    try{
      for(const item of tasks){
        if(batch.stop||s!==current)break;
        render(s);const before=item.ep?.script,requirements=scriptRequirements(p);
        const result=await aiCall(s,'chat',{task:book?'adaptation':'script',messages:[{role:'system',content:requirements},{role:'user',content:item.original}]});
        if(s!==current||batch.stop)break;
        if(!result.text?.trim())throw Error('模型未返回剧本。');
        if(item.ep&&(!p.episodes.includes(item.ep)||item.ep.script!==before)||item.chapter&&item.chapter.text!==item.original)throw Error('原文或剧集已变动，批量生成已停止。');
        const ep=item.ep||newEpisode(item.chapter.title);if(!item.ep){ep.chapterId=item.chapter.id;p.episodes.push(ep)}
        ep.script=result.text;ep.adaptedSource=item.original;batch.completed++;await dirty(s,true);if(s.pending)break;
      }
      if(current===s)s.api.notify('已生成 '+batch.completed+' / '+batch.total+' 集。');
    }finally{s.aiBusy=false;s.batch=null;if(current===s)render(s)}
  }

  async function generate(s, button, mode) {
    if (s.aiBusy) return s.api.notify('已有生成任务进行中，请等待完成。');
    s.aiBusy = true; const label = button.textContent; button.disabled = true;
    try {
      const ep = episode(s), shot = selected(s);
      if (mode === 'script' && !(sourceFor(s,ep).text||ep.script).trim()) return s.api.notify('请先输入要改编的故事或章节。');
      const prompt = mode === 'script'
        ? scriptRequirements(s.project)
        : imagePrompt(s.project,shot);
      const candidates = [];
      if (mode === 'image') {
        const add = (image,name) => { if (image && /\.(?:png|jpe?g|webp)$/i.test(image) && !candidates.some(x=>x.image===image)) candidates.push({image,name}); };
        add(shot.firstFrame,'开场首帧');
        for (const asset of linkedAssets(s.project,shot)) add(asset.image,asset.name);
        add(shot.image,'本镜画面'); add(shot.lastFrame,'结束尾帧');
        if (Array.isArray(shot.referenceImages)) shot.referenceImages.forEach((url,i)=>add(url,'上次参考图 '+(i+1)));
      }
      const referencePanel = mode === 'image' ? `<fieldset class="ed-refs"><legend>参考图（最多 9 张）</legend><div class="ed-ref-picks">${candidates.map((item,i)=>`<label><input type="checkbox" name="ref${i}" ${i<9?'checked':''}>${imageTag(s,item.image,item.name)}<span>${esc(item.name)}</span></label>`).join('')}</div><label class="ed-label">从电脑补充参考图<input type="file" multiple accept="image/png,image/jpeg,image/webp" name="referenceFiles"></label></fieldset>` : '';
      const form = await dialog(s,mode === 'script' ? 'AI 改编剧本' : 'AI 绘制分镜',`<label class="ed-label">创作要求<textarea rows="5" name="prompt" required>${esc(prompt)}</textarea></label>${referencePanel}<p class="ed-sub">${mode === 'script' ? '将要求与本集正文发送到已配置的文本模型。' : '将画面描述和所选参考图发送到图像服务。'}模型服务可能按使用量计费。</p>`, '开始生成');
      if (!form?.prompt.trim() || s !== current) return;
      button.textContent = '生成中…';
      s.api.notify('已提交模型请求。');
      if (mode === 'script') {
        const original = sourceFor(s,ep).text||ep.script,priorScript=ep.script;
        const {text} = await aiCall(s,'chat',{task:'storyboard',messages:[{role:'system',content:'你是中文漫剧编剧。按用户要求输出分镜脚本。'},{role:'user',content:form.prompt + '\n\n原文：\n' + original}]});
        if (!text) throw Error('模型未返回文本。');
        if (s !== current || !s.project.episodes.includes(ep)) return;
        const accept = await dialog(s,'审阅改编稿',`<p>应用后会更新《${esc(ep.title)}》的正文。</p><label class="ed-label">改编稿<textarea name="script" rows="12" required>${esc(text)}</textarea></label>`,'采用这版');
        if (!accept || s !== current) return;
        if(ep.script!==priorScript){s.api.notify('剧本已更新，请重新审阅。');return;}ep.script=accept.script;ep.adaptedSource=original;
      } else {
        const referenceImages = candidates.filter((_,i)=>form['ref'+i]).map(item=>item.image);
        if (referenceImages.length + form.referenceFiles.length > 9) throw Error('最多可提交 9 张参考图。');
        for (const file of form.referenceFiles) referenceImages.push(await uploadReference(file));
        const {url} = await aiCall(s,'image',{prompt:form.prompt,referenceImages});
        if (!url || !urlOf(s,url)) throw Error('模型未返回可用图片。');
        if (s !== current || !ep.shots.includes(shot)) return;
        const accept = await dialog(s,'查看绘制结果',`<div class="ed-ai-art">${imageTag(s,url,'生成的分镜画面')}</div><p>将这张图用于镜头「${esc(shot.title)}」。</p>`,'用于本镜');
        if (!accept || s !== current) return;
        setShotImage(shot,url);
        shot.generatedPrompt = form.prompt.trim();
        shot.referenceImages = referenceImages;
      }
      logAction(s,mode === 'script' ? '采用了 AI 改编剧本' : '采用了 AI 分镜配图');
      dirty(s,true); render(s);
    } finally { s.aiBusy = false; button.disabled = false; button.textContent = label; }
  }

  async function speech(s) {
    if (s.voiceJob) return s.api.notify('已有配音正在生成，请稍候。');
    const ep = episode(s);
    const script = () => ep.shots.map(shot => ({dialogue:String(shot.dialogue || '').trim(),duration:duration(shot)}));
    const shots = script(), original = ep.audio || '';
    if (!shots.some(shot => shot.dialogue)) {
      s.api.notify('请先在分镜中填写至少一条台词。');
      return;
    }
    if (original && !await dialog(s,'替换本集音轨？',`<p>配音生成成功后，将替换《${esc(ep.title)}》当前的音轨。</p>`,'生成并替换')) return;
    if (current !== s || !s.project.episodes.includes(ep)) return;
    const controller = new AbortController();
    s.voiceJob = {controller,episode:ep}; s.voiceError = null;
    const tabIsOpen = () => current === s && s.tab === 'preview' && episode(s) === ep;
    const status = text => { const el = s.root.querySelector('[data-ed-voice-status]'); if (el && tabIsOpen()) el.textContent = text; };
    const btn = s.root.querySelector('[data-ed="speech"]');
    if (btn) { btn.disabled = true; btn.textContent = '正在生成配音…'; }
    status('正在本机按镜头时长合成。');
    const timeout = setTimeout(() => controller.abort('timeout'), 300000);
    try {
      const response = await fetch('/api/speech',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({shots}),signal:controller.signal});
      const data = await response.json().catch(()=>({}));
      if (!response.ok) throw Error(typeof data.error === 'string' ? data.error : `本机语音生成失败（${response.status}）。`);
      if (!data.url || !urlOf(s,data.url)) throw Error('未收到有效的本机配音文件。');
      if (current !== s || !s.project.episodes.includes(ep)) return;
      if ((ep.audio || '') !== original || JSON.stringify(shots) !== JSON.stringify(script())) {
        const accept = await dialog(s,'仍使用刚生成的配音？','<p>合成期间本集的镜头或音轨发生了修改。这段配音使用提交时的台词和时长。</p>','使用这版');
        if (!accept || current !== s) return;
      }
      ep.audio = data.url; ep.audioName = ep.title + ' · 镜头配音.wav';
      logAction(s,`生成《${ep.title}》的镜头配音`); dirty(s,true);
      s.api.notify(`《${ep.title}》配音已生成，可以试听并导出。`);
    } catch(err) {
      if (current !== s) return;
      const msg = controller.signal.aborted ? '配音生成超时，请缩短本集后重试。' : err.message || '本机配音生成失败，请重试。';
      s.voiceError = {episode:ep,text:msg}; s.api.notify(msg);
    } finally {
      clearTimeout(timeout); s.voiceJob = null;
      if (tabIsOpen() && !s.recording) render(s);
      else if (s === current && s.tab === 'preview') {
        const other = s.root.querySelector('[data-ed="speech"]');
        if (other) other.disabled = false;
      }
    }
  }

  const defaultPrompt = '保留原文的人物与情节，改成能看见的画面和能听见的对白。镜头间留一个空行，台词写成“名字：内容”，不要附解释。';
  const scriptFlags=[
    ['review','分段质量审稿','逐段检查人物、行动、因果和时空连续性，修正稿件中的疏漏。',true],
    ['final','完整单集终审','成稿前从头至尾核对单集主线、时长、台词和节奏。',true],
    ['cold','首集冷开场','首集用具体冲突冷开场。',true],['hook','单集追看钩子','在集尾保留与主线相关的悬念。',true],
    ['purify','精准提纯','删去重复信息与无法表现的抽象叙述，保留关键情节。',true],['long','长剧本','扩充为完整长剧本，详细呈现可拍摄的动作、对白与场景。',false]
  ];
  function scriptRequirements(p){return p.scriptPrompt||[defaultPrompt,adaptationModes[p.adaptation||'faithful'],...scriptFlags.filter(([key,,,fallback])=>p.scriptFlags?.[key]??fallback).map(([, ,instruction])=>instruction)].filter(Boolean).join('\n')}
  const adaptationModes = {faithful:'忠实改编：保留叙事顺序与关键细节，只做剧本化。',enhanced:'短剧强化：保留主线，让开头的冲突和集尾的悬念更清晰。',rewrite:'二创重构：围绕原文的人物动机重新安排叙事结构，使之适合短剧。'};

  function episodeDrafts(source,fallback){
    const text=source.replace(/\r\n?/g,'\n').trim(),rows=[];
    if(!text)return [];
    let title=fallback,buf=[];
    function finish(){const body=buf.join('\n').trim();if(body)rows.push({title,script:body});buf=[];}
    for(const line of text.split('\n')){
      const m=/^\s*((?:第\s*[零〇一二两三四五六七八九十百千\d]+\s*[集话]|EP\.?\s*\d+))(?:\s*[:：、.－—-]\s*(.{0,100})|\s+(.{1,100}))?\s*$/i.exec(line);
      if(m){finish();title=(m[1]+((m[2]||m[3])?' · '+(m[2]||m[3]):'')).trim();}
      else buf.push(line);
    }
    finish();return rows;
  }

  async function importEpisodeScript(s,ep){
    const form=await dialog(s,'导入剧本',`<label class="ed-label">剧本标题<input name="title" value="${esc(ep.title)}" maxlength="150"></label><label class="ed-label">本机 TXT / MD<input type="file" data-episode-file accept=".txt,.md,text/plain,text/markdown"></label><label class="ed-label">剧本内容<textarea name="text" rows="8" required placeholder="单集直接粘贴，多集在每集开头写「第1集：标题」。"></textarea></label><label class="ed-label">导入方式<select name="mode"><option value="append">添加为新剧集</option><option value="current">第一段更新当前集，其余添加为新集</option></select></label><p data-import-summary aria-live="polite"></p>`,'导入',false,d=>{
      const f=d.querySelector('form').elements,out=d.querySelector('[data-import-summary]'),file=d.querySelector('[data-episode-file]');let ticket=0;
      function preview(){const rows=episodeDrafts(f.text.value,f.title.value.trim()||ep.title);out.textContent=rows.length?'识别 '+rows.length+' 集 · '+rows.slice(0,4).map(r=>r.title).join(' / '):'请粘贴正文或选择文件。';d.querySelector('[type=submit]').disabled=!rows.length;}
      f.text.oninput=()=>{ticket++;preview()};f.title.oninput=preview;
      file.onchange=async()=>{const x=file.files[0],n=++ticket;if(!x)return;if(x.size>8*1024*1024)return s.api.notify('请选择小于 8 MB 的文件。');try{const text=await readSourceFile(x);if(n!==ticket||!d.isConnected)return;f.text.value=text;if(f.title.value===ep.title)f.title.value=x.name.replace(/\.[^.]+$/,'');preview()}catch(e){notifyError(s,e)}};
      preview();
    });
    if(!form||current!==s)return;const rows=episodeDrafts(form.text,form.title.trim()||ep.title);if(!rows.length)return;
    const empty=s.project.episodes.length===1&&!ep.script.trim()&&!ep.shots.length&&!ep.chapterId,overwrite=form.mode==='current';
    if(overwrite&&ep.script.trim()&&!await dialog(s,'更新当前集剧本？','<p>第一段将替换当前集正文，保留已有分镜。其余剧集追加到项目。</p>','确认导入'))return;
    if(current!==s||!s.project.episodes.includes(ep))return;
    let first;
    for(const [i,row] of rows.entries()){
      const keep=!i&&(empty||overwrite),target=keep?ep:newEpisode(row.title);
      target.title=row.title;target.script=row.script;if(!keep)s.project.episodes.push(target);if(!i)first=target;
    }
    s.episodeId=first.id;s.chapterId=null;s.shotId=null;s.tab='script';s.time=0;logAction(s,'导入 '+rows.length+' 集剧本');await dirty(s,true);render(s);
  }

  async function readSourceFile(file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let text;
    if (bytes[0] === 255 && bytes[1] === 254) text = new TextDecoder('utf-16le').decode(bytes);
    else if (bytes[0] === 254 && bytes[1] === 255) text = new TextDecoder('utf-16be').decode(bytes);
    else {
      try { text = new TextDecoder('utf-8',{fatal:true}).decode(bytes); }
      catch { text = new TextDecoder('gb18030').decode(bytes); }
    }
    return text;
  }
  async function readChapters(file) {
    const text=await readSourceFile(file);
    const sections=[], stem=file.name.replace(/\.[^.]+$/,'') || '新章节';
    let title=stem,lines=[];
    function finish() {
      const body=lines.join('\n').trim();
      if (body || title !== stem) sections.push({id:uid(),title,text:body});
      lines=[];
    }
    for (const line of text.replace(/\r\n?/g,'\n').split('\n')) {
      if (/^\s*(?:第[\d〇零一二三四五六七八九十百千万两]+[章回节卷]|chapter\s+[\dIVXLCDM]+\b|#{1,3}\s+).{0,65}$/i.test(line)) {
        finish(); title=line.trim().replace(/^#{1,3}\s+/,'');
      } else lines.push(line);
    }
    finish();
    return sections;
  }

  async function click(s, event) {
    const btn = event.target.closest('[data-ed]');
    if (!btn || (!s.root.contains(btn)&&!s.dock?.contains(btn)) || btn.disabled) return;
    const action = btn.dataset.ed, value = btn.dataset.value, ep = episode(s), shot = selected(s);
    if (s.recording) {
      if (action === 'export') { s.recording.cancelled = true; finishRecording(s); }
      else s.api.notify('视频正在录制，可先取消导出。');
      return;
    }
    switch(action) {
      case 'bind-episode':case 'bind-range':case 'look-range':s.openBatch?.(action);return;
      case 'materials':return s.openMaterials?.();
      case 'jump-top':s.root.scrollIntoView({block:'start'});return;
      case 'jump-bottom':s.root.querySelector('.ed-end')?.scrollIntoView({block:'end'});return;
      case 'refresh-tracking':case 'clear-tracking':{
        const jobs=s.api.state.settings.videoJobs||[],own=jobs.filter(j=>j.projectId===s.project.id&&j.episodeId===ep.id);
        if(!own.length)return s.api.notify('当前集没有需要处理的视频任务');
        if(action==='clear-tracking'){
          if(!await dialog(s,'强制移除本集视频追踪','<p>移除本地追踪后，平台已接收的任务可能仍会继续生成。</p>','确定移除',true))return;
          s.api.state.settings.videoJobs=jobs.filter(j=>!own.includes(j));
        }else{
          for(const j of own){
            const result=await(await s.api.req('/api/video/jobs/'+encodeURIComponent(j.id))).json();
            Object.assign(j,result);const target=ep.shots.find(x=>x.id===j.shotId);
            if(target&&j.url)target.video=j.url;
            await dirty(s,true);
          }
        }
        await dirty(s,true);render(s);return;
      }
      case 'official-shot': await flush(s);return window.OfficialShot.open(s,ep,shot,linkedAssets(s.project,shot),()=>{if(current===s)render(s);});
      case 'element-extract': case 'element-reextract': case 'element-match': case 'element-paint':
        return window.ElementDesk.run(action==='element-reextract'?'element-extract':action,s.project,s.api,()=>{if(current===s)render(s);},action==='element-reextract');
      case 'home': await flush(s); s.api.home(); return;
      case 'agent': await flush(s);return window.AssistantDesk.drawer(s.api,s.project.id);
      case 'global-assets': await flush(s);return s.api.openTool('assets',{projectId:s.project.id});
      case 'close-assets':s.assetsOpen=false;render(s);return;
      case 'jump-prev':case 'jump-next':case 'jump-number': {
        let i=ep.shots.indexOf(shot)+(action==='jump-prev'?-1:1);
        if(action==='jump-number'){
          const input=document.createElement('input'),dock=btn.closest('.shot-jump-dock');
          Object.assign(input,{className:'shot-jump-dock-input',inputMode:'numeric',placeholder:'镜号'});
          input.setAttribute('aria-label','输入要跳转的镜号');dock.classList.add('is-jumping');btn.replaceWith(input);input.focus();
          function close(){input.onblur=null;input.replaceWith(btn);dock.classList.remove('is-jumping')}
          input.onblur=close;input.onkeydown=e=>{
            if(e.key==='Escape')input.blur();
            if(e.key==='Enter'){const target=ep.shots.find((x,j)=>displayNumber(x,j)===Number(input.value));if(!target)return s.api.notify('没有找到这个镜号');
              close();s.shotId=target.id;render(s);s.root.querySelector('[data-current-card]')?.scrollIntoView({block:'start'})}
          };return;
        }
        s.shotId=ep.shots[Math.max(0,Math.min(i,ep.shots.length-1))]?.id;render(s);s.root.querySelector('[data-current-card]')?.scrollIntoView({block:'start'});return;
      }
      case 'video-range':case 'sequence-range':case 'video-all':case 'sequence-all':await flush(s);return s.openVideoRange(action);
      case 'tab': if(value==='assets'){s.assetsOpen=true;render(s);return;}if (steps.some(([key]) => key === value)) { s.tab = value; render(s); } return;
      case 'episode-menu': return manageEpisodes(s);
      case 'select-episode': s.episodeId=value; s.chapterId=null; s.shotId=null; s.attentionInput='';s.shotFilter='all';s.time=0; render(s); return;
      case 'select-chapter': s.chapterId=value; render(s); return;
      case 'append-chapter':
      case 'rename-chapter': {
        const item = action==='rename-chapter' ? s.project.chapters.find(c=>c.id===s.chapterId) : {id:uid(),title:'',text:''};
        if (!item) return;
        const form=await dialog(s,action==='rename-chapter'?'章节名称':'追加章节',`<label class="ed-label">章节名<input name="title" required maxlength="150" value="${esc(item.title || ('第 '+(s.project.chapters.length+1)+' 章'))}" autofocus></label>`);
        if (!form?.title.trim() || current!==s) return;
        item.title=form.title.trim();
        if(action==='append-chapter')s.project.chapters.push(item);
        s.chapterId=item.id; break;
      }
      case 'import-book': {
        const file=await pick('.txt,.md,text/plain,text/markdown');
        if (!file || current!==s) return;
        const rows=await readChapters(file);
        if (current!==s) return;
        if (!rows.length) return s.api.notify('原稿为空。');
        s.project.chapters.push(...rows);s.chapterId=rows[0].id;
        logAction(s,'导入 '+rows.length+' 章原文'); break;
      }
      case 'chapter-to-episode':
      case 'episode-new': {
        const c=action==='chapter-to-episode' ? s.project.chapters.find(c=>c.id===s.chapterId) : null;
        if(c && !c.text.trim())return s.api.notify('请先填写章节原文。');
        const form=await dialog(s,c?'按本章新建分集':'新增集数',`<label class="ed-label">分集名称<input name="title" required maxlength="150" value="${esc(c?.title || ('第 '+(s.project.episodes.length+1)+' 集'))}" autofocus></label>`, '创建分集');
        if(!form?.title.trim() || current!==s)return;
        const reuse=c && s.project.episodes.length===1 && !ep.script.trim() && !ep.shots.length;
        const next=reuse ? ep : newEpisode(form.title.trim());
        next.title=form.title.trim();if(c){next.script=c.text;next.chapterId=c.id;}
        if(!reuse)s.project.episodes.push(next);
        s.episodeId=next.id;s.chapterId=null;s.tab='script';s.time=0;s.shotId=null;break;
      }
      case 'generation-settings':case 'shot-settings':case 'script-prompt':
        s.panel=s.panel===action?null:action;render(s);return;
      case 'save-settings':case 'reset-prompt':{
        const f=s.root.querySelector('[data-ed-settings]');if(!f)return;
        if(s.panel==='script-prompt'){
          const value=f.querySelector('[name=prompt]').value.trim();
          if(action==='reset-prompt'||!value||value===defaultPrompt)delete s.project.scriptPrompt;
          else s.project.scriptPrompt=value;
        }else{
          const seconds=f.querySelector('[name=seconds]');if(!seconds.reportValidity())return;
          s.project.defaultShotSeconds=duration({duration:seconds.value});s.project.ratio=f.querySelector('[name=ratio]').value;
          const mode=f.querySelector('[name=adaptation]')?.value;if(adaptationModes[mode])s.project.adaptation=mode;
        }
        s.panel=null;s.api.notify('设置已保存。');break;
      }
      case 'script-prev':case 'script-next':{
        const next=s.project.episodes[s.project.episodes.indexOf(ep)+(action==='script-prev'?-1:1)];
        if(next){s.episodeId=next.id;s.chapterId=null;s.shotId=null;s.time=0;render(s)}return;
      }
      case 'focus-writing':s.focusWriting=!s.focusWriting;render(s);return;
      case 'export-script':
        if(!ep.script.trim())return s.api.notify('本集剧本为空。');
        s.api.download(new Blob(['\uFEFF',ep.title,'\r\n\r\n',ep.script],{type:'text/plain;charset=utf-8'}),ep.title.replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_')+'-剧本.txt');return;
      case 'import-shots':return importShots(s);
      case 'shot-tools':s.shotTools=!s.shotTools;render(s);return;
      case 'export-shot-txt':return exportShots(s,'txt');
      case 'manage-shots':s.shotManager=!s.shotManager;render(s);return;
      case 'manage-shot-apply':{
        const id=s.root.querySelector('[data-shot-manage-id]').value;
        const pos=s.root.querySelector('[data-shot-manage-position]').value;
        const index=ep.shots.findIndex(item=>item.id===id);
        if(index<0)return;
        if(pos!=='')ep.shots.splice(+pos,0,ep.shots.splice(index,1)[0]);
        s.shotId=id;s.shotFilter='all';break;
      }
      case 'shot-filter':{
        s.shotFilter=value;
        const allowed=ep.shots.filter(k=>value==='all'||(value==='attention'?k.attention:!k.video));
        if(allowed.length&&!allowed.includes(shot))s.shotId=allowed[0].id;
        render(s);return;
      }
      case 'flag-shot':{
        const target=ep.shots.find(item=>item.id===value);
        if(target)target.attention=!target.attention;
        if(s.shotFilter==='attention'&&!shot?.attention)s.shotId=ep.shots.find(item=>item.attention)?.id||null;
        break;
      }
      case 'clear-attention':for(const item of ep.shots)item.attention=false;break;
      case 'focus-attention':
        s.shotFilter='attention';s.shotId=value;render(s);
        s.root.querySelector('[data-current-card]')?.scrollIntoView({block:'nearest'});return;
      case 'shot-generate':
        await flush(s);
        if(shot.videoRoute==='official')return window.OfficialShot.open(s,ep,shot,linkedAssets(s.project,shot),()=>{if(current===s)render(s);});
        return s.api.openTool('motion',{projectId:s.project.id,episodeId:ep.id,shotId:shot.id});
      case 'video-overview': {
        const {openVideoOverview}=await import('/assets/ui/videoOverview.js');
        if(current!==s)return;
        return openVideoOverview(s,ep,{
          url:raw=>urlOf(s,raw),duration,
          materials:()=>s.openMaterials?.(),
          focus:id=>{s.shotId=id;s.shotFilter='all';render(s);s.root.querySelector('[data-current-card]')?.scrollIntoView({block:'start'});}
        });
      }
      case 'bindings': {
        const {openBindingOverview}=await import('/assets/ui/bindingOverviewDesk.js');
        if(current!==s)return;
        return openBindingOverview(s,ep,{
          url:raw=>urlOf(s,raw),duration,type:typeName,ai:body=>aiCall(s,'chat',{...body,task:'binding'}),
          inspect:tag=>dialog(s,tag.name,'<div class="ed-ai-art"><img alt="'+esc(tag.name)+'" src="'+esc(tag.url)+'"></div>','关闭'),
          finish:target=>{
            if(target?.asset){s.assetsOpen=true;s.assetType=typeName(s.project.assets.find(a=>a.id===target.asset)?.type);}
            if(target?.shot){s.shotId=target.shot;s.shotFilter='all';}
            render(s);
            if(target?.asset)s.root.querySelector('[data-ed="edit-asset"][data-value="'+CSS.escape(target.asset)+'"]')?.click();
            if(target?.shot)s.root.querySelector('[data-current-card]')?.scrollIntoView({block:'start'});
          }
        });
      }
      case 'prompt-library':{sessionStorage.setItem('settings-audit-tab','library');await flush(s);return s.api.openTool('settings')}
      case 'prompt-builtin':case 'prompt-custom':{
        const key=value==='script'?'scriptPrompt':'storyboardPrompt',entries=(s.api.state.settings.settingsPrompts||[]).filter(x=>(x.kind||'script')===value);
        if(action==='prompt-builtin')delete s.project[key];else {const entry=entries.find(x=>x.content===s.project[key])||entries[0];if(entry)s.project[key]=entry.content}
        break;
      }
      case 'delete-episode':return manageEpisodes(s,'delete');
      case 'save-cut':{
        const a=s.root.querySelector('[data-cut-start]'),b=s.root.querySelector('[data-cut-end]');
        if(!a.reportValidity()||!b.reportValidity())return;
        const start=a.valueAsNumber,end=b.valueAsNumber;
        if(!Number.isInteger(start)||!Number.isInteger(end)||end<=start)return s.api.notify('结束字符必须大于起始字符。');
        ep.startOffset=start;ep.endOffset=end;break;
      }
      case 'adapt-book':case 'batch-scripts':return generateScripts(s,action==='adapt-book');
      case 'stop-script-batch':if(s.batch)s.batch.stop=true;return;
      case 'import-script':return importEpisodeScript(s,ep);
      case 'split': return split(s);
      case 'jianying':return exportShots(s,'jianying');
      case 'batch-shots': return exportShots(s);
      case 'ai-script': return generate(s,btn,'script');
      case 'ai-image': return generate(s,btn,'image');
      case 'ai-video': await flush(s); return s.api.openTool('motion',{projectId:s.project.id,episodeId:ep.id,shotId:shot.id});
      case 'filter': s.assetType = value; render(s); return;
      case 'asset-zip':{
        const assets=s.project.assets.filter(a=>a.image&&urlOf(s,a.image));
        if(!assets.length)return s.api.notify('当前项目没有可导出的图片。');
        const {zipSync}=await import('/assets/vendor/fflate.mjs'),files={};
        for(const [i,a] of assets.entries()){
          const response=await s.api.req(urlOf(s,a.image));
          const type=response.headers.get('Content-Type')?.split(';')[0].split('/')[1]||'png';
          const name=String(a.name||'素材').replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_');
          files[typeName(a.type)+'/'+(i+1)+'-'+name+'.'+type]=new Uint8Array(await response.arrayBuffer());
        }
        s.api.download(new Blob([zipSync(files,{level:0})],{type:'application/zip'}),s.project.title+'-元素图片.zip');return;
      }
      case 'asset-paste':{
        const form=await dialog(s,'粘贴提取','<label class="ed-label">原文<textarea name="source" rows="8" required placeholder="粘贴小说或剧本片段"></textarea></label>','提取元素');
        if(!form||current!==s)return;
        const rows=window.ElementDesk.discover({text:form.source,id:'paste',title:'粘贴文本'});
        const names=new Set(s.project.assets.map(a=>typeName(a.type)+'|'+a.name));let added=0;
        for(const row of rows){const key=row.type+'|'+row.name;if(names.has(key))continue;names.add(key);s.project.assets.push({...row,id:uid(),image:''});added++;}
        await dirty(s,true);render(s);s.api.notify('新增 '+added+' 个元素。');return;
      }
      case 'asset-import':{
        const f=await dialog(s,'批量导入','<label class="ed-label">素材分类<select name="type">'+choose(assetTypes,s.assetType||'人物')+'</select></label><label class="ed-label">图片文件<input type="file" name="referenceFiles" accept="image/png,image/jpeg,image/webp" multiple required></label>','导入');
        if(!f||current!==s)return;
        const added=[];
        for(const file of f.referenceFiles){const image=await uploadReference(file);added.push({id:uid(),type:f.type,name:file.name.replace(/\.[^.]+$/,''),description:'',image});}
        if(current!==s)return;s.project.assets.push(...added);s.assetType=f.type;await dirty(s,true);render(s);return;
      }
      case 'asset-save':{
        const item=s.project.assets.find(x=>x.id===value);if(!item)return;
        const fields=Object.fromEntries([...btn.closest('[data-gallery-id]').querySelectorAll('[data-gallery-field]')].map(input=>[input.dataset.galleryField,input.value.trim()]));
        if(!fields.name)return s.api.notify('元素名不能为空。');
        item.name=fields.name;item.alias=fields.alias;
        if(fields.aliases!==undefined)item.aliases=fields.aliases.split(/[，,、\n]/).map(x=>x.trim()).filter(Boolean);
        await dirty(s,true);render(s);s.api.notify('已保存元素。');return;
      }
      case 'asset-variants':{
        const asset=s.project.assets.find(a=>a.id===value);if(!asset)return;
        return AssetVariants.manage(s,asset,typeName(asset.type)==='场景'?'areas':'variants',{
          uploadFile:uploadReference,generate:body=>aiCall(s,'image',body),refresh:()=>render(s)
        });
      }
      case 'shot-variants':{
        if(shot.locked||shot.isLocked)return s.api.notify('该镜头已锁定，请先解锁。');
        const category=value==='scene'?'场景':'人物',label=value==='scene'?'场景子区域':'人物造型';
        const groups=s.project.assets.filter(a=>typeName(a.type)===category&&AssetVariants.list(a).length);
        const body=groups.map(a=>`<fieldset class="ed-refs"><legend>${esc(a.name)}</legend>${AssetVariants.list(a).map(r=>`<label class="ed-check"><input type="checkbox" data-look-id="${esc(r.id)}" data-owner="${esc(a.id)}" ${(shot.assetVariantIds?.[a.id]||[]).includes(r.id)?'checked':''}>${r.item.image?imageTag(s,r.item.image,r.item.name,'ed-look-thumb'):''}<span>${esc(r.item.name)} · ${r.label}</span></label>`).join('')}</fieldset>`).join('');
        if(!groups.length)return dialog(s,label,'<div class="empty-state">请先在元素库为'+category+'添加'+label+'。</div>','关闭');
        let chosen;
        const result=await dialog(s,label,body,'保存绑定',false,d=>d.querySelector('form').addEventListener('submit',()=>{chosen=[...d.querySelectorAll('[data-look-id]')].map(el=>[el.dataset.owner,el.dataset.lookId,el.checked]);},{capture:true}));
        if(!result||current!==s||!ep.shots.includes(shot))return;
        for(const [owner,id,on] of chosen)AssetVariants.toggle(shot,owner,id,on);
        await dirty(s,true);render(s);return;
      }
      case 'asset-voice':case 'asset-preview':case 'asset-choose-image':case 'asset-history':case 'asset-generate':case 'asset-download':{
        const asset=s.project.assets.find(a=>a.id===value);if(!asset)return;
        if(action==='asset-voice')return upload(s,'audio',(url,name)=>{asset.audio=url;asset.voiceName=name;});
        if(action==='asset-preview')return dialog(s,asset.name,`<div class="ed-ai-art">${imageTag(s,asset.image,asset.name)}</div>`,'关闭');
        if(action==='asset-download'){
          const blob=await (await s.api.req(urlOf(s,asset.image))).blob();
          s.api.download(blob,asset.name+'.'+(blob.type.split('/')[1]||'png'));return;
        }
        if(action==='asset-generate'){
          const form=await dialog(s,'生成'+typeName(asset.type)+'图片','<label class="ed-label">图片提示词<textarea name="prompt" rows="4" required>'+esc([asset.name,asset.description].filter(Boolean).join('，'))+'</textarea></label>','生成图片');
          if(!form||current!==s)return;
          const result=await aiCall(s,'image',{prompt:form.prompt,ratio:s.project.ratio||'1:1'});
          if(!urlOf(s,result.url))throw Error('图片服务未返回可用的素材。');
          if(current!==s||!s.project.assets.includes(asset))return;
          window.ElementDesk.setImage(asset,result.url);
        }else{
          const history=action==='asset-history';
          const choices=history?(asset.imageHistory||[]).map((url,i)=>({url,label:'历史版本 '+(i+1)})).reverse():
            s.api.state.projects.filter(p=>p.status!=='trash').flatMap(p=>(p.assets||[]).filter(a=>a.image).map(a=>({url:a.image,label:p.title+' · '+a.name})));
          const valid=choices.filter(c=>urlOf(s,c.url));
          if(!valid.length){await dialog(s,history?'历史版本':'选择已生成图片','<p>'+ (history?'暂无历史版本，后续替换图片时会自动记录':'暂无可用图片，可先从本地上传。')+'</p>','关闭');return;}
          const form=await dialog(s,history?'历史版本':'选择已生成图片','<label class="ed-label">图片<select name="choice">'+valid.map((c,i)=>option(i,c.label,i===0)).join('')+'</select></label><div class="ed-ai-art"><img data-img-choice alt="图片预览"></div>','应用到当前元素',false,d=>{
            const pick=d.querySelector('select'),img=d.querySelector('[data-img-choice]');pick.onchange=()=>img.src=urlOf(s,valid[+pick.value].url);pick.onchange();
          });
          if(!form||current!==s)return;window.ElementDesk.setImage(asset,valid[+form.choice].url);
        }
        await dirty(s,true);render(s);return;
      }
      case 'edit-asset': return editAsset(s,s.project.assets.find(a => a.id === value));
      case 'add-asset': return editAsset(s);
      case 'asset-image': {
        const asset = s.project.assets.find(a => a.id === value);
        if (asset) await upload(s,'image', url => window.ElementDesk.setImage(asset,url));
        return;
      }
      case 'remove-asset': {
        event.target.closest('dialog')?.close();
        if (!await dialog(s,'删除这份资料？','<p>将解除它与分镜的关联。已经使用这张图的分镜会保留画面。</p>','删除资料',true)) return;
        s.project.assets = s.project.assets.filter(a => a.id !== value);
        for (const e of s.project.episodes) for (const item of e.shots) {
          if (Array.isArray(item.assetIds)) item.assetIds = item.assetIds.filter(id => id !== value);
          if(item.assetVariantIds)delete item.assetVariantIds[value];
          if(item.audioAssetIds)item.audioAssetIds=item.audioAssetIds.filter(id=>id!==value);
        }
        break;
      }
      case 'select-shot': s.shotId = value; render(s);s.root.querySelector('[data-current-card]')?.scrollIntoView({block:'start'}); return;
      case 'choose-frame': {
        if (!['firstFrame','lastFrame'].includes(value)) return;
        const file = await pick('image/png,image/jpeg,image/webp');
        if (!file || s !== current) return;
        const url = await uploadReference(file);
        if (s !== current || !ep.shots.includes(shot)) return;
        shot[value] = url;
        if (value === 'lastFrame') delete shot.capturedTail;
        break;
      }
      case 'clear-frame':
        if (!['firstFrame','lastFrame'].includes(value)) return;
        delete shot[value]; if (value === 'lastFrame') delete shot.capturedTail; break;
      case 'capture-frame':
      case 'previous-tail':
      case 'next-first': {
        const index = ep.shots.indexOf(shot), prev = ep.shots[index-1], next = ep.shots[index+1];
        const source = action === 'previous-tail' ? prev : shot;
        const target = action === 'next-first' ? next : shot;
        if (!source || !target) return;
        const edge = action === 'capture-frame' ? value : 'last';
        btn.disabled=true;
        let url;
        try { url=await sourceFrame(source,edge); } finally { btn.disabled=false; }
        if (s !== current || !ep.shots.includes(source) || !ep.shots.includes(target)) return;
        source[edge === 'last' ? 'lastFrame' : 'firstFrame'] = url;
        if (action !== 'capture-frame') {
          target.firstFrame = url;
          if (!target.image && !target.video) target.image=url;
          logAction(s,'将「'+source.title+'」尾帧用于「'+target.title+'」的开场');
          s.api.notify('已将尾帧设为「'+target.title+'」的开场首帧。');
        } else s.api.notify('已在片库保存视频'+(edge === 'last' ? '尾帧' : '首帧')+'。');
        break;
      }
      case 'add-shot': { const next = newShot(); next.duration=duration({duration:s.project.defaultShotSeconds||3});ep.shots.push(next); s.shotId = next.id; break; }
      case 'move-up':
      case 'move-down': {
        const index = ep.shots.indexOf(shot), pos = index + (action === 'move-up' ? -1 : 1);
        if (pos < 0 || pos >= ep.shots.length) return;
        [ep.shots[index], ep.shots[pos]] = [ep.shots[pos], ep.shots[index]]; s.shotId = shot.id; break;
      }
      case 'remove-shot': {
        if (!await dialog(s,'移除镜头？',`<p>将移除「${esc(shot.title)}」及其镜头设置。</p>`,'移除',true)) return;
        const i = ep.shots.indexOf(shot); ep.shots.splice(i,1); s.shotId = ep.shots[Math.min(i, ep.shots.length-1)]?.id; break;
      }
      case 'shot-video': {
        const file = await pick('video/mp4,video/webm,.mp4,.webm');
        if (!file || s !== current) return;
        const clip = await window.ShotVideo.importFile(file);
        if (s !== current || !ep.shots.includes(shot)) return;
        shot.video = clip.url; shot.videoName = file.name;
        if (shot.capturedTail) delete shot.lastFrame;
        delete shot.capturedTail;
        shot.duration = Math.min(120,Math.max(.5,Math.round(clip.duration*10)/10));
        break;
      }
      case 'clear-video': shot.video = ''; shot.videoName = ''; delete shot.capturedTail; break;
      case 'shot-image': return upload(s,'image', url => setShotImage(shot,url));
      case 'clear-image': shot.image = ''; delete shot.generatedPrompt; break;
      case 'seek-shot': pause(s); s.time = total(ep.shots.slice(0,Number(value))); draw(s); return;
      case 'play': if (s.running) { pause(s); draw(s); } else await play(s); return;
      case 'upload-audio': return upload(s,'audio', (url,name) => { ep.audio = url; ep.audioName = name; });
      case 'speech': return speech(s);
      case 'remove-audio': ep.audio = ''; ep.audioName = ''; break;
      case 'export': if (s.voiceJob?.episode === ep) return s.api.notify('请等本集配音生成后再导出视频。'); return record(s);
      default: return;
    }
    dirty(s,true); render(s);
  }

  function field(s,event) {
    const el = event.target, key = el.dataset.edField;
    if(el.hasAttribute('data-attention-numbers')){
      s.attentionInput=el.value;el.form.querySelector('button[type=submit]').disabled=!el.value.trim();return;
    }
    if (!key || s.recording) return;
    const ep = episode(s), shot = selected(s);
    if (key === 'chapter-text'){
      const c=s.project.chapters.find(c=>c.id===s.chapterId); if(!c) return;
      c.text=el.value;s.root.querySelector('[data-ed-word]').textContent=textCount(c.text)+' 字';
      s.root.querySelector('[data-ed-source-total]').textContent=s.project.chapters.reduce((n,c)=>n+textCount(c.text),0);
    } else if (key === 'script') {
      ep.script = el.value;
      s.root.querySelector('[data-ed-word]').textContent = textCount(ep.script) + ' 字';const count=s.root.querySelector('[data-cockpit-count]');if(count)count.textContent=ep.script.length;
    } else if (key.startsWith('shot.') && shot) {
      const field = key.slice(5);
      if (field === 'duration') {
        if (event.type === 'input' && (!el.value || !el.validity.valid)) return;
        shot.duration = duration({duration:el.value}); if (event.type === 'change') el.value = shot.duration;
      } else shot[field] = el.value;
      const row = s.root.querySelector('.ed-shot-row[aria-pressed="true"]');
      if (row) {
        row.querySelector('b').textContent = shot.title || '未命名镜头';
        row.querySelector('small').textContent = `${shot.angle || '中景'} · ${duration(shot)} 秒`;
      }
      const totalLabel=s.root.querySelector('[data-ed-total]');if(totalLabel)totalLabel.textContent=fmtTime(total(ep.shots));
    } else if (key === 'seek') { pause(s); s.time = +el.value; draw(s); return; }
    else {
      if (event.type !== 'change') return;
      if(key==='adapt-strength'){s.project.adaptation=el.value;dirty(s,true);render(s);return}
      if(key==='script-flag'){(s.project.scriptFlags||={})[el.value]=el.checked;dirty(s,true);return}
      if(key==='choose-prompt'){const kind=el.dataset.kind,entry=(s.api.state.settings.settingsPrompts||[]).find(x=>x.id===el.value&&(x.kind||'script')===kind);if(entry){s.project[kind==='script'?'scriptPrompt':'storyboardPrompt']=entry.content;dirty(s,true);render(s)}return}
      if(key==='only-unfinished'){s.onlyUnfinished=el.checked;render(s);return}
      if(key==='source-chapter'){delete ep.startOffset;delete ep.endOffset;if(el.value)ep.chapterId=el.value;else{delete ep.chapterId;delete ep.adaptedSource;}render(s);}
      else if (key === 'asset-link') {
        const matches = (shot.assetIds||[]).filter(id => id !== el.value);
        if (el.checked && s.project.assets.some(a => a.id === el.value)) matches.push(el.value);
        else if(shot.assetVariantIds)delete shot.assetVariantIds[el.value];
        shot.assetIds = matches;
        s.root.querySelector('[data-ed-ref-count]').textContent = '已选 ' + matches.length;
      } else if (key === 'episode') { s.episodeId = el.value; s.chapterId=null; s.shotId = null; s.time = 0; render(s); return; }
      else if (key === 'library') {
        const asset = s.project.assets.find(a => a.id === el.value);
        if (!asset || !shot) return;
        setShotImage(shot,asset.image); render(s);
      } else if (key === 'ratio') { s.project.ratio = el.value; render(s); }
      else if (key === 'subtitles') { ep.subtitles = el.checked; draw(s); }
      else if (key === 'format') { s.format = el.value; return; }
      else return;
    }
    dirty(s);
  }

  function ratioOf(value) {
    const ratio = String(value || '').replace(/[：/×]/g,':');
    if (['1:1','9:16','16:9'].includes(ratio)) return ratio;
    return ratio.includes('竖') ? '9:16' : ratio.includes('方') ? '1:1' : '16:9';
  }
  function loadImage(url) {
    if (!url) return Promise.resolve(null);
    if (imageCache.has(url)) return imageCache.get(url).wait;
    const img = new Image(), entry = {};
    entry.wait = new Promise(resolve => {
      img.onload = () => { entry.image = img; resolve(img); };
      img.onerror = () => { entry.error = true; resolve(null); };
    });
    imageCache.set(url,entry); img.src = url;
    return entry.wait;
  }
  async function preload(s) {
    const shots = episode(s).shots;
    return Promise.all(shots.map(shot => shot.video ? s.motion?.load(shot,urlOf(s,shot.video)) : loadImage(urlOf(s,shot.image))));
  }
  function wrap(ctx, text, maxWidth) {
    const lines = [];
    for (const para of String(text || '').split('\n')) {
      let line = '';
      for (const char of para) {
        if (line && ctx.measureText(line + char).width > maxWidth) { lines.push(line); line = ''; }
        line += char;
      }
      if (line) lines.push(line);
    }
    return lines;
  }
  function locate(shots, time) {
    let start = 0;
    for (let i = 0; i < shots.length; i++) {
      const end = start + duration(shots[i]);
      if (time < end || i === shots.length-1) return {shot:shots[i], i, frac:Math.max(0,Math.min(1,(time-start) / duration(shots[i])))};
      start = end;
    }
  }
  function canvasImage(ctx,img,w,h,frac,move) {
    move = ({'推进':'缓推','推镜':'缓推','拉远':'缓拉','拉镜':'缓拉','左移':'向左平移','右移':'向右平移'}[move] || move);
    const moving = move === '向左平移' || move === '向右平移';
    const zoom = move === '缓推' ? 1 + .13*frac : move === '缓拉' ? 1.13 - .13*frac : moving ? 1.12 : 1;
    const width = img.videoWidth || img.naturalWidth, height = img.videoHeight || img.naturalHeight;
    const scale = Math.max(w/width,h/height)*zoom;
    const iw = width*scale, ih = height*scale;
    const focus = moving ? .5 + (frac-.5)*(move === '向左平移' ? .9 : -.9) : .5;
    ctx.drawImage(img, (w-iw)*focus, (h-ih)*.5, iw,ih);
  }
  function draw(s) {
    const canvas = s.root.querySelector('.ed-screen canvas');
    const ep = episode(s), shots = ep.shots;
    if (!canvas || !shots.length) return;
    const ratio = ratioOf(s.project.ratio), [w,h] = ratio === '9:16' ? [720,1280] : ratio === '1:1' ? [960,960] : [1280,720];
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const ctx = canvas.getContext('2d', {alpha:false}), {shot,i,frac} = locate(shots,s.time);
    const entry = imageCache.get(urlOf(s,shot.image));
    const moving = s.motion?.frame(shot,urlOf(s,shot.video),frac*duration(shot),s.running,() => {
      if (current === s && s.tab === 'preview' && !s.running) draw(s);
    });
    const unit = Math.min(w,h) / 720, font = '"Microsoft YaHei UI", "PingFang SC", sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    if (moving) canvasImage(ctx,moving,w,h,frac,'固定');
    else if (entry?.image) canvasImage(ctx,entry.image,w,h,frac,shot.movement);
    else {
      ctx.fillStyle = '#213737'; ctx.fillRect(0,0,w,h);
      ctx.strokeStyle = '#37504e'; ctx.lineWidth = 1;
      const spacing = Math.round(78*unit);
      for (let x = 0; x < w; x += spacing) { ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,h); ctx.stroke(); }
      for (let y = 0; y < h; y += spacing) { ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(w,y); ctx.stroke(); }
      ctx.fillStyle = '#ffbb93'; ctx.font = `bold ${22*unit}px ${font}`;
      ctx.fillText(`分镜 ${String(i+1).padStart(2,'0')}  /  ${shot.angle || '中景'}`, w*.08,h*.24);
      ctx.fillStyle = '#fff8eb'; ctx.font = `bold ${44*unit}px ${font}`;
      const titles = wrap(ctx, shot.title || '未命名镜头', w*.84);
      titles.slice(0,2).forEach((line, j) => ctx.fillText(line,w*.08,h*.38+j*55*unit));
      ctx.fillStyle = '#d1dbce'; ctx.font = `${26*unit}px ${font}`;
      wrap(ctx,shot.description,w*.84).slice(0,3).forEach((line,j) => ctx.fillText(line,w*.08,h*.56+j*39*unit));
    }
    if (ep.subtitles !== false && shot.dialogue) {
      ctx.font = `600 ${33*unit}px ${font}`;
      const lines = wrap(ctx,shot.dialogue,w*.84), size = 2;
      const page = Math.min(Math.ceil(lines.length/size)-1, Math.floor(frac*Math.ceil(lines.length/size)));
      const visible = lines.slice(page*size,(page+1)*size);
      if (visible.length) {
        const step = 46*unit, width = Math.max(...visible.map(line => ctx.measureText(line).width)) + 44*unit;
        const height = step*visible.length + 16*unit, y = h - h*.055 - height;
        ctx.fillStyle='rgba(10,16,17,.79)'; ctx.fillRect((w-width)/2,y,width,height);
        ctx.fillStyle='#fff'; ctx.textAlign='center'; ctx.textBaseline='middle';
        visible.forEach((line,j) => ctx.fillText(line,w/2,y+(j+.5)*step+8*unit));
      }
    }
    const timeOut = s.root.querySelector('[data-ed-time]'), seek = s.root.querySelector('[data-ed-field="seek"]');
    timeOut.textContent = `${fmtTime(s.time)} / ${fmtTime(total(shots))}`;
    seek.value = s.time;
    const playBtn = s.root.querySelector('[data-ed="play"]');
    playBtn.textContent = s.running ? 'Ⅱ 暂停' : '▶ 播放';
    if (s.drawnShot !== i || !s.root.querySelector('.ed-strip [aria-current]')) {
      s.root.querySelectorAll('.ed-strip button').forEach((b,j) => { if (j === i) b.setAttribute('aria-current','true'); else b.removeAttribute('aria-current'); });
      s.drawnShot = i;
    }
    if (s.recording) s.root.querySelector('[data-ed-export-status]').textContent = `正在导出 ${Math.min(100,Math.round(s.time/total(shots)*100))}% · ${fmtTime(total(shots)-s.time)} 剩余`;
  }
  function pause(s) {
    s.playToken++;
    s.motion?.pause();
    cancelAnimationFrame(s.frame); s.running = false;
    if (s.audio) { s.audio.pause(); s.audio = null; }
  }
  function tick(s,start,startTime) {
    if (current !== s || !s.running) return;
    const length = total(episode(s).shots);
    s.time = Math.min(length, startTime+(performance.now()-start)/1000);
    draw(s);
    if (s.time >= length) {
      if (s.recording) finishRecording(s);
      else { pause(s); draw(s); }
      return;
    }
    s.frame = requestAnimationFrame(() => tick(s,start,startTime));
  }
  async function play(s) {
    pause(s);
    const token = s.playToken, ep = episode(s);
    if (s.time >= total(ep.shots)-.02) s.time = 0;
    await preload(s);
    if (s !== current || token !== s.playToken) return;
    if (ep.audio) {
      const audio = new Audio(urlOf(s,ep.audio)); s.audio = audio;
      audio.currentTime = s.time;
      try { await audio.play(); } catch { s.api.notify('音轨无法播放，请检查音频格式。'); }
      if (s !== current || token !== s.playToken) { audio.pause(); return; }
    }
    s.running = true; tick(s,performance.now(),s.time);
  }

  // Chromium records a live WebM stream. Add its finished duration to the
  // Segment Info header so local players can display an accurate timeline.
  async function finalizeVideo(blob, seconds) {
    if (!blob.type.startsWith('video/webm')) return blob;
    const bytes = new Uint8Array(await blob.slice(0,65536).arrayBuffer());
    function integer(at, keepMarker) {
      let width = 1, mask = 128;
      while (width <= 8 && !(bytes[at] & mask)) { width++; mask >>= 1; }
      if (width > 8 || at+width > bytes.length) return null;
      let value = keepMarker ? bytes[at] : bytes[at] & (mask-1);
      let unknown = !keepMarker && value === mask-1;
      for (let i=1; i<width; i++) {
        value = value*256 + bytes[at+i];
        if (bytes[at+i] !== 255) unknown = false;
      }
      return {width,value:unknown ? -1 : value};
    }
    function element(at) {
      const tag = integer(at,true);
      if (!tag) return null;
      const sizeAt = at+tag.width, size = integer(sizeAt,false);
      if (!size) return null;
      const content = sizeAt + size.width;
      return {tag:tag.value,sizeAt,content,end:size.value < 0 ? Infinity : content+size.value};
    }
    function find(at,end,tag) {
      while (at < end && at < bytes.length) {
        const elem = element(at);
        if (!elem) return null;
        if (elem.tag === tag) return elem;
        at = elem.end;
      }
      return null;
    }
    const segment = find(0,bytes.length,0x18538067);
    if (!segment || segment.end !== Infinity) return blob;
    const info = find(segment.content,bytes.length,0x1549a966);
    if (!info || info.end > bytes.length || find(info.content,info.end,0x4489)) return blob;
    const scale = find(info.content,info.end,0x2ad7b1);
    const nanoseconds = scale ? bytes.subarray(scale.content,scale.end).reduce((v,b) => v*256+b,0) : 1000000;
    if (!nanoseconds) return blob;
    const durationElement = Uint8Array.of(0x44,0x89,0x88,0,0,0,0,0,0,0,0);
    new DataView(durationElement.buffer).setFloat64(3,seconds*1e9/nanoseconds);
    let newSize = info.end-info.content+durationElement.length;
    let width = info.content-info.sizeAt;
    while (newSize >= 2**(7*width)-1) width++;
    const sizeBytes = new Uint8Array(width);
    for (let i=width-1; i>=0; i--) { sizeBytes[i] = newSize%256; newSize=Math.floor(newSize/256); }
    sizeBytes[0] |= 1 << (8-width);
    return new Blob([blob.slice(0,info.sizeAt), sizeBytes, blob.slice(info.content,info.end), durationElement, blob.slice(info.end)],{type:blob.type});
  }

  async function record(s) {
    const canvas = s.root.querySelector('.ed-screen canvas');
    if (typeof MediaRecorder === 'undefined' || !canvas?.captureStream) throw Error('当前浏览器缺少视频录制功能，请使用 Edge 或 Chrome 打开。');
    pause(s); const token = s.playToken;
    const ep = episode(s), format = s.format || 'webm';
    const mimeType = encoderFor(format,!!ep.audio);
    const mp4Error = '当前设备未能完成 H.264 / AAC 编码，请将导出格式切换为 WebM 后重试。';
    if (!mimeType) throw Error(format === 'mp4' ? mp4Error : '当前浏览器没有可用的 WebM 编码器。');
    const recording = {streams:[], cancelled:false, recorder:null};
    s.recording = recording;
    function cleanup() {
      clearTimeout(recording.drainTimer);
      if (recording.audioSource) { try { recording.audioSource.stop(); } catch {} }
      if (recording.tailSource) { try { recording.tailSource.stop(); } catch {} }
      recording.streams.forEach(stream => stream.getTracks().forEach(track => track.stop()));
      recording.audioCtx?.close().catch(()=>{});
      if (s.recording === recording) s.recording = null;
      if (s === current && s.tab === 'preview') render(s);
    }
    try {
      s.root.querySelector('[data-ed="export"]').textContent = '取消导出';
      s.root.querySelector('[data-ed-export-status]').textContent = '正在准备镜头与音轨…';
      s.root.querySelectorAll('.ed-preview input,.ed-preview select,.ed-episodes select').forEach(el => { el.disabled = true; });
      const images = await preload(s);
      if (images.some((img,i) => !img && (ep.shots[i].video || ep.shots[i].image))) throw Error('部分镜头素材加载失败，请重新选择图片或视频后导出。');
      const video = canvas.captureStream(30);
      recording.streams.push(video);
      const tracks = [...video.getVideoTracks()];
      if (ep.audio) {
        const context = new AudioContext(); recording.audioCtx = context;
        await context.resume();
        const resp = await fetch(urlOf(s,ep.audio));
        if (!resp.ok) throw Error('未能读取音轨。');
        const buffer = await context.decodeAudioData(await resp.arrayBuffer());
        const source = context.createBufferSource(), destination = context.createMediaStreamDestination();
        source.buffer = buffer; source.connect(destination); recording.audioSource = source;
        const tail = context.createConstantSource();
        tail.offset.value = 1e-9; tail.connect(destination); recording.tailSource = tail;
        recording.streams.push(destination.stream); tracks.push(...destination.stream.getAudioTracks());
        // resume() may resolve while a cold audio device still has no clock.
        // Align the start with an active device before capturing either track.
        const readyAt = context.currentTime + .12;
        const timeoutAt = performance.now() + 6000;
        while (context.currentTime < readyAt && !recording.cancelled) {
          if (performance.now() > timeoutAt) throw Error('音频设备尚未就绪，请稍后重新导出。');
          await new Promise(ok => setTimeout(ok,20));
        }
      }
      if (s !== current || token !== s.playToken || recording.cancelled) { cleanup(); return; }
      const stream = new MediaStream(tracks);
      let recorder;
      try { recorder = new MediaRecorder(stream, {mimeType,videoBitsPerSecond:4500000}); }
      catch(err) { throw format === 'mp4' ? Error(mp4Error) : err; }
      const chunks = []; recording.recorder = recorder;
      recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      recorder.onerror = () => {
        recording.cancelled = true; pause(s); s.api.notify(format === 'mp4' ? mp4Error : '视频编码失败，请缩短本集或更换浏览器。');
        if (recorder.state !== 'inactive') recorder.stop(); else cleanup();
      };
      recorder.onstop = async () => {
        if (!recording.cancelled && chunks.length) {
          const blob = new Blob(chunks,{type:mimeType});
          const video = await finalizeVideo(blob,total(ep.shots)).catch(() => blob);
          const url = URL.createObjectURL(video);
          const link = document.createElement('a');
          link.href = url; link.download = (s.project.title + '-' + ep.title).replace(/[<>:"/\\|?*]/g,'_') + '.' + format;
          document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url),60000);
          if (s.api.log) { logAction(s,`导出《${ep.title}》视频`); dirty(s,true); }
          s.api.notify('视频已导出至下载目录。');
        } else if (!recording.cancelled) s.api.notify(format === 'mp4' ? mp4Error : '编码器未返回视频，请重试。');
        cleanup();
      };
      s.time = 0; draw(s);
      try { recorder.start(250); } catch(err) { throw format === 'mp4' ? Error(mp4Error) : err; }
      if (recording.audioSource) {
        const at = recording.audioCtx.currentTime;
        recording.endTime = at + total(ep.shots);
        recording.audioSource.start(at); recording.audioSource.stop(recording.endTime);
        recording.tailSource.start(at);
      }
      s.running = true; tick(s,performance.now(),0);
    } catch(error) {
      cleanup(); throw error;
    }
  }
  function finishRecording(s) {
    pause(s); const recording = s.recording, rec = recording?.recorder;
    if (!rec || rec.state === 'inactive') return;
    clearTimeout(recording.drainTimer);
    if (recording.cancelled || !recording.audioCtx) { rec.stop(); return; }
    const context = recording.audioCtx, deadline = performance.now() + 1200;
    const stopWhenReady = () => {
      if (rec.state === 'inactive') return;
      const outputTime = context.getOutputTimestamp?.().contextTime ?? (context.currentTime - (context.baseLatency || .04));
      // Windows AAC buffers the last frames internally. Keep the graph active
      // with sub-quantization silence until those frames reach the muxer.
      const codecTail = rec.mimeType.startsWith('video/mp4') ? 3*1024/(context.sampleRate || 48000) : .02;
      if (recording.cancelled || outputTime >= recording.endTime + codecTail || performance.now() >= deadline) rec.stop();
      else recording.drainTimer = setTimeout(stopWhenReady,8);
    };
    stopWhenReady();
  }

  function close() {
    const s = current;
    if (!s) return;
    current = null;
    s.root.closest('.studio-shell')?.classList.remove('is-workspace');
    s.dock?.remove();s.dock=null;s.unmountPanels?.();
    s.voiceJob?.controller.abort('closed');
    s.motion?.clear();
    if (s.recording) { s.recording.cancelled = true; finishRecording(s); }
    s.root.querySelectorAll('dialog.ed-dialog[open]').forEach(d => d.close());
    pause(s); s.events.abort(); flush(s); imageCache.clear();
  }
  function open(root,project,api,options={}) {
    close();
    root.closest('.studio-shell')?.classList.add('is-workspace');
    if (!Array.isArray(project.episodes)) project.episodes = [];
    if (!Array.isArray(project.assets)) project.assets = [];
    if (!Array.isArray(project.chapters)) project.chapters = [];
    const initialize = !project.episodes.length;
    if (initialize) project.episodes.push(newEpisode('第 1 集'));
    project.episodes.forEach(e => { e.shots ||= []; e.script ||= ''; e.id ||= uid(); e.shots.forEach(k => { k.id ||= uid(); }); });
    project.assets.forEach(a => { a.id ||= uid(); });
    const s = {root,project,api,tab:steps.some(([key]) => key === options.tab) ? options.tab : 'script',episodeId:options.episodeId || project.episodes[0].id,shotId:options.shotId || null,assetType:'',events:new AbortController(),timer:null,pending:false,time:0,frame:0,playToken:0,running:false};
    if(s.tab==='assets'){s.tab='script';s.assetsOpen=true;}
    s.motion = window.ShotVideo?.create();
    current = s;
    const opts = {signal:s.events.signal};
    root.addEventListener('submit',e=>{
      if(!e.target.matches('[data-attention-form]'))return;
      e.preventDefault();if(!s.recording)markAttentionNumbers(s);
    },opts);
    root.addEventListener('click', e => { click(s,e).catch(err => notifyError(s,err)); },opts);
    root.addEventListener('input',e => field(s,e),opts);
    root.addEventListener('change',e => field(s,e),opts);
    window.addEventListener('pagehide',() => flush(s),opts);
    document.addEventListener('visibilitychange',() => {
      if (!document.hidden || current !== s) return;
      if (s.recording) { s.recording.cancelled = true; finishRecording(s); s.api.notify('窗口已切到后台，视频导出已取消。'); }
      else if (s.running) { pause(s); draw(s); }
      flush(s);
    },opts);
    render(s); if (initialize) dirty(s,true);
  }
  window.StudioEditor = {open,close,readChapters,finalizeVideo};
})();
