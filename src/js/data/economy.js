/* data/economy.js
   经济数据：投资、天气、基建、宣发、专辑、员工
   —— 纯数据定义，不导入 core/game/ui
*/

/* 投资市场：4 支股票，价格 ×10，波动加大
   v1.2.0 再平衡：safe 日收益 1%→0.4%（30 天复利 +34.8%→+12.7%，不再是零风险最优解）；
   交易费 fee 买卖双向收取；影视股新增事件舆情联动（见 eventMarketImpact） */
export const INVEST_ASSETS = [
  {id:'safe',  name:'稳健基金', emoji:'🏦', initPrice:1000, vol:0.05, fee:0.004, desc:'低波动 · 保值'},
  {id:'gold',  name:'黄金',     emoji:'🥇', initPrice:8000, vol:0.08, fee:0.006, desc:'中波动 · 避险'},
  {id:'movie', name:'影视娱乐股',emoji:'🎬', initPrice:5000, vol:0.14, fee:0.008, desc:'随团体热度与舆情波动'},
  {id:'tech',  name:'科技股',   emoji:'🚀', initPrice:3000, vol:0.20, fee:0.010, desc:'高波动 · 刺激'}
];

export const investFeeOf = a => (a && a.fee) || 0;   // v1.2.0：单项交易费率（买卖双向）

/* v1.2.0 雇佣团队——基建之外的第二条投资曲线，把"钱"换成操作性优势 */
export const STAFF = [
  {id:'assistant', name:'专职助理', emoji:'🧑‍💼', cost:120000, desc:'每日档期 +1（仅团体模式）'},
  {id:'doctor',    name:'随队队医', emoji:'🩺', cost:25000, desc:'住院治疗费 5000→1500，出院即恢复 25 体力'},
  {id:'pr',        name:'公关顾问', emoji:'🎩', cost:50000, desc:'负面事件各项损失减半'}
];


/* ===== 天气系统（v1.0.5-fix1） =====
   开局随机一个天气持续影响全局；effects 的 type 兼容 buffMult（income/fans/cost/train/rest），tick 为每日固定增减 */
export const WEATHERS = [
  {emoji:'☀️', name:'晴天', effects:[{type:'mood', tick:2}]},
  {emoji:'🌧️', name:'雨天', effects:[{type:'mood', tick:-2},{type:'rest', value:0.9}]},
  {emoji:'🌫️', name:'大雾', effects:[{type:'income', value:0.95},{type:'fans', value:1.1}]},
  {emoji:'🌪️', name:'台风天', effects:[{type:'income', value:1.1},{type:'stamina', tick:-3}]},
  {emoji:'❄️', name:'寒潮', effects:[{type:'rest', value:1.15},{type:'train', value:1.1}]},
  {emoji:'🍂', name:'深秋', effects:[{type:'fans', value:0.9},{type:'train', value:1.1}]},
  {emoji:'🌤️', name:'多云', effects:[{type:'rest', value:1.1}]},
  {emoji:'🌈', name:'彩虹', effects:[{type:'fans', value:1.15},{type:'mood', tick:1}]},
  {emoji:'🌙', name:'月夜', effects:[{type:'train', value:1.2},{type:'income', value:0.95}]},
  {emoji:'🔥', name:'高温', effects:[{type:'rest', value:0.9},{type:'mood', tick:-1}]},
  {emoji:'🍀', name:'小幸运', effects:[{type:'income', value:1.08}]},
  {emoji:'💨', name:'大风', effects:[{type:'income', value:0.95},{type:'fans', value:1.05}]}
];

/* ===== 基建系统（v1.0.6 · 后期花钱玩法） =====
   4 类设施各 5 级，永久加成并入 buffMult；造价 5万→250万 逐级暴涨 */
export const INFRA = [
  {id:'studio', name:'练习室', emoji:'🎚️', desc:'提升训练效果', base:0.03},
  {id:'dorm',   name:'休息区', emoji:'🛏️', desc:'提升休息效果', base:0.03},
  {id:'record', name:'录音棚', emoji:'🎙️', desc:'提升演出赚钱', base:0.04},
  {id:'venue',  name:'场馆合作', emoji:'🏟️', desc:'提升涨粉', base:0.05}
];

export const INFRA_COST = [5000, 50000, 200000, 600000, 1500000];

/* ===== v1.2.0 宣发投放 & 作品发行：把"钱"变成主动决策 ===== */
export const PROMO_TIERS = [
  {id:'s', name:'小投', emoji:'📣', cost:15000, mult:1.4, days:3},
  {id:'m', name:'中投', emoji:'📢', cost:40000, mult:1.9, days:3},
  {id:'l', name:'大投', emoji:'🔥', cost:80000, mult:2.6, days:3}
];

/* 专辑概念企划方向：让发片从纯点按钮升级为结合当周局势的主动企划 */
export const ALBUM_CONCEPTS = [
  {
    id:'guofeng', name:'国风叙事企划', emoji:'🏮',
    titles:['《少年游·新卷》','《山海有回音》','《竹影听风录》','《长安少年行》'],
    tailCoinsMult:1.18, tailFansMult:1.05, fameBonus:2,
    desc:'重口碑沉淀：发行即全员名气 +2，长尾营收 +18%',
  },
  {
    id:'youth', name:'青春合唱企划', emoji:'🌅',
    titles:['《十八岁的夏夜》','《我们在发光》','《追风练习曲》','《楼顶的晚风》'],
    tailCoinsMult:1.0, tailFansMult:1.25, moodBonus:6,
    desc:'重粉丝共鸣：发行即全员心情 +6，长尾涨粉 +25%',
  },
  {
    id:'stage', name:'唱跳燃曲企划', emoji:'⚡',
    titles:['《破界宣言》','《全开麦时刻》','《聚光灯风暴》','《零秒引爆》'],
    tailCoinsMult:1.10, tailFansMult:1.10, stageBoost:1,
    desc:'重打歌舞台：长尾营收与涨粉 +10%，本周周榜全员手牌 +1',
  },
];
