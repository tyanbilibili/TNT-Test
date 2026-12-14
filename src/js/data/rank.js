/* 单机排位配置：难度只影响段位分，不改变本局数值 */
export const RANK_POINT_MAX = 1000;
export const RANK_POINT_START = 500;

export const RANK_TIERS = [
  { id:'trainee', name:'见习经纪', divisions:3, maxGain:180, maxLoss:120, icon:'🌱' },
  { id:'regular', name:'正式经纪', divisions:3, maxGain:170, maxLoss:115, icon:'📈' },
  { id:'senior', name:'资深经纪', divisions:4, maxGain:160, maxLoss:110, icon:'🎯' },
  { id:'leading', name:'头部经纪', divisions:4, maxGain:150, maxLoss:105, icon:'🌟' },
  { id:'gold', name:'金牌经纪', divisions:5, maxGain:140, maxLoss:100, icon:'🏅' },
  { id:'legend', name:'传奇经纪', divisions:5, maxGain:130, maxLoss:95, icon:'👑' },
  { id:'era', name:'时代掌舵人', divisions:6, maxGain:120, maxLoss:90, icon:'🚀' },
];

export const RANK_DEFAULT = {
  tierIndex:0,
  divisionIndex:0,
  points:RANK_POINT_START,
  games:0,
  wins:0,
  losses:0,
  bestTier:0,
  bestDivision:0,
  protectionGames:0,
  history:[],
};

const PARAM_RULES = {
  stamMult:  {default:1.5, direction:'up',   step:0.1,  per:5, cap:30},
  moodMult:  {default:1.5, direction:'up',   step:0.1,  per:5, cap:30},
  incomeMult:{default:0.8, direction:'down', step:0.05, per:5, cap:30},
  slots:     {default:5,   direction:'down', step:1,    per:5, cap:5},
  costGrow:  {default:0.1, direction:'up',   step:0.05, per:5, cap:40},
  weatherDays:{default:5,  direction:'down', step:1,    per:5, cap:10},
};

const EPSILON = 0.0001;

function numberValue(value, fallback){
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function clampScore(score){
  return Math.max(0, Math.min(100, Number(score) || 0));
}

export function rankParameterBonus(diff = {}){
  const details = [];
  const byKey = {};
  let total = 0;
  Object.entries(PARAM_RULES).forEach(([key, rule]) => {
    const value = numberValue(diff[key], rule.default);
    const rawSteps = rule.direction === 'up'
      ? (value - rule.default) / rule.step
      : (rule.default - value) / rule.step;
    const steps = Math.max(0, Math.floor(rawSteps + EPSILON));
    const bonus = Math.min(rule.cap, steps * rule.per);
    if(bonus > 0){
      const row = { key, value, steps, bonus };
      details.push(row);
      byKey[key] = row;
      total += bonus;
    }
  });
  return { total:Math.min(100, total), details, byKey };
}

export function rankEligibility({
  difficulty,
  totalDays,
  solo,
  diff,
  careerCarry,
  careerGrowthApplied,
} = {}){
  const reasons = [];
  if(difficulty !== '困难' && difficulty !== '随心所欲') reasons.push('仅困难或随心所欲模式计段位');
  if(Number(totalDays) !== 30) reasons.push('仅30天团体模式计段位');
  if(solo !== null && solo !== undefined) reasons.push('单人特训不计段位');
  if(careerCarry) reasons.push('使用生涯传承包，不计段位');
  if(careerGrowthApplied) reasons.push('公司成长局不计段位');
  const d = diff || {};
  const checks = [
    ['stamMult', numberValue(d.stamMult, 0) >= 1.5 - EPSILON],
    ['moodMult', numberValue(d.moodMult, 0) >= 1.5 - EPSILON],
    ['incomeMult', numberValue(d.incomeMult, Infinity) <= 0.8 + EPSILON],
    ['slots', numberValue(d.slots, Infinity) <= 5 + EPSILON],
    ['costGrow', numberValue(d.costGrow, 0) >= 0.1 - EPSILON],
    ['weatherDays', numberValue(d.weatherDays, Infinity) <= 5 + EPSILON],
  ];
  checks.forEach(([key, ok]) => {
    if(!ok) reasons.push(`${key} 比困难默认更容易`);
  });
  return { eligible:reasons.length === 0, reasons };
}

/* 分段压平曲线：40→-40、60→0、75→30、85→45、90→55、95→65、100→75 */
export function rankPerformance(score){
  const s = clampScore(score);
  if(s < 40) return -40 + (s - 40);
  if(s < 60) return -40 + (s - 40) * 2;
  if(s < 75) return (s - 60) * 2;
  if(s < 85) return 30 + (s - 75) * 1.5;
  if(s < 90) return 45 + (s - 85) * 2;
  if(s < 95) return 55 + (s - 90) * 2;
  return 65 + (s - 95) * 2;
}

function clamp(value, min, max){
  return Math.max(min, Math.min(max, value));
}

export function calculateRankDelta({
  score,
  difficulty,
  totalDays,
  solo,
  diff,
  careerCarry,
  careerGrowthApplied,
  commissionResult,
  weeksWon = 0,
  weeksTotal = 0,
  battleWins = 0,
  battleLosses = 0,
  bankrupt = false,
  tierIndex = 0,
  promotionGamesLeft = 0,
} = {}){
  const eligibility = rankEligibility({ difficulty, totalDays, solo, diff, careerCarry, careerGrowthApplied });
  if(!eligibility.eligible) return { delta:0, eligible:false, reasons:eligibility.reasons };

  const objective = commissionResult === 'success' ? 15 : commissionResult === 'failed' ? -15 : 0;
  const weekLosses = Math.max(0, (Number(weeksTotal) || 0) - (Number(weeksWon) || 0));
  const weekNet = clamp((Number(weeksWon) || 0) - weekLosses, -5, 5);
  const battleNet = clamp((Number(battleWins) || 0) - (Number(battleLosses) || 0), -5, 5);
  let performance = rankPerformance(score) + objective + weekNet * 3 + battleNet * 2;
  if(bankrupt) performance = Math.min(performance, -80);

  const bonus = rankParameterBonus(diff);
  const tier = RANK_TIERS[clamp(Math.floor(Number(tierIndex) || 0), 0, RANK_TIERS.length - 1)];
  const raw = performance >= 0
    ? performance * (1 + bonus.total / 100)
    : performance * (1 - Math.min(0.3, bonus.total / 100 * 0.3));

  let delta = raw >= 0
    ? Math.min(tier.maxGain, Math.round(raw))
    : Math.max(-tier.maxLoss, Math.round(raw));
  const protectedLoss = promotionGamesLeft > 0 && delta < 0;
  if(protectedLoss) delta = Math.max(-40, delta);

  return {
    delta,
    eligible:true,
    performance:Math.round(performance * 10) / 10,
    bonus,
    tierId:tier.id,
    score:Number(score),
    protectedLoss,
  };
}

export function nextRankLabel(tierIndex, divisionIndex){
  const tier = RANK_TIERS[clamp(Math.floor(Number(tierIndex) || 0), 0, RANK_TIERS.length - 1)];
  const division = clamp(Math.floor(Number(divisionIndex) || 0), 0, tier.divisions - 1);
  return `${tier.name} · 第 ${tier.divisions - division} 段`;
}

