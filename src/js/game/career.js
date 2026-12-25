/* game/career.js
   多赛季生涯（v1.16.0）
   —— 局外成长：赛季结束后可选择把「资金基建 / 粉丝基数 / 作品数」带入下一季
   —— 存 saveData.career；皮肤/钻石体系不动
   —— ⚠️ 不静态 import save.js（save → settle → career 会成环），改为惰性写档
*/
import { mut, state, MEMBERS } from '../core/store.js';
import { addLog } from '../ui/fx.js';
import { careerGrowthSummaryHtml, recordCareerSeason } from '../persist/careerGrowth.js';

function persist(){
  try{
    /* 动态 import 打破与 persist/save 的静态环 */
    import('../persist/save.js').then(m => m.saveGame()).catch(()=>{});
  }catch(e){}
}

export function defaultCareer(){
  return {
    season: 0,
    bestScore: 0,
    totalCoinsEarned: 0,
    albums: 0,
    weeksWon: 0,
    carry: null,
    unlocked: true,
    history: [],
  };
}

export function ensureCareer(){
  if(!mut.saveData) return defaultCareer();
  if(!mut.saveData.career) mut.saveData.career = defaultCareer();
  const c = mut.saveData.career;
  if(typeof c.season !== 'number') c.season = 0;
  if(!Array.isArray(c.history)) c.history = [];
  if(c.carry === undefined) c.carry = null;
  return c;
}

export function closeSeason(score, opts = {}){
  const c = ensureCareer();
  c.season += 1;
  c.bestScore = Math.max(c.bestScore || 0, score);
  c.weeksWon += state.track?.weeksWon || 0;
  c.albums += state.track?.albums || 0;
  const net = state.coins - state.debt;
  c.totalCoinsEarned += Math.max(0, net);
  try{ recordCareerSeason(score, {days:state.totalDays, mode:state.mode, difficulty:state.difficulty}); }catch(e){}
  c.history.unshift({
    season: c.season,
    score,
    days: state.totalDays,
    mode: state.mode,
    difficulty: state.difficulty,
    date: new Date().toLocaleDateString('zh-CN'),
  });
  c.history = c.history.slice(0, 20);

  const totalFans = MEMBERS.reduce((s, m) => s + m.fans, 0);
  c.carry = {
    coins: Math.max(0, Math.round(net * 0.35)),
    fanBase: Math.round(totalFans * 0.15),
    infra: Object.assign({}, state.infra),
    staff: Object.assign({}, state.staff),
    albumCarry: state.album?.releasedDay ? 1 : 0,
    fromSeason: c.season,
    score,
  };
  persist();
  return c.carry;
}

export function peekCarry(){
  const c = ensureCareer();
  return c.carry || null;
}

export function takeCarry(){
  const c = ensureCareer();
  if(!c.carry) return null;
  const pack = c.carry;
  c.carry = null;
  persist();
  return pack;
}

export function applyCarryToState(pack){
  if(!pack) return;
  state.careerCarry = pack;
  state.coins = (state.coins || 0) + (pack.coins || 0);
  if(pack.infra) state.infra = Object.assign({}, pack.infra);
  if(pack.staff) state.staff = Object.assign({}, pack.staff);
  state._carryFanBase = pack.fanBase || 0;
}

export function applyCarryFans(){
  const base = state._carryFanBase || 0;
  if(base <= 0) return;
  const per = Math.round(base / MEMBERS.length);
  MEMBERS.forEach(m => { m.fans = Math.max(1000, m.fans + per); });
  state._carryFanBase = 0;
}

export function careerSummaryHtml(){
  const c = ensureCareer();
  const hist = c.history.slice(0, 8).map(h =>
    `<div class="car-row"><span>S${h.season}</span><b>${h.score}</b><small>${h.mode} · ${h.days}天 · ${h.date}</small></div>`
  ).join('') || `<div class="car-empty">完成一局后开启生涯档案。</div>`;
  const carry = c.carry
    ? `<div class="car-carry">下一季传承：💰 ${c.carry.coins} · 粉丝基数 +${c.carry.fanBase} · 基建/班底已保留</div>`
    : `<div class="car-carry dim">暂无待带入的传承包（结算时自动生成）</div>`;
  return `
    ${careerGrowthSummaryHtml()}
    <div class="car-head">
      <div>🎖️ 生涯第 <b>${c.season}</b> 季 · 最高 <b>${c.bestScore}</b></div>
      <div class="car-sub">累计发片 ${c.albums} · 周目标全胜 ${c.weeksWon}</div>
    </div>
    ${carry}
    <div class="car-hist">${hist}</div>`;
}

export function logSeasonClose(score){
  addLog(`🧬 生涯第 ${ensureCareer().season} 季收官（${score} 分）——传承包已写入存档`, 'good');
}