import { MEMBERS, state } from '../core/store.js';
import { fmtM, fmtN } from '../core/util.js';
import { commissionOf } from '../data/commissions.js';
import { duoProfileOf } from '../data/members.js';
import { recordDiscographyWork } from '../persist/save.js';
import { bondOf } from './bonds.js';
import { journalPush } from './journal.js';

export function resetOperations(commissionId){
  state.production = { active:null, lastWeek:-1, releases:[] };
  const def = commissionOf(commissionId);
  state.commission = def ? { id:def.id, deadline:7, result:'pending', tourDays:[] } : null;
}

export function canStartSeries(){
  const p = state.production;
  return state.solo == null && !p.active && p.lastWeek !== state.week.idx &&
    state.day + 2 <= Math.min(state.totalDays, (state.week.idx + 1) * 7);
}

export function startSeries(){
  if(!canStartSeries()) return;
  state.production.lastWeek = state.week.idx;
  state.production.active = {
    plan:'fixed', deadline:Math.min(state.totalDays, (state.week.idx + 1) * 7),
    pilot:null, shoots:[], promoted:false, delayed:false
  };
  journalPush({ kind:'production', icon:'📋', text:'接下团综制作项目', ok:true });
}

export function canScheduleProduction(act){
  if(!act.production) return true;
  const p = state.production.active;
  if(!p || state.day > p.deadline || state.slots.some(s => s?.actId === act.id)) return false;
  if(act.production === 'pilot') return !p.pilot;
  if(act.production === 'shoot') return !!p.pilot;
  return p.shoots.length > 0 && !p.promoted;
}

function castCondition(cast){
  const members = cast.map(i => MEMBERS[i]);
  return members.reduce((sum, m) => sum + m.skill * 0.55 + m.stamina * 0.3 + m.mood * 0.15, 0) / cast.length;
}

function strongestPair(cast){
  let pair = [], bond = -1;
  for(const [pos, a] of cast.entries()){
    for(const b of cast.slice(pos + 1)){
      const score = bondOf(a, b);
      if(score > bond){ bond = score; pair = [a, b]; }
    }
  }
  return { pair, bond };
}

export function recordProduction(stage, cast){
  const p = state.production.active;
  if(!p) return;
  if(stage === 'pilot') p.pilot = strongestPair(cast);
  if(stage === 'shoot'){
    const {pair} = p.pilot;
    const leadTogether = pair.every(i => cast.includes(i));
    const bond = bondOf(...pair);
    const duo = pair.length === 2 ? duoProfileOf(pair[0], pair[1]) : null;
    const duoBonus = (p.plan === 'fixed' && leadTogether && duo) ? 4 : 0;
    p.shoots.push({
      cast,
      day:state.day,
      duoName: duoBonus ? duo.name : '',
      quality:castCondition(cast) + (p.plan === 'fixed' && leadTogether ? 8 + Math.min(10, bond / 10) : 0) + duoBonus
    });
  }
  if(stage === 'promo') p.promoted = true;
}

function seriesCast(p){
  return [...new Set(p.shoots.flatMap(s => s.cast))];
}

function seriesReady(p){
  return p.promoted && new Set(p.shoots.map(s => s.day)).size >= 2;
}

function canDelay(p){
  return !p.delayed && p.deadline < state.totalDays;
}

function closeSeries(kind){
  const p = state.production.active;
  const cast = seriesCast(p);
  const mean = p.shoots.reduce((sum, s) => sum + s.quality, 0) / Math.max(1, p.shoots.length);
  const quality = kind === 'missed' ? 0 : Math.min(100, Math.round(mean * (kind === 'special' ? 0.7 : 1)));
  const rotation = kind === 'full' && p.plan === 'rotate' ? Math.max(0, cast.length - 3) * 2200 : 0;
  const growthMult = state.careerEffects?.incomeMult || 1;
  const payout = Math.round((kind === 'full' ? 14000 + quality * 520 : kind === 'special' ? 8000 + quality * 200 : 0) * growthMult);
  const fans = Math.round((kind === 'full' ? quality * 125 + rotation : kind === 'special' ? quality * 60 : 0) * growthMult);
  state.coins += payout;
  cast.forEach(i => { MEMBERS[i].fans = Math.min(9999999, MEMBERS[i].fans + Math.floor(fans / cast.length)); });
  const label = { full:'正片播出', special:'特辑播出', missed:'错过播出' }[kind];
  const duoHit = p.shoots.find(s => s.duoName)?.duoName || '';
  const summary = kind === 'missed' ? label : `${label} · 品质 ${quality} · ${cast.length} 人出镜 · +${fmtM(payout)}${rotation ? ` · 轮换额外涨粉 ${fmtN(rotation)}` : ''}${duoHit ? ` · ${duoHit}` : ''}`;
  state.production.releases.push({ day:state.day, kind, cast, quality, promoted:p.promoted, summary });
  if(kind !== 'missed'){
    try{
      recordDiscographyWork({
        kind:'series',
        title:`《少年团综·第 ${state.production.releases.length} 季》`,
        concept: p.plan === 'fixed' ? (duoHit || '固定搭档') : '轮换小队',
        quality,
        day: state.day,
      });
    }catch(e){}
  }
  state.production.active = null;
  journalPush({ kind:'production', icon:'📺', text:`团综${summary}`, ok:kind !== 'missed' });
  return `团综${summary}`;
}

