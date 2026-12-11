/* data/battle.js
   对战数据：场地、对手、技能、舞台指令
   —— v1.15.0 舞台指令战（周榜对战重做）
*/
/* ══════════════════════════════════════════════════════════════════
   v1.15.0 舞台指令战
   —— 每周第 7 天结算周目标后触发，与其他偶像团体打榜 PK
   —— 规则：三局两胜；每回合选手牌 + 舞台指令，表现分高者赢
   —— 操作主轴：读风格 → 花曝光识破 → 指令反制 → 气势滚雪球
   —— 随机只做抖动（微随机 0~2 / 镜头骰 1~4），不决定胜负
   —— 所有随机一律走 gameRng，保证种子挑战（同种子=同结果）
   ══════════════════════════════════════════════════════════════════ */

/* ── 场地：与成员特性联动 ── */
export const BATTLE_VENUES = [
  { id:'festival', theme:'现场合唱', prep:'vocal', name:'音乐节',   emoji:'🎪', trait:'magnet',    note:'吸金磁场 +1' },
  { id:'stage', theme:'编舞舞台', prep:'dance',    name:'打歌舞台', emoji:'🎤', trait:'spotlight', note:'逢场作戏 +1' },
  { id:'award', theme:'颁奖礼献唱', prep:'vocal',    name:'颁奖礼',   emoji:'🏆', trait:'diligent',  note:'勤学苦练 +1' },
  { id:'variety', theme:'综艺开场舞', prep:'dance', name:'综艺棚',   emoji:'📺', trait:'eloquent',  note:'能言善辩 +1' },
  { id:'outdoor', theme:'露天合唱', prep:'vocal',  name:'户外公演', emoji:'🌃', trait:'ironbody',  note:'铁人体质 +1' },
];

/* ── 对手团体库：6 组正经虚构名 + 6 组谐音梗 ── */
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

/* ── 战斗技能：由成员特性派生（在指令结算内明确生效）── */
export const BATTLE_SKILLS = {
  ironbody:  { id:'guard',  name:'稳守', icon:'🛡️',
    desc:'「稳住」时微随机下限提高（仍可能 +1）' },
  spotlight: { id:'burst',  name:'爆发', icon:'✨',
    desc:'「镜头拉满」骰子上限 4→6' },
  magnet:    { id:'strike', name:'强攻', icon:'🧲',
    desc:'「全力」额外 +1（+2→+3）' },
  favorite:  { id:'charm',  name:'人气', icon:'🫶',
    desc:'揭晓时对手表现 −1' },
  steady:    { id:'rock',   name:'磐石', icon:'⛰️',
    desc:'平局直接判我方胜' },
  comeback:  { id:'revive', name:'逆袭', icon:'🌪️',
    desc:'落后时手牌 +1' },
  eloquent:  { id:'gab',    name:'巧辩', icon:'💬',
    desc:'开局额外 +1 曝光度' },
  diligent:  { id:'focus',  name:'精进', icon:'📚',
    desc:'碾压阈值降为 2 点即得气势' },
};

/* ── 舞台指令（每回合必选 1 条）──
   手牌管数值底盘，指令管这回合怎么打。 */
export const BATTLE_STANCES = {
  guard: {
    id:'guard', name:'稳住阵脚', icon:'🛡️',
    desc:'表现=手牌，微随机归 0；对手「全力」被完全接住',
    kind:'guard',
  },
  rush: {
    id:'rush', name:'全力打歌', icon:'⚔️',
    desc:'表现=手牌+2；若本回合落败，下回合手牌 −1',
    kind:'rush',
  },
  cam: {
    id:'cam', name:'镜头拉满', icon:'🎬',
    desc:'表现=手牌+骰子(1~4)；方差归你，不归命运',
    kind:'cam',
  },
  scout: {
    id:'scout', name:'读破站位', icon:'🔍',
    desc:'消耗 1 曝光：先亮对手出牌与指令，再自由换牌',
    kind:'intel',
    costsExposure:1,
  },
  swap: {
    id:'swap', name:'轮换奇袭', icon:'🎭',
    desc:'表现=手牌−1，改由未上场成员特技强效接管',
    kind:'swap',
  },
  comeback: {
    id:'comeback', name:'逆袭号角', icon:'🌪️',
    desc:'仅落后可用：表现=手牌+3，无视对手「稳住」减伤',
    kind:'comeback',
  },
};

export const STANCE_LIST = Object.values(BATTLE_STANCES);

/* ── 曝光度花法（每场重置，开局 2 / 巧辩 3）── */
export const BATTLE_EXPOSURE = {
  scout: {
    id:'scout', name:'识破', icon:'🔍', cost:1,
    desc:'揭开对手本回合手牌点数 + 指令（决策前）',
  },
  adjust: {
    id:'adjust', name:'改判', icon:'🎲', cost:1,
    desc:'本回合微随机固定为 2（临场改判，表现拉满）',
  },
  surge: {
    id:'surge', name:'催更', icon:'🔥', cost:1,
    desc:'本回合获胜时气势额外 +1',
  },
};

export const EXPOSURE_LIST = Object.values(BATTLE_EXPOSURE);

/* ── 风格 → 回合指令倾向（玩家可学习的破绽）── */
export const STYLE_STANCE_HINT = {
  rush:     '开局倾向「全力打歌」，被「稳住」完克',
  comeback: '前两局示弱，决胜局「逆袭号角」爆发',
  steady:    '一直偏稳，决胜局才掏「全力」',
  balanced: '按剩余牌从高到低，指令偏均衡',
  wild:     '指令难以捉摸，识破收益最高',
};
