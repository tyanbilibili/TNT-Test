/* 单机排位：本机持久化 + saveData/云存档双向同步，和本局五维评级、周榜积分相互独立 */
import { mut } from '../core/store.js';
import { restoreHomeDisplay } from '../core/util.js';
import {
  RANK_DEFAULT,
  RANK_POINT_MAX,
  RANK_POINT_START,
  RANK_TIERS,
  calculateRankDelta,
  nextRankLabel,
  rankEligibility,
  rankParameterBonus,
} from '../data/rank.js';
import { recordRankPromotion } from './careerGrowth.js';

export const RANK_KEY = 'tst_rank_v1';
let rowSeq = 0;

function storage(){
  try{ return globalThis.localStorage; }catch(e){ return null; }
}

function defaultRank(){
  return JSON.parse(JSON.stringify(RANK_DEFAULT));
}

function clamp(value, min, max){
  return Math.max(min, Math.min(max, value));
}

export function normalizeRank(data){
  const out = Object.assign(defaultRank(), data || {});
  out.tierIndex = clamp(Math.floor(Number(out.tierIndex) || 0), 0, RANK_TIERS.length - 1);
  const tier = RANK_TIERS[out.tierIndex];
  out.divisionIndex = clamp(Math.floor(Number(out.divisionIndex) || 0), 0, tier.divisions - 1);
  out.points = clamp(Number(out.points) || 0, 0, RANK_POINT_MAX);
  out.games = Math.max(0, Number(out.games) || 0);
  out.wins = Math.max(0, Number(out.wins) || 0);
  out.losses = Math.max(0, Number(out.losses) || 0);
  out.bestTier = Math.max(Number(out.bestTier) || 0, out.tierIndex);
  out.bestDivision = Math.max(Number(out.bestDivision) || 0, out.divisionIndex);
  out.protectionGames = clamp(Math.floor(Number(out.protectionGames) || 0), 0, 2);
  if(!Array.isArray(out.history)) out.history = [];
  out.history = out.history.filter(row => row && typeof row === 'object');
  return out;
}

export function loadRank(){
  const store = storage();
  try{
    const raw = store && store.getItem(RANK_KEY);
    if(raw) return normalizeRank(JSON.parse(raw));
    if(mut.saveData && mut.saveData.rank) return normalizeRank(mut.saveData.rank);
    return defaultRank();
  }catch(e){
    return defaultRank();
  }
}

function saveRank(data){
  const clean = normalizeRank(data);
  const store = storage();
  try{ if(store) store.setItem(RANK_KEY, JSON.stringify(clean)); }catch(e){}
  if(mut.saveData){
    mut.saveData.rank = clean;
    try{ if(typeof mut.onAuxSave === 'function') mut.onAuxSave(); }catch(e){}
  }
}

function advance(data){
  const tier = RANK_TIERS[data.tierIndex];
  if(data.divisionIndex + 1 < tier.divisions){
    data.divisionIndex++;
  }else if(data.tierIndex + 1 < RANK_TIERS.length){
    data.tierIndex++;
    data.divisionIndex = 0;
  }
  data.points = RANK_POINT_START;
  data.protectionGames = 2;
}

function retreat(data){
  if(data.divisionIndex > 0){
    data.divisionIndex--;
    data.points = RANK_POINT_START;
    return true;
  }
  if(data.tierIndex > 0){
    data.tierIndex--;
    data.divisionIndex = RANK_TIERS[data.tierIndex].divisions - 1;
    data.points = RANK_POINT_START;
    return true;
  }
  data.points = 0;
  return false;
}

function normalizeInput(input = {}){
  return {
    score:Number(input.score) || 0,
    difficulty:input.difficulty,
    totalDays:Number(input.totalDays) || input.totalDays,
    solo:input.solo ?? null,
    diff:input.diff || {},
    careerCarry:!!input.careerCarry,
    careerGrowthApplied:!!input.careerGrowthApplied,
    commissionResult:input.commissionResult || null,
    weeksWon:Number(input.weeksWon) || 0,
    weeksTotal:Number(input.weeksTotal) || 0,
    battleWins:Number(input.battleWins) || 0,
    battleLosses:Number(input.battleLosses) || 0,
    bankrupt:!!input.bankrupt,
  };
}

