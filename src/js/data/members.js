/* data/members.js
   成员定义与特性
   —— 纯数据定义，不导入 core/game/ui（严守单向依赖）
*/

/* ================= 数据 ================= */
/* v1.1.2：静态定义与运行时状态分离——MEMBER_DEFS 只存不变的定义，MEMBERS 由它派生运行时状态，
   开局重置统一走 resetMembers()（原实现散落在 startGame 手工逐字段重置，新增字段极易漏改） */
export const MEMBER_DEFS = [
  {name:'马嘉祺', emoji:'🎤', color:'#C8553D', baseSkill:62, baseFame:32, baseFans:15000,
   role:'全能队长 · 主唱', specialty:'vocal', specialtyLabel:'声乐叙事', favActs:['vocal','tour','drama'],
   quote:'把每一首歌唱进听众心里，舞台会替我们说话。'},
  {name:'丁程鑫', emoji:'🎧', color:'#2F8F8A', baseSkill:58, baseFame:30, baseFans:14000,
   role:'主舞核心 · 舞台表现', specialty:'dance', specialtyLabel:'编舞掌控', favActs:['dance','com','drama'],
   quote:'卡准每一个八拍，聚光灯亮起时绝不掉链子。'},
  {name:'宋亚轩', emoji:'🎹', color:'#C9A227', baseSkill:60, baseFame:28, baseFans:13000,
   role:'清亮主唱 · 综艺反差', specialty:'variety', specialtyLabel:'声线与综感', favActs:['vocal','show','variety'],
   quote:'开心唱歌，自在营业，冷场的时候交给我！'},
  {name:'刘耀文', emoji:'🔥', color:'#C46A3A', baseSkill:57, baseFame:27, baseFans:12500,
   role:'舞台风暴 · 唱跳压场', specialty:'stage', specialtyLabel:'硬照与炸场', favActs:['dance','ad','tour'],
   quote:'气场拉满，每一次登场都要比上一次更炸。'},
  {name:'张真源', emoji:'🎸', color:'#5A8F5E', baseSkill:59, baseFame:26, baseFans:12000,
   role:'稳健高音 · 暖心定海针', specialty:'vocal', specialtyLabel:'稳健现场', favActs:['vocal','fan','variety'],
   quote:'稳住心态，一步一个脚印也能走出高光。'},
  {name:'严浩翔', emoji:'🎵', color:'#7A6BB5', baseSkill:61, baseFame:28, baseFans:13000,
   role:'原创说唱 · 态度先锋', specialty:'creative', specialtyLabel:'原创企划', favActs:['ad','tour','liveseries'],
   quote:'把态度写进beat里，做不被定义的作品。'},
  {name:'贺峻霖', emoji:'🎭', color:'#4A7FA8', baseSkill:55, baseFame:25, baseFans:11500,
   role:'控场MC · 灵动社交', specialty:'mc', specialtyLabel:'控场互动', favActs:['show','live','fan'],
   quote:'接得住所有梗，也托得住全场的节奏。'}
];

/* 代表性双人搭档词条（羁绊升至拍档/王牌时在团综与周榜触发专属加成与花絮） */
export const DUO_PROFILES = {
  '0-1': { name:'祺鑫 · 双核领航', tag:'队长×主舞', bonusType:'stage', desc:'唱跳双核压阵，周榜同台额外稳住全场节奏' },
  '0-2': { name:'祺轩 · 声线共鸣', tag:'双主唱和声', bonusType:'vocal', desc:'高纯度和声层次，专辑与声乐企划表现突出' },
  '1-3': { name:'鑫文 · 燃炸前排', tag:'双舞担冲击', bonusType:'dance', desc:'编舞张力拉满，大型商演与打歌舞台爆发更强' },
  '2-3': { name:'轩文 · 少年反差', tag:'综艺人气王', bonusType:'variety', desc:'自然化学反应，团综试拍与粉丝互动吸粉更快' },
  '4-5': { name:'源翔 · 质感创作', tag:'Vocal×Rap', bonusType:'creative', desc:'旋律与节拍互补，巡演与作品长尾口碑更稳' },
  '5-6': { name:'翔霖 · 锋芒控场', tag:'态度×巧思', bonusType:'mc', desc:'采访与直播控场游刃有余，临场应变极佳' },
  '0-4': { name:'祺源 · 定海双声', tag:'稳健现场', bonusType:'vocal', desc:'高难度现场零失误率，大场面定心丸' },
  '1-6': { name:'鑫霖 · 节奏导演', tag:'台前幕后', bonusType:'variety', desc:'走位与串场无缝衔接，团综成片品质提升' },
};

export function duoProfileOf(a, b){
  const k = a < b ? `${a}-${b}` : `${b}-${a}`;
  return DUO_PROFILES[k] || null;
}

/* ===== v1.2.1 A 组：成员特性 =====
   特性只修正"收益类"计算（演出收入 / 涨粉 / 体力消耗 / 事故与暴击概率 / 训练成果 / 事件判定），
   不新增也不改动体力·心情·实力·名气四条数值条本身；玩家只能看到特性名称，具体效果保密。
   assignTraits() 每局随机分配 1~2 个（走 gameRng，种子挑战下可复现）。 */
export const TRAITS = [
  {id:'eloquent', name:'能言善辩', icon:'💬',
   desc:'随机事件的判定更容易出现好结果',
   eventLuck:0.16},
  {id:'ironbody', name:'铁人体质', icon:'🛡️',
   desc:'演出类档期的体力消耗降低 15%',
   drain:0.85},
  {id:'magnet',   name:'吸金磁场', icon:'🧲',
   desc:'演出收入提高 12%',
   income:1.12},
  {id:'favorite', name:'团宠担当', icon:'🫶',
   desc:'档期涨粉提高 15%',
   fans:1.15},
  {id:'steady',   name:'稳如泰山', icon:'⛰️',
   desc:'演出事故概率降低一半',
   accident:0.5},
  {id:'comeback', name:'逆风翻盘', icon:'🌪️',
   desc:'心情低迷时表现不打折',
   noMoodPenalty:true},
  {id:'spotlight',name:'逢场作戏', icon:'✨',
   desc:'演出大成功（暴击）概率翻倍',
   crit:2},
  {id:'diligent', name:'勤学苦练', icon:'📚',
   desc:'训练实力提升额外 +20%',
   train:1.2}
];

export const TRAIT_BY_ID = TRAITS.reduce((o,t)=>{ o[t.id]=t; return o; }, {});

export const traitHas = (m, id) => !!(m && m.traits && m.traits.indexOf(id) >= 0);

