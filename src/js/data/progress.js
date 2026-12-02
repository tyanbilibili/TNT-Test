/* data/progress.js
   进度数据：周目标、成就、结局、状态、暴击、难度
   —— v1.6.1 架构重构从单文件拆出，逻辑与 v1.6.0 一致
*/
import { state } from '../core/store.js';
import { buffMult } from '../core/util.js';
import { executeDay, rollStatus } from '../game/play.js';
import { diffSummary } from '../game/settle.js';
import { checkAchievements, isDefaultDiff } from '../persist/save.js';
import { startGame } from '../ui/home.js';

export const ACCIDENTS = [
  {text:'舞台事故！扭伤脚踝，损失不小', effects:{stamina:-25, mood:-15, skill:0, fame:-2, fans:-2000}, moneyLoss:8000},
  {text:'被拍到绯闻，公关危机爆发',     effects:{stamina:-10, mood:-20, skill:0, fame:-4, fans:-9000}, moneyLoss:10000},
  {text:'设备故障演出取消，赔偿违约金', effects:{stamina:-10, mood:-15, skill:0, fame:-1, fans:-1000}, moneyLoss:12000},
  {text:'连轴转导致生病，状态大跌',     effects:{stamina:-30, mood:-15, skill:0, fame:0,  fans:0},    moneyLoss:5000}
];

export const CRIT_TEXTS = [
  '舞台表现炸裂，全场沸腾！🔥','金句出圈，微博热搜登顶！📈',
  '被品牌方加钱续约，财源滚滚！💰','路透视频爆火，一夜圈粉无数！✨',
  '导师高度评价，实力获认可！🏆'
];

export const DAILY = [
  {text:'团综《我们的时代》爆火，全员粉丝大涨！', cls:'good', fans:60000, mood:5,  stamina:-3},
  {text:'品牌方追加代言费，公司收入增加！',       cls:'good', money:30000, mood:3},
  {text:'机场暖心互动被拍，路人缘飙升！',         cls:'good', fans:20000, mood:4},
  {text:'遭遇网络黑粉造谣，粉丝小幅流失。',       cls:'bad',  fans:-15000, mood:-6},
  {text:'公司突击体检，全员被要求减少通告。',     cls:'bad',  stamina:-10, mood:-4},
  {text:'深夜练习被粉丝偶遇，感动刷屏！',         cls:'good', fans:18000, mood:6, stamina:-5}
];


/* v1.2.0 周目标——每 7 天一个考核周期，达成有奖、未达成有压力，给"每天独立无记忆"的循环加上中期规划 */
export const WEEK_GOALS = [
  {id:'coins',  label:'冲刺营收',  desc:'本周净赚 30 万',       type:'coins',  target:300000, unit:'元'},
  {id:'fans',   label:'扩大声量',  desc:'本周涨粉 15 万',       type:'fans',   target:150000, unit:'粉'},
  {id:'skill',  label:'闭关苦练',  desc:'本周实力总和 +70',     type:'skill',  target:70,     unit:'点'},
  {id:'fame',   label:'借势上位',  desc:'本周名气总和 +30',     type:'fame',   target:30,     unit:'点'},
  {id:'shows',  label:'满档营业',  desc:'本周完成 30 场演出',   type:'shows',  target:30,     unit:'场'},
  {id:'rests',  label:'养精蓄锐',  desc:'本周休息 25 次',       type:'rests',  target:25,     unit:'次'}
];


/* v1.2.0 成就：条件和文案集中定义，checkAchievements 在结算/破产时统一判定 */
export const ACHIEVEMENTS = [
  {id:'first',    icon:'🎬', name:'初次掌舵',   desc:'完成第一个完整赛季',        test:(s)=>true},
  {id:'sRank',    icon:'👑', name:'传奇经纪人', desc:'拿到 S 级评分（≥90）',       test:(s)=>s.total>=90},
  {id:'noLoan',   icon:'🧾', name:'赤手空拳',   desc:'整局从未借款',              test:(s)=>s.track.loans===0},
  {id:'healthy',  icon:'🏥', name:'零伤病',     desc:'整局无人被送医',            test:(s)=>s.track.hospital===0},
  {id:'fullWeek', icon:'🎯', name:'目标全勤',   desc:'所有周目标全部达成',        test:(s)=>s.track.weeksTotal>0 && s.track.weeksWon===s.track.weeksTotal},
  {id:'album',    icon:'🎵', name:'发片成功',   desc:'发行一张专辑',              test:(s)=>s.track.albums>0},
  {id:'infraMax', icon:'🏗️', name:'百年基建',   desc:'任一设施升到满级',          test:(s)=>s.track.maxInfra>=5},
  {id:'teamFull', icon:'👥', name:'班底齐整',   desc:'雇佣全部三名职员',          test:(s)=>s.track.staff>=3},
  {id:'free85',   icon:'🎲', name:'随心所欲',   desc:'随心所欲模式拿到 85 分以上',test:(s)=>s.difficulty==='随心所欲' && s.total>=85}
];

