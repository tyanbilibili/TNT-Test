export const COMMISSIONS = [
  { id:'tour', icon:'🎫', name:'巡演救火', days:7, coins:35000, reward:24000,
    objective:'截至第 7 天收工，在不同日期完成两站国际巡演。每站至少 2 人。' },
  { id:'series', icon:'📺', name:'团综首季', days:9, coins:80000, reward:28000,
    objective:'截至第 7 天收工，完成一次正片播出。七名成员都要参与正片，播出前要安排宣发。' },
  { id:'album', icon:'🎵', name:'专辑冲刺', days:10, coins:65000, reward:22000,
    objective:'截至第 7 天收工发行品质至少 55 的专辑，留出后续几天收取长尾收益。' },
];

export function commissionOf(id){
  return COMMISSIONS.find(c => c.id === id);
}
