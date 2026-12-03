(function WriterBridgeModule(){
  'use strict';
  const copy=value=>JSON.parse(JSON.stringify(value));
  const uid=()=>crypto.randomUUID();
  const words=text=>String(text||'').replace(/\s/g,'').length;
  const blankBlueprint=()=>({premise:'',openingAnchor:'',endingAnchor:'',emotionCurve:'',acts:[],characters:[]});
  const blankMemory=()=>({rollingSummary:'',characterStates:[],ledger:[]});
  const chapter=(title='第一章',text='',outline='')=>({id:uid(),title,text,outline});
  const volume=(title,chapters=[])=>({id:uid(),title,chapters});
  const trim=v=>typeof v==='string'?v.trim():'';
  function parsed(text){
    let raw=trim(text).replace(/^```(?:json)?\s*|\s*```$/gi,'').trim();
    try{return JSON.parse(raw);}catch{const l=raw.indexOf('{'),r=raw.lastIndexOf('}');if(l>=0&&r>l)try{return JSON.parse(raw.slice(l,r+1));}catch{}}
    return null;
  }
  function setup(a){
    const V=window.Vue, box=window.ElementPlus.ElMessageBox;
    const tools=a.state.settings.tools||={};const list=tools.books||=[];
    let app,alive=true,busy=null;
    const book=id=>{const b=list.find(x=>x.id===id);if(!b)throw Error('作品已移除。');return b;};
    const rows=b=>b.volumes.flatMap((v,i)=>v.chapters.map(c=>({c,vol:i+1})));
    const chapterData=(c,order,vol)=>({id:c.id,title:c.title,intent:c.outline||'',order,volumeIndex:vol,content:c.text||'',wordCount:words(c.text),hasContent:!!trim(c.text),status:trim(c.text)?'done':'planned',check:c.check||{score:null,issues:[],checkedAt:''}});
    const chapters=b=>rows(b).map(({c,vol},i)=>chapterData(c,i+1,vol));
    function work(b){
      const chs=chapters(b),m=b.writerMeta||{},index=id=>chs.find(c=>c.id===id)?.order||null;
      const ledger=(b.ledger||[]).map(x=>({id:x.id,content:x.title,plantedChapter:index(x.planted),resolvedChapter:index(x.resolved),status:x.closed?'resolved':'open'}));
      return {id:b.id,title:b.title,idea:b.idea||'',intro:m.intro||'',genre:m.genre||'',channel:m.channel||'male',wordTargetWan:m.wordTargetWan||100,chapterWordTarget:m.chapterWordTarget||2500,styleNotes:m.styleNotes||'',coverUrl:b.cover||'',coverUpdatedAt:b.cover?m.coverUpdatedAt||'2020-01-01T00:00:00Z':'',chapterCount:chs.length,doneCount:chs.filter(c=>c.hasContent).length,totalWords:chs.reduce((n,c)=>n+c.wordCount,0),blueprint:copy(m.blueprint||{...blankBlueprint(),premise:b.originalNotes||''}),memory:copy({...blankMemory(),...(m.memory||{}),ledger})};
    }
    const getChapter=(b,order)=>{const row=rows(b)[Number(order)-1];if(!row)throw Error('该章已移除。');return row;};
    async function commit(b){if(b)b.updatedAt=new Date().toISOString();await a.save();}
    function setMeta(b,data){
      const m=b.writerMeta||={};
      for(const k of ['title','idea'])if(typeof data[k]==='string'&&(k!=='title'||data[k].trim()))b[k]=data[k].trim();
      for(const k of ['intro','genre','channel','wordTargetWan','chapterWordTarget','styleNotes','blueprint'])if(data[k]!==undefined)m[k]=copy(data[k]);
      if(data.memory){
        const mem=copy(data.memory),chs=chapters(b);m.memory={rollingSummary:trim(mem.rollingSummary),characterStates:Array.isArray(mem.characterStates)?mem.characterStates:[]};
        if(Array.isArray(mem.ledger))b.ledger=mem.ledger.map(x=>{const prev=(b.ledger||[]).find(r=>r.id===x.id)||{};return {...prev,id:x.id||uid(),title:trim(x.content),note:prev.note||'',closed:x.status==='resolved',planted:chs[x.plantedChapter-1]?.id||prev.planted||'',resolved:x.status==='resolved'?(chs[x.resolvedChapter-1]?.id||prev.resolved||''):''};});
      }
    }
    function pushChapters(b,data,newVolume){
      if(!b.volumes.length||newVolume)b.volumes.push(volume('第 '+(b.volumes.length+1)+' 卷'));
      for(const c of data)b.volumes.at(-1).chapters.push(chapter(trim(c.title)||'新章节',trim(c.text),trim(c.intent||c.outline)));
    }
    function context(b){
      const w=work(b);return JSON.stringify({作品:w.title,构想:w.idea,文风:w.styleNotes,题材:w.genre,蓝图:w.blueprint,记忆:w.memory,章节:chapters(b).slice(-30).map(c=>({章:c.order,标题:c.title,提要:c.intent,章末:c.content.slice(-400)}))}).slice(0,26000);
    }
    async function model(instruction,prompt,ctrl){
      const res=await a.req('/api/ai/chat',{...a.json('POST',{requestId:ctrl.id,task:'novel',messages:[{role:'system',content:instruction},{role:'user',content:prompt}]}),signal:ctrl.controller.signal});
      const obj=await res.json();if(!trim(obj.text))throw Error('模型没有返回文字。');return trim(obj.text);
    }
    async function runTask(b,action){
      if(busy)throw Error('请等待当前写作请求完成。');
      const job={id:uid(),bookId:b.id,controller:new AbortController()};busy=job;
      try{return await action(job);}finally{if(busy===job)busy=null;}
    }
    async function get(path){
      const url=new URL(path,location.origin);
      if(url.pathname.endsWith('/works'))return {works:list.map(work)};
      if(url.pathname.endsWith('/cover-styles'))return {styles:[{id:'auto',label:'智能匹配'},{id:'illustration',label:'叙事插画'},{id:'watercolor',label:'水彩'},{id:'cinematic',label:'电影写实'},{id:'custom',label:'自定义'}]};
      const b=book(url.searchParams.get('id'));
      if(url.pathname.endsWith('/chapter')){const n=Number(url.searchParams.get('order')),r=getChapter(b,n);return {chapter:chapterData(r.c,n,r.vol)};}
      return {work:work(b),chapters:chapters(b)};
    }
    async function post(path,data){
      if(path.endsWith('/work/create')){
        const b={id:uid(),title:trim(data.title)||trim(data.idea).slice(0,30)||'未命名作品',idea:trim(data.idea),volumes:[volume('第一卷')]};
        setMeta(b,data);list.unshift(b);await commit(b);return {work:work(b)};
      }
      const b=book(data.id);
      if(path.endsWith('/work/save')){setMeta(b,data);await commit(b);return {work:work(b)};}
      if(path.endsWith('/work/delete')){list.splice(list.indexOf(b),1);await commit();return {};}
      if(path.endsWith('/chapter/add')){pushChapters(b,[{title:'第 '+(rows(b).length+1)+' 章'}],false);await commit(b);return {chapter:chapters(b).at(-1)};}
      if(path.endsWith('/chapter/save')){
        const r=getChapter(b,data.order),c=r.c;
        let snapshot=data;
        for(;;){
          c.title=trim(snapshot.title)||c.title;c.outline=String(snapshot.intent??'');c.text=String(snapshot.content??'');await commit(b);
          if(app.writerWork.value?.id!==b.id||app.writerChapter.value?.id!==c.id||app.writerGen.writing)break;
          const next={title:app.writerUi.chapterTitle,intent:app.writerUi.chapterIntent,content:app.writerEditor.text};
          if(next.title===snapshot.title&&next.intent===snapshot.intent&&next.content===snapshot.content)break;
          snapshot=next;
        }
        return {chapter:chapterData(c,data.order,r.vol)};
      }
      if(path.endsWith('/chapter/delete')){
        const r=getChapter(b,data.order),v=b.volumes[r.vol-1];v.chapters.splice(v.chapters.indexOf(r.c),1);await commit(b);return {chapters:chapters(b)};
      }
      if(path.endsWith('/chapter/stop')){if(busy&&busy.bookId===b.id){busy.controller.abort();await a.req('/api/ai/cancel',a.json('POST',{requestId:busy.id})).catch(()=>{});}return {};}
      if(path.endsWith('/import')){
        const file=new File([data.text],app.writerImport.fileName||'导入原稿.txt',{type:'text/plain'}),added=await window.StudioEditor.readChapters(file);
        if(!added.length)throw Error('原稿中没有可导入的文字。');pushChapters(b,added,false);await commit(b);return {imported:added.length,chapters:chapters(b)};
      }
      if(path.endsWith('/chapters/plan')){
        return runTask(b,async job=>{
          const answer=parsed(await model('规划下一卷，请返回 JSON 对象 {"chapters":[{"title":"章节名","intent":"该章目标"}]}。',context(b),job));
          const cards=Array.isArray(answer?.chapters)?answer.chapters.filter(x=>x&&trim(x.title)).slice(0,40):[];if(!cards.length)throw Error('模型未返回可识别的章节卡。');
          pushChapters(b,cards,true);await commit(b);return {chapters:chapters(b),volumeIndex:b.volumes.length,planned:cards.length};
        });
      }
      if(path.endsWith('/cover')){
        const prompt=['原创小说封面',b.title,b.idea,b.writerMeta?.intro,'构图比例 '+data.ratio,'标题位置 '+data.titlePosition,data.customStyle||data.style,data.prompt].filter(Boolean).join('\n');
        const size=/^(16:9|4:3|3:2)$/.test(data.ratio)?'1536x1024':data.ratio==='1:1'?'1024x1024':'1024x1536';
        const r=await(await a.req('/api/ai/image',a.json('POST',{prompt,size}))).json();if(!r.url)throw Error('图片渠道没有返回可用封面。');
        b.cover=r.url;(b.writerMeta||={}).coverUpdatedAt=new Date().toISOString();await commit(b);return {coverUrl:r.url};
      }
      throw Error('此写作操作不可用。');
    }
    async function postStream(path,data,events){
      const b=book(data.id);
      try{return await runTask(b,async job=>{
        events.onProgress?.({text:'正在请求当前文本模型…',percentage:10});
        if(path.includes('blueprint')){
          const old=chapters(b);const data=parsed(await model('根据作品构想做创作蓝图，返回 JSON 对象，包含 intro、premise、openingAnchor、endingAnchor、emotionCurve、acts 数组、characters 数组、chapters 数组。chapters 每项含 title 和 intent。',context(b),job));
          if(!data||(!trim(data.premise)&&!Array.isArray(data.chapters)))throw Error('模型未返回可识别的蓝图。');
          const blueprint={...blankBlueprint()};for(const k of ['premise','openingAnchor','endingAnchor','emotionCurve'])blueprint[k]=trim(data[k]);for(const k of ['acts','characters'])if(Array.isArray(data[k]))blueprint[k]=data[k].filter(x=>x&&typeof x==='object');
          setMeta(b,{intro:trim(data.intro)||work(b).intro,blueprint});if(!old.length&&Array.isArray(data.chapters))pushChapters(b,data.chapters.filter(c=>c&&trim(c.title)).slice(0,40),false);
          await commit(b);events.onDone?.({work:work(b),chapters:chapters(b)});return;
        }
        if(path.includes('/selection/')){
          const instruction={expand:'扩写原文',rewrite:'改写原文',polish:'润色原文',shorten:'缩写原文',continue:'续写下面的文字'}[data.mode]||'按作者要求精修选段';
          const answer=await model(instruction+'。仅返回供替换或续写的正文，不加解释。',context(b)+'\n'+JSON.stringify(data),job);
          events.onDelta?.(answer);events.onDone?.({});return;
        }
        const raw=getChapter(b,data.order),c=raw.c,source=c.text;
        const answer=await model('以中文完成指定小说章节。返回 JSON 对象 { "content":"完整章节正文","check":{"score":0到100,"issues":[{"severity":"warning","title":"问题","message":"说明"}]},"rollingSummary":"截至本章的前情" }。',context(b)+'\n本章：'+c.title+'\n要求：'+(data.intent||c.outline||'')+'\n目标字数：'+work(b).chapterWordTarget,job);
        if(!alive||job.controller.signal.aborted)return;
        if(c.text!==source)throw Error('本章正文已更新，请根据新正文重新生成。');
        const out=parsed(answer),text=trim(out?.content)||(!out?answer:'');if(!text)throw Error('模型未返回可用章节正文。');c.text=text;
        if(out?.check&&Array.isArray(out.check.issues)){c.check={score:Number.isFinite(out.check.score)?Math.round(out.check.score):null,issues:out.check.issues.filter(x=>x&&trim(x.title)),checkedAt:new Date().toISOString()};events.onEvent?.('check',{check:c.check});}
        if(trim(out?.rollingSummary)){const memory=work(b).memory;memory.rollingSummary=trim(out.rollingSummary);setMeta(b,{memory});}
        await commit(b);events.onDelta?.(text);events.onDone?.({chapters:chapters(b),work:work(b)});
      });}catch(err){events.onError?.(err);throw err;}
    }
    const message={success:a.notify,error:a.notify,warning:a.notify,info:a.notify};
    const bridgeWindow={URL:window.URL,fetch:async path=>{
      const b=book(new URL(path,location.origin).searchParams.get('id'));
      return new Response([b.title,...b.volumes.flatMap(v=>[v.title,...v.chapters.flatMap(c=>[c.title,c.text])])].join('\n\n'),{headers:{'Content-Type':'text/plain;charset=utf-8'}});
    }};
    app=window.CreativeRuntime.createAppWriterRuntime({api:{get,post,postStream},message,messageBox:box,reactive:V.reactive,ref:V.ref,computed:V.computed,nextTick:V.nextTick,globals:{document,window:bridgeWindow,navigator}});
    app.writerCoverUrlOf=w=>a.assetUrl(list.find(b=>b.id===w.id)?.cover)||'';
    const originalWrite=app.writeActiveChapter,originalCreate=app.submitWriterCreate;
    app.writeActiveChapter=async()=>{
      const current=app.writerChapter.value,target=app.writerWork.value;
      await originalWrite();
      if(current&&app.writerChapter.value?.id===current.id&&target&&app.writerEditor.text===''){
        const saved=rows(book(target.id)).find(({c})=>c.id===current.id)?.c.text||'';
        app.writerEditor.text=saved;app.writerEditor.savedText=saved;
      }
    };
    app.submitWriterCreate=async()=>{await originalCreate();if(app.writerUi.screen==='desk'&&app.writerWork.value)app.writerUi.createVisible=false;};
    const unwatch=V.watch(()=>[app.writerUi.chapterTitle,app.writerUi.chapterIntent],([title,intent])=>{
      const c=app.writerChapter.value;
      if(c&&!app.writerGen.writing&&(c.title!==title||c.intent!==intent))app.writerEditor.state='dirty';
    });
    const baseOpen=app.openWriterWork;
    app.openWriterWork=async(id,opt)=>{await app.flushWriterEdits();app.writerActiveOrder.value=0;app.writerChapter.value=null;return baseOpen(id,opt);};
    async function createBlank(){
      const result=await post('/api/writer/work/create',{...app.writerCreate});
      await post('/api/writer/chapter/add',{id:result.work.id});app.writerUi.createVisible=false;await app.loadWriterWorks();await app.openWriterWork(result.work.id,{selectFirst:true});
    }
    app.writerCreateBlank=()=>createBlank().catch(e=>a.notify(e.message));
    app.writerAddVolume=async()=>{const b=book(app.writerWork.value.id);try{
      const result=await box.prompt('为新卷起一个名字','新建卷',{inputValue:'第 '+(b.volumes.length+1)+' 卷',inputPattern:/\S/});
      await app.flushWriterEdits();b.volumes.push(volume(trim(result.value),[chapter('第 '+(rows(b).length+1)+' 章')]));await commit(b);app.writerChapters.value=chapters(b);await app.selectWriterChapter(rows(b).length);
    }catch(err){if(err?.message)a.notify(err.message);}};
    app.writerAddChapterLocal=app.addWriterChapter;
    app.writerVolumes=V.computed(()=>{const w=app.writerWork.value;if(!w)return [];const b=book(w.id),all=app.writerChapters.value;return b.volumes.map((v,i)=>{const members=all.filter(c=>c.volumeIndex===i+1);return {index:i+1,title:v.title,chapters:members,done:members.filter(c=>c.hasContent).length};});});
    app.writerSendChapterToProject=async()=>{await app.flushWriterEdits();const c=app.writerChapter.value;if(!c||!trim(app.writerEditor.text))return a.notify('请先写好章节正文。');
      const projects=a.state.projects.filter(p=>(p.status||'active')==='active'),d=a.modal('送入项目剧本',`<form class="formgrid"><label class="field">项目<select name="pid" required>${projects.map(p=>`<option value="${a.esc(p.id)}">${a.esc(p.title)}</option>`).join('')}</select></label><label class="field">分集名<input name="name" value="${a.esc(c.title)}" required></label><button class="btn primary" ${projects.length?'':'disabled'}>添加为新剧集</button></form>`);
      d.querySelector('form').onsubmit=async ev=>{ev.preventDefault();const f=new FormData(ev.target),p=a.state.projects.find(x=>x.id===f.get('pid'));if(!p)return;
        const ep={id:uid(),title:trim(f.get('name'))||c.title,script:app.writerEditor.text,shots:[]};p.episodes||=[];p.episodes.push(ep);p.updatedAt=new Date().toISOString();ev.submitter.disabled=true;
        try{await a.save();d.close();a.openProject(p.id,{tab:'script',episodeId:ep.id});}catch(e){a.notify(e.message);ev.submitter.disabled=false;}
      };};
    app.__start=()=>app.loadWriterWorks();
    app.__close=()=>{alive=false;unwatch();if(busy){busy.controller.abort();a.req('/api/ai/cancel',a.json('POST',{requestId:busy.id})).catch(()=>{});}return app.flushWriterEdits();};
    return app;
  }
  window.WriterBridge={setup};
})();
