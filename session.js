// Keep the local host alive while any studio window is in use.
(() => {
  const launchURL=new URL(location.href);
  if(launchURL.searchParams.get('desktop')==='1'){
    document.documentElement.classList.add(window.chrome?.webview ? 'native-workbench' : 'browser-workbench');
    const frame=launchURL.searchParams.get('frame');
    if(/^[0-9a-f]{10}$/.test(frame||'')){
      const marker='盐值AI独立版 · 正在打开 '+frame;
      let actual=document.title;
      const title=document.head.querySelector('title');
      const observer=new MutationObserver(()=>{
        if(document.title!==marker){actual=document.title;document.title=marker}
      });
      observer.observe(title,{childList:true,subtree:true,characterData:true});
      document.title=marker;
      launchURL.searchParams.delete('frame');history.replaceState(null,'',launchURL);
      setTimeout(()=>{observer.disconnect();document.title=actual},1000);
    }
  }
  let session;
  const connect = () => {
    if (!session || session.readyState === EventSource.CLOSED)
      session = new EventSource('/api/window');
  };
  window.addEventListener('pageshow', connect);
  window.addEventListener('pagehide', () => session?.close());
})();