export function makeSeriesDecision(decision){
  const p = state.production.active;
  if(!p) return;
  if((decision === 'fixed' || decision === 'rotate') && !p.pilot){
    p.plan = decision;
  } else if(decision === 'delay' && canDelay(p)){
    p.delayed = true;
    p.deadline = Math.min(state.totalDays, p.deadline + 2);
    journalPush({ kind:'production', icon:'📅', text:`团综改期至第 ${p.deadline} 天` });
    return `团综改期至第 ${p.deadline} 天`;
  } else if(decision === 'special' && p.shoots.length && !state.slots.some(s => s?.actId.startsWith('series-'))){
    return closeSeries('special');
  }
}

export function recordTourStop(cast){
  if(cast.length < 2) return;
  const c = state.commission;
  if(c?.id === 'tour' && c.result === 'pending' && state.day <= c.deadline && !c.tourDays.includes(state.day)){
    c.tourDays.push(state.day);
  }
  const w = state.week;
  if(!w.tour) w.tour = { day:state.day, cast, rotated:false };
  if(w.tour.rotated || state.day === w.tour.day) return;
  const newcomers = cast.filter(i => !w.tour.cast.includes(i));
  if(newcomers.length < 2) return;
  w.tour.rotated = true;
  newcomers.forEach(i => { MEMBERS[i].fans = Math.min(9999999, MEMBERS[i].fans + 2500); });
  journalPush({ kind:'tour', icon:'🎫', text:`巡演轮换：${newcomers.length} 名新成员各涨粉 2,500`, ok:true });
  return `巡演轮换：${newcomers.length} 名新成员各涨粉 2,500`;
}

export function commissionProgress(){
  const c = state.commission;
  if(!c) return null;
  if(c.id === 'tour') return { done:c.tourDays.length >= 2, text:`已完成 ${c.tourDays.length}/2 站` };
  if(c.id === 'series'){
    const best = Math.max(0, ...state.production.releases
      .filter(r => r.kind === 'full' && r.promoted && r.day <= c.deadline).map(r => r.cast.length));
    return { done:best === MEMBERS.length, text:`完整播出的单季正片最多覆盖 ${best}/${MEMBERS.length} 人` };
  }
  const {releasedDay, quality} = state.album;
  if(c.id === 'brand'){
    const released = releasedDay != null || state.production.releases.some(r => r.kind === 'full' || r.kind === 'special');
    return { done:released && state.coins >= 120000, text:`${released ? '已完成作品' : '尚未完成作品'} · 资金 ${Math.round(state.coins / 1000)}k/120k` };
  }
  if(c.id === 'festival'){
    const toured = c.tourDays.length >= 2;
    const released = releasedDay != null;
    return { done:toured && released, text:`巡演 ${c.tourDays.length}/2 站 · 专辑 ${released ? '已发行' : '未发行'}` };
  }
  if(c.id === 'documentary'){
    const bondTotal = Object.values(state.bonds || {}).reduce((sum, value) => sum + Number(value || 0), 0);
    const content = state.track?.content || 0;
    return { done:content >= 2 && bondTotal >= 100, text:`内容 ${content}/2 · 羁绊总值 ${Math.round(bondTotal)}/100` };
  }
  return {
    done:releasedDay != null && releasedDay <= c.deadline && quality >= 55,
    text:releasedDay == null ? '尚未发行 · 目标品质 55' : `第 ${releasedDay} 天已发行 · 品质 ${quality}/55`
  };
}

export function settleOperations(add){
  /* 舆情风暴：在既有 60% 事件概率上，逢单日补足一次保底，
     长期平均触发率约 80%，且仍走原有事件选择流程。 */
  if(state.mutation && state.mutation.id === 'storm' && state.day % 2 === 1){
    state.noEvt = 2;
  }
  const p = state.production.active;
  if(p && state.day >= p.deadline) add(closeSeries(seriesReady(p) ? 'full' : 'missed'));
  const c = state.commission;
  if(!c || c.result !== 'pending') return;
  const {done} = commissionProgress();
  if(!done && state.day < c.deadline) return;
  const def = commissionOf(c.id);
  c.result = done ? 'success' : 'failed';
  if(done){
    const rewardMult = (state.careerEffects?.incomeMult || 1) * (state.careerEffects?.staff?.dataAnalyst ? 1.05 : 1);
    state.coins += Math.round(def.reward * rewardMult);
  }
  const text = `委托「${def.name}」${done ? `已交付 · +${fmtM(def.reward)}` : '到期未达成'}`;
  journalPush({ kind:'commission', icon:def.icon, text, ok:done });
  add(text);
}

export function operationsSummary(){
  const rows = state.production.releases.map(r => `第 ${r.day} 天 · ${r.summary}`);
  const c = state.commission;
  if(c) rows.unshift(`「${commissionOf(c.id).name}」${c.result === 'success' ? '已交付' : '未达成'} · ${commissionProgress().text}`);
  return rows;
}
