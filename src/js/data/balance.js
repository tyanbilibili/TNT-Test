/* data/balance.js
   平衡参数单一来源（v1.16.0）
   —— 改平衡只动这里；玩法模块 import 使用
   —— 注意：既有代码里仍可能有内联魔数，迁移是渐进的——
      新改动一律读本表；旧路径保持行为不变（见各引用处注释）
*/
export const BALANCE = {
  /* 评分标准（与 settle.computeScore 对齐） */
  score: {
    fameStd: 1.05,
    fanStd: 1.20,
    wealthStd: 1.20,
    playerBaseline: 60,
    playerDiv: 5,
  },
  /* 连排消耗：每场 +25%，封顶 2.5（与 util.drainMultOf 一致） */
  drain: { perExtra: 0.25, cap: 2.5 },
  /* 专注加成 */
  focus: { bonus: 1.12 },
  /* 暴击 */
  crit: { rest: 0.15, dance: 0.25, restMult: 1.5, danceMult: 1.5 },
  /* 事故 / 状态 */
  accident: { baseChance: 0.08 },
  status: { triggerChance: 0.65, goodChance: 0.5 },
  /* 周目标 */
  week: { goalCount: 6 },
  /* 对战成长（与 battleOppCards 对齐） */
  battle: {
    basePower: 6.2,
    perWeek: 0.25,
    rewardBase: 15000,
    rewardPerWeek: 0.15,
    lossCap: 8000,
  },
  /* 钻石产出（与 save.calcGems 对齐） */
  gems: {
    base: 10,
    scorePerPoint: 0.6,
    scoreFrom: 40,
    lengthCap: 1.5,
    hardMul: 1.15,
    freeMul: 0.9,
    daily: 10,
  },
  /* 卡池 */
  gacha: { cost: 12, rate: 0.04, pity: 80 },
  /* 羁绊加成上限（与 game/bonds 对齐） */
  bonds: { max: 100, tiers: [10, 25, 50, 80], mults: [1.0, 1.02, 1.05, 1.08] },
  /* 每日挑战 */
  challenge: { streakBonusGems: true },
};

export default BALANCE;