function rebuildRank(rows){
  const rank = defaultRank();
  rows.slice().sort((a, b) => (Number(a.seq) || 0) - (Number(b.seq) || 0)).forEach(row => {
    const result = calculateRankDelta({
      ...row.input,
      tierIndex:rank.tierIndex,
      promotionGamesLeft:rank.protectionGames,
    });
    if(!result.eligible) return;
    const before = { tierIndex:rank.tierIndex, divisionIndex:rank.divisionIndex, points:rank.points };
    rank.games++;
    if(result.delta >= 0) rank.wins++;
    else rank.losses++;
    rank.points = clamp(rank.points + result.delta, 0, RANK_POINT_MAX);
    let transition = 'hold';
    if(rank.points >= RANK_POINT_MAX){
      advance(rank);
      transition = 'promote';
    }else if(rank.points <= 0 && result.delta < 0){
      transition = retreat(rank) ? 'demote' : 'floor';
    }
    if(rank.protectionGames > 0 && transition !== 'promote') rank.protectionGames--;
    rank.bestTier = Math.max(rank.bestTier, rank.tierIndex);
    rank.bestDivision = Math.max(rank.bestDivision, rank.divisionIndex);
    row.delta = result.delta;
    row.bonus = result.bonus.total;
    row.before = before;
    row.after = { tierIndex:rank.tierIndex, divisionIndex:rank.divisionIndex, points:rank.points };
    row.transition = transition;
    row.protectedLoss = !!result.protectedLoss;
  });
  rank.history = rows.slice().sort((a, b) => (Number(b.seq) || 0) - (Number(a.seq) || 0));
  return rank;
}

export function recordRankedMatch(input = {}){
  const normalized = normalizeInput(input);
  const current = loadRank();
  const eligibility = rankEligibility(normalized);
  if(!eligibility.eligible){
    return { ...eligibility, eligible:false, delta:0, changed:false, rank:current };
  }

  const score = normalized.score;
  const runId = String(input.runId || `${input.seed}|${input.mode}|${input.difficulty}|${input.totalDays}|${score}`);
  const dailyDate = String(input.dailyDate || input.challengeDate || '').trim() || null;
  const shareCode = dailyDate ? null : String(input.shareCode || input.rankCode || '').trim() || null;
  const history = current.history.slice();

  if(history.some(row => row.runId === runId)){
    return { eligible:true, changed:false, duplicate:true, delta:0, reasons:['同一局已记录'], rank:current };
  }

  let replaced = null;
  if(dailyDate){
    replaced = history.find(row => row.dailyDate === dailyDate) || null;
    if(replaced && score <= Number(replaced.score || 0)){
      return {
        eligible:true,
        changed:false,
        duplicate:true,
        dailyBest:true,
        delta:0,
        reasons:['每日挑战当天已有更高分记录'],
        rank:current,
      };
    }
    if(replaced) history.splice(history.indexOf(replaced), 1);
  }else if(shareCode && history.some(row => row.shareCode === shareCode)){
    return {
      eligible:true,
      changed:false,
      duplicate:true,
      shareCode:true,
      delta:0,
      reasons:['同一分享码已计过排位分'],
      rank:current,
    };
  }

  const result = calculateRankDelta({
    ...normalized,
    tierIndex:current.tierIndex,
    promotionGamesLeft:current.protectionGames,
  });
  const row = {
    runId,
    dailyDate,
    shareCode,
    score,
    input:normalized,
    seq:Number(input.seq) || Date.now() * 1000 + (++rowSeq),
    date:new Date().toLocaleString('zh-CN'),
  };
  history.push(row);
  const next = rebuildRank(history);
  saveRank(next);
  const saved = next.history.find(item => item.runId === runId) || row;
  let promotionAward = null;
  if(saved.transition === 'promote'){
    try{ promotionAward = recordRankPromotion({runId, before:saved.before, after:saved.after}); }catch(e){}
  }
  return {
    ...result,
    changed:true,
    replaced:!!replaced,
    transition:saved.transition,
    before:saved.before,
    after:saved.after,
    promotionAward,
    rank:next,
  };
}