/* v1.2.0 结局图鉴：五个段位各记一次解锁与最高分 */
export const ENDINGS = [
  {id:'S', icon:'👑', name:'S级 · 传奇经纪人', min:90},
  {id:'A', icon:'🌟', name:'A级 · 金牌经纪人', min:75},
  {id:'B', icon:'✅', name:'B级 · 合格经纪人', min:60},
  {id:'C', icon:'🐣', name:'C级 · 新晋经纪人', min:40},
  {id:'D', icon:'💥', name:'D级 · 失业经纪人', min:0}
];

export const endingOf = total => ENDINGS.find(e=>total>=e.min) || ENDINGS[ENDINGS.length-1];


/* ================= 状态 ================= */
/* v1.1.2：默认难度参数收敛为单一常量（原在 state 定义、diffSummary、isDefaultDiff 三处各写一份，改平衡必漏改） */
export const DEFAULT_DIFF = {stamMult:1.5, moodMult:1.5, incomeMult:0.8, slots:5, costGrow:0.1, weatherDays:5};

/* v1.0.8：一体两面的状态对（暴击触发）。1 次暴击最多触发 1 个状态：65% 概率触发（与 rollStatus 实现一致），触发后 50/50 正反；
   效果乘算并入 buffMult，可无限叠加（天气除外） */
export const STATUS_PAIRS = [
  { good:{name:'😴 深度睡眠', type:'rest',   value:1.1, days:2, label:'休息效果×1.1'},
    bad :{name:'😫 过度睡眠', type:'rest',   value:0.9, days:2, label:'休息效果×0.9'} },   // 休息暴击
  { good:{name:'💃 舞感迸发', type:'train',  value:1.1, days:2, label:'训练效果×1.1'},
    bad :{name:'🦵 肌肉酸痛', type:'train',  value:0.9, days:2, label:'训练效果×0.9'} },   // 舞蹈暴击
  { good:{name:'🌟 高光时刻', type:'income', value:1.1, days:2, label:'演出赚钱×1.1'},
    bad :{name:'🌪️ 用力过猛', type:'income', value:0.9, days:2, label:'演出赚钱×0.9'} },  // 演出大成功
  { good:{name:'🎫 巡演神迹', type:'fans',   value:1.1, days:2, label:'涨粉×1.1'},
    bad :{name:'🪫 巡演透支', type:'fans',   value:0.9, days:2, label:'涨粉×0.9'} }        // 巡演暴击
];

/* 暴击弹窗文案表（由 critKind 索引，executeDay 统一排队） */
export const CRIT_POPUPS = {
  rest:  ['😴 深度睡眠','体力恢复暴击 ×1.5！','good'],
  dance: ['💃 舞蹈顿悟','实力提升 ×1.5！','good'],
  show:  ['✨ 演出大成功','表现超常！收益与吸粉 ×1.7','good'],
  tour:  ['🎫 国际巡演暴击','收益与吸粉 ×1.5 大爆发！','good']
};


/* 难度区间与 v1.2.1 完全一致（困难 1.2~3 / 0.5~1 / 4~7；随心所欲 0.1~4 / 0.1~20 / 1~20） */
export const DIFF_RANGES = {
  '困难':     {stamMult:[1.2,3,0.1], moodMult:[1.2,3,0.1], incomeMult:[0.5,1,0.05],  slots:[4,7,1],  costGrow:[0,2,0.05], weatherDays:[3,20,1]},
  '随心所欲': {stamMult:[0.1,4,0.1], moodMult:[0.1,4,0.1], incomeMult:[0.1,20,0.1], slots:[1,20,1], costGrow:[0,2,0.05], weatherDays:[3,20,1]}
};

export const DIFF_LABEL = {stamMult:'⚡ 体力消耗倍率', moodMult:'😊 心情消耗倍率', incomeMult:'💰 行动收益倍率',
                    slots:'🗓️ 每日档期次数', costGrow:'📈 成本随时间增加', weatherDays:'🌦️ 天气周期'};

export const DIFF_UNIT = {stamMult:'x', moodMult:'x', incomeMult:'x', slots:' 个', costGrow:'x', weatherDays:' 天'};


/* ===== 新手教程（v1.0.10：存档游戏次数为 0 时自动弹出，手把手教学） ===== */
export const TUT_STEPS = [
  { icon:'🎮', title:'欢迎来到时代少年团经纪人模拟器！', body:
    `你是 7 位少年的经纪人。每天把<b>档期</b>排满、让成员成长，<b>30 天</b>结束时按 实力/名气/状态/粉丝/财富 五项评分，<b>60 分及格</b>。<br>本教程会一步一步带你完成第一次运营，跟着做就行～`,
    targets:['#modeGrid'], shade:0.4 },
  { icon:'🚀', title:'第一步：选择模式', body:
    `在首页下方选难度（新手建议「标准模式」），然后点击<b>「标准模式」卡片</b>上的「开始运营 →」按钮，进入游戏界面。<br>（点一下卡片试试，会自动进入下一步）`,
    targets:['.mode-card.featured','#idolStrip'], shade:0.6, probe:'startGame' },
  { icon:'👥', title:'第二步：认识成员卡片', body:
    `进入游戏后，左栏是 <b>7 位成员的卡片</b>：体力、心情、实力、名气四条数值条，以及粉丝数与吸金加成。<br>体力或心情太低会影响发挥，记得安排<b>休息</b>恢复。`,
    targets:['#memberList'], shade:0.6, enter:'toGame' },
  { icon:'📋', title:'第三步：安排今日档期', body:
    `每天有 <b>7 个档位</b>（中间「今日档期」）。<br>① 在下方的<b>可选行动</b>里点一个行动（比如综艺录制）；<br>② 会弹出成员选择窗口；<br>③ 勾选成员 → 点「确认加入档期」。（点一个行动试试）`,
    targets:['#actGrid'], shade:0.6, probe:'openModal' },
  { icon:'✅', title:'第四步：在弹窗里选成员', body:
    `成员选择窗口已打开：<br>① <b>勾选</b>想参加的成员（团体行动可 1~3 人）；<br>② 底部会实时显示<b>费用</b>；<br>③ 点「确认加入档期」，档期就排进上方时间轴。`,
    targets:['#addOverlay .sheet'], shade:0.5, enter:'openModal', probe:'slotAdd' },
  { icon:'🔮', title:'第五步：排满档位看预估', body:
    `把当天所有档位<b>排满</b>后，右栏会出现「收益预估」，提前预览今天预计的资金与属性变化。<br>排满后顶栏「执行本日行程」按钮会<b>亮起</b>。`,
    targets:['#predict','#execLine'], shade:0.6, enter:'fillSlots', probe:'execDay' },
  { icon:'⚡', title:'第六步：执行本日行程', body:
    `点「▶ 执行本日行程」开始<b>结算这一天</b>：赚钱、涨粉、消耗体力心情，还可能触发<b>突发事件和天气</b>。<br>结算结果会一条条写进右栏「经纪人日志」。（如果弹出突发事件窗口，先点选项处理它）`,
    targets:['#execBtn','#log'], shade:0.6, enter:'execDay', probe:'dayDone' },
  { icon:'📈', title:'第七步：投资与商业（可选）', body:
    `顶栏的「💼 资产」里可以买卖股票、升级基建、宣发投放、雇佣团队，还有每周目标考核。<br>投资<b>不占档期</b>，随时可做；资金紧张时也能<b>贷款</b>（5 天内还清）。`,
    targets:['#btnAssets'], shade:0.6 },
  { icon:'🏁', title:'第八步：达成结局', body:
    `天数走完会自动结算评分（60 分及格），可一键「📸 保存我的战绩」截图。<br>任何时候想重开，点顶栏「🏠 回到主页」即可。<br>现在就去开始你的第一季吧！🎉`,
    targets:[], shade:0.35 }
];

