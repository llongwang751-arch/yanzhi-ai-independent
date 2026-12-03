(function Appearance(){
'use strict';
const palettes=[
  {"id": "daybreak","label": "破晓","colors": ["#f4f6f8","#4f5bd5","#0ea5b7"],"icon": "Sunrise"},
  {"id": "dark","label": "熔金暗房","colors": ["#0b0908","#f5b544","#3fd6c0"],"icon": "Moon"},
  {"id": "light","label": "云白","colors": ["#f5f3ee","#b66a08","#7653bd"],"icon": "Sunny"},
  {"id": "violet","label": "星云紫","colors": ["#130f1c","#a985f4","#51c7b4"],"icon": "MagicStick"},
  {"id": "mint","label": "薄荷绿","colors": ["#eef8f3","#2b936b","#e36c7f"],"icon": "ColdDrink"},
  {"id": "rose","label": "樱花粉","colors": ["#fff4f7","#ce5d7b","#6d77c8"],"icon": "Cherry"},
  {"id": "ocean","label": "海盐蓝","colors": ["#eef6f8","#277c91","#d46c5a"],"icon": "Ship"},
  {"id": "cute","label": "糖果可爱","colors": ["#fff7fb","#df5f94","#3eb6ac"],"icon": "Sugar"},
  {"id": "anime","label": "日系 2D","colors": ["#f8fbff","#3f7fd8","#ef6b57"],"icon": "Brush"},
  {"id": "girl-chibi","label": "Q版女生","colors": ["#fff5f2","#e67c72","#f2b35d"],"icon": "Female"},
  {"id": "boy-chibi","label": "Q版男生","colors": ["#eef7ff","#3b82b5","#42a58a"],"icon": "Male"},
  {"id": "adult-anime","label": "Q版·都市竞技","colors": ["#eef5fb","#3c6fa8","#c4576b"],"icon": "User"},
  {"id": "adult-fantasy","label": "Q版·幻想冒险","colors": ["#f5f1fa","#7456a1","#b64f6b"],"icon": "MagicStick"},
  {"id": "eye-care","label": "护眼豆沙绿","colors": ["#e8f0e2","#5d856a","#b78e65"],"icon": "View"},
  {"id": "neon-rose","label": "黑粉色渐变","colors": ["#100b16","#ff4f9a","#8a6cff"],"icon": "MagicStick"},
  {"id": "black-pink","label": "黑粉色","colors": ["#0f0b0d","#c14c6b","#6e3045"],"icon": "Cherry"},
  {"id": "berry-cream","label": "莓果奶油","colors": ["#fff7f0","#ad4261","#5a719c"],"icon": "Cherry"},
  {"id": "sky-coral","label": "天空珊瑚","colors": ["#eef7ff","#3978a8","#d06b59"],"icon": "Sunny"},
  {"id": "forest-gold","label": "墨绿金","colors": ["#101613","#c59a4a","#52a68c"],"icon": "ColdDrink"},
  {"id": "plum-teal","label": "梅子青","colors": ["#151019","#c26893","#55aca4"],"icon": "MagicStick"},
  {"id": "sunset","label": "落日橘","colors": ["#fff5ee","#c65b27","#7d4ba8"],"icon": "Sunny"},
  {"id": "forest","label": "森林青","colors": ["#eff8f3","#287a5c","#b47d2a"],"icon": "ColdDrink"},
  {"id": "lavender","label": "薰衣草紫","colors": ["#f7f2ff","#7654b6","#cf5f94"],"icon": "MagicStick"},
  {"id": "system","label": "跟随系统","colors": ["#f5f3ee","#756b5f","#0b0908"],"icon": "Monitor"}
];
const system=matchMedia('(prefers-color-scheme:dark)'),root=document.documentElement,byId=new Map(palettes.map(row=>[row.id,row]));
let choice='daybreak',zoom=100,popup;
function apply(id,scale=zoom){choice=byId.has(id)?id:'daybreak';zoom=Math.min(150,Math.max(75,Number(scale)||100));root.dataset.uiScale=String(zoom);root.style.setProperty('--ui-scale',String(zoom/100));root.dataset.theme=choice==='system'?(system.matches?'dark':'light'):choice;const c=byId.get(root.dataset.theme).colors[0];document.querySelector('meta[name=theme-color]').content=c;}
system.addEventListener('change',()=>{if(choice==='system')apply(choice)});
function close(){if(popup?.isConnected)popup.remove();popup=null}
function swatch(theme){
  const colors=theme.colors.map(color=>'<i style="background:'+color+'"></i>');
  return '<span class="theme-dropdown-swatches" aria-hidden="true">'+colors.join('')+'</span>';
}
function choose(theme,a){
  a.state.settings.theme=theme;
  apply(theme);
  a.save().catch(err=>a.notify(err.message||'主题未保存'));
}
function menu(anchor,a){
  if(popup?.isConnected){close();return;}
  const el=document.createElement('div');
  popup=el;
  el.className='theme-pop';
  el.setAttribute('popover','auto');
  el.innerHTML='<div class="el-dropdown-menu theme-dropdown" role="menu" aria-label="选择主题">'+palettes.map(t=>
    '<button type="button" role="menuitemradio" aria-checked="'+(t.id===choice)+'" class="el-dropdown-menu__item'+(t.id===choice?' is-selected':'')+'" data-palette="'+t.id+'">'+swatch(t)+'<span>'+t.label+'</span>'+(t.id===choice?'<span aria-hidden="true">✓</span>':'')+'</button>'
  ).join('')+'</div>';
  document.body.append(el);
  el.showPopover();
  const r=anchor.getBoundingClientRect(),factor=zoom/100,rect=el.getBoundingClientRect();
  const left=r.right+rect.width+10<innerWidth?r.right+10:Math.max(4,r.left-rect.width-10);
  el.style.left=left/factor+'px';
  el.style.top=Math.max(4,Math.min(innerHeight-rect.height-4,r.bottom-rect.height))/factor+'px';
  anchor.setAttribute('aria-expanded','true');
  el.addEventListener('toggle',e=>{
    if(e.newState==='closed'){anchor.setAttribute('aria-expanded','false');el.remove();if(popup===el)popup=null;}
  });
  const options=[...el.querySelectorAll('[data-palette]')];
  el.onclick=e=>{
    const target=e.target.closest('[data-palette]');
    if(target){choose(target.dataset.palette,a);el.hidePopover();anchor.focus({preventScroll:true});}
  };
  el.onkeydown=e=>{
    const i=options.indexOf(document.activeElement);
    const next={ArrowDown:(i+1)%options.length,ArrowUp:(i-1+options.length)%options.length,Home:0,End:options.length-1}[e.key];
    if(next!==undefined){e.preventDefault();options[next].focus();}
    if(e.key==='Escape'){e.preventDefault();el.hidePopover();anchor.focus({preventScroll:true});}
  };
  el.querySelector('[aria-checked=true]').focus({preventScroll:true});
}
function open(el,a){
  const icons={Sunrise:'sunrise',Moon:'moon',Sunny:'sun',Monitor:'device-desktop',ColdDrink:'cup',Cherry:'cherry',Ship:'ship',Sugar:'candy',Brush:'brush',Female:'user',Male:'user',User:'user',View:'eye',MagicStick:'wand'};
  el.innerHTML='<div class="settings-head"><div><div class="eyebrow">Appearance</div><h2>主题外观</h2></div></div><div class="theme-gallery" role="group" aria-label="界面主题">'+palettes.map(t=>
    '<button type="button" class="theme-option is-'+t.id+'" data-palette="'+t.id+'"><span class="theme-option-preview" aria-hidden="true"><i class="theme-preview-rail"></i><i class="theme-preview-panel"></i><i class="theme-preview-accent"></i></span><span class="theme-option-copy">'+a.icon(icons[t.icon])+'<strong>'+t.label+'</strong></span><span class="theme-option-check" aria-hidden="true">✓</span></button>'
  ).join('')+'</div><section class="appearance-scale-panel"><div class="appearance-scale-copy"><div><strong>界面缩放</strong><span>字体与控件</span></div><b></b></div><div class="appearance-scale-control"><span data-scale-min></span><input id="ui-scale" aria-label="界面缩放" type="range" step="5" max="150"><span>150%</span><button type="button" class="el-button el-button--small is-plain" data-scale-reset>恢复 100%</button></div></section>';
  const range=el.querySelector('#ui-scale'),percent=el.querySelector('.appearance-scale-copy b');
  range.min=Math.min(85,zoom); // Existing libraries can retain their earlier 75% or 80% setting.
  el.querySelector('[data-scale-min]').textContent=range.min+'%';
  function scale(value){
    a.state.settings.scale=Number(value);
    apply(choice,a.state.settings.scale);
    range.value=zoom;
    range.setAttribute('aria-valuetext',zoom+'%');
    percent.textContent=zoom+'%';
  }
  function save(){a.save().catch(err=>a.notify(err.message||'设置未保存'));}
  function selection(){
    for(const button of el.querySelectorAll('[data-palette]')){
      const selected=button.dataset.palette===choice;
      button.classList.toggle('is-active',selected);
      button.setAttribute('aria-pressed',String(selected));
      button.querySelector('.theme-option-check').hidden=!selected;
    }
  }
  el.querySelector('.theme-gallery').onclick=e=>{
    const target=e.target.closest('[data-palette]');
    if(target){choose(target.dataset.palette,a);selection();}
  };
  range.oninput=()=>scale(range.value);
  range.onchange=save;
  el.querySelector('[data-scale-reset]').onclick=()=>{scale(100);save();};
  scale(zoom);selection();
}

window.StudioAppearance={open,menu,close,apply,name:()=>byId.get(choice).label};
})();