function escapeHtml(value){
  return String(value).replace(/[&<>"']/g, c => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;',
  }[c]));
}

function tierLabel(tierIndex, divisionIndex){
  return nextRankLabel(tierIndex, divisionIndex);
}

function rankLadder(rank){
  return RANK_TIERS.map((tier, index) => {
    const active = index === rank.tierIndex;
    return `<div class="hist-row" style="${active ? 'border-color:var(--gold);' : 'opacity:.62;'}">
      <span class="hr-score">${tier.icon}</span>
      <span class="hr-meta"><b>${escapeHtml(tier.name)}</b><br><small>${tier.divisions} 小段 · 单局上限 +${tier.maxGain}</small></span>
      <span class="hr-go">${active ? '当前' : index < rank.tierIndex ? '已过' : '未达'}</span>
    </div>`;
  }).join('');
}

function historyRows(rank){
  return rank.history.slice(0, 8).map(row => {
    const transition = row.transition === 'promote' ? '晋升' : row.transition === 'demote' ? '掉段' : '稳定';
    return `<div class="hist-row">
      <span class="hr-score">${row.delta >= 0 ? '+' : ''}${row.delta}</span>
      <span class="hr-meta">${escapeHtml(row.date)} · ${row.score} 分 · 难度加成 +${row.bonus || 0}%<br><small>${transition} · ${escapeHtml(tierLabel(row.after.tierIndex, row.after.divisionIndex))}</small></span>
    </div>`;
  }).join('');
}

export function openRankPanel(){
  if(typeof document === 'undefined') return;
  const root = document.getElementById('modalRoot');
  if(!root) return;
  const home = document.getElementById('home');
  if(home) home.style.display = 'none';
  const rank = loadRank();
  const current = RANK_TIERS[rank.tierIndex];
  const progress = Math.round(rank.points / RANK_POINT_MAX * 100);
  root.innerHTML = `
    <div class="overlay show">
      <div class="modal">
        <button class="cancel" type="button" data-rank-close>✕</button>
        <h2>🎖️ 单机段位</h2>
        <div class="sub">只有 30 天团体模式、困难默认难度或更难、且不使用生涯传承的对局会计入段位。</div>
        <div class="save-stats">
          <div class="ss-cell"><span>当前段位</span><b>${escapeHtml(tierLabel(rank.tierIndex, rank.divisionIndex))}</b></div>
          <div class="ss-cell"><span>段位分</span><b>${rank.points} / ${RANK_POINT_MAX}</b></div>
          <div class="ss-cell"><span>排位场次</span><b>${rank.games}</b></div>
          <div class="ss-cell"><span>胜 / 负</span><b>${rank.wins} / ${rank.losses}</b></div>
        </div>
        <div class="wbar big"><i style="width:${progress}%"></i></div>
        <div class="save-hint">当前小段达到 ${RANK_POINT_MAX} 分晋升；掉到 0 分后继续失败会掉段，升降后段位分均从 ${RANK_POINT_START} 开始。</div>
        <div class="save-section">
          <div class="save-title">段位阶梯</div>
          <div class="hist-list">${rankLadder(rank)}</div>
        </div>
        <div class="save-section">
          <div class="save-title">最近排位</div>
          <div class="hist-list">${historyRows(rank) || '<div class="save-hint">还没有排位记录</div>'}</div>
        </div>
        <div class="btnrow"><button class="restart" type="button" data-rank-close>返回首页</button></div>
      </div>
    </div>`;
  root.querySelectorAll('[data-rank-close]').forEach(btn => {
    btn.onclick = () => {
      root.innerHTML = '';
      restoreHomeDisplay();
    };
  });
}

