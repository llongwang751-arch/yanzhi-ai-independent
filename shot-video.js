(function ShotVideo(){
  'use strict';
  const MIME={mp4:'video/mp4',webm:'video/webm'};
  function makeVideo(){
    const video=document.createElement('video');
    video.muted=true;
    video.defaultMuted=true;
    video.playsInline=true;
    video.preload='auto';
    return video;
  }
  function release(video){
    video.pause();
    video.removeAttribute('src');
    video.load();
  }
  function until(video,event,signal,begin){
    return new Promise((resolve,reject)=>{
      let timer;
      function complete(error){
        clearTimeout(timer);
        video.removeEventListener(event,done);
        video.removeEventListener('error',fail);
        signal?.removeEventListener('abort',aborted);
        if(error)reject(error);else resolve();
      }
      const done=()=>complete(), fail=()=>complete(Error('浏览器无法解码视频，请选择可在本机播放的 MP4 或 WebM。'));
      const aborted=()=>complete(new DOMException('载入已取消','AbortError'));
      if(signal?.aborted)return aborted();
      video.addEventListener(event,done,{once:true});
      video.addEventListener('error',fail,{once:true});
      signal?.addEventListener('abort',aborted,{once:true});
      timer=setTimeout(fail,18000);
      try{begin();}catch(err){complete(err);}
    });
  }
  async function openFirstFrame(video,url,signal){
    await until(video,'loadeddata',signal,()=>{video.src=url;video.load();});
    if(!video.videoWidth||!video.videoHeight)throw Error('文件中没有可读取的视频画面。');
    // Live WebM recordings may omit the duration field. Chromium recovers the
    // real timeline when it seeks to the physical end of the local file.
    if(!Number.isFinite(video.duration)){
      await until(video,'seeked',signal,()=>{video.currentTime=1e9;});
      if(video.currentTime>0)await until(video,'seeked',signal,()=>{video.currentTime=0;});
    }
    if(!Number.isFinite(video.duration)||video.duration<=0)throw Error('无法读取视频时长，请重新保存视频文件。');
    return video;
  }
  async function importFile(file){
    const ext=file.name.split('.').pop().toLowerCase(), mime=MIME[ext];
    if(!mime)throw Error('请选择 MP4 或 WebM 文件。');
    if(!file.size||file.size>128*1024*1024)throw Error('请选择大小在 128 MB 以内的有效视频。');
    const video=makeVideo(), local=URL.createObjectURL(file);
    let seconds;
    try{
      await openFirstFrame(video,local); seconds=video.duration;
    }finally{release(video);URL.revokeObjectURL(local);}
    const resp=await fetch('/api/media',{method:'POST',headers:{'Content-Type':mime},body:file});
    const payload=await resp.json().catch(()=>({}));
    if(!resp.ok||!payload.url)throw Error(payload.error||'视频素材保存失败。');
    return {url:payload.url,duration:seconds};
  }
  function create(){
    const entries=new Map();
    let active=null;
    function dispose(entry){
      if(active===entry)active=null;
      entry.controller.abort();
      entry.video.onseeked=null;
      release(entry.video);
    }
    function entryFor(shot,url){
      if(!url)return null;
      let resolved;
      try{resolved=new URL(url,location.href);}catch{return null;}
      if(resolved.origin!==location.origin||!resolved.pathname.startsWith('/media/'))return null;
      const key=String(shot.id);
      const old=entries.get(key);
      if(old?.url===resolved.href)return old;
      if(old)dispose(old);
      const video=makeVideo(), controller=new AbortController();
      const entry={video,url:resolved.href,controller,ready:false,playing:false,redraw:null};
      entries.set(key,entry);
      entry.loaded=openFirstFrame(video,resolved.href,controller.signal).then(()=>{
        entry.ready=true;
        if(active===entry)entry.redraw?.();
        return video;
      }).catch(()=>null);
      video.onseeked=()=>{
        if(active===entry&&!entry.playing&&entry.ready)entry.redraw?.();
      };
      return entry;
    }
    function pause(){
      if(active){active.playing=false;active.redraw=null;active.video.pause();}
      active=null;
    }
    function frame(shot,url,seconds,playing,redraw){
      const entry=entryFor(shot,url);
      if(active!==entry){pause();active=entry;}
      if(!entry)return null;
      entry.redraw=redraw;
      if(!entry.ready)return null;
      const video=entry.video, end=Math.max(0,video.duration-.012);
      const target=Math.max(0,Math.min(seconds,end));
      const moving=playing&&seconds<end;
      entry.playing=moving;
      if(!moving&&!video.paused)video.pause();
      const tolerance=moving?.23:.012;
      if(!video.seeking&&Math.abs(video.currentTime-target)>tolerance){
        video.currentTime=target;
      }
      if(moving&&video.paused&&!video.ended&&!entry.starting){
        entry.starting=true;
        video.play().catch(()=>{}).finally(()=>{entry.starting=false;});
      }
      return video.readyState>=2?video:null;
    }
    function clear(){pause();for(const e of entries.values())dispose(e);entries.clear();}
    return {load:(shot,url)=>entryFor(shot,url)?.loaded||Promise.resolve(null),frame,pause,clear};
  }
  window.ShotVideo={create,importFile};
})();
