/* persist/runSave.js
   局内断点自动存档（v1.21.0）
   —— 保存/恢复 30 天长局进行中的完整状态、成员属性、股市行情与确定性 RNG 内部态
   —— 防止手机杀后台、误触刷新或回首页丢失进度
*/
import { MEMBERS, mut, state } from '../core/store.js';
import { makeRng } from '../core/util.js';
import { INVEST_ASSETS } from '../data/economy.js';

export const ACTIVE_RUN_KEY = 'tst_active_run_v1';

function storage(){
  try{ return globalThis.localStorage; }catch(e){ return null; }
}

function cloneJson(obj){
  return JSON.parse(JSON.stringify(obj));
}

export function serializeActiveRun(){
  if(!state || state.over || !state.seed || !Number.isFinite(state.day) || state.day < 1) return null;
  const rngState = (mut.gameRng && typeof mut.gameRng.getState === 'function')
    ? mut.gameRng.getState()
    : { seed: state.seed, internal: null, calls: 0 };

  const snapState = {
    day: state.day,
    totalDays: state.totalDays === Infinity ? 'INF' : state.totalDays,
    coins: state.coins,
    debt: state.debt,
    loanDue: state.loanDue,
    over: false,
    mode: state.mode,
    player: state.player,
    noEvt: state.noEvt,
    solo: state.solo,
    slotCount: state.slotCount,
    slots: cloneJson(state.slots || []),
    target: state.target,
    lastMember: state.lastMember,
    holdings: cloneJson(state.holdings || {}),
    difficulty: state.difficulty,
    diff: cloneJson(state.diff || {}),
    buffs: cloneJson(state.buffs || []),
    stockUp: state.stockUp || 0,
    weather: state.weather ? cloneJson(state.weather) : null,
    weatherCountdown: state.weatherCountdown || 0,
    infra: cloneJson(state.infra || {}),
    week: state.week ? cloneJson(state.week) : null,
    album: cloneJson(state.album || {progress:0, releasedDay:null, quality:0}),
    staff: cloneJson(state.staff || {assistant:false, doctor:false, pr:false}),
    seed: state.seed,
    track: cloneJson(state.track || {}),
    journal: cloneJson((state.journal || []).slice(-120)),
    bonds: cloneJson(state.bonds || {}),
    production: cloneJson(state.production || {active:null, lastWeek:-1, releases:[]}),
    commission: state.commission ? cloneJson(state.commission) : null,
    fixedStart: !!state.fixedStart,
    pureRanked: !!state.pureRanked,
    challenge: state.challenge ? cloneJson(state.challenge) : null,
    rankCode: state.rankCode || null,
    mutation: state.mutation ? cloneJson(state.mutation) : null,
    careerCarry: state.careerCarry ? cloneJson(state.careerCarry) : null,
    careerGrowthApplied: !!state.careerGrowthApplied,
    careerEffects: state.careerEffects ? cloneJson(state.careerEffects) : null,
    careerUnlocks: state.careerUnlocks ? [...state.careerUnlocks] : [],
    eventChainQueue: cloneJson(state.eventChainQueue || []),
    eventChainDone: cloneJson(state.eventChainDone || {}),
    eventChainActive: state.eventChainActive || null,
    battleUsedTeams: cloneJson(state.battleUsedTeams || []),
    movieHeat: state.movieHeat || 0,
    prevSlots: state.prevSlots ? cloneJson(state.prevSlots) : null,
    priceHistory: cloneJson(state.priceHistory || {}),
    rivals: cloneJson(state.rivals || {}),
  };

  const members = MEMBERS.map(m => ({
    stamina: m.stamina,
    mood: m.mood,
    skill: m.skill,
    fame: m.fame,
    fans: m.fans,
    hospital: !!m.hospital,
    moodHit: !!m.moodHit,
    traits: Array.isArray(m.traits) ? m.traits.slice() : [],
  }));

  const market = INVEST_ASSETS.map(a => ({
    id: a.id,
    price: a.price,
    prevPrice: a.prevPrice,
    changePct: a.changePct || 0,
  }));

  return {
    version: 1,
    savedAt: Date.now(),
    state: snapState,
    members,
    market,
    rng: rngState,
  };
}

export function saveActiveRun(){
  const store = storage();
  if(!store) return false;
  const snap = serializeActiveRun();
  if(!snap) return false;
  try{
    store.setItem(ACTIVE_RUN_KEY, JSON.stringify(snap));
    return true;
  }catch(e){
    return false;
  }
}

export function loadActiveRun(){
  const store = storage();
  if(!store) return null;
  try{
    const raw = store.getItem(ACTIVE_RUN_KEY);
    if(!raw) return null;
    const snap = JSON.parse(raw);
    if(!snap || snap.version !== 1 || !snap.state || !Array.isArray(snap.members)) return null;
    if(snap.members.length !== MEMBERS.length) return null;
    if(!snap.state.seed || snap.state.over) return null;
    return snap;
  }catch(e){
    return null;
  }
}

