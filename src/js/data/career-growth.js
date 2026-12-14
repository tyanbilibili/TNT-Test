/* 经纪人公司成长（排位之外的长期经营线）
   —— 纯配置与纯计算，不导入 game/ui
   —— 排位负责竞技进度，公司成长负责玩法解锁与下一季优势 */
export const CAREER_TREES = [
  {
    id:'operations', name:'运营树', icon:'💼',
    nodes:[
      {id:'cashflow', name:'现金流', max:3, costs:[1,1,2], desc:'每级下一季开局资金 +5%'},
      {id:'contracts', name:'品牌合同', max:1, costs:[2], desc:'解锁品牌整合、音乐节压轴等高级委托'},
      {id:'production', name:'制作统筹', max:2, costs:[1,2], desc:'每级团综、专辑和委托奖金 +4%'},
    ],
  },
  {
    id:'artist', name:'艺人发展树', icon:'🎤',
    nodes:[
      {id:'training', name:'系统训练', max:3, costs:[1,1,2], desc:'每级训练实力成长 +3%'},
      {id:'bonds', name:'羁绊企划', max:2, costs:[1,2], desc:'每级同档羁绊积累 +5%'},
      {id:'memberEvents', name:'成员心声', max:1, costs:[2], desc:'解锁成员个人目标事件链'},
    ],
  },
  {
    id:'risk', name:'品牌风险树', icon:'🛡️',
    nodes:[
      {id:'pr', name:'公关预案', max:3, costs:[1,1,2], desc:'每级负面事件损失 -7%'},
      {id:'market', name:'投资风控', max:2, costs:[1,2], desc:'每级投资交易费 -5%'},
      {id:'intel', name:'舆情情报', max:1, costs:[2], desc:'解锁下一局可选挑战变异「焦点复盘」'},
    ],
  },
];

export const CAREER_LEVELS = [
  {level:1, need:0,  name:'初创工作室', unlocks:[]},
  {level:2, need:4,  name:'规范经纪', unlocks:['staff_assistant']},
  {level:3, need:10, name:'内容厂牌', unlocks:['event_member_voice']},
  {level:4, need:18, name:'专业经纪', unlocks:['staff_doctor']},
  {level:5, need:28, name:'成熟厂牌', unlocks:['commission_advanced']},
  {level:6, need:40, name:'行业头部', unlocks:['season_boost']},
  {level:7, need:55, name:'时代厂牌', unlocks:['staff_legal']},
];

export const CAREER_STAFF = [
  {id:'assistant', name:'专职助理', emoji:'🧑‍💼', unlock:'staff_assistant', desc:'行动成本 -5%'},
  {id:'doctor', name:'随队队医', emoji:'🩺', unlock:'staff_doctor', desc:'沿用住院折扣与出院恢复'},
  {id:'pr', name:'公关顾问', emoji:'🎩', unlock:'staff_legal', desc:'负面事件损失额外 -10%'},
  {id:'dataAnalyst', name:'数据分析师', emoji:'📊', unlock:'commission_advanced', desc:'高级委托奖金 +5%'},
  {id:'stylist', name:'造型统筹', emoji:'✨', unlock:'event_member_voice', desc:'心情恢复与训练状态更稳定'},
];

export const CAREER_MUTATIONS = [
  {id:'focus', name:'焦点复盘', icon:'🔍', desc:'训练收益 ×1.1，演出收入与涨粉 ×1.1'},
];

export function careerLevelInfo(totalEarned = 0){
  const points = Math.max(0, Number(totalEarned) || 0);
  let current = CAREER_LEVELS[0];
  let next = null;
  for(const level of CAREER_LEVELS){
    if(points >= level.need) current = level;
    else { next = level; break; }
  }
  return {
    level:current.level,
    name:current.name,
    points,
    next,
    progress:next ? Math.max(0, Math.min(100, (points - current.need) / Math.max(1, next.need - current.need) * 100)) : 100,
  };
}

export function nodeLevel(growth, treeId, nodeId){
  return Math.max(0, Math.floor(Number(growth?.levels?.[treeId]?.[nodeId]) || 0));
}

export function availableUnlocks(growth){
  const total = Number(growth?.pointsEarned) || 0;
  const info = careerLevelInfo(total);
  const unlocks = new Set();
  CAREER_LEVELS.forEach(level => {
    if(level.need <= total) level.unlocks.forEach(id => unlocks.add(id));
  });
  CAREER_TREES.forEach(tree => tree.nodes.forEach(node => {
    const lv = nodeLevel(growth, tree.id, node.id);
    if(lv > 0){
      if(node.id === 'contracts') unlocks.add('contract_brand');
      if(node.id === 'memberEvents') unlocks.add('event_member_voice');
      if(node.id === 'intel') unlocks.add('mutation_focus');
    }
  }));
  return unlocks;
}

export function calculateCareerEffects(growth){
  const unlocks = availableUnlocks(growth);
  const cashflow = nodeLevel(growth, 'operations', 'cashflow');
  const production = nodeLevel(growth, 'operations', 'production');
  const training = nodeLevel(growth, 'artist', 'training');
  const bonds = nodeLevel(growth, 'artist', 'bonds');
  const pr = nodeLevel(growth, 'risk', 'pr');
  const market = nodeLevel(growth, 'risk', 'market');
  const info = careerLevelInfo(Number(growth?.pointsEarned) || 0);
  return {
    unlocks:[...unlocks],
    companyLevel:info.level,
    companyName:info.name,
    startCoinsMult:1 + cashflow * 0.05 + (unlocks.has('season_boost') ? 0.10 : 0),
    incomeMult:1 + production * 0.04,
    trainingMult:1 + training * 0.03,
    bondGainMult:1 + bonds * 0.05,
    eventLossMult:Math.max(0.60, 1 - pr * 0.07 - (unlocks.has('staff_legal') ? 0.10 : 0)),
    investmentFeeMult:Math.max(0.75, 1 - market * 0.05),
    costMult:unlocks.has('staff_assistant') ? 0.95 : 1,
    staff:{
      assistant:unlocks.has('staff_assistant'),
      doctor:unlocks.has('staff_doctor'),
      pr:unlocks.has('staff_legal'),
      dataAnalyst:unlocks.has('commission_advanced'),
      stylist:unlocks.has('event_member_voice'),
    },
  };
}

export function availableCommissions(unlocks){
  const set = unlocks instanceof Set ? unlocks : new Set(unlocks || []);
  return (set.has('commission_advanced') || set.has('contract_brand')) ? ['tour','series','album','brand','festival','documentary'] : ['tour','series','album'];
}

export function availableMutations(unlocks){
  const set = unlocks instanceof Set ? unlocks : new Set(unlocks || []);
  return set.has('mutation_focus') ? ['lean','storm','training','restless','focus'] : ['lean','storm','training','restless'];
}

export function availableEventChains(unlocks){
  const set = unlocks instanceof Set ? unlocks : new Set(unlocks || []);
  const out = ['rumor','injury','sponsor'];
  if(set.has('event_member_voice')) out.push('memberVoice');
  if(set.has('contract_brand')) out.push('brandExpansion');
  return out;
}
