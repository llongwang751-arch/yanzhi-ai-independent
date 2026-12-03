(function OfficialAccountDesk(){
  'use strict';
  const categories={all:'全部',consume:'消费',refund:'退款',recharge:'充值',clear:'清零'};
  const presets={all:'全部日期',today:'今天',week:'近7天',month:'近30天'};
  function number(value){
    if(value==null||value==='')return null;
    const n=Number(String(value).replace(/,/g,'').replace('−','-'));
    return Number.isFinite(n)?n:null;
  }
  function display(n){return n==null?'—':n.toLocaleString('zh-CN',{maximumFractionDigits:2});}
  function category(row){
    const type=String(row.type||'');
    if(['消费','扣费','扣减','扣除','扣分','支出','consume'].includes(type))return 'consume';
    if(['退款','返还','退回','refund'].includes(type)||(['撤销','reversal'].includes(type)&&number(row.amount)>0))return 'refund';
    if(['充值','recharge'].includes(type))return 'recharge';
    if(['清零','clear'].includes(type))return 'clear';
    return 'other';
  }
  function day(d){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');}
  function rowDay(value){
    const m=String(value||'').match(/^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
    if(!m)return '';
    const date=new Date(+m[1],+m[2]-1,+m[3]);
    return date.getMonth()===+m[2]-1&&date.getDate()===+m[3]?day(date):'';
  }
  function presetRange(key){
    const days={today:1,week:7,month:30}[key];if(!days)return [];
    const end=new Date(),start=new Date(end);start.setDate(start.getDate()-days+1);
    return [day(start),day(end)];
  }

  function createLedger(host,api,official){
    const esc=v=>api.esc(String(v??'')),icon=name=>api.icon?.(name)||'';
    const dialog=document.createElement('dialog');
    dialog.className='account-ledger-drawer builtin-points-drawer';
    const id='points-label-'+crypto.randomUUID();
    dialog.setAttribute('aria-labelledby',id);
    dialog.innerHTML=`<header class="el-drawer__header"><div class="builtin-points-drawer-header"><div class="builtin-points-drawer-heading">
      <div class="builtin-points-drawer-heading-copy"><div class="eyebrow">Points Ledger</div><strong id="${id}">积分明细</strong><span>清楚知道每一笔积分的来源、用途与余额变化</span></div>
      <div class="builtin-points-drawer-account"><span class="builtin-points-account-chip">${icon('user')}当前账号</span><span class="builtin-points-updated" data-ledger-updated></span></div>
      </div></div><button type="button" class="el-drawer__close-btn" aria-label="关闭此对话框" data-ledger-act="close">×</button></header>
      <div class="el-drawer__body"><div class="builtin-points-drawer-body"><section class="builtin-points-summary" aria-label="积分概览">
      <div class="builtin-points-summary-balance"><span>当前余额</span><div><strong data-ledger-balance>—</strong><small data-ledger-unit hidden>积分</small></div></div>
      <div class="builtin-points-summary-stat"><span>筛选结果</span><b data-ledger-count>—</b></div><div class="builtin-points-summary-stat builtin-points-summary-range"><span>日期范围</span><b data-ledger-period>全部日期</b></div></section>
      <section class="builtin-points-toolbar" aria-label="积分明细筛选"><div class="builtin-points-filter-line"><span class="builtin-points-control-label">流水类型</span><div class="builtin-points-filters">${Object.entries(categories).map(([k,label])=>`<button type="button" class="builtin-points-filter" data-ledger-filter="${k}">${label}</button>`).join('')}</div></div>
      <div class="builtin-points-date-line"><span class="builtin-points-control-label">日期范围</span><div data-ledger-picker></div><button type="button" class="el-button el-button--small is-plain" data-ledger-act="refresh">${icon('refresh')}<span>刷新</span></button></div>
      <div class="builtin-points-date-presets" aria-label="快捷日期范围">${Object.entries(presets).map(([k,label])=>`<button type="button" data-ledger-preset="${k}">${label}</button>`).join('')}<span>按本地日期筛选，含结束当天</span></div></section>
      <div class="builtin-points-records" aria-live="polite"><div data-ledger-body></div></div>
      <footer class="builtin-points-footer"><span><b data-ledger-footer></b><small data-ledger-hint></small></span><div><button type="button" class="el-button el-button--small" data-ledger-act="more" hidden>加载更多</button><button type="button" class="el-button el-button--small is-plain" data-ledger-act="official">打开官方明细</button></div></footer>
      </div></div>`;
    host.append(dialog);
    const q=s=>dialog.querySelector(s);
    const pageSize=10;
    let snapshot={},filter='all',range=[],limit=pageSize,loading=false,failure='',picker=null,model=null,observer=null;
    function rowHtml(row){
      const n=number(row.amount),bal=number(row.balanceAfter),key=category(row),type=row.type||'积分变动';
      const title=row.description||row.title||({'consume':'积分消费','refund':'积分退回','recharge':'积分充值','clear':'积分清零'}[key]||'积分变动');
      const sign=n>0?'is-positive':n<0?'is-negative':'',change=n==null?'—':(n>0?'+':'')+display(n);
      const details=[['发生时间',row.date],['流水类型',type],['积分变化',change],['变动后余额',bal==null?'':display(bal)],['流水编号',row.id],['任务编号',row.taskId]].filter(([,v])=>v!=null&&v!=='');
      return `<details class="builtin-points-entry"><summary class="builtin-points-row" aria-label="${esc(title)}，展开流水详情"><div class="builtin-points-row-leading"><span class="builtin-points-row-mark ${sign}" aria-hidden="true">${n>0?'+':n<0?'−':'·'}</span><div class="builtin-points-row-main"><div class="builtin-points-row-title"><strong>${esc(title)}</strong><span class="builtin-points-type is-${key==='refund'?'reversal':key}">${esc(type)}</span></div><div class="builtin-points-row-meta"><span>${icon('calendar')}${esc(row.date||'时间未知')}</span></div></div></div><div class="builtin-points-amount ${sign}"><strong>${esc(change)}</strong><small>余额 ${display(bal)}</small></div></summary><dl class="builtin-points-entry-detail">${details.map(([key,val])=>`<div><dt>${key}</dt><dd>${esc(val)}</dd></div>`).join('')}</dl></details>`;
    }
    function paint(){
      if(!dialog.open)return;
      const key=snapshot.ledgerState||'closed';
      const rows=Array.isArray(snapshot.transactions)?snapshot.transactions:[];
      const synced=['ready','empty'].includes(key)||rows.length>0;
      const matched=rows.filter(r=>{
        if(filter!=='all'&&category(r)!==filter)return false;
        if(!range.length)return true;
        const date=rowDay(r.date);return !!date&&date>=range[0]&&date<=range[1];
      });
      const bal=snapshot.state==='ready'?number(snapshot.balance):null;
      q('[data-ledger-balance]').textContent=display(bal);q('[data-ledger-unit]').hidden=bal==null;
      q('[data-ledger-count]').textContent=synced?matched.length.toLocaleString('zh-CN')+' 条':'—';
      const rangeText=range.length===2?range.join(' 至 '):'全部日期';
      q('[data-ledger-period]').textContent=rangeText;q('[data-ledger-period]').title=rangeText;
      const ts=snapshot.checkedAt&&new Date(snapshot.checkedAt);
      q('[data-ledger-updated]').textContent=ts&&Number.isFinite(ts.getTime())?'更新于 '+ts.toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false}):'';
      for(const btn of dialog.querySelectorAll('[data-ledger-filter],[data-ledger-preset]')){
        const selected=btn.dataset.ledgerFilter?btn.dataset.ledgerFilter===filter:presetRange(btn.dataset.ledgerPreset).join()===range.join();
        btn.classList.toggle('active',selected);btn.setAttribute('aria-pressed',String(selected));
      }
      const hasMore=limit<matched.length;const total=number(snapshot.ledgerCount);
      q('[data-ledger-act=more]').hidden=!hasMore;
      q('[data-ledger-footer]').textContent=synced?`已显示 ${Math.min(limit,matched.length)} / ${matched.length} 条`:'仅展示当前账号的积分流水';
      q('[data-ledger-hint]').textContent=synced&&total!=null&&total>rows.length?`本次读取 ${rows.length} 条，官方筛选共 ${display(total)} 条。后续页可在官方明细中查看。`:synced&&rows.length?'点击记录可展开详情':'';
      for(const k of ['refresh','official'])q('[data-ledger-act='+k+']').disabled=loading;
      const dest=q('[data-ledger-body]');dest.parentNode.setAttribute('aria-busy',String(loading));
      if(matched.length){
        dest.innerHTML=(failure?`<div class="builtin-points-error" role="alert">${esc(failure)}</div>`:'')+(loading?'<div class="builtin-points-list-loading">正在更新明细…</div>':'')+`<div class="builtin-points-list">${matched.slice(0,limit).map(rowHtml).join('')}</div>`;
      }else{
        let title='暂无积分流水',desc='所选类型与日期范围内没有记录';
        if(loading||key==='loading'){title='正在读取积分明细';desc='正在同步当前账号的流水记录';}
        else if(failure||key==='unavailable'){title='积分明细暂不可用';desc=failure||'可点击刷新，或在官方窗口查看。';}
        else if(!synced){
          title=key==='visible'?'官方明细已打开':'尚未读取积分明细';
          desc=key==='visible'?'当前可见区域没有可读取的流水。请在官方窗口翻页后刷新。':snapshot.authenticated===false?'请先在官方客户端登录并完成审核。':'打开官方明细以读取当前账号的可见流水。';
        }
        dest.innerHTML=`<div class="builtin-points-empty">${icon('ticket')}<strong>${title}</strong><span>${esc(desc)}</span>${synced&&(filter!=='all'||range.length)?'<button type="button" class="el-button el-button--small is-text" data-ledger-act="reset">清除筛选</button>':''}</div>`;
      }
    }
    function changed(next){
      range=Array.isArray(next)&&next.length===2&&next.every(Boolean)?next.map(String):[];
      limit=pageSize;if(model)model.value=range.length?[...range]:null;paint();
    }
    function startPicker(){
      const mount=q('[data-ledger-picker]');
      model=Vue.shallowRef(range.length?[...range]:null);
      const zh={name:'zh-cn',el:{datepicker:{now:'此刻',today:'今天',cancel:'取消',clear:'清空',confirm:'确定',selectDate:'选择日期',selectTime:'选择时间',startDate:'开始日期',endDate:'结束日期',prevYear:'上一年',nextYear:'下一年',prevMonth:'上个月',nextMonth:'下个月',year:'年',month1:'1 月',month2:'2 月',month3:'3 月',month4:'4 月',month5:'5 月',month6:'6 月',month7:'7 月',month8:'8 月',month9:'9 月',month10:'10 月',month11:'11 月',month12:'12 月',weeks:{sun:'日',mon:'一',tue:'二',wed:'三',thu:'四',fri:'五',sat:'六'}}}};
      const dp=()=>Vue.h(ElementPlus.ElDatePicker,{modelValue:model.value,'onUpdate:modelValue':changed,type:'daterange',valueFormat:'YYYY-MM-DD',rangeSeparator:'至',startPlaceholder:'开始日期',endPlaceholder:'结束日期',clearable:true,editable:false,teleported:false,'aria-label':'积分明细日期范围'});
      picker=Vue.createApp({render:()=>Vue.h(ElementPlus.ElConfigProvider,{locale:zh},{default:dp})});picker.use(ElementPlus);picker.mount(mount);
    }
    function clean(){observer?.disconnect();observer=null;picker?.unmount();picker=null;model=null;}
    dialog.addEventListener('close',clean);
    dialog.addEventListener('click',event=>{
      const n=event.target.closest('button');
      if(!n){if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}return;}
      if(n.dataset.ledgerFilter){filter=n.dataset.ledgerFilter;limit=pageSize;paint();}
      if(n.dataset.ledgerPreset)changed(presetRange(n.dataset.ledgerPreset));
      const act=n.dataset.ledgerAct;
      if(act==='close')dialog.close();
      if(act==='more'){limit+=pageSize;paint();}
      if(act==='reset'){filter='all';changed([]);}
      if(act==='official'||act==='refresh')official(act);
    });
    return {
      open(){if(dialog.open)return;clean();filter='all';range=[];limit=pageSize;dialog.showModal();startPicker();paint();
        observer=new MutationObserver(()=>{if(!host.isConnected)clean()});observer.observe(document.body,{childList:true,subtree:true});},
      update(data){snapshot=data||{};failure='';limit=pageSize;paint();},
      busy(value){loading=value;paint();},
      fail(message){failure=message;paint();},
      close(){if(dialog.open)dialog.close();clean();}
    };
  }
  function mount(host,api){
    if(!host)return;
    const esc=api.esc;
    const icon=name=>api.icon?api.icon(name):'';
    const button=(act,label,primary=false)=>`<button type="button" class="el-button el-button--small ${primary?'el-button--primary is-plain':''}" data-account="${act}"><span>${label}</span></button>`;
    host.innerHTML=`<section class="account-integration"><div class="settings-account-card"><div><strong>${icon('device-desktop')} 软件账号与激活</strong><p data-account-sign>正在查找原厂客户端…</p><details class="account-source"><summary>官方客户端连接</summary><form><label>原厂盐值AI.exe 的完整路径<input type="text" autocomplete="off" spellcheck="false" data-account-path placeholder="自动查找本机安装"></label><div class="actions"><button type="submit" class="el-button el-button--small">保存路径</button>${button('auto','恢复自动查找')}${button('verify','核对可见页面')}</div></form></details></div><div class="settings-account-actions">${button('account','打开官方账号',true)}</div></div>
      <div class="builtin-points-card"><div class="builtin-points-main"><div class="builtin-points-icon">${icon('database')}</div><div><div class="eyebrow">Built-in Credits</div><strong>内置模型积分</strong><span data-account-note></span></div></div>
      <div class="builtin-points-value" aria-live="polite"><b data-account-balance>—</b><small>积分</small><em data-account-date></em></div>
      <div class="builtin-points-actions">${button('ledger','查看明细')}${button('refresh','刷新余额')}</div></div>
      <p class="account-request" role="status" data-account-feedback></p></section>`;
    const find=sel=>host.querySelector(sel);
    const input=find('[data-account-path]'),form=find('.account-source form'),feedback=find('[data-account-feedback]');
    let active=true,busy=false,round=0,editing=false,snapshot={};
    const drawer=createLedger(host,api,act=>run(act==='official'?'ledger':'syncLedger'));
    const buttons=()=>host.querySelectorAll('.account-integration button[data-account],.account-source button[type=submit]');
    function sync(data){
      if(!host.isConnected||!active)return;
      const ready=data.state==='ready'&&data.balance!=null&&Number.isFinite(Number(data.balance));
      const signed=data.authenticated===true?'原厂客户端已登录':data.authenticated===false?'等待原厂登录或审核':data.state==='unverified'?'可连接原厂客户端':data.state==='closed'?'原厂客户端未启动':'原厂账号';
      find('[data-account-sign]').textContent=signed+' · 登录与授权由原厂客户端处理';
      find('[data-account-note]').textContent=data.message||'';
      find('[data-account-balance]').textContent=ready?Number(data.balance).toLocaleString('zh-CN',{maximumFractionDigits:2}):'—';
      find('.builtin-points-value').classList.toggle('is-unavailable',!ready);
      const checked=data.checkedAt?'核对于 '+new Date(data.checkedAt).toLocaleTimeString('zh-CN',{hour12:false}):'';
      find('[data-account-date]').textContent=data.updatedLabel||checked;
      find('[data-account-date]').title=checked;
      if(!editing){input.value=data.configured?data.clientPath:'';if(!data.configured&&data.clientPath)input.placeholder=data.clientPath}
      snapshot=data;drawer.update(data);
    }
    async function run(act,body){
      if(busy||!active)return;
      busy=true;const epoch=++round;
      buttons().forEach(b=>b.disabled=true);drawer.busy(true);
      feedback.textContent=act==='initial'?'':act==='account'||act==='ledger'?'正在定位原厂窗口…':'正在核对官方客户端…';
      try{
        const path=act==='initial'?'/api/account':'/api/account/'+(act==='account'||act==='ledger'?'open':act==='syncLedger'?'sync-ledger':act);
        const opts=act==='initial'?{}:api.json(act==='config'?'PUT':'POST',body||((act==='account'||act==='ledger')?{section:act}:{}));
        let data=await(await api.req(path,opts)).json();
        if(act==='initial'&&data.state==='unverified'&&host.isConnected)data=await(await api.req('/api/account/verify',api.json('POST',{}))).json();
        if(epoch!==round||!active)return;
        if(act==='config')editing=false;
        sync(data);feedback.textContent='';
      }catch(err){
        if(active){find('[data-account-balance]').textContent='—';find('[data-account-note]').textContent='余额暂时无法获取。';find('[data-account-date]').textContent='';feedback.textContent=err.message||'官方客户端暂时无法连接。';drawer.fail(feedback.textContent)}
      }finally{
        busy=false;if(active){buttons().forEach(b=>b.disabled=false);drawer.busy(false);}
      }
    }
    input.oninput=()=>{editing=true};
    form.onsubmit=ev=>{ev.preventDefault();run('config',{clientPath:input.value.trim()})};
    host.onclick=event=>{
      const act=event.target.closest('button[data-account]')?.dataset.account;
      if(!act)return;
      if(act==='ledger'){
        drawer.open();
        if(snapshot.ledgerState==='closed'&&snapshot.state!=='login'&&snapshot.state!=='not_installed'&&snapshot.state!=='unsupported')run('syncLedger');
        return;
      }
      if(act==='auto'){editing=false;run('config',{clientPath:''})}
      else run(act);
    };
    run('initial');
    return ()=>{active=false;round++;host.onclick=null;drawer.close()};
  }
  window.AccountDesk={mount};
})();