function formatDelta(delta){
  return `${delta >= 0 ? '+' : ''}${delta}`;
}

/* 终局结算同步入口：直接使用 computeScore() 的精确分数，彻底杜绝 DOM 动画读取竞态与重载丢分 */
export function settleRankedRun(gameState, exactScore, opts = {}){
  if(!gameState) return null;
  const score = Number(exactScore);
  if(!Number.isFinite(score) || score < 0) return null;
  const code = gameState.rankCode || gameState.challenge?.code || '';
  const runId = `${gameState.seed}|${gameState.mode}|${gameState.difficulty}|${gameState.totalDays}|${gameState.solo ?? ''}|${code}|${score}|${gameState.day}`;
  return recordRankedMatch({
    runId,
    seed:gameState.seed,
    mode:gameState.mode,
    score,
    difficulty:gameState.difficulty,
    totalDays:gameState.totalDays,
    solo:gameState.solo,
    diff:gameState.diff,
    careerCarry:!!gameState.careerCarry,
    careerGrowthApplied:!!gameState.careerGrowthApplied,
    commissionResult:gameState.commission?.result || null,
    weeksWon:gameState.track?.weeksWon || 0,
    weeksTotal:gameState.track?.weeksTotal || 0,
    battleWins:gameState.track?.battleWins || 0,
    battleLosses:gameState.track?.battleLosses || 0,
    bankrupt:!!opts.bankrupt || ((gameState.coins || 0) - (gameState.debt || 0) < 0),
    dailyDate:gameState.challenge?.date || null,
    shareCode:gameState.challenge ? null : code,
  });
}

export function rankResultHtml(result){
  if(!result) return '';
  const rank = result.rank || loadRank();
  const tier = RANK_TIERS[rank.tierIndex] || RANK_TIERS[0];
  const pct = Math.round((rank.points || 0) / RANK_POINT_MAX * 100);
  if(!result.eligible || !result.changed){
    const why = (result.reasons && result.reasons.length) ? result.reasons.join(' · ') : '未满足排位计分条件';
    return `<div class="score-note" data-rank-result="1" style="margin-top:10px">
      <b>${tier.icon} 单机段位 · ${escapeHtml(tierLabel(rank.tierIndex, rank.divisionIndex))}（${rank.points}/${RANK_POINT_MAX}）</b><br>
      <span style="opacity:.82">本局未计入排位：${escapeHtml(why)}</span>
    </div>`;
  }
  const badge = result.transition === 'promote'
    ? `<span class="chip up">🎉 段位晋升${result.promotionAward?.award ? ` · 经营许可点 +${result.promotionAward.award}` : ''}</span>`
    : result.transition === 'demote'
      ? `<span class="chip down">📉 段位回落</span>`
      : result.protectedLoss
        ? `<span class="chip">🛡️ 晋级保护生效</span>`
        : '';
  return `<div class="score-note" data-rank-result="1" style="margin-top:10px">
    <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;justify-content:space-between">
      <b>${tier.icon} 单机段位 · ${escapeHtml(tierLabel(rank.tierIndex, rank.divisionIndex))}</b>
      <span class="chip ${result.delta >= 0 ? 'up' : 'down'}">段位分 ${formatDelta(result.delta)}${result.bonus?.total ? `（难度加成 +${result.bonus.total}%）` : ''}</span>
      ${badge}
    </div>
    <div class="wbar" style="margin-top:6px"><i style="width:${pct}%"></i></div>
    <div style="font-size:11px;opacity:.82;margin-top:4px">当前进度 ${rank.points} / ${RANK_POINT_MAX}${result.replaced ? ' · 已刷新今日挑战最高排位记录' : ''}</div>
  </div>`;
}

export function installRankBridge(){
  /* 已由 home.js 与 settle.js 直接集成，不再挂载全局 MutationObserver */
}

export { rankEligibility, rankParameterBonus };
