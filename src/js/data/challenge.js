/* data/challenge.js
   每日挑战 / 签到轨 / 分享码（v1.16.0）
   —— 纯数据 + 纯函数，不导入 game/ui
*/
import { COMMISSIONS, commissionOf } from './commissions.js';
import { textToSeed, seedToText } from '../core/util.js';

/* 自然日字符串 YYYY-MM-DD（本地） */
export function todayKey(d = new Date()){
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/* 日更种子：由日期字符串哈希，同一天全服同种子 */
export function dailySeed(dateKey = todayKey()){
  let h = 2166136261;
  const s = `TNT-DAILY-${dateKey}`;
  for(let i = 0; i < s.length; i++){
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0);
}

export function dailyChallengeOf(dateKey = todayKey()){
  const seed = dailySeed(dateKey);
  const code = `D${dateKey.replace(/-/g, '')}-${seedToText(seed).slice(0, 6).toUpperCase()}`;
  /* 轮换小难度修饰，让日更不完全同质 */
  const mode = ['标准', '困难', '标准', '随心所欲'][ (seed >>> 3) % 4 ];
  const days = [30, 30, 21, 30][ (seed >>> 5) % 4 ];
  return {
    date: dateKey,
    commission: COMMISSIONS[(seed >>> 11) % COMMISSIONS.length].id,
    seed,
    code,
    mode,
    days,
    title: `每日挑战 · ${dateKey.slice(5)}`,
    desc: `固定种子 ${seedToText(seed)} · ${mode} · ${days} 天。同日所有人同图同操作可复现。`,
  };
}

/* 分享码：seed + 天数 + 模式简写 */
export function encodeChallenge(seed, days = 30, mode = '标准', commission){
  const m = mode === '困难' ? 'H' : mode === '随心所欲' ? 'F' : 'S';
  if(commissionOf(commission)) return `TNT2-${m}${days}-${commission.toUpperCase()}-${seedToText(seed)}`;
  return `TNT1-${m}${days}-${seedToText(seed)}`;
}

export function decodeChallenge(code){
  if(!code || typeof code !== 'string') return null;
  const t = code.trim().toUpperCase();
  const current = /^TNT2-([SHF])(\d{1,2})-([A-Z]+)-([0-9A-Z]{1,7})$/.exec(t);
  const legacy = /^TNT1-([SHF])(\d{1,2})-([0-9A-Z]{1,7})$/.exec(t);
  if(!current && !legacy) return null;
  const [, difficulty, duration] = current || legacy;
  const commission = current?.[3].toLowerCase();
  if(current && !commissionOf(commission)) return null;
  const mode = difficulty === 'H' ? '困难' : difficulty === 'F' ? '随心所欲' : '标准';
  const days = Number(duration);
  const seedText = current ? current[4] : legacy[3];
  const seed = textToSeed(seedText);
  if(days < 7 || days > 90 || parseInt(seedText, 36) !== seed) return null;
  return { seed, days, mode, commission, code:t };
}

/* 签到轨：连续登录奖励（在每日 +10💎 之外的里程碑） */
export const STREAK_TRACK = [
  { day: 3,  gems: 15, icon:'🌿', name:'三日同行' },
  { day: 7,  gems: 40, icon:'🔥', name:'一周热练' },
  { day: 14, gems: 70, icon:'🌙', name:'双周守夜' },
  { day: 30, gems: 150,icon:'👑', name:'满月传奇' },
];

export function streakAfter(prevStreak, lastDate, today = todayKey()){
  if(!lastDate) return { streak: 1, claimed: [], leveled: false };
  if(lastDate === today) return { streak: prevStreak || 1, claimed: [], leveled: false, sameDay: true };
  /* 昨天登录则 +1，否则重置 */
  const d = new Date(today + 'T12:00:00');
  d.setDate(d.getDate() - 1);
  const y = todayKey(d);
  const streak = (lastDate === y) ? (prevStreak || 0) + 1 : 1;
  return { streak, claimed: [], leveled: true };
}

export function streakMilestonesReached(streak, already = []){
  return STREAK_TRACK.filter(t => streak >= t.day && already.indexOf(t.day) < 0);
}
