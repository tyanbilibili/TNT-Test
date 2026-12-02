/* data/battle.js
   对战数据：场地、对手、技能
   —— v1.6.1 架构重构从单文件拆出，逻辑与 v1.6.0 一致
*/
/* ══════════════════════════════════════════════════════════════════
   v1.5.0 周榜回合制对战
   —— 每周第 7 天结算周目标后触发，与其他偶像团体打榜 PK
   —— 规则：三局两胜；每回合各选 1 张手牌 + 掷 1 个骰子，点数之和高者赢
   —— 所有随机一律走 gameRng，保证种子挑战（同种子=同结果）不被破坏
   ══════════════════════════════════════════════════════════════════ */

/* ── 场地：与成员特性联动，让 8 种特性在对战里也有用武之地 ── */
export const BATTLE_VENUES = [
  { id:'festival', name:'音乐节',   emoji:'🎪', trait:'magnet',    note:'吸金磁场 +1' },
  { id:'stage',    name:'打歌舞台', emoji:'🎤', trait:'spotlight', note:'逢场作戏 +1' },
  { id:'award',    name:'颁奖礼',   emoji:'🏆', trait:'diligent',  note:'勤学苦练 +1' },
  { id:'variety',  name:'综艺棚',   emoji:'📺', trait:'eloquent',  note:'能言善辩 +1' },
  { id:'outdoor',  name:'户外公演', emoji:'🌃', trait:'ironbody',  note:'铁人体质 +1' },
];


/* ── 对手团体库：6 组正经虚构名 + 6 组谐音梗（不涉及真实人物行为/外貌）── */
export const BATTLE_TEAMS = [
  { name:'星辰计划', kind:'均衡型', emoji:'✨', color:'#7FB3FF', style:'balanced',
    desc:'稳定输出，几乎不失误' },
  { name:'逆光男团', kind:'强攻型', emoji:'🔥', color:'#FF8A5C', style:'rush',
    desc:'开局就压上最强手牌' },
  { name:'蓝图少年', kind:'均衡型', emoji:'🔷', color:'#5ECBE0', style:'balanced',
    desc:'节奏平稳，按部就班' },
  { name:'夜航星',   kind:'黑马型', emoji:'🌙', color:'#9B6BFF', style:'comeback',
    desc:'前两局示弱，决胜局爆发' },
  { name:'白昼乐队', kind:'稳健型', emoji:'☀️', color:'#FFD166', style:'steady',
    desc:'手牌不高，但从不乱出' },
  { name:'潮汐社',   kind:'强攻型', emoji:'🌊', color:'#4AE3D0', style:'rush',
    desc:'一波流，扛住就赢' },
  { name:'姬坤',     kind:'强攻型', emoji:'🐔', color:'#FF6B8A', style:'rush',
    desc:'攻击力极高，防守偏弱', gag:true },
  { name:'鹿含',     kind:'均衡型', emoji:'🦌', color:'#8FD9A8', style:'balanced',
    desc:'没有短板，也没有亮点', gag:true },
  { name:'王一波',   kind:'黑马型', emoji:'🌠', color:'#C89BFF', style:'comeback',
    desc:'越到后面越强', gag:true },
  { name:'肖站',     kind:'稳健型', emoji:'🧭', color:'#7FA8D9', style:'steady',
    desc:'极稳，几乎不出错', gag:true },
  { name:'张艺星',   kind:'强攻型', emoji:'⭐', color:'#FFB37A', style:'rush',
    desc:'爆发力强，前期凶猛', gag:true },
  { name:'蔡许坤',   kind:'特殊',   emoji:'🎵', color:'#A56BFF', style:'wild',
    desc:'唱跳 rap 样样来，随机性最大', gag:true },
];


/* ①-a 战斗技能：由成员特性派生 —— 让「点数相同」的手牌也有不同用途。
   这是解决「7 人战力挤在 5~6 点、选哪张都一样」的关键设计。 */
export const BATTLE_SKILLS = {
  ironbody:  { id:'guard',  name:'稳守', icon:'🛡️', desc:'本回合骰子至少为 3' },
  spotlight: { id:'burst',  name:'爆发', icon:'✨', desc:'本回合骰子翻倍（上限 6）' },
  magnet:    { id:'strike', name:'强攻', icon:'🧲', desc:'本回合手牌点数 +1' },
  favorite:  { id:'charm',  name:'人气', icon:'🫶', desc:'本回合对手手牌 -1' },
  steady:    { id:'rock',   name:'磐石', icon:'⛰️', desc:'本回合平局判我方胜' },
  comeback:  { id:'revive', name:'逆袭', icon:'🌪️', desc:'落后时手牌 +2' },
  eloquent:  { id:'gab',    name:'巧辩', icon:'💬', desc:'开局额外 +1 曝光度' },
  diligent:  { id:'focus',  name:'精进', icon:'📚', desc:'碾压阈值降为 2 点' },
};

