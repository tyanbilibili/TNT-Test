/* data/activities.js
   活动表：演出/训练/休息
   —— v1.6.1 架构重构从单文件拆出，逻辑与 v1.6.0 一致
*/
/* 活动差异化：演出类(1~3人，连排消耗递增) / 训练类(声乐1~7人·舞蹈1人，连排消耗恒1倍) / 休息类(独立板块) */
export const ACTIVITIES = [
  {id:'show', name:'综艺录制', emoji:'📺', cost:5000, type:'group', max:3, desc:'均衡发展',      effects:{stamina:-12, mood:-5,  skill:1, fame:7,  fans:2200}, money:6000},
  {id:'com',  name:'大型商演', emoji:'🎪', cost:7000, type:'group', max:3, desc:'赚钱主力·最耗体力',effects:{stamina:-28, mood:-8, skill:1, fame:5,  fans:1500}, money:10500},
  {id:'ad',   name:'广告拍摄', emoji:'📸', cost:6000, type:'group', max:3, desc:'省体力·赚小钱+名气',effects:{stamina:-10, mood:-3,  skill:1, fame:8,  fans:900}, money:8500},
  {id:'fan',  name:'粉丝见面会',emoji:'💖', cost:4500, type:'group', max:3, desc:'涨粉主力·倒贴钱',effects:{stamina:-15, mood:-2, skill:0, fame:4,  fans:5000}, money:3500},
  {id:'live', name:'团播互动', emoji:'📱', cost:1500, type:'group', max:3, desc:'低成本·涨粉性价比',effects:{stamina:-6,  mood:-2,  skill:0, fame:2,  fans:2600}, money:2000},
  {id:'tour', name:'国际巡演', emoji:'🎫', cost:12000,type:'group', max:3, desc:'高投入·收益随机',effects:{stamina:-30, mood:-12, skill:2, fame:9,  fans:3200}, money:12000, risky:true},
  {id:'vocal',name:'声乐训练', emoji:'🎵', cost:1000, type:'personal', max:7, desc:'提升唱功',effects:{stamina:-15, mood:-5, skill:6, fame:1,  fans:0}, money:0},
  {id:'dance',name:'舞蹈训练', emoji:'💃', cost:1000, type:'personal', max:1, desc:'提升舞技',effects:{stamina:-20, mood:-8, skill:15, fame:1, fans:0}, money:0},
  {id:'rest', name:'休息',    emoji:'😴', cost:0,    type:'rest', max:1, desc:'恢复体力与心情',effects:{stamina:30, mood:15, skill:0, fame:0,  fans:0}, money:0},
  {id:'mood', name:'调整心情', emoji:'💆', cost:0,    type:'rest', max:5, desc:'舒缓压力，恢复心情',effects:{stamina:10, mood:30, skill:0, fame:0,  fans:0}, money:0}
];

export const GRP = ACTIVITIES.filter(a=>a.type==='group');

export const TRAIN = ACTIVITIES.filter(a=>a.type==='personal');

export const REST = ACTIVITIES.filter(a=>a.type==='rest');

