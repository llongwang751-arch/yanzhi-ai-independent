// Capture the visible shot or overview from the desktop compositor.
window.createShotMaterials=function(s,ep,number){
  const {reactive,computed,nextTick}=Vue;
  const state=reactive({visible:false,busy:false,cancelled:false,mode:'both',count:6,name:'',done:0,total:0});
  const ready=()=>ep.shots.filter(x=>s.api.assetUrl(x.video));
  function select(rows,n){n=Math.min(rows.length,Math.max(1,Math.floor(n)||1));return n<2?rows.slice(0,n):Array.from({length:n},(_,i)=>rows[Math.round(i*(rows.length-1)/(n-1))])}
  const plan=computed(()=>{const rows=ready(),size=Math.max(1,Math.min(6,Math.floor(rows.length/state.count))),pages=[];for(let i=0;i<rows.length;i+=size)pages.push(rows.slice(i,i+size));return {shots:select(rows,state.count),pages:select(pages,state.count)}});
  const prefix=computed(()=>{const name=(state.name.trim().replace(/[<>:"/\\|?*\x00-\x1f]/g,'_')||'').slice(0,80).replace(/[. ]+$/g,'');return name?name+'工程截图':'截图'});
  const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function capture(el){
    el.scrollIntoView({block:'center',behavior:'instant'});
    await nextTick();await delay(220);
    const bridge=window.chrome?.webview;
    if(!bridge)throw Error('请在独立版桌面窗口中截取画面');
    const image=await new Promise((resolve,reject)=>{
      const finish=()=>{clearTimeout(timer);bridge.removeEventListener('message',receive)};
      const timer=setTimeout(()=>{finish();reject(Error('桌面截图超时'))},12000);
      function receive(e){if(typeof e.data!=='string'||!e.data.startsWith('material-png:'))return;finish();if(e.data==='material-png:error')reject(Error('桌面未能读取画面'));else resolve(e.data.slice(13))}
      bridge.addEventListener('message',receive);bridge.postMessage('capture-material-preview');
    });
    const im=new Image();im.src='data:image/png;base64,'+image;await im.decode();
    const r=el.getBoundingClientRect(),scale=im.naturalWidth/innerWidth,x=Math.max(0,r.left),y=Math.max(0,r.top);
    const canvas=document.createElement('canvas');canvas.width=Math.round((Math.min(innerWidth,r.right)-x)*scale);canvas.height=Math.round((Math.min(innerHeight,r.bottom)-y)*scale);
    if(canvas.width<2||canvas.height<2)throw Error('截图区域已离开窗口');
    canvas.getContext('2d').drawImage(im,Math.round(x*scale),Math.round(y*scale),canvas.width,canvas.height,0,0,canvas.width,canvas.height);
    return await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('PNG 编码失败')),'image/png'));
  }
  async function write(folder,blob){
    let n=state.done+1,file;
    for(;;n++){const name=prefix.value+n+'.png';try{await folder.getFileHandle(name)}catch(e){if(e.name!=='NotFoundError')throw e;file=await folder.getFileHandle(name,{create:true});break}}
    const stream=await file.createWritable();await stream.write(blob);await stream.close();state.done++;
  }
  async function run(){
    if(state.busy||!ready().length)return;
    if(!window.showDirectoryPicker)return s.api.notify('当前窗口无法选择目录，请使用独立版桌面窗口');
    const root=s.root,scroll=document.scrollingElement,top=scroll.scrollTop;
    const selected=plan.value;let overview;
    function check(){if(state.cancelled||s.events.signal.aborted||!root.querySelector('.storyboard-stage'))throw Error('截图已停止')}
    try{
      const parent=await showDirectoryPicker({mode:'readwrite'}),folder=await parent.getDirectoryHandle('材料截图',{create:true});
      state.visible=false;state.busy=true;state.cancelled=false;state.done=0;
      state.total=(state.mode!=='overview'?selected.shots.length:0)+(state.mode!=='shots'?selected.pages.length:0);
      document.body.classList.add('material-capturing','material-capture-flash');
      if(state.mode!=='overview')for(const shot of selected.shots){check();const el=root.querySelector('[data-shot-id="'+CSS.escape(shot.id)+'"]');if(!el)throw Error('请先在分镜列表选择“全部”');await write(folder,await capture(el))}
      if(state.mode!=='shots'){
        root.querySelector('[data-ed="video-overview"]').click();
        for(let i=0;i<70&&!overview;i++){check();await delay(60);overview=document.querySelector('.storyboard-video-overview-dialog')}
        if(!overview)throw Error('视频总览未打开');
        for(const group of selected.pages){check();const cards=overview.querySelectorAll('[data-video-overview-shot-no]'),allowed=new Set(group.map(x=>String(number(x,ep.shots.indexOf(x)))));for(const el of cards)el.hidden=!allowed.has(el.dataset.videoOverviewShotNo);await write(folder,await capture(overview))}
      }
      s.api.notify('已保存 '+state.done+' 张截图至材料截图文件夹');
    }catch(e){if(e.name!=='AbortError')s.api.notify(e.message)}finally{
      overview?.querySelector('.el-dialog__headerbtn')?.click();state.busy=false;document.body.classList.remove('material-capturing','material-capture-flash');scroll.scrollTop=top;
    }
  }
  s.openMaterials=()=>{state.visible=true};
  return {materialScreenshots:state,materialScreenshotPlan:plan,materialScreenshotNamePreview:computed(()=>prefix.value+'1.png'),runMaterialScreenshots:run,stopMaterialScreenshots:()=>state.cancelled=true};
};