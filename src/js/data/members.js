/* data/members.js
   成员定义与特性
   —— v1.6.1 架构重构从单文件拆出，逻辑与 v1.6.0 一致
*/
import { MEMBERS } from '../core/store.js';
import { assignTraits, resetMembers } from '../game/play.js';
import { startGame } from '../ui/home.js';

/* ================= 数据 ================= */
/* v1.1.2：静态定义与运行时状态分离——MEMBER_DEFS 只存不变的定义，MEMBERS 由它派生运行时状态，
   开局重置统一走 resetMembers()（原实现散落在 startGame 手工逐字段重置，新增字段极易漏改） */
export const MEMBER_DEFS = [
  {name:'马嘉祺', emoji:'🎤', color:'#C8553D', baseSkill:62, baseFame:32, baseFans:15000},
  {name:'丁程鑫', emoji:'🎧', color:'#2F8F8A', baseSkill:58, baseFame:30, baseFans:14000},
  {name:'宋亚轩', emoji:'🎹', color:'#C9A227', baseSkill:60, baseFame:28, baseFans:13000},
  {name:'刘耀文', emoji:'🔥', color:'#C46A3A', baseSkill:57, baseFame:27, baseFans:12500},
  {name:'张真源', emoji:'🎸', color:'#5A8F5E', baseSkill:59, baseFame:26, baseFans:12000},
  {name:'严浩翔', emoji:'🎵', color:'#7A6BB5', baseSkill:61, baseFame:28, baseFans:13000},
  {name:'贺峻霖', emoji:'🎭', color:'#4A7FA8', baseSkill:55, baseFame:25, baseFans:11500}
];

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

