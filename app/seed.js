(() => {
  const still = key => '/assets/' + key + '.jpg';
  const uid = () => crypto.randomUUID();
  function shot(title,description,dialogue,duration,key,angle,movement) {
    return {id:uid(),title,description,dialogue,duration,image:still(key),angle,movement};
  }
  function asset(type,name,description,key) {
    return {id:uid(),type,name,description,image:still(key)};
  }
  const lessons = [
    {key:'rain',title:'雨停之前',genre:'城市叙事',cover:'letter',hero:'rain',topic:'镜头的衔接',
     blurb:'雨后的街角，阿禾收到一封迟到的信。用三个镜头练习从远景切到特写。',
     summary:'投递员在雨停前找到一封迟到的信。', episode:'最后一封信',
     script:'傍晚，雨还在下。阿禾撑着红伞，走到街角的旧邮筒前。\n\n她伸手探进投信口，抽出一张边角发软的明信片。\n阿禾：原来你寄到了这里。\n\n次日清晨，海风吹动她的衣角。她翻到卡片背面，循着画里的海岸望去。\n阿禾：我到了。',
     shots:()=>[shot('街角的邮筒','远处的店灯映在积水上。阿禾在街角收住脚步。','',4,'rain','远景','固定'),shot('明信片','手从邮筒里抽出卡片，露出画上的海岸。','原来你寄到了这里。',4,'letter','特写','推进'),shot('画里的海','阿禾坐在崖边，把卡片举到海平线旁。','我到了。',4,'coast','全景','固定')],
     assets:()=>[asset('人物','阿禾','短发投递员，习惯在雨天穿一件黄色雨衣。','rain'),asset('场景','海边小镇','雨后的街角与一只旧邮筒。','rain'),asset('道具','明信片','正面印着海岸，背面写着地点。','letter')]},
    {key:'coast',title:'海岸来信',genre:'日常治愈',cover:'coast',hero:'coast',topic:'用留白表达情绪',
     blurb:'给海边的独白留一点时间，试试停顿如何改变一个场面的情绪。',
     summary:'在涨潮前，把一句话读给海听。',episode:'潮声',
     script:'女孩在海边坐下，摊开一张从老家寄来的明信片。\n\n她看着远处的帆影，隔了一会儿才开口。\n女孩：今天的海，跟你画的一样。',
     shots:()=>[shot('信的背面','一张带着海浪插画的明信片被拿起。','',3,'letter','特写','固定'),shot('午后的海风','女孩坐在崖边，让海风吹过纸面。','今天的海，跟你画的一样。',6,'coast','远景','固定')],
     assets:()=>[asset('场景','海岸','初夏正午的海崖，远处有一艘帆船。','coast')]},
    {key:'radio',title:'山顶的回声',genre:'科幻悬疑',cover:'radio',hero:'radio',topic:'画外音与悬念',
     blurb:'山顶的接收站传来一个微弱的信号。用同一张画面试演两种节奏。',
     summary:'守站人收到一段来自明天的广播。',episode:'夜间频率',
     script:'天色将暗，山顶接收站的红灯突然亮起。\n\n值班员屏住呼吸，耳机里传来一个熟悉的声音。\n无线电：如果你听见，请在明天八点回答。',
     shots:()=>[shot('接收站','暮色下，山顶接收站的天线对准天空。','',4,'radio','远景','固定'),shot('微弱信号','缓缓推向天线旁闪烁的红灯。','如果你听见，请在明天八点回答。',5,'radio','全景','推进')],
     assets:()=>[asset('场景','山顶接收站','藏在松林里的旧天文站。','radio')]},
  ];
  function makeProject(title,description='',ratio='16:9') {
    const now=new Date().toISOString();
    return {id:uid(),title,description,ratio,cover:'',status:'active',createdAt:now,updatedAt:now,assets:[],episodes:[{id:uid(),title:'第一集',script:'',shots:[]}]};
  }
  function sample(k) {
    const t=lessons.find(x=>x.key===k),p=makeProject(t.title,t.summary);
    const episode={id:uid(),title:t.episode,script:t.script,shots:t.shots()};
    if(k==='rain'){
      episode.audio='/assets/rain-voice.wav';
      episode.audioName='街角到海岸 · 示范对白与环境音';
    }
    return {...p,lesson:k,genre:t.genre,cover:still(t.cover),episodes:[episode],assets:t.assets()};
  }
  window.FilmSeed={lessons,sample,makeProject};
})();
