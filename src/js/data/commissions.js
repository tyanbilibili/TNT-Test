export const COMMISSIONS = [
  { id:'tour', icon:'🎫', name:'巡演救火', days:7, coins:35000, reward:24000,
    objective:'截至第 7 天收工，在不同日期完成两站国际巡演。每站至少 2 人。' },
  { id:'series', icon:'📺', name:'团综首季', days:9, coins:80000, reward:28000,
    objective:'截至第 7 天收工，完成一次正片播出。七名成员都要参与正片，播出前要安排宣发。' },
  { id:'album', icon:'🎵', name:'专辑冲刺', days:10, coins:65000, reward:22000,
    objective:'截至第 7 天收工发行品质至少 55 的专辑，留出后续几天收取长尾收益。' },
];

/* 公司成长解锁的高级委托：沿用现有委托验收入口，不进入每日挑战基础池 */
export const ADVANCED_COMMISSIONS = [
  { id:'brand', icon:'💼', name:'品牌整合企划', days:12, coins:120000, reward:52000, unlock:'commission_advanced',
    objective:'第 7 天前完成专辑发行或团综正片播出，并让公司资金达到 12 万。' },
  { id:'festival', icon:'🎪', name:'国际音乐节压轴', days:14, coins:100000, reward:58000, unlock:'commission_advanced',
    objective:'第 7 天前完成两站国际巡演，并发行一张专辑。' },
  { id:'documentary', icon:'🎥', name:'成长纪录片', days:12, coins:90000, reward:46000, unlock:'commission_advanced',
    objective:'第 7 天前累积至少 2 次内容档期，且全团羁绊总值达到 100。' },
];

export const ALL_COMMISSIONS = [...COMMISSIONS, ...ADVANCED_COMMISSIONS];

export function commissionOf(id){
  return ALL_COMMISSIONS.find(c => c.id === id);
}

export function commissionAvailable(def, unlocks){
  if(!def) return false;
  if(def.id === 'brand' || def.id === 'festival' || def.id === 'documentary'){
    return (unlocks instanceof Set ? unlocks.has('commission_advanced') || unlocks.has('contract_brand') : !!unlocks && !!(unlocks.commission_advanced || unlocks.contract_brand));
  }
  return !def.unlock || (unlocks instanceof Set ? unlocks.has(def.unlock) : !!(unlocks && unlocks[def.unlock]));
}

export function availableCommissions(unlocks){
  return ALL_COMMISSIONS.filter(c => commissionAvailable(c, unlocks));
}
