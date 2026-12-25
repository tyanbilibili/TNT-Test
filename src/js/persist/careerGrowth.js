/* 经纪人公司成长：本地长期进度、经营许可点与玩法解锁（与 saveData / 云存档双向同步） */
import { mut } from '../core/store.js';
import {
  CAREER_LEVELS,
  CAREER_MUTATIONS,
  CAREER_STAFF,
  CAREER_TREES,
  availableUnlocks,
  calculateCareerEffects,
  careerLevelInfo,
} from '../data/career-growth.js';

export const CAREER_GROWTH_KEY = 'tst_career_growth_v1';

function storage(){
  try{ return globalThis.localStorage; }catch(e){ return null; }
}

export function defaultCareerGrowth(){
  return {
    version:1,
    seasons:0,
    pointsEarned:0,
    licensePoints:0,
    spentPoints:0,
    levels:{
      operations:{cashflow:0, contracts:0, production:0},
      artist:{training:0, bonds:0, memberEvents:0},
      risk:{pr:0, market:0, intel:0},
    },
    awardedPromotions:[],
    selectedMutation:null,
    history:[],
  };
}

export function normalizeCareerGrowth(data){
  const out = Object.assign(defaultCareerGrowth(), data || {});
  out.seasons = Math.max(0, Number(out.seasons) || 0);
  out.pointsEarned = Math.max(0, Number(out.pointsEarned) || 0);
  out.licensePoints = Math.max(0, Number(out.licensePoints) || 0);
  out.spentPoints = Math.max(0, Number(out.spentPoints) || 0);
  if(!out.levels || typeof out.levels !== 'object') out.levels = defaultCareerGrowth().levels;
  CAREER_TREES.forEach(tree => {
    if(!out.levels[tree.id] || typeof out.levels[tree.id] !== 'object') out.levels[tree.id] = {};
    tree.nodes.forEach(node => {
      out.levels[tree.id][node.id] = Math.max(0, Math.min(node.max, Number(out.levels[tree.id][node.id]) || 0));
    });
  });
  if(!Array.isArray(out.awardedPromotions)) out.awardedPromotions = [];
  if(!Array.isArray(out.history)) out.history = [];
  if(!CAREER_MUTATIONS.some(m => m.id === out.selectedMutation)) out.selectedMutation = null;
  return out;
}

export function loadCareerGrowth(){
  const store = storage();
  try{
    const raw = store && store.getItem(CAREER_GROWTH_KEY);
    if(raw) return normalizeCareerGrowth(JSON.parse(raw));
    if(mut.saveData && mut.saveData.careerGrowth) return normalizeCareerGrowth(mut.saveData.careerGrowth);
    return defaultCareerGrowth();
  }catch(e){
    return defaultCareerGrowth();
  }
}

function save(data){
  const clean = normalizeCareerGrowth(data);
  const store = storage();
  try{ if(store) store.setItem(CAREER_GROWTH_KEY, JSON.stringify(clean)); }catch(e){}
  if(mut.saveData){
    mut.saveData.careerGrowth = clean;
    try{ if(typeof mut.onAuxSave === 'function') mut.onAuxSave(); }catch(e){}
  }
}

export function companyLevelInfo(growth = loadCareerGrowth()){
  return careerLevelInfo(growth.pointsEarned);
}

export function careerEffects(growth = loadCareerGrowth()){
  return calculateCareerEffects(growth);
}

export function careerUnlocks(growth = loadCareerGrowth()){
  return availableUnlocks(growth);
}

export function recordRankPromotion({runId, before, after} = {}){
  if(!after || !before) return null;
  const promoted = Number(after.tierIndex) > Number(before.tierIndex)
    || (Number(after.tierIndex) === Number(before.tierIndex) && Number(after.divisionIndex) > Number(before.divisionIndex));
  if(!promoted) return null;
  const growth = loadCareerGrowth();
  const key = String(runId || `${before.tierIndex}-${before.divisionIndex}-${after.tierIndex}-${after.divisionIndex}-${Date.now()}`);
  if(growth.awardedPromotions.includes(key)) return null;
  const tierPromotion = Number(after.tierIndex) > Number(before.tierIndex);
  let award = tierPromotion ? 3 : 1;
  const firstEra = Number(after.tierIndex) >= 6 && !growth.history.some(row => row && row.firstEra);
  if(firstEra) award += 10;
  growth.awardedPromotions.push(key);
  growth.awardedPromotions = growth.awardedPromotions.slice(-200);
  growth.pointsEarned += award;
  growth.licensePoints += award;
  growth.history.unshift({
    date:new Date().toLocaleString('zh-CN'),
    type:'rank-promotion',
    award,
    firstEra,
    before,
    after,
  });
  growth.history = growth.history.slice(0, 50);
  save(growth);
  return {award, firstEra, growth};
}

