/* core/store.js
   可变状态容器与核心常量
   —— v1.6.1 架构重构

   原单文件里这些是顶层 let，任何函数都能直接赋值；
   ES Module 的 import 绑定是只读的，跨模块无法重新赋值，
   因此统一收进 mut 对象——读写都走 mut.xxx，语义与原 let 等价。
*/

import { MEMBER_DEFS } from '../data/members.js';
import { DEFAULT_DIFF } from '../data/progress.js';

export const mut = {
  modal:            {actId:null, picked:new Set()},
  currentEvent:     null,
  soloPick:         0,
  lastRadarRatios:  null,
  actTab:           'group',
  assetTab:         'invest',
  tlSteps:          [],
  tlCursor:         0,
  tlTimer:          null,
  execSpeed:        1,
  __execDone:       0,
  encycOpen:        new Set(),
  encycTab:         'events',
  tutStep:          0,
  tutActive:        false,
  tutPending:       false,
  zlPulling:        false,
  zlTimers:         [],
  gachaPool:        'zhulin',   // 当前打开的卡池 id（v1.6.2 四季并列）
  focusMember:      null,       // 左栏点击聚焦高亮的成员索引（null=不高亮）
  gameRng:          null,       // 由 main.js 引导（依赖 makeRng）
  saveData:         null,       // 由 main.js 引导（依赖 loadGame）
};

/* ══════════ 核心常量与全局对象（原为 const，内容可变） ══════════ */

/* v1.3.0：结算速度整体 ×4 —— 1×/2×/4× 现在的实际节奏等于 1.2.2 的 4×/8×/16× */
export const SPEED_FACTOR = 4;

export const SAVE_KEY = 'tst_save_v1';

export const SAVE_HISTORY_MAX = 10;

export const ALBUM_NEED = 8;
export const ALBUM_COST = 30000;
export const ALBUM_TAIL_DAYS = 10;

export const MEMBERS = MEMBER_DEFS.map(d=>({...d, stamina:100, mood:100, skill:d.baseSkill, fame:d.baseFame, fans:d.baseFans, hospital:false, moodHit:false}));

export const state = {
  day:1, totalDays:30, coins:80000, debt:0, loanDue:null, over:false, mode:'标准',
  player:50, noEvt:0, executing:false, eventOpen:false,
  solo:null, slotCount:7,
  slots:[], target:null, lastMember:0,
  holdings:{},          // 投资持仓 {assetId: 股数}
  difficulty:'标准',    // 标准 / 困难
  diff:{...DEFAULT_DIFF},  // 困难/随心所欲参数（v1.0.7-fix2：天气周期默认 5 天）
  buffs:[],             // 暂时性效果 {type,value,days,label}
  stockUp:0,            // 明天股市必涨（剩余天数）
  weather:null,         // 天气 {emoji,name,effects}
  weatherCountdown:0,   // 距下次换天气天数
  infra:{studio:0, dorm:0, record:0, venue:0},  // 基建等级（练习室/休息区/录音棚/场馆）
  week:null,            // v1.2.0 周目标 {idx, goalId, start:{coins,fans,skill,fame}, shows, rests, resolved}
  album:{progress:0, releasedDay:null, quality:0},  // v1.2.0 作品发行进度（训练累计 → 制作费发行 → 长尾收入）
  staff:{assistant:false, doctor:false, pr:false},  // v1.2.0 雇佣团队
  seed:0,               // v1.2.0 本局随机种子（同种子 + 同操作 = 同结果）
  track:{loans:0, hospital:0, weeksWon:0, weeksTotal:0, albums:0, maxInfra:0, battleWins:0, battleLosses:0},   // v1.2.0 成就判定用的本局轨迹
  /* v1.16.0 决策日志：结算复盘用（只追加，不参与玩法数值） */
  journal:[],
  /* v1.16.0 本局羁绊：pairKey 'i-j' → 熟练度 0..100（同档共演累积） */
  bonds:{},
  /* v1.16.0 每日挑战：若本局由挑战码开局则记录 */
  production:{active:null, lastWeek:-1, releases:[]},
  commission:null,
  fixedStart:false,
  pureRanked:false,     // 纯净排位开关：冻结局外数值优势与传承包，确保对局计入段位
  challenge:null,       // {code, date, seed}
  rankCode:null,        // 单机排位用分享码（每日挑战优先使用 challenge.code）
  /* v1.16.0 生涯续档：跨赛季传承开关由开局选项写入 */
  careerCarry:null,     // {coins, fans, infra, staff, albums} | null
  prevSlots:null,       // 昨日排班快照（供一键套用昨日排班）
  priceHistory:{},      // 各投资标的近 10 日价格序列（迷你趋势折线用）
  rivals:{},            // 本局已交手男团宿敌记忆 { [teamName]: { met, lastWon, margin } }
};

