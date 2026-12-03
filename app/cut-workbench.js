import { render } from '/assets/ui/cut/videoSplitRender.js';
import { createAppVideoSplitRuntime } from '/assets/ui/cut/videoSplitRuntime.js';

function settingsFor(data) {
  if (data.cutWorkbench) return data.cutWorkbench;
  const legacy = { startEpisode: data.cutFirst, minimumSeconds: data.cutSeconds, prefix: data.cutPrefix };
  if (Array.isArray(data.cutRules)) {
    legacy.rules = data.cutRules.map(r => ({
      startEpisode: r.from, endEpisode: r.to, duration: r.seconds, unit: 'second'
    }));
    if (!legacy.rules.length && data.cutSeconds) legacy.rules.push({
      startEpisode: data.cutFirst || 1, endEpisode: 0, duration: data.cutSeconds, unit: 'second'
    });
  }
  return legacy;
}

export function openCutWorkbench(s, openLegacy, changed) {
  const view = s.view;
  view.className = 'cut-workbench-host';
  const shell = view.closest('.studio-shell');
  shell?.classList.add('is-split');
  const mount = document.createElement('div');
  const extra = document.createElement('div');
  extra.className = 'cut-workbench-extra';
  const legacy = document.createElement('button');
  legacy.type = 'button';
  legacy.textContent = '浏览器精确切片 · WebM';
  extra.append(legacy);
  view.replaceChildren(mount, extra);
  async function request(path, body) {
    const r = await fetch('/api/cut/' + path, body === undefined ? {signal:s.signal} : {
      method:'POST', signal:s.signal, headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)
    });
    const result = await r.json();
    if (!r.ok) throw Error(result.error || '本机切割服务无法完成请求');
    return result;
  }
  const storage = {
    getItem() { return JSON.stringify({...settingsFor(s.data), outputDirectory:''}); },
    setItem(_, saved) {
      const value = JSON.parse(saved);
      if (JSON.stringify(s.data.cutWorkbench) !== JSON.stringify(value)) {
        s.data.cutWorkbench = value;
        changed();
      }
    }
  };
  const host = {
    chooseVideoFile:() => request('pick-files',{}),
    chooseVideoOutputDirectory:() => request('pick-output',{})
  };
  const runtime = createAppVideoSplitRuntime({
    reactive:Vue.reactive, globals:{window:{localStorage:storage,desktopPetHost:host}},
    message:{error:s.api.notify,warning:s.api.notify,success:s.api.notify},
    api:{post:(path,body) => request('workbench-' + path.split('/').pop(), body)}
  });
  const app = Vue.createApp({
    setup() {
      const st = runtime.splitStudio;
      Vue.watch(() => [st.minimumSeconds,st.prefix,st.startEpisode,st.naturalCut,st.naturalWindowSeconds,
        ...st.rules.map(r => [r.startEpisode,r.endEpisode,r.duration,r.unit])],
        runtime.saveSplitSettings, {deep:true,flush:'post'});
      return {view:'split', ...runtime};
    },
    render
  });
  app.use(ElementPlus);
  for(const [name, icon] of Object.entries(ElementPlusIconsVue)) app.component(name, icon);
  app.mount(mount);
  let disposed = false;
  function dispose() {
    if(disposed) return;
    disposed = true;
    app.unmount();
    shell?.classList.remove('is-split');
  }
  s.signal.addEventListener('abort', dispose, {once:true});
  legacy.onclick = () => {
    if(runtime.splitStudio.splitting) return s.api.notify('请等待本次切割完成。');
    dispose();
    openLegacy();
  };
  request('workbench-output').then(value => {
    if (!disposed && !runtime.splitStudio.outputDirectory) runtime.splitStudio.outputDirectory = value.path || '';
  }).catch(error => {if(!disposed) s.api.notify(error.message);});
}
