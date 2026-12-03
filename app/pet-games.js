(function CompanionGames(){
 'use strict';
 const labels={catch:'接灵感',rps:'猜拳',runner:'跑酷',memory:'翻牌'};
 const signs=['石头','布','剪刀'];
 const button=(key,text,extra='')=>`<button type="button" class="cq-btn" data-p="${key}" ${extra}>${text}</button>`;
 const clock=()=>performance.now();
 function menu(selected){
   return `<div class="pet-game-tabs" aria-label="选择小游戏">${Object.entries(labels).map(([id,name])=>button('game-mode',name,`data-v="${id}" aria-pressed="${id===selected}"`)).join('')}</div>`;
 }
 function panel(s){
   const g=s.arcade||{},m=s.gameMode;
   const active=g.mode===m && g.active, score=g.mode===m?g.score:0;
   if(m==='rps'){
     const done=g.mode==='rps'&&g.done;
     return `<div class="pet-game-score"><span>你 <b>${g.you||0}</b></span><span>五局三胜</span><span>桌宠 <b>${g.pet||0}</b></span></div><div class="pet-game-stage pet-rps-stage"><strong>${g.verdict||'准备出拳'}</strong><small>${g.duel||'先拿三分获胜，平局重来。'}</small></div><div class="pet-rps-moves">${signs.map((v,i)=>button('rps-move',v,`data-v="${i}" ${done?'disabled':''}`)).join('')}</div>${done?button('arcade-start','再来一局'):''}`;
   }
   const catchMode=m==='catch';
   const description=catchMode?'15 秒内点中落下的灵感。':'点击场地或按空格，跳过迎面而来的障碍。';
   return `<div class="pet-game-score"><span>得分 <b data-arc-score>${score||0}</b></span><span data-arc-time>${catchMode?'15 秒':'速度 ×1.0'}</span></div>
     <div class="pet-game-stage ${catchMode?'pet-inspiration':'pet-track'}" ${active&&!catchMode?'data-p="runner-jump" tabindex="0" role="button" aria-label="跳过障碍"':''}>
       ${active?(catchMode?'<button type="button" class="pet-star" data-p="catch-star" aria-label="接住落下的灵感">✦</button>':'<span class="pet-runner-avatar"></span><i class="pet-hurdle"></i>'):`<div class="pet-stage-intro"><strong>${g.mode===m&&g.done?'本轮结束':catchMode?'灵感雨':'宠物跑酷'}</strong><small>${description}</small>${button('arcade-start',g.mode===m&&g.done?'再来一局':catchMode?'开始接取':'开始奔跑')}</div>`}
     </div>`;
 }
 function stop(s){if(s.gameFrame)cancelAnimationFrame(s.gameFrame);s.gameFrame=null;s.arcade=null;}
 function start(s,paint){
   stop(s);
   const t=clock(),mode=s.gameMode;
   s.arcade={mode,active:true,score:0,end:t+15000,drop:t,lane:.1+Math.random()*.75,last:t,obstacle:1.03,jump:null,elapsed:0,you:0,pet:0};
   paint();
   if(mode==='runner'){
     const role=s.pet.roles.find(r=>r.id===s.pet.role);
     const art=s.pet.image||role?.preview;
     if(art)s.root.querySelector('.pet-runner-avatar').style.backgroundImage=`url("${art}")`;
     s.root.querySelector('.pet-track').focus({preventScroll:true});
   }
 }
 function finish(s,award,paint){
   const g=s.arcade;if(!g?.active)return;
   g.active=false;g.done=true;s.gameFrame=null;
   award(g.score);paint();
 }
 function simulate(s,award,paint){
   const g=s.arcade;if(!g?.active||g.mode==='rps'||s.tab!=='play')return;
   const arena=s.root.querySelector('.pet-game-stage');if(!arena)return;
   const label=s.root.querySelector('[data-arc-time]'),score=s.root.querySelector('[data-arc-score]');
   const star=arena.querySelector('.pet-star'),actor=arena.querySelector('.pet-runner-avatar'),hurdle=arena.querySelector('.pet-hurdle');
   function step(t){
     if(s.arcade!==g||!g.active||!arena.isConnected)return;
     if(g.mode==='catch'){
       const left=g.end-t;if(left<=0)return finish(s,award,paint);
       const duration=Math.max(850,1960-g.score*35),age=t-g.drop;
       if(age>=duration){g.drop=t;g.lane=.05+Math.random()*.81;}
       star.style.left=(g.lane*100)+'%';star.style.top=((t-g.drop)/duration*84)+'%';
       label.textContent=Math.ceil(left/1000)+' 秒';
     }else{
       const dt=Math.max(0,Math.min(50,t-g.last))/1000;g.last=t;g.elapsed+=dt;
       const speed=.55+Math.min(.6,g.score*.035);g.obstacle-=dt*speed;
       const jumpAge=g.jump===null?1:(t-g.jump)/660;
       const lift=jumpAge>=1?0:Math.max(0,4*jumpAge*(1-jumpAge)*84);
       if(jumpAge>=1)g.jump=null;
       if(g.obstacle<.19 && g.obstacle+.06>.105 && lift<23)return finish(s,award,paint);
       if(g.obstacle<-.06){g.score++;g.obstacle=1.02+Math.random()*.28;}
       actor.style.bottom=(17+lift)+'px';hurdle.style.left=(g.obstacle*100)+'%';label.textContent='速度 ×'+(speed/.55).toFixed(1);
     }
     score.textContent=g.score;s.gameFrame=requestAnimationFrame(step);
   }
   s.gameFrame=requestAnimationFrame(step);
 }
 function action(s,key,v,award,paint){
   if(key==='arcade-start'){start(s,paint);simulate(s,award,paint);return true;}
   if(key==='runner-jump'){if(s.arcade?.active&&s.arcade.mode==='runner'&&s.arcade.jump===null)s.arcade.jump=clock();return true;}
   if(key==='catch-star'){
     const g=s.arcade;if(g?.active&&g.mode==='catch'&&clock()<g.end){
       g.score++;g.drop=clock();g.lane=.05+Math.random()*.81;
     }return true;
   }
   if(key==='rps-move'){
     if(!s.arcade)start(s,paint);
     const g=s.arcade,i=Number(v);if(!g.active||g.mode!=='rps'||!Number.isInteger(i)||i<0||i>2)return true;
     const rival=Math.floor(Math.random()*3),win=(3+i-rival)%3===1;
     if(i!==rival){if(win)g.you++;else g.pet++;}
     g.verdict=i===rival?'平局':win?'你赢了这一局':'桌宠赢了这一局';
     g.duel='你出'+signs[i]+'，桌宠出'+signs[rival]+'。';
     if(g.you===3||g.pet===3){g.verdict=g.you===3?'你赢得比赛':'桌宠赢得比赛';g.score=g.you*4+(g.you===3?8:2);finish(s,award,paint);}else paint();
     return true;
   }
   return false;
 }
 window.PetGames={menu,panel,action,stop};
})();