export function recordCareerSeason(score, summary = {}){
  const growth = loadCareerGrowth();
  growth.seasons++;
  growth.history.unshift({
    date:new Date().toLocaleString('zh-CN'),
    type:'season',
    score:Number(score) || 0,
    summary,
  });
  growth.history = growth.history.slice(0, 50);
  save(growth);
  return growth;
}

export function spendLicensePoint(treeId, nodeId){
  const growth = loadCareerGrowth();
  const tree = CAREER_TREES.find(t => t.id === treeId);
  const node = tree && tree.nodes.find(n => n.id === nodeId);
  if(!node) return {ok:false, reason:'升级项目不存在'};
  const current = Number(growth.levels[treeId]?.[nodeId]) || 0;
  if(current >= node.max) return {ok:false, reason:'已升到最高等级'};
  const cost = node.costs[current] ?? node.costs[node.costs.length - 1];
  if(growth.licensePoints < cost) return {ok:false, reason:'经营许可点不足'};
  growth.levels[treeId][nodeId] = current + 1;
  growth.licensePoints -= cost;
  growth.spentPoints += cost;
  growth.history.unshift({
    date:new Date().toLocaleString('zh-CN'),
    type:'upgrade',
    treeId,
    nodeId,
    level:current + 1,
    cost,
  });
  growth.history = growth.history.slice(0, 50);
  save(growth);
  return {ok:true, growth};
}

export function selectCareerMutation(id){
  const growth = loadCareerGrowth();
  const unlocked = availableUnlocks(growth);
  if(id && (!unlocked.has('mutation_focus') || id !== 'focus')) return {ok:false, reason:'该挑战变异尚未解锁'};
  growth.selectedMutation = id || null;
  save(growth);
  return {ok:true, growth};
}

export function hasActiveCareerBonus(growth = loadCareerGrowth()){
  const effects = calculateCareerEffects(growth);
  return !!(
    growth.selectedMutation ||
    effects.startCoinsMult !== 1 ||
    effects.incomeMult !== 1 ||
    effects.trainingMult !== 1 ||
    effects.bondGainMult !== 1 ||
    effects.eventLossMult !== 1 ||
    effects.investmentFeeMult !== 1 ||
    effects.costMult !== 1 ||
    Object.values(effects.staff || {}).some(Boolean)
  );
}

export function applyCareerStartState(state, options = {}){
  const growth = loadCareerGrowth();
  const fullEffects = calculateCareerEffects(growth);
  const pure = !!options.fixedStart || !!options.pureRanked;
  state.careerGrowth = growth;
  state.careerUnlocks = pure ? new Set() : new Set(fullEffects.unlocks);
  if(pure){
    const neutral = {
      unlocks:[],
      companyLevel:fullEffects.companyLevel,
      companyName:fullEffects.companyName,
      startCoinsMult:1,
      incomeMult:1,
      trainingMult:1,
      bondGainMult:1,
      eventLossMult:1,
      investmentFeeMult:1,
      costMult:1,
      staff:{},
    };
    state.careerEffects = neutral;
    state.careerGrowthApplied = false;
    return neutral;
  }
  state.careerEffects = fullEffects;
  state.careerGrowthApplied = hasActiveCareerBonus(growth);
  state.coins = Math.round((state.coins || 0) * fullEffects.startCoinsMult);
  if(growth.selectedMutation && growth.selectedMutation === 'focus'){
    const mutation = CAREER_MUTATIONS.find(m => m.id === growth.selectedMutation);
    if(mutation) state.mutation = {...mutation};
  }
  Object.entries(fullEffects.staff).forEach(([id, enabled]) => {
    if(enabled && state.staff) state.staff[id] = true;
  });
  return fullEffects;
}

export function careerGrowthSummaryHtml(){
  const growth = loadCareerGrowth();
  const info = companyLevelInfo(growth);
  const effects = careerEffects(growth);
  return `<div class="car-head">
      <div>🏢 公司等级 <b>${info.level}</b> · ${info.name}</div>
      <div class="car-sub">经营许可点 ${growth.licensePoints} · 已投入 ${growth.spentPoints} · 生涯 ${growth.seasons} 季</div>
    </div>
    <div class="car-carry">下一季开局资金 ×${effects.startCoinsMult.toFixed(2)} · 训练 ×${effects.trainingMult.toFixed(2)} · 负面事件损失 ×${effects.eventLossMult.toFixed(2)}</div>`;
}

export { CAREER_LEVELS, CAREER_STAFF, CAREER_TREES };
