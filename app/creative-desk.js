(function(){
  'use strict';
  let session=null;
  function close(){
    const old=session;session=null;
    if(!old)return;
    if(old.close)Promise.resolve(old.close()).catch(error=>old.a.notify(error.message));
    old.app?.unmount();
  }
  async function open(root,name,a){
    close();
    const active=session={a};
    const writer=name==='writing';
    try {
      const config=writer?null:await CanvasBridge.config(a);
      if(session!==active)return;
      const component={name:writer?'NovelDesk':'CanvasDesk',setup(){
        const view=writer?WriterBridge.setup(a):CanvasBridge.setup(a,config);
        active.close=view.__close;
        if(view.__start)Vue.onMounted(view.__start);
        return {...view,view:writer?'writer':'canvas'};
      },render:writer?CreativeRuntime.writerRender:CreativeRuntime.canvasRender};
      const app=Vue.createApp(component);
      for(const [id,icon] of Object.entries(ElementPlusIconsVue))app.component(id,icon);
      app.directive('canvas-prompt',CreativeRuntime.canvasPromptDirective);
      app.use(ElementPlus);
      app.config.errorHandler=error=>{console.error(error);a.notify('工作区操作失败：'+error.message)};
      active.app=app;app.mount(root);
    }catch(error){
      if(session!==active)return;
      a.notify('创作界面加载失败：'+error.message);
      console.error(error);
      window.StudioTools.open(root,name,a);
    }
  }
  window.CreativeDesk={open,close};
})();