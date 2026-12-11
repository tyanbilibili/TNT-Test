/* data/activities.js
   活动表：演出/训练/休息 + v1.16.0 内容矩阵（剧集/团综/直播季）
   —— v1.6.1 架构重构从单文件拆出；v1.16.0 只追加新行，不改既有行语义
*/
/* 活动差异化：演出类(1~3人，连排消耗递增) / 训练类(声乐1~7人·舞蹈1人，连排消耗恒1倍) / 休息类(独立板块)
   v1.16.0 内容矩阵：show=综艺/商演等「曝光型」；content=可沉淀作品的「内容型」（剧集/团综/直播季） */
export const ACTIVITIES = [
  {id:'show', name:'综艺录制', emoji:'📺', cost:5000, type:'group', max:3, desc:'均衡发展',      effects:{stamina:-12, mood:-5,  skill:1, fame:7,  fans:2200}, money:6000},
  {id:'com',  name:'大型商演', emoji:'🎪', cost:7000, type:'group', max:3, desc:'赚钱主力·最耗体力',effects:{stamina:-28, mood:-8, skill:1, fame:5,  fans:1500}, money:10500},
  {id:'ad',   name:'广告拍摄', emoji:'📸', cost:6000, type:'group', max:3, desc:'省体力·赚小钱+名气',effects:{stamina:-10, mood:-3,  skill:1, fame:8,  fans:900}, money:8500},
  {id:'fan',  name:'粉丝见面会',emoji:'💖', cost:4500, type:'group', max:3, desc:'涨粉主力·倒贴钱',effects:{stamina:-15, mood:-2, skill:0, fame:4,  fans:5000}, money:3500},
  {id:'live', name:'团播互动', emoji:'📱', cost:1500, type:'group', max:3, desc:'低成本·涨粉性价比',effects:{stamina:-6,  mood:-2,  skill:0, fame:2,  fans:2600}, money:2000},
  {id:'tour', name:'国际巡演', emoji:'🎫', cost:12000,type:'group', max:3, desc:'高投入·收益随机',effects:{stamina:-30, mood:-12, skill:2, fame:9,  fans:3200}, money:12000, risky:true},
  /* ── v1.16.0 内容矩阵：沉淀型档期（接了会记 track.content，结算复盘可见） ── */
  {id:'drama',  name:'剧集客串', emoji:'🎬', cost:9000, type:'group', max:2, desc:'长线曝光·耗时耗神', effects:{stamina:-22, mood:-6, skill:2, fame:10, fans:2800}, money:9000, content:'drama'},
  {id:'variety',name:'团综单集录制', emoji:'🎙️', cost:8000, type:'group', max:3, desc:'人设沉淀·粉丝黏性', effects:{stamina:-18, mood:+2, skill:1, fame:8,  fans:4000}, money:7000, content:'variety'},
  {id:'liveseries', name:'直播季', emoji:'📡', cost:2000, type:'group', max:3, desc:'高频触达·口碑双刃', effects:{stamina:-10, mood:-4, skill:0, fame:4,  fans:3500}, money:4000, content:'live', risky:true},
  {id:'series-pilot', name:'团综试拍', emoji:'🎞️', cost:1500, type:'group', min:2, max:3, production:'pilot', desc:'试拍后找出最默契的搭档', effects:{stamina:-10, mood:-2, skill:0, fame:0, fans:0}, money:0},
  {id:'series-shoot', name:'团综正片', emoji:'🎬', cost:3000, type:'group', min:2, max:3, production:'shoot', desc:'成员实力、体力和心情决定成片品质', effects:{stamina:-18, mood:-4, skill:0, fame:0, fans:0}, money:0},
  {id:'series-promo', name:'团综宣发', emoji:'📣', cost:4000, type:'group', max:1, production:'promo', desc:'为正片播出安排宣发', effects:{stamina:-6, mood:-1, skill:0, fame:0, fans:0}, money:0},
  {id:'vocal',name:'声乐训练', emoji:'🎵', cost:1000, type:'personal', max:7, desc:'提升唱功',effects:{stamina:-15, mood:-5, skill:6, fame:1,  fans:0}, money:0},
  {id:'dance',name:'舞蹈训练', emoji:'💃', cost:1000, type:'personal', max:1, desc:'提升舞技',effects:{stamina:-20, mood:-8, skill:15, fame:1, fans:0}, money:0},
  {id:'rest', name:'休息',    emoji:'😴', cost:0,    type:'rest', max:1, desc:'恢复体力与心情',effects:{stamina:30, mood:15, skill:0, fame:0,  fans:0}, money:0},
  {id:'mood', name:'调整心情', emoji:'💆', cost:0,    type:'rest', max:5, desc:'舒缓压力，恢复心情',effects:{stamina:10, mood:30, skill:0, fame:0,  fans:0}, money:0}
];

export const GRP = ACTIVITIES.filter(a=>a.type==='group');

export const TRAIN = ACTIVITIES.filter(a=>a.type==='personal');

export const REST = ACTIVITIES.filter(a=>a.type==='rest');

/* v1.16.0：内容型活动（结算复盘 / 生涯图鉴用） */
export const CONTENT_ACTS = ACTIVITIES.filter(a=>a.content);

