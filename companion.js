(function CompanionCenter(){
 'use strict';
 let view;
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const act=(id,text,cls='',extra='')=>`<button type="button" class="cq-btn ${cls}" data-p="${id}" ${extra}>${esc(text)}</button>`;
 const opt=(id,text,ch)=>`<option value="${esc(id)}"${ch?' selected':''}>${esc(text)}</option>`;
 const uid=()=>crypto.randomUUID(), now=()=>Date.now();
 const fmt=ms=>{const sec=Math.ceil(Math.max(0,ms)/1000);return `${String(Math.floor(sec/60)).padStart(2,'0')}:${String(sec%60).padStart(2,'0')}`;};
 const current=s=>view===s;
 function close(){if(!view)return;PetGames.stop(view);view.aborter.abort();clearInterval(view.timer);clearTimeout(view.flip);view=null;}
 function state(a){const x=a.state.settings.companionDesk||={};if(!Array.isArray(x.album))x.album=[];return x;}
 const stages=[[1,'初遇伙伴'],[2,'熟悉伙伴'],[3,'默契搭档'],[5,'创作拍档'],[8,'灵感知己']];
 const rewards=[...stages.slice(1).map(([level,name])=>({id:'level-'+level,label:'「'+name+'」'+(level>=5?'纪念壁纸':'感谢卡'),wall:level>=5,level})),
   ...[3,7,14,30].map(days=>({id:'days-'+days,label:'连续陪伴 '+days+' 天'+(days===7||days===30?'纪念壁纸':'感谢卡'),wall:days===7||days===30,days}))];
 function bond(s){return s.data.bond||=( {points:0,day:'',streak:0,bestStreak:0,taps:0,bestScore:0,gifts:[]} );}
 function earned(b,r){return r.level ? b.points>=(r.level-1)*80 : b.bestStreak>=r.days;}
 function bondPanel(s){
   const b=bond(s),level=1+Math.floor(b.points/80),stage=stages.findLast(x=>x[0]<=level)[1];
   return `<div class="pet-bond"><div><b>${stage} · Lv.${level}</b><span>${b.points%80} / 80</span></div><progress aria-label="亲密度" value="${b.points%80}" max="80"></progress><button data-p="interact" class="cq-btn">摸摸伙伴</button><small>连续陪伴 ${b.streak} 天</small></div>`;
 }
 function giftShelf(s){
   const b=bond(s),pending=rewards.filter(r=>earned(b,r)&&!b.gifts.some(g=>g.id===r.id));
   return `<section class="pet-card"><h2>宠物回礼</h2>${pending.map(r=>`<div class="pet-gift"><span>${esc(r.label)}</span>${act('claim','领取回礼','cq-primary',`data-v="${r.id}"`)}</div>`).join('')}${b.gifts.map(g=>`<div class="pet-gift"><span>${esc(g.label)}</span>${act('gift-png','保存图片','',`data-v="${esc(g.id)}"`)}</div>`).join('')||(!pending.length?'<p>还没有收到回礼。达到 Lv.2 或连续陪伴 3 天，可领取第一张感谢卡。</p>':'')}</section>`;
 }
 function scoreGame(s,score){
   const b=bond(s);score=Math.max(0,Math.round(score));b.points+=Math.min(12,Math.max(1,Math.floor(score/2)));b.bestScore=Math.max(b.bestScore,score);
   s.a.save().catch(e=>s.a.notify(e.message));
 }
 async function giftImage(s,g){
   const canvas=document.createElement('canvas');canvas.width=g.wall?1920:900;canvas.height=g.wall?1080:650;const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
   const grad=ctx.createLinearGradient(0,0,w,h);grad.addColorStop(0,'#e6faf5');grad.addColorStop(1,'#d4dbff');ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
   const image=new Image();image.src=g.art;await image.decode();
   const max=w*.38,scale=Math.min(max/image.width,h*.72/image.height),iw=image.width*scale,ih=image.height*scale;
   ctx.drawImage(image,w*.72-iw/2,h*.5-ih/2,iw,ih);ctx.fillStyle='#244651';ctx.font=`650 ${Math.round(w*.029)}px "Microsoft YaHei",sans-serif`;ctx.fillText('盐值AI · 桌宠纪念',w*.07,h*.3);
   ctx.font=`700 ${Math.round(w*.049)}px "Microsoft YaHei",sans-serif`;ctx.fillText(g.label,w*.07,h*.5,w*.55);ctx.font=`400 ${Math.round(w*.022)}px "Microsoft YaHei",sans-serif`;ctx.fillText(g.name+'  ·  '+g.at.slice(0,10),w*.07,h*.65);
   const png=await new Promise((res,rej)=>canvas.toBlob(x=>x?res(x):rej(Error('未能保存回礼图片。')),'image/png'));s.a.download(png,g.label+'.png');
 }
 function renderFocus(s){
   const f=s.data.focus||{},run=f.status==='running',paused=f.status==='paused';
   return `<section class="pet-card"><h2>专注计时</h2><div class="pet-focus"><strong data-p-clock>${fmt(run?f.end-now():paused?f.remaining:(s.data.minutes||25)*60000)}</strong><div><span>已完成 ${s.data.sessions||0} 次</span><small>${run?'正在专注':paused?'已暂停':'准备开始'}</small></div></div>
    <label class="pet-field">时长（分钟）<input type="number" data-p-min min="1" max="180" value="${esc(s.data.minutes||25)}" ${run||paused?'disabled':''}></label><div class="cq-buttons">${run?act('pause','暂停')+act('reset','结束本次'):paused?act('resume','继续专注','cq-primary')+act('reset','结束本次'):act('focus','开始专注','cq-primary')}</div></section>`;
 }
 function preview(s){
   const role=(s.pet.roles||[]).find(r=>r.id===s.pet.role);
   const img=s.pet.image||role?.preview||'/assets/pet.png',title=s.pet.image?'自定义桌宠':role?.name||'桌面伙伴';
   const row=Math.max(0,(s.pet.actions||[]).findIndex(x=>x.id===s.pet.action)),frames=s.pet.actions?.[row]?.frames||1;
   const sheet=!s.pet.image&&role&&(/^\/media\/[a-f0-9]{64}\.webp$/.test(role.sheet||'')?role.sheet:/^[a-z0-9-]+$/.test(role.id)?`/assets/pets/${role.id}/spritesheet.webp`:'');
   const art=sheet?`<span class="pet-sheet-frame" role="img" aria-label="${esc(title)}" style="background-image:url('${sheet}');--rows:${Number(role.rows)||9};--row:${row};--frames:${frames};--period:${frames*160}ms"></span>`:`<img src="${esc(img)}" alt="${esc(title)}">`;
   return `<div class="pet-portrait">${art}</div><div><b>${esc(title)}</b><small>${s.pet.visible?'独立桌面窗口已显示':s.pet.enabled?'桌宠已启用':'桌宠已关闭'}</small></div>`;
 }
 function hubSettings(s){
   const p=s.pet,b=bond(s),level=1+Math.floor(b.points/80),role=p.roles.find(x=>x.id===p.role),f=s.data.focus||{},running=f.status==='running',paused=f.status==='paused';
   const head=(title,note)=>'<div class="hub-section-head"><strong>'+title+'</strong><span>'+esc(note)+'</span></div>';
   const check=(key,label,value)=>'<label><span>'+label+'</span><input type="checkbox" '+key+' '+(value?'checked':'')+'></label>';
   const shown=p.roles.filter(r=>r.id===p.role||r.id==='frostveil'||(p.partnerEnabled&&r.id===p.partnerRole)||r.id.startsWith('custom-'));
   return `<div class="affinity-row"><button class="hub-pet-preview" data-p="interact" aria-label="摸摸伙伴"><img src="${esc(s.a.assetUrl(p.image||role?.preview))}" alt=""></button><div class="affinity-copy"><small>${stages.findLast(x=>x[0]<=level)[1]}</small><strong>Lv.${level}</strong><span>${b.points%80} / 80</span></div><div class="affinity-track"><i style="width:${b.points%80/80*100}%"></i></div></div><div class="affinity-reward-hint">距离满 80 点，解锁「${stages.find(x=>x[0]>level)?.[1]||'创作回礼'}」</div>
      ${head('专注',running?'专注中':paused?'已暂停':'未开始')}<div class="focus-controls"><label><span>分钟</span><input data-p-min type="number" min="1" max="180" value="${s.data.minutes||25}" ${running||paused?'disabled':''}></label><button class="hub-primary-button" data-p="${running?'pause':paused?'resume':'focus'}">${running?'<span data-p-clock>'+fmt(f.end-now())+'</span> · 暂停':paused?'继续专注':'开始专注'}</button>${running||paused?'<button class="hub-secondary-button" data-p="reset">结束</button>':''}</div>
      ${head('桌面搭档','自动保存')}<div class="companion-settings"><label class="scene-theme-setting"><span>动作</span><select data-pp="action">${(p.actions||[]).map(x=>opt(x.id,x.name,p.action===x.id)).join('')}</select></label>${check('data-pp="enabled"','搭档模式',p.enabled)}${check('data-pp="topmost"','窗口置顶',p.topmost)}${check('data-motion="follow"','跟随鼠标',p.motion==='follow')}${check('data-motion="walk"','屏幕边缘散步',p.motion==='walk')}</div>
      ${head('双宠同屏',p.partnerEnabled?'已召唤':'未召唤')}<div class="partner-controls"><div class="partner-pet-choices">${shown.map(r=>`<button class="partner-pet-choice ${r.id===(p.partnerEnabled?p.partnerRole:p.role)?'selected':''}" data-p="pick-partner" data-v="${esc(r.id)}" title="${esc(r.name)}" aria-label="选择同伴 ${esc(r.name)}"><img src="${esc(s.a.assetUrl(r.preview))}" alt=""></button>`).join('')}</div><button class="hub-primary-button" data-p="summon">${p.partnerEnabled?'收回同伴':'召唤同伴'}</button></div><p class="partner-hint">同伴会在桌面上散步</p>
      ${giftShelf(s)}<details><summary>角色与桌宠工具</summary>${roles(s)}</details>`;
 }
 function settings(s){
   const p=s.pet;
   return `<div class="pet-grid"><div class="pet-summary">${preview(s)}</div>${bondPanel(s)}${renderFocus(s)}<section class="pet-card"><h2>桌面搭档</h2><div class="pet-switches"><label><input type="checkbox" data-pp="enabled" ${p.enabled?'checked':''}> 显示桌宠</label><label><input type="checkbox" data-pp="topmost" ${p.topmost?'checked':''}> 窗口置顶</label></div>
     <label class="pet-field">桌面行为<select data-pp="motion">${[['still','留在原位'],['walk','沿屏幕散步'],['follow','跟随鼠标']].map(([k,l])=>opt(k,l,p.motion===k)).join('')}</select></label>
     ${(p.actions||[]).length?`<label class="pet-field">动作<select data-pp="action">${p.actions.map(x=>opt(x.id,x.name,p.action===x.id)).join('')}</select></label>`:''}
     ${p.error?`<p role="status">${esc(p.error)}</p>`:''}${p.available===false?'<p>本机桌面窗口暂不可用，可继续使用专注计时和纪念册。</p>':''}
     <div class="cq-buttons">${act('agent','打开项目 Agent')}${act('roles','更换角色')}</div></section>
     ${'partnerEnabled' in p?`<section class="pet-card"><h2>双宠同屏</h2><label class="pet-field">同伴角色<select data-pp="partnerRole">${p.roles.map(r=>opt(r.id,r.name,p.partnerRole===r.id)).join('')}</select></label><div class="pet-switches"><label><input type="checkbox" data-pp="partnerEnabled" ${p.partnerEnabled?'checked':''}> 召唤同伴</label><small>${p.partnerVisible?'同伴已显示':p.partnerEnabled?'同伴已启用':'未召唤'}</small></div></section>`:''}${giftShelf(s)}</div>`;
 }
 function roles(s){
   const p=s.pet;
   return `<section class="pet-card"><div class="cq-heading"><div><h2>桌宠角色</h2><p>选择角色后会同步更换独立桌面窗口里的形象。</p></div><div class="cq-buttons"><label class="cq-btn pet-file">导入 PNG 立绘<input type="file" accept="image/png,.png" data-p-upload></label>${window.PetStudioUI?act('studio','从立绘制作动画桌宠','cq-primary'):''}</div></div>
   <div class="cq-buttons"><label class="cq-btn pet-file">导入宠物包<input type="file" accept=".ggpet,.zip,application/zip" data-p-package></label><select data-p-package-format aria-label="宠物包格式"><option value="ggpet">.ggpet</option><option value="zip">.zip</option></select>${act('export-package','导出当前自定义宠物','',!p.image&&/^custom-[a-f0-9]{32}$/.test(p.role)?'':'disabled')}</div><p>支持 .ggpet 和 .zip 宠物包，导入时保留角色的动作与播放顺序。</p>
   <div class="pet-roles">${(p.roles||[]).map(r=>`<button type="button" data-p="role" data-v="${esc(r.id)}" class="pet-role" aria-pressed="${!p.image&&r.id===p.role}"><img src="${esc(r.preview)}" alt=""><span>${esc(r.name||r.id)}</span></button>`).join('')||'<p>可导入自己的 PNG 立绘。</p>'}</div>
   ${p.image?`<div class="pet-summary">${preview(s)}${act('default','恢复内置角色')}</div>`:''}</section>`;
 }
 function album(s){
   const projects=s.a.state.projects.filter(p=>(p.status||'active')==='active');
   return `<section class="pet-card"><h2>项目纪念册</h2><form class="pet-albumform"><label class="pet-field">项目<select name="pid" ${projects.length?'':'disabled'}>${projects.map(p=>opt(p.id,p.title,false)).join('')}</select></label><label class="pet-field">留句话<input name="note" maxlength="160" placeholder="今天完成了哪一幕？"></label><button class="cq-btn cq-primary" ${projects.length?'':'disabled'}>保存纪念</button></form>
   <div class="pet-memories">${[...s.data.album].reverse().map(m=>`<article>${m.cover&&s.a.assetUrl(m.cover)?`<img src="${esc(s.a.assetUrl(m.cover))}" alt="">`:''}<div><b>${esc(m.title)}</b><small>${esc(new Date(m.at).toLocaleDateString('zh-CN'))} · ${m.episodes} 集 / ${m.shots} 镜</small><p>${esc(m.note||'')}</p>${act('drop-memory','删除','',`data-v="${esc(m.id)}"`)}</div></article>`).join('')||'<p>选一个项目，保存当前的剧集、镜头数量和创作感想。</p>'}</div></section>`;
 }
 function shuffled(){
   const faces=['☂','☆','☕','☾','♫','✿','☀','♧'],deck=[...faces,...faces];
   for(let i=deck.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]];}
   return deck;
 }
 function game(s){
   const g=s.game;
   const panel=s.gameMode==='memory'?`<div class="cq-heading"><div><h2>记忆翻牌</h2><p>翻出两张相同的卡，找齐八组。</p></div>${act('new-game',g?'重新开局':'开始翻牌','cq-primary')}</div>
     ${g?`<p>已翻 ${g.turns} 轮 · 配对 ${g.matched.length/2} / 8 组${g.matched.length===16?' · 已完成':''}</p><div class="pet-cards">${g.deck.map((v,i)=>{const shown=g.matched.includes(i)||g.open.includes(i);return `<button data-p="flip" data-v="${i}" aria-label="${shown?esc(v):'翻开第 '+(i+1)+' 张'}" ${shown?'disabled':''} class="${shown?'turned':''}">${shown?esc(v):'?'}</button>`;}).join('')}</div>`:''}<p>翻牌最佳：${s.data.bestTurns?s.data.bestTurns+' 轮':'尚未完成'}</p>`:PetGames.panel(s);
   return `<section class="pet-card pet-game">${PetGames.menu(s.gameMode)}${panel}<p>小游戏最高分 · ${bond(s).bestScore}</p></section>`;
 }
 function setBusyControls(s,busy){
   s.root.querySelectorAll('[data-pp],[data-p=role],[data-p-upload],[data-p=default]').forEach(n=>n.disabled=busy);
 }
 function render(s){
   if(!current(s))return;
   const native=window.PetPanel?.mode()==='hub';
   const views=native?{main:hubSettings,roles:()=>'<div data-inline-pet-studio></div><details class="pet-extra-roles"><summary>角色与宠物包</summary>'+roles(s)+'</details>',album,play:game}:{main:settings,roles,album,play:game};
   s.root.innerHTML=`<section class="cq-work pet-center ${native?'native-pet-hub':''}"><header class="cq-heading"><div><small>盐值AI COMPANION</small><h1>桌宠中心</h1></div><button type="button" class="pet-hub-close" data-p="close" aria-label="关闭桌宠中心">×</button></header><nav class="pet-tabs" aria-label="桌宠功能">${[['main','陪伴'],['roles','制作'],['album','纪念册'],['play','小游戏']].map(([k,l])=>`<button type="button" data-p="tab" data-v="${k}" aria-pressed="${s.tab===k}">${l}</button>`).join('')}</nav><div class="pet-pane">${s.pet?views[s.tab](s):`<div class="pet-card" role="status">${esc(s.error||'正在读取桌宠设置…')}${s.error?act('refresh','重试'):''}</div>`}</div></section>`;
   const studio=s.root.querySelector('[data-inline-pet-studio]');if(studio)PetStudioUI.open(studio,s.a,async id=>{await update(s,{role:id,enabled:true})},{inline:true});
   if(s.changing)setBusyControls(s,true);
 }
 async function refresh(s){
   try{s.pet=await(await s.a.req('/api/pet',{cache:'no-store',signal:s.aborter.signal})).json();s.error='';}
   catch(e){if(current(s))s.error=e.message;}
   if(current(s))render(s);
 }
 async function update(s,value){
   if(s.changing)return;s.changing=true;setBusyControls(s,true);
   try{s.pet=await(await s.a.req('/api/pet',s.a.json('PUT',value))).json();if(current(s))render(s);}
   catch(e){if(current(s)){s.a.notify(e.message);await refresh(s);}}
   finally{s.changing=false;if(current(s))setBusyControls(s,false);}
 }
 async function focusDone(s){
   const f=s.data.focus;
   if(f?.status!=='running'||f.end>now())return;
   s.data.focus={status:'idle'};s.data.sessions=(s.data.sessions||0)+1;bond(s).points+=20;s.a.log('桌宠专注计时完成');await s.a.save();
   if(current(s)){s.a.notify('本次专注已完成。');if(s.tab==='main')render(s);}
 }
 async function click(s,n){
   const k=n.dataset.p,v=n.dataset.v;
   if(k==='close')return window.PetPanel?.mode()==='hub'?window.close():s.a.home();
   if(k==='tab'||k==='roles'){const next=k==='roles'?'roles':v;if(next===s.tab)return;if(s.tab==='play')PetGames.stop(s);s.tab=next;render(s);return;}
   if(k==='game-mode'){if(s.gameMode!==v){PetGames.stop(s);s.gameMode=v;render(s);}return;}
   if(s.tab==='play'&&PetGames.action(s,k,v,score=>scoreGame(s,score),()=>render(s)))return;
   if(k==='interact'){
     const b=bond(s),today=new Date().toISOString().slice(0,10),yesterday=new Date(now()-86400000).toISOString().slice(0,10);
     if(b.day!==today){b.streak=b.day===yesterday?b.streak+1:1;b.bestStreak=Math.max(b.bestStreak,b.streak);b.day=today;b.taps=0;}
     if(++b.taps<=30)b.points++;await s.a.save();if(current(s))render(s);return;
   }
   if(k==='claim'){
     const b=bond(s),reward=rewards.find(r=>r.id===v);if(!reward||!earned(b,reward)||b.gifts.some(g=>g.id===v))return;
     const r=s.pet.roles.find(x=>x.id===s.pet.role);
     b.gifts.push({...reward,art:s.pet.image||r.preview,name:s.pet.image?'自定义桌宠':r.name,at:new Date().toISOString()});
     await s.a.save();if(current(s))render(s);return;
   }
   if(k==='gift-png'){const g=bond(s).gifts.find(x=>x.id===v);if(g)await giftImage(s,g);return;}
   if(k==='pick-partner')return update(s,{partnerRole:v});
   if(k==='summon')return update(s,{partnerEnabled:!s.pet.partnerEnabled,partnerRole:s.pet.partnerRole||s.pet.role});
   if(k==='refresh')return refresh(s);
   if(k==='agent')return s.a.openTool('agent');
   if(k==='role')return v===s.pet.role&&!s.pet.image?undefined:update(s,{role:v});
   if(k==='default')return update(s,{image:''});
   if(k==='export-package'){
     n.disabled=true;
     try{
       const role=s.pet.roles.find(r=>r.id===s.pet.role);
       const format=s.root.querySelector('[data-p-package-format]').value;
       const response=await s.a.req('/api/pet/packages/export/'+encodeURIComponent(role.id)+'?format='+format);
       s.a.download(await response.blob(),PetPanel.filename(role.name,format));
     }finally{if(n.isConnected)n.disabled=false;}
     return;
   }
   if(k==='studio'){
     const dialog=s.a.modal('从立绘制作动画桌宠','<div data-pet-studio></div>');
     await window.PetStudioUI.open(dialog.querySelector('[data-pet-studio]'),s.a,async roleId=>{
       await refresh(s);if(!current(s)||!s.pet.roles.some(r=>r.id===roleId))throw Error('本机未读取到制作完成的桌宠。');
       s.pet=await(await s.a.req('/api/pet',s.a.json('PUT',{role:roleId}))).json();
       if(current(s)){s.tab='roles';dialog.close();render(s);}
     });
     return;
   }
   if(k==='focus'){
     const minutes=Number(s.root.querySelector('[data-p-min]').value);
     if(!Number.isInteger(minutes)||minutes<1||minutes>180)return s.a.notify('请输入 1 到 180 之间的分钟数。');
     s.data.minutes=minutes;s.data.focus={status:'running',end:now()+minutes*60000};
   }else if(k==='pause'&&s.data.focus?.status==='running'){
     if(s.data.focus.end<=now())return focusDone(s);
     s.data.focus={status:'paused',remaining:s.data.focus.end-now()};
   }else if(k==='resume'&&s.data.focus?.status==='paused')s.data.focus={status:'running',end:now()+Math.max(0,s.data.focus.remaining)};
   else if(k==='reset')s.data.focus={status:'idle'};
   else if(k==='drop-memory')s.data.album=s.data.album.filter(m=>m.id!==v);
   else if(k==='new-game'){clearTimeout(s.flip);s.game={deck:shuffled(),open:[],matched:[],turns:0};render(s);return;}
   else if(k==='flip'){
     const g=s.game,i=Number(v);if(!g||g.open.length>=2||g.matched.includes(i)||g.open.includes(i))return;
     g.open.push(i);
     if(g.open.length===2){g.turns++;if(g.deck[g.open[0]]===g.deck[g.open[1]]){g.matched.push(...g.open);g.open=[];if(g.matched.length===16){s.data.bestTurns=Math.min(s.data.bestTurns||Infinity,g.turns);scoreGame(s,Math.max(2,32-g.turns));}}else{s.flip=setTimeout(()=>{g.open=[];if(current(s)&&s.tab==='play'&&s.gameMode==='memory')render(s);},800);}}
     render(s);return;
   }else return;
   await s.a.save();if(current(s))render(s);
 }
 function open(root,a){
   close();const s=view={root,a,data:state(a),tab:'main',gameMode:'catch',aborter:new AbortController()};const opts={signal:s.aborter.signal};
   render(s);refresh(s);
   root.addEventListener('click',ev=>{const n=ev.target.closest('[data-p]');if(n&&!n.disabled)click(s,n).catch(err=>a.notify(err.message));},opts);
   root.addEventListener('keydown',ev=>{if((ev.code==='Space'||ev.key==='ArrowUp')&&ev.target.matches('[data-p=runner-jump]')){ev.preventDefault();click(s,ev.target).catch(e=>a.notify(e.message));}},opts);
   root.addEventListener('change',async ev=>{
     const n=ev.target;
     try{
       if(n.dataset.motion){await update(s,{motion:n.checked?n.dataset.motion:'still'});return;}
       if(n.dataset.pp){await update(s,{[n.dataset.pp]:n.type==='checkbox'?n.checked:n.value});return;}
       if(n.hasAttribute('data-p-package')&&n.files[0]){
         const file=n.files[0];if(file.size>80*1024*1024)throw Error('请选择 80 MB 以内的宠物包。');
         n.disabled=true;
         try{
           const result=await(await a.req('/api/pet/packages/import',{method:'POST',headers:{'Content-Type':'application/zip'},body:file})).json();
           if(current(s)){await refresh(s);await update(s,{role:result.id});a.notify('已导入桌宠「'+result.name+'」'+(result.shortened?'，角色名称已截取前 80 字。':'。'));}
         }finally{n.value='';n.disabled=false;}
         return;
       }
       if(n.hasAttribute('data-p-upload')&&n.files[0]){
         const f=n.files[0];if(f.size>32*1024*1024)throw Error('请选择 32 MB 以内的 PNG。');
         const img=await createImageBitmap(f);const ok=img.width<=4096&&img.height<=4096;img.close();if(!ok)throw Error('立绘宽高需在 4096 像素以内。');
         const data=await(await a.req('/api/media',{method:'POST',headers:{'Content-Type':'image/png'},body:f})).json();if(current(s))await update(s,{image:data.url});
       }
     }catch(err){if(current(s))a.notify(err.message||'立绘读取失败。');}
   },opts);
   root.addEventListener('submit',async ev=>{
     if(!ev.target.matches('.pet-albumform'))return;ev.preventDefault();const f=new FormData(ev.target),p=a.state.projects.find(x=>x.id===f.get('pid'));if(!p)return;
     const n=ev.submitter;n.disabled=true;s.data.album.push({id:uid(),at:new Date().toISOString(),title:p.title,projectId:p.id,cover:p.cover,episodes:p.episodes?.length||0,shots:(p.episodes||[]).reduce((sum,ep)=>sum+(ep.shots?.length||0),0),note:String(f.get('note')||'').trim()});
     try{await a.save();if(current(s))render(s);}catch(error){a.notify(error.message);}finally{n.disabled=false;}
   },opts);
   s.timer=setInterval(()=>{const f=s.data.focus;if(f?.status==='running'){const n=root.querySelector('[data-p-clock]');if(n)n.textContent=fmt(f.end-now());focusDone(s).catch(err=>a.notify(err.message));}},400);
   focusDone(s).catch(err=>a.notify(err.message));
 }
 window.Companion={open,close};
})();