export function clearActiveRun(){
  const store = storage();
  if(!store) return;
  try{ store.removeItem(ACTIVE_RUN_KEY); }catch(e){}
}

export function restoreActiveRun(snap){
  if(!snap || !snap.state || !Array.isArray(snap.members)) return false;
  const s = snap.state;
  Object.assign(state, {
    day: Number(s.day) || 1,
    totalDays: s.totalDays === 'INF' ? Infinity : (Number(s.totalDays) || 30),
    coins: Number(s.coins) || 0,
    debt: Number(s.debt) || 0,
    loanDue: s.loanDue ?? null,
    over: false,
    mode: s.mode || '标准',
    player: Number(s.player) ?? 50,
    noEvt: Number(s.noEvt) || 0,
    executing: false,
    eventOpen: false,
    solo: s.solo ?? null,
    slotCount: Number(s.slotCount) || 7,
    slots: Array.isArray(s.slots) ? cloneJson(s.slots) : Array(Number(s.slotCount) || 7).fill(null),
    target: s.target ?? null,
    lastMember: Number(s.lastMember) || 0,
    holdings: cloneJson(s.holdings || {}),
    difficulty: s.difficulty || '标准',
    diff: cloneJson(s.diff || {}),
    buffs: cloneJson(s.buffs || []),
    stockUp: Number(s.stockUp) || 0,
    weather: s.weather ? cloneJson(s.weather) : null,
    weatherCountdown: Number(s.weatherCountdown) || 0,
    infra: cloneJson(s.infra || {studio:0, dorm:0, record:0, venue:0}),
    week: s.week ? cloneJson(s.week) : null,
    album: cloneJson(s.album || {progress:0, releasedDay:null, quality:0}),
    staff: cloneJson(s.staff || {assistant:false, doctor:false, pr:false}),
    seed: Number(s.seed) || 1,
    track: cloneJson(s.track || {}),
    journal: cloneJson(s.journal || []),
    bonds: cloneJson(s.bonds || {}),
    production: cloneJson(s.production || {active:null, lastWeek:-1, releases:[]}),
    commission: s.commission ? cloneJson(s.commission) : null,
    fixedStart: !!s.fixedStart,
    pureRanked: !!s.pureRanked,
    challenge: s.challenge ? cloneJson(s.challenge) : null,
    rankCode: s.rankCode || null,
    mutation: s.mutation ? cloneJson(s.mutation) : null,
    careerCarry: s.careerCarry ? cloneJson(s.careerCarry) : null,
    careerGrowthApplied: !!s.careerGrowthApplied,
    careerEffects: s.careerEffects ? cloneJson(s.careerEffects) : null,
    careerUnlocks: new Set(Array.isArray(s.careerUnlocks) ? s.careerUnlocks : []),
    eventChainQueue: cloneJson(s.eventChainQueue || []),
    eventChainDone: cloneJson(s.eventChainDone || {}),
    eventChainActive: s.eventChainActive || null,
    battle: null,
    battleDone: null,
    battleUsedTeams: cloneJson(s.battleUsedTeams || []),
    movieHeat: Number(s.movieHeat) || 0,
    prevSlots: s.prevSlots ? cloneJson(s.prevSlots) : null,
    priceHistory: cloneJson(s.priceHistory || {}),
    rivals: cloneJson(s.rivals || {}),
  });

  snap.members.forEach((saved, i) => {
    const m = MEMBERS[i];
    if(!m || !saved) return;
    m.stamina = Number(saved.stamina) ?? 100;
    m.mood = Number(saved.mood) ?? 100;
    m.skill = Number(saved.skill) ?? m.baseSkill;
    m.fame = Number(saved.fame) ?? m.baseFame;
    m.fans = Number(saved.fans) ?? m.baseFans;
    m.hospital = !!saved.hospital;
    m.moodHit = !!saved.moodHit;
    m.traits = Array.isArray(saved.traits) ? saved.traits.slice() : [];
  });

  if(Array.isArray(snap.market)){
    snap.market.forEach(item => {
      const a = INVEST_ASSETS.find(x => x.id === item.id);
      if(!a) return;
      a.price = Number(item.price) || a.initPrice;
      a.prevPrice = Number(item.prevPrice) || a.price;
      a.changePct = Number(item.changePct) || 0;
    });
  }

  const rngInfo = snap.rng || { seed: state.seed, internal: null, calls: 0 };
  mut.gameRng = makeRng(rngInfo.seed || state.seed, rngInfo.internal, rngInfo.calls);
  mut.focusMember = null;
  return true;
}
