/* persist/save.js
   存档：序列化、导入导出、战绩、钻石
   —— v1.6.1 架构重构从单文件拆出，逻辑与 v1.6.0 一致
*/
import { mut } from '../core/store.js';
import { MEMBERS, SAVE_HISTORY_MAX, SAVE_KEY, state } from '../core/store.js';
import { $, esc, evKey, isIOSUA, restoreHomeDisplay } from '../core/util.js';
import { CHOICE_EVENTS } from '../data/events.js';
import { CODE_CHARS, CODE_PREFIX } from '../data/index.js';
import { MEMBER_DEFS } from '../data/members.js';
import { ACHIEVEMENTS, DEFAULT_DIFF, ENDINGS, endingOf } from '../data/progress.js';
import { openEncyc } from '../game/event.js';
import { closeModal } from '../game/play.js';
import { saveRecord } from '../game/settle.js';
import { downloadPNG, drawRadar, prepareCapture, renderPanelCanvas, toast } from '../ui/fx.js';
import { backToHome } from '../ui/home.js';
import { CAREER_GROWTH_KEY, defaultCareerGrowth, normalizeCareerGrowth } from './careerGrowth.js';
import { LEADERBOARD_KEY } from './leaderboard.js';
import { RANK_KEY, normalizeRank } from './rank.js';
import { isLoggedIn } from './cloudSave.js';
import {
  afterPlaySync, cloudStatusText, initCloudSync,
  renderCloudSection, scheduleCloudSync, setCloudHooks,
} from './cloudPanel.js';

/* ═══════════ v1.4.0 钻石系统 ═══════════ */

/* 一局结束可获得的钻石数。
   目标：标准模式 30 天打 5~10 局能买 1 个皮肤（皮肤 150 💎）。 */
export function calcGems(total, days, difficulty){
  const dur = (days === Infinity || !isFinite(days)) ? 30 : days;
  const base   = 10;                                        // 保底，破产也给
  const scoreBonus  = Math.max(0, total - 40) * 0.6;        // 40 分以下不额外给
  const lengthFactor = Math.min(1.5, dur / 30);             // 10 天 0.33，30 天 1.0，40+ 天封顶 1.5
  const diffFactor = difficulty === '困难' ? 1.15
                   : difficulty === '随心所欲' ? 0.9 : 1.0;
  return Math.max(0, Math.round((base + scoreBonus) * lengthFactor * diffFactor));
}


/* 发放钻石并写入存档，返回本次获得的颗数 */
export function awardGems(total, days, difficulty){
  const n = calcGems(total, days, difficulty);
  mut.saveData.gems = (mut.saveData.gems || 0) + n;
  saveGame();
  return n;
}


/* 每日登录奖励：+10 💎，每个自然日一次；并推进连签轨 */
export function claimDailyGems(){
  const today = new Date().toLocaleDateString('zh-CN');
  if(mut.saveData.lastDaily === today) return 0;
  /* 连签：昨天登录 +1，否则重置为 1 */
  const d = new Date(); d.setDate(d.getDate() - 1);
  const y = d.toLocaleDateString('zh-CN');
  mut.saveData.streak = (mut.saveData.lastDaily === y) ? ((mut.saveData.streak || 0) + 1) : 1;
  mut.saveData.lastDaily = today;
  mut.saveData.gems = (mut.saveData.gems || 0) + 10;
  /* 里程碑额外钻石 */
  const track = [
    { day:3, gems:15 }, { day:7, gems:40 }, { day:14, gems:70 }, { day:30, gems:150 },
  ];
  const claimed = mut.saveData.streakClaimed || (mut.saveData.streakClaimed = []);
  for(const t of track){
    if(mut.saveData.streak >= t.day && claimed.indexOf(t.day) < 0){
      claimed.push(t.day);
      mut.saveData.gems += t.gems;
    }
  }
  saveGame();
  return 10;
}

/* 每日挑战奖励归入开始挑战的日期。 */
export function claimChallengeReward(score, dk){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(dk)) return 0;
  if(mut.saveData.challengeDone[dk]) return 0;
  if(typeof score !== 'number' || score < 0) return 0;
  mut.saveData.challengeDone[dk] = true;
  const bonus = 15 + Math.max(0, Math.round((score - 40) * 0.3));
  mut.saveData.gems = (mut.saveData.gems || 0) + bonus;
  mut.saveData.challengeClaimed[dk] = score;
  saveGame();
  return bonus;
}

function localDateKey(d = new Date()){
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}


export function defaultSave(){
  return { count:0, modeStats:{}, soloCount:[0,0,0,0,0,0,0], history:[], eventSeen:{},
           achievements:{}, endings:{},
           /* v1.4.0 钻石与皮肤 */
           gems:0,                  // 💎 钻石余额（局外，跨局累积）
           skins:['neon','cream'],  // 已拥有的皮肤 ID
           skin:'neon',             // 当前使用的皮肤
           /* v1.6.2 卡池：按池 id 存进度，新增池不必再加字段 */
           pools:{},                // { zhulin:{pulls,pity}, weilu:{pulls,pity} }
           zlPulls:0,               // 旧字段，仅迁移用
           zlPity:0,                // 旧字段，仅迁移用
           lastDaily:'',            // 上次领取每日奖励的日期
           gags:true,               // 谐音彩蛋开关（对战对手库）
           /* v1.16.0 */
           audio:{enabled:true, bgmVol:0.7, sfxVol:0.8},
           battleRank:{wins:0, losses:0, points:0, bestStreak:0, streak:0},
           challengeDone:{},        // { 'YYYY-MM-DD': true }
           challengeClaimed:{},     // { 'YYYY-MM-DD': true }
           streak:0,                // 连续登录天数
           streakClaimed:[],        // 已领里程碑 day 列表
           career:null,             // game/career.js 生成
           rank:null,               // 单机段位（统一进存档，随云端与编号同步）
           careerGrowth:null,       // 公司成长树与许可点（统一进存档）
           leaderboard:{},          // 每日挑战本机榜记录
           traitSeen:{},            // 已在实战中揭秘的成员特性词条 { [traitId]: count }
           discography:[],          // 时代作品陈列室（跨局沉淀已发行专辑与团综代表作）
           rivalries:{},            // 跨局周榜宿敌交锋档案 { [teamName]: { wins, losses } }
           settings:{ energySaver:false, reducedFx:false, autoSyncCloud:true, pureRanked:true, useCarry:false } };
}

/* v1.1.2：事件图鉴键迁移——旧版以事件标题为键，统一为索引键 'e0'..'eN'（改标题不再丢进度） */
export function migrateEventSeen(d){
  const out = {};
  Object.entries(d.eventSeen||{}).forEach(([k,v])=>{
    if(/^e\d+$/.test(k)){ out[k]=v; return; }                        // 已是新格式
    const idx = CHOICE_EVENTS.findIndex(ev=>ev.title===k);          // 旧格式：标题键
    if(idx>=0) out[evKey(idx)] = v;
  });
  d.eventSeen = out;
  return d;
}

/* 存档迁移与字段补齐：对「任意存档对象」做规范化，不读写 localStorage。
   两个调用方：
     ① loadGame 读盘之后；
     ② 云存档冲突比较时，把云端数据补成与本地相同的形态
        —— 否则「云端还是旧版本、本地已迁移」会被误判成两份不一致的存档。 */
export function migrateSave(d){
  d.soloCount = d.soloCount||[0,0,0,0,0,0,0]; d.history = d.history||[]; d.eventSeen = d.eventSeen||{};
  d.achievements = d.achievements||{}; d.endings = d.endings||{};   // v1.2.0：旧存档补齐新字段
  migrateEventSeen(d);   // v1.1.2：旧标题键 → 索引键
  /* v1.4.0：钻石与皮肤字段迁移 */
  d.gems = (typeof d.gems === 'number' && d.gems >= 0) ? Math.floor(d.gems) : 0;   // 旧存档 → 0 钻石
  d.zlPulls = (typeof d.zlPulls === 'number' && d.zlPulls >= 0) ? Math.floor(d.zlPulls) : 0;
  d.zlPity  = (typeof d.zlPity  === 'number' && d.zlPity  >= 0) ? Math.floor(d.zlPity)  : 0;
  if(!Array.isArray(d.skins) || !d.skins.length) d.skins = ['neon','cream'];
  if(d.skins.indexOf('neon') < 0) d.skins.unshift('neon');
  if(d.skins.indexOf('cream') < 0) d.skins.push('cream');
  if(typeof d.skin !== 'string' || d.skins.indexOf(d.skin) < 0){
    /* 从 v1.3.0 及更早迁移过来时，把旧版的主题偏好（localStorage: tst_theme）继承下来，
       避免老玩家一打开就被强制换成深色。 */
    let legacy = 'dark';
    try{ legacy = localStorage.getItem('tst_theme') || 'dark'; }catch(e){}
    d.skin = legacy === 'light' ? 'cream' : 'neon';
  }
  d.lastDaily = d.lastDaily || '';
  if(typeof d.gags !== 'boolean') d.gags = true;
  /* v1.16.0 补齐新字段 */
  if(!d.audio || typeof d.audio !== 'object') d.audio = {enabled:true, bgmVol:0.7, sfxVol:0.8};
  if(typeof d.audio.enabled !== 'boolean') d.audio.enabled = true;
  if(typeof d.audio.bgmVol !== 'number') d.audio.bgmVol = 0.7;
  if(typeof d.audio.sfxVol !== 'number') d.audio.sfxVol = 0.8;
  if(!d.battleRank || typeof d.battleRank !== 'object') d.battleRank = {wins:0, losses:0, points:0, bestStreak:0, streak:0};
  if(!d.challengeDone || typeof d.challengeDone !== 'object') d.challengeDone = {};
  if(!d.challengeClaimed || typeof d.challengeClaimed !== 'object') d.challengeClaimed = {};
  if(typeof d.streak !== 'number' || d.streak < 0) d.streak = 0;
  if(!Array.isArray(d.streakClaimed)) d.streakClaimed = [];
  if(d.career === undefined) d.career = null;
  if(!d.settings || typeof d.settings !== 'object') d.settings = {energySaver:false, reducedFx:false, autoSyncCloud:true, pureRanked:true, useCarry:false};
  /* v1.17.0：游玩后自动同步开关（旧存档没有该字段 → 默认开） */
  if(typeof d.settings.autoSyncCloud !== 'boolean') d.settings.autoSyncCloud = true;
  if(typeof d.settings.pureRanked !== 'boolean') d.settings.pureRanked = true;
  if(typeof d.settings.useCarry !== 'boolean') d.settings.useCarry = false;
  if(!d.traitSeen || typeof d.traitSeen !== 'object') d.traitSeen = {};
  if(!Array.isArray(d.discography)) d.discography = [];
  if(!d.rivalries || typeof d.rivalries !== 'object') d.rivalries = {};

  /* 统一段位 / 公司成长 / 本机挑战榜进主存档（自动吸收历史独立 localStorage 键） */
  if(d.rank && typeof d.rank === 'object'){
    d.rank = normalizeRank(d.rank);
  } else {
    try{
      const rawR = typeof localStorage !== 'undefined' ? localStorage.getItem(RANK_KEY) : null;
      d.rank = rawR ? normalizeRank(JSON.parse(rawR)) : normalizeRank(null);
    }catch(e){ d.rank = normalizeRank(null); }
  }
  if(d.careerGrowth && typeof d.careerGrowth === 'object'){
    d.careerGrowth = normalizeCareerGrowth(d.careerGrowth);
  } else {
    try{
      const rawC = typeof localStorage !== 'undefined' ? localStorage.getItem(CAREER_GROWTH_KEY) : null;
      d.careerGrowth = rawC ? normalizeCareerGrowth(JSON.parse(rawC)) : defaultCareerGrowth();
    }catch(e){ d.careerGrowth = defaultCareerGrowth(); }
  }
  if(!d.leaderboard || typeof d.leaderboard !== 'object' || Array.isArray(d.leaderboard)){
    try{
      const rawL = typeof localStorage !== 'undefined' ? localStorage.getItem(LEADERBOARD_KEY) : null;
      const parsedL = rawL ? JSON.parse(rawL) : null;
      d.leaderboard = (parsedL && typeof parsedL === 'object' && !Array.isArray(parsedL)) ? parsedL : {};
    }catch(e){ d.leaderboard = {}; }
  }

  /* v1.6.2：卡池进度从扁平字段迁到 pools.<poolId>
     老存档的 zlPulls / zlPity 就是竹林幽语的进度，必须继承，否则老玩家的保底清零。 */
  if(!d.pools || typeof d.pools !== 'object' || Array.isArray(d.pools)) d.pools = {};
  const legacyPulls = (typeof d.zlPulls === 'number' && d.zlPulls >= 0) ? Math.floor(d.zlPulls) : 0;
  const legacyPity  = (typeof d.zlPity  === 'number' && d.zlPity  >= 0) ? Math.floor(d.zlPity)  : 0;
  if(!d.pools.zhulin && (legacyPulls || legacyPity))
    d.pools.zhulin = { pulls: legacyPulls, pity: legacyPity };
  for(const k of Object.keys(d.pools)){
    const st = d.pools[k];
    if(!st || typeof st !== 'object'){ delete d.pools[k]; continue; }
    st.pulls = (typeof st.pulls === 'number' && st.pulls >= 0) ? Math.floor(st.pulls) : 0;
    st.pity  = (typeof st.pity  === 'number' && st.pity  >= 0) ? Math.floor(st.pity)  : 0;
  }
  delete d.zlPulls; delete d.zlPity;
  return d;
}

export function syncAuxiliaryStorage(d){
  if(!d || typeof localStorage === 'undefined') return;
  try{
    if(d.rank) localStorage.setItem(RANK_KEY, JSON.stringify(normalizeRank(d.rank)));
    if(d.careerGrowth) localStorage.setItem(CAREER_GROWTH_KEY, JSON.stringify(normalizeCareerGrowth(d.careerGrowth)));
    if(d.leaderboard && typeof d.leaderboard === 'object') localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(d.leaderboard));
  }catch(e){}
}

export function loadGame(){
  try{
    const s = localStorage.getItem(SAVE_KEY);
    if(s){
      const migrated = migrateSave(JSON.parse(s));
      syncAuxiliaryStorage(migrated);
      return migrated;
    }
  }catch(e){}
  const fresh = migrateSave(defaultSave());
  syncAuxiliaryStorage(fresh);
  return fresh;
}

export function saveGame(){
  try{
    if(mut.saveData){
      localStorage.setItem(SAVE_KEY, JSON.stringify(mut.saveData));
      syncAuxiliaryStorage(mut.saveData);
    }
  }catch(e){}
  scheduleCloudSync();
}

mut.onAuxSave = () => {
  try{
    if(mut.saveData) localStorage.setItem(SAVE_KEY, JSON.stringify(mut.saveData));
  }catch(e){}
  scheduleCloudSync();
};

/* ═══════════ 云存档（v1.17.0 重做） ═══════════
   同步状态机、登录/注册、冲突对比的 UI 全在 persist/cloudPanel.js，
   这里只负责三件事：
     1. saveGame 后触发节流同步（断网照常游玩，联网补传）
     2. 一局结算后触发「游玩后自动同步」
     3. 把写存档 / 迁移 / 刷新首页卡片 / toast 的能力注入给 cloudPanel */

/* 实战首次触发成员特性时解锁词条说明并写入存档（返回 true 表示首次揭秘） */
export function discoverTrait(traitId){
  if(!mut.saveData || !traitId) return false;
  if(!mut.saveData.traitSeen || typeof mut.saveData.traitSeen !== 'object') mut.saveData.traitSeen = {};
  const prev = mut.saveData.traitSeen[traitId] || 0;
  mut.saveData.traitSeen[traitId] = prev + 1;
  if(prev === 0){
    saveGame();
    return true;
  }
  return false;
}

/* 时代作品陈列室：跨局记录已发行专辑与播出团综代表作 */
export function recordDiscographyWork(entry){
  if(!mut.saveData || !entry) return;
  if(!Array.isArray(mut.saveData.discography)) mut.saveData.discography = [];
  mut.saveData.discography.unshift({
    kind: entry.kind || 'album',
    title: String(entry.title || '未命名企划'),
    concept: String(entry.concept || ''),
    quality: Math.round(Number(entry.quality) || 0),
    day: Number(entry.day) || state.day || 1,
    mode: String(entry.mode || state.mode || '标准'),
    date: new Date().toLocaleDateString('zh-CN'),
  });
  mut.saveData.discography = mut.saveData.discography.slice(0, 40);
  saveGame();
}

export function isDefaultDiff(){
  return Object.keys(DEFAULT_DIFF).every(k=>state.diff[k]===DEFAULT_DIFF[k]);   // v1.1.2：默认值只存 DEFAULT_DIFF 一处
}

/* v1.0.8：完成结算或破产时才计入游戏次数（放弃本局不再 +1） */
/* v1.2.0：结算/破产时统一判定成就与结局图鉴 */
export function checkAchievements(total){
  const ctx = { total, track: Object.assign({}, state.track, {staff: Object.values(state.staff||{}).filter(Boolean).length}), difficulty: state.difficulty };
  const newly = [];
  ACHIEVEMENTS.forEach(a=>{
    if(mut.saveData.achievements[a.id]) return;
    let ok = false;
    try{ ok = !!a.test(ctx); }catch(e){ ok = false; }
    if(ok){ mut.saveData.achievements[a.id] = Date.now(); newly.push(a); }
  });
  const ep = endingOf(total);
  const prev = mut.saveData.endings[ep.id] || {n:0, best:0};
  mut.saveData.endings[ep.id] = {n: prev.n+1, best: Math.max(prev.best, total)};
  saveGame();
  return newly;
}

export function countSettle(){
  mut.saveData.count++;
  if(state.solo!=null) mut.saveData.soloCount[state.solo]++;
  saveGame();
}

export function recordSettle(total, dims, dur){
  countSettle();
  if(state.difficulty==='标准'){
    const s = mut.saveData.modeStats['标准']||{n:0,sum:0};
    s.n++; s.sum+=total; mut.saveData.modeStats['标准']=s;
  } else if(state.difficulty==='困难' && isDefaultDiff()){
    const s = mut.saveData.modeStats['困难默认']||{n:0,sum:0};
    s.n++; s.sum+=total; mut.saveData.modeStats['困难默认']=s;
  }
  mut.saveData.history.unshift({
    date: new Date().toLocaleString('zh-CN'),
    mode: state.mode, difficulty: state.difficulty,
    score: total, days: dur,        // v1.0.7-fix2：记录实际天数（不再比实际多 1）
    solo: state.solo!=null ? MEMBERS[state.solo].name : null,
    nonDefault: !(state.difficulty==='标准' || (state.difficulty==='困难' && isDefaultDiff())),   // v1.0.8：是否非默认难度
    dims: dims || null    // v1.0.7-fix1：五维评分数据（回顾时画雷达图）
  });
  mut.saveData.history = mut.saveData.history.slice(0, SAVE_HISTORY_MAX);
  const newly = checkAchievements(total);   // v1.2.0：成就 + 结局图鉴
  saveGame();
  /* v1.17.0：每次游玩（结算）后自动同步云端 —— 开关在「存档与战绩 → 云存档」 */
  afterPlaySync().catch(()=>{});
  return newly;
}

/* v1.2.0：成就墙 / 结局图鉴（存档面板内展示） */
export function achWallHtml(){
  const owned = mut.saveData.achievements || {};
  const items = ACHIEVEMENTS.map(a=>{
    const got = !!owned[a.id];
    return `<span class="ach-item ${got?'got':''}" title="${esc(a.desc)}">
      <b>${a.icon}</b><span>${got?a.name:'？？？'}</span>
    </span>`;
  }).join('');
  return `<div class="wall-title">🏅 成就（${Object.keys(owned).length}/${ACHIEVEMENTS.length}）</div><div class="ach-wall">${items}</div>`;
}

export function endingWallHtml(){
  const got = mut.saveData.endings || {};
  const items = ENDINGS.map(e=>{
    const rec = got[e.id];
    return `<span class="end-item ${rec?'got':''}">
      <b>${e.icon}</b><span>${rec?e.name:'？？？'}</span>
      ${rec?`<small>${rec.n} 次 · 最高 ${rec.best}</small>`:'<small>未解锁</small>'}
    </span>`;
  }).join('');
  return `<div class="wall-title">🏁 结局图鉴（${Object.keys(got).length}/${ENDINGS.length}）</div><div class="end-wall">${items}</div>`;
}

/* ═══════════ 云存档入口（v1.17.0） ═══════════
   登录 / 注册 / 立即同步 / 自动同步开关 / 冲突对比
   全部在「存档与战绩」面板的云存档区块里，由 persist/cloudPanel.js 渲染。 */

export function renderSaveBox(){
  const box = $('saveBox');
  if(!box) return;
  const avg = s => (s && s.n) ? (s.sum/s.n).toFixed(1) : '—';
  const std = mut.saveData.modeStats['标准'], hard = mut.saveData.modeStats['困难默认'];
  let favIdx = 0;
  mut.saveData.soloCount.forEach((n,i)=>{ if(n > mut.saveData.soloCount[favIdx]) favIdx = i; });
  const favTxt = mut.saveData.soloCount.some(n=>n>0)
    ? MEMBER_DEFS[favIdx].name + `（${mut.saveData.soloCount[favIdx]} 次）` : '暂无';
  box.style.display = 'block';
  box.innerHTML = `
    <div class="save-grid">
      <span>🎮 游戏次数 <b class="num">${mut.saveData.count}</b></span>
      <span>📊 标准均分 <b class="num">${avg(std)}</b></span>
      <span>📊 困难均分 <b class="num">${avg(hard)}</b></span>
      <span>❤️ 最爱成员 <b>${favTxt}</b></span>
      <span>📖 事件图鉴 <b class="num">${Object.keys(mut.saveData.eventSeen).length}/${CHOICE_EVENTS.length}</b></span>
      <span>🏅 成就 <b class="num">${Object.keys(mut.saveData.achievements||{}).length}/${ACHIEVEMENTS.length}</b></span>
      <span>🏁 结局图鉴 <b class="num">${Object.keys(mut.saveData.endings||{}).length}/${ENDINGS.length}</b></span>
      <span>💾 数据保存在本浏览器</span>
      <span>☁️ 云存档 <b>${cloudStatusText()}</b>
        <button id="cloudOpenBtn" class="${isLoggedIn() ? 'cancel' : 'ok'}" style="padding:3px 10px;margin-left:6px">${isLoggedIn() ? '管理' : '登录'}</button>
      </span>
    </div>`;
  const cloudBtn = $('cloudOpenBtn');
  /* v1.17.0：首页不再单独弹登录框，统一进「存档与战绩」面板的云存档区块 */
  if(cloudBtn) cloudBtn.addEventListener('click', ()=>openSaveMgr());
}

export function showHistory(i){
  const h = mut.saveData.history[i];
  if(!h) return;
  const home = $('home'); if(home) home.style.display='none';   // v1.0.7-fix1：避免被首页遮挡
  const rank = h.score>=90?'S级 · 传奇经纪人':h.score>=75?'A级 · 金牌经纪人':h.score>=60?'B级 · 合格经纪人':h.score>=40?'C级 · 新晋经纪人':'D级';
  /* 五维评分 + 雷达图（v1.0.7-fix1，旧存档无 dims 则省略） */
  let fiveHtml = '';
  if(h.dims){
    const rows = [['名气',h.dims.fameS,30],['实力',h.dims.skillS,20],['状态',h.dims.stateS,10],['粉丝',h.dims.fanS,20],['财富',h.dims.wealthS,20]]
      .map(([k,v,mx])=>`<div class="scoreline"><span class="lb">${k}</span><div class="bar"><i class="b-fame" style="width:${Math.min(100,v/mx*100)}%"></i></div><span class="pt">${v.toFixed(1)}/${mx}</span></div>`).join('');
    fiveHtml = `<div style="display:flex;flex-wrap:wrap;gap:14px;align-items:center;justify-content:center;margin-top:10px">
      <div style="flex:1 1 200px;min-width:200px">${rows}</div>
      <div style="flex:1 1 200px;min-width:200px;display:flex;justify-content:center"><canvas id="radarCv" width="200" height="200"></canvas></div>
    </div>`;
  }
  $('modalRoot').innerHTML = `
  <div class="overlay"><div class="modal" id="historyModal">
    <button class="cancel" onclick="backToHome()">✕</button>
    <h2>🎮 历史结算回顾</h2>
    <div class="sub">${esc(h.date)} · ${esc(h.mode)}${h.difficulty!=='标准'?' · '+esc(h.difficulty):''}${h.solo?' · 特训 '+esc(h.solo):''}</div>
    <div class="bigscore">${h.score}</div>
    <div class="rank">${rank}</div>
    ${h.nonDefault?'<div style="text-align:center;color:var(--warn);font-size:11px;margin-top:6px">⚠️ 请注意：本局游戏并非在默认难度下进行。</div>':''}   <!-- v1.0.8：非默认难度提示 -->
    ${fiveHtml}
    <div style="text-align:center;color:var(--ink-3);font-size:13px;margin-top:8px">运营 ${h.days} 天</div>
    <div class="btnrow">
      <button class="restart savebtn" onclick="saveHistoryImg()">📸 保存结算图</button>
      <button class="restart" onclick="backToHome()">🏠 回到首页</button>
    </div>
  </div></div>`;
  if(h.dims) drawRadar('radarCv', [h.dims.fameS/30, h.dims.skillS/20, h.dims.stateS/10, h.dims.fanS/20, h.dims.wealthS/20]);
}

export function saveHistoryImg(){
  const el = document.getElementById('historyModal');
  if(!el) return;
  const restore = prepareCapture(el);                 // v1.1.2：与 saveRecord 共用样式临时改写（原缺 overlay 处理，已对齐）
  const fname = '历史结算_'+Date.now()+'.png';
  renderPanelCanvas(el).then(canvas=>{
    restore();
    if(isIOSUA() && navigator.share && canvas.toBlob){
      canvas.toBlob(blob=>{
        try{
          const file = new File([blob], fname, {type:'image/png'});
          if(navigator.canShare && navigator.canShare({files:[file]})) navigator.share({files:[file], title:'历史结算'}).catch(()=>{});
          else { const w=window.open('','_blank'); if(w){ w.document.write(`<img src="${canvas.toDataURL('image/png')}" style="width:100%;max-width:600px;display:block;margin:0 auto">`); w.document.title='长按图片保存'; } }
        }catch(err){ toast('保存失败','bad'); }
      },'image/png');
    } else {
      downloadPNG(canvas, fname);
      toast('✅ 结算图已保存！');
    }
  }).catch(()=>{ restore(); toast('截图失败，请重试','bad'); });
}

/* 非 BigInt 实现（兼容旧内核浏览器）：字节数组视为大端大整数，反复除 CODE_CHARS.length 取余 */
export function bytesToCode(bytes){
  const base = CODE_CHARS.length;
  const num = Array.from(bytes);
  let res = '';
  while(num.length > 1 || num[0] > 0){
    let rem = 0;
    for(let i=0;i<num.length;i++){
      const cur = rem*256 + num[i];
      num[i] = Math.floor(cur/base);
      rem = cur % base;
    }
    while(num.length>1 && num[0]===0) num.shift();
    res = CODE_CHARS[rem] + res;
  }
  return res || CODE_CHARS[0];
}

export function codeToBytes(str){
  const base = CODE_CHARS.length;
  let num = [0];
  for(const ch of str){
    const v = CODE_CHARS.indexOf(ch);
    if(v < 0) throw new Error('含非法字符');
    let carry = v;
    for(let i=num.length-1;i>=0;i--){
      const cur = num[i]*base + carry;
      num[i] = cur & 0xFF;
      carry = Math.floor(cur/256);
    }
    while(carry > 0){ num.unshift(carry & 0xFF); carry = Math.floor(carry/256); }
  }
  return new Uint8Array(num);
}

export function hashBytes(bytes){
  let h = 5381;
  for(const b of bytes) h = ((h << 5) + h + b) >>> 0;
  return h;
}

export function toCheck(h){ return bytesToCode(new Uint8Array([(h>>>24)&255,(h>>>16)&255,(h>>>8)&255,h&255])).padStart(6, CODE_CHARS[0]); }

/* 紧凑化：事件图鉴键名换为数字索引、历史记录数组化、dims 保留 1 位小数
   v2 完整打包卡池、成就、结局、段位、公司成长、特性图鉴与时代作品库 */
export function compactSave(d){
  const c = {
    v:2, count:d.count, ms:d.modeStats, sc:d.soloCount, h:[], ev:{},
    g: d.gems||0, k: d.skins||['neon','cream'], s: d.skin||'neon', dl: d.lastDaily||'',
    pl: d.pools||{}, ac: d.achievements||{}, en: d.endings||{},
    br: d.battleRank||null, st: d.streak||0, stc: d.streakClaimed||[],
    ca: d.career||null, rk: d.rank||null, cg: d.careerGrowth||null,
    tr: d.traitSeen||{}, wk: (d.discography||[]).slice(0, 30), rv: d.rivalries||{},
    cd: d.challengeDone||{}, cc: d.challengeClaimed||{}, lb: d.leaderboard||{},
  };
  (d.history||[]).forEach(h=>{
    c.h.push([h.date, h.mode, h.difficulty, h.score, h.days, h.solo||'', h.nonDefault?1:0,
      h.dims ? [Math.round(h.dims.fameS*10)/10, Math.round(h.dims.skillS*10)/10, Math.round(h.dims.stateS*10)/10, Math.round(h.dims.fanS*10)/10, Math.round(h.dims.wealthS*10)/10] : null]);
  });
  CHOICE_EVENTS.forEach((ev, idx)=>{ const s = d.eventSeen[evKey(idx)]; if(s && Array.isArray(s.chosen)) c.ev[idx] = s.chosen; });
  return JSON.stringify(c);
}

export function unCompactSave(c){
  const d = defaultSave();
  d.count = typeof c.count==='number' ? c.count : 0;
  d.modeStats = c.ms || {};
  d.soloCount = c.sc || [0,0,0,0,0,0,0];
  (c.h||[]).forEach(arr=>{
    if(!Array.isArray(arr) || arr.length<5) return;
    d.history.push({
      date: String(arr[0]), mode: String(arr[1]), difficulty: String(arr[2]),
      score: Number(arr[3]), days: Number(arr[4]),
      solo: arr[5] || null, nonDefault: !!arr[6],
      dims: Array.isArray(arr[7]) ? {fameS:arr[7][0], skillS:arr[7][1], stateS:arr[7][2], fanS:arr[7][3], wealthS:arr[7][4]} : null
    });
  });
  d.history = d.history.slice(0, SAVE_HISTORY_MAX);
  Object.entries(c.ev||{}).forEach(([idx, chosen])=>{
    const ev = CHOICE_EVENTS[+idx];
    if(ev && Array.isArray(chosen)) d.eventSeen[evKey(+idx)] = {chosen: chosen};
  });
  /* v1.4.0：钻石与皮肤（旧编号没有这些字段 → 回退到默认值） */
  d.gems = (typeof c.g === 'number' && c.g >= 0) ? Math.floor(c.g) : 0;
  d.skins = Array.isArray(c.k) && c.k.length ? c.k.slice() : ['neon','cream'];
  if(d.skins.indexOf('neon') < 0) d.skins.unshift('neon');
  if(d.skins.indexOf('cream') < 0) d.skins.push('cream');
  d.skin = (typeof c.s === 'string' && d.skins.indexOf(c.s) >= 0) ? c.s : 'neon';
  d.lastDaily = typeof c.dl === 'string' ? c.dl : '';
  if(c.pl && typeof c.pl === 'object') d.pools = c.pl;
  if(c.ac && typeof c.ac === 'object') d.achievements = c.ac;
  if(c.en && typeof c.en === 'object') d.endings = c.en;
  if(c.br && typeof c.br === 'object') d.battleRank = c.br;
  if(typeof c.st === 'number') d.streak = c.st;
  if(Array.isArray(c.stc)) d.streakClaimed = c.stc;
  if(c.ca && typeof c.ca === 'object') d.career = c.ca;
  if(c.rk && typeof c.rk === 'object') d.rank = normalizeRank(c.rk);
  if(c.cg && typeof c.cg === 'object') d.careerGrowth = normalizeCareerGrowth(c.cg);
  if(c.tr && typeof c.tr === 'object') d.traitSeen = c.tr;
  if(Array.isArray(c.wk)) d.discography = c.wk;
  if(c.rv && typeof c.rv === 'object') d.rivalries = c.rv;
  if(c.cd && typeof c.cd === 'object') d.challengeDone = c.cd;
  if(c.cc && typeof c.cc === 'object') d.challengeClaimed = c.cc;
  if(c.lb && typeof c.lb === 'object') d.leaderboard = c.lb;
  return migrateSave(d);
}

export function encodeSaveCode(){
  try{
    const json = compactSave(mut.saveData);
    const bytes = new TextEncoder().encode(json);
    return CODE_PREFIX + bytesToCode(bytes) + toCheck(hashBytes(bytes));
  }catch(e){ return null; }
}

export function decodeSaveCode(code){
  const t = String(code||'').replace(/\s+/g,'');
  if(!t.startsWith(CODE_PREFIX)) throw new Error('不是存档编号');
  const body = t.slice(1);
  /* v1.0.9-fix：校验段长度不固定（早期版本可能不足 6 位），从长到短遍历尝试，兼容所有已导出编号 */
  for(let checkLen = Math.min(8, body.length-1); checkLen >= 2; checkLen--){
    try{
      const data = body.slice(0, -checkLen), check = body.slice(-checkLen);
      if(!data) continue;
      const bytes = codeToBytes(data);
      const calc = toCheck(hashBytes(bytes));
      /* 兼容早期无补位的校验段（可能不足 6 位）：去掉前导最小字符后再比较一次 */
      const calcRaw = calc.replace(new RegExp('^' + CODE_CHARS[0] + '+'), '') || CODE_CHARS[0];
      if(calc !== check && calcRaw !== check) continue;
      const json = new TextDecoder().decode(bytes);
      const c = JSON.parse(json);
      if(!c || typeof c.count!=='number') throw new Error('数据格式错误');
      return unCompactSave(c);
    }catch(e){ /* 尝试下一个长度 */ }
  }
  throw new Error('校验不通过，可能复制不完整或被改动');
}

/* v1.0.9：编号弹窗打开时隐藏首页（modalRoot 在 home 之前，不隐藏会被全屏首页盖住），关闭时恢复 */
export function closeCodeModal(){
  restoreHomeDisplay();
  closeModal();
}

export function exportCode(){
  /* v1.1.2 修复：原实现在 catch 块外引用块级变量 e（编码失败时 alert 自身抛 ReferenceError，用户看不到提示） */
  let code = null, err = null;
  try{ code = encodeSaveCode(); }catch(e){ code = null; err = e; }
  if(!code){ toast('⚠️ 编码失败：' + ((err && err.message) || '存档数据异常，请先导出存档文件备份'), 'bad'); return; }
  const h = $('home'); if(h) h.style.display='none';
  $('modalRoot').innerHTML = `
  <div class="overlay"><div class="modal">
    <button class="cancel" onclick="closeCodeModal()">✕</button>
    <h2>📋 存档编号</h2>
    <div class="sub">复制下方编号并保存（已忽略空格）。之后在任何设备「输入编号导入」即可还原完整存档（含全部历史）</div>
    <textarea id="codeBox" readonly style="width:100%;height:180px;background:#0d0e1f;color:#8fe0a0;border:1px solid rgba(78,205,196,.4);border-radius:10px;padding:10px;font-size:11px;line-height:1.6;word-break:break-all;font-family:Consolas,monospace">${code}</textarea>
    <div class="btnrow" style="margin-top:10px">
      <button class="restart savebtn" onclick="copyCode()">📋 一键复制编号</button>
      <button class="restart" onclick="closeCodeModal()">完成</button>
    </div>
  </div></div>`;
}

export function copyCode(){
  const ta = document.getElementById('codeBox');
  if(!ta) return;
  ta.focus(); ta.select();
  let ok = false;
  try{
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(ta.value).then(()=>{ toast('✅ 编号已复制！请粘贴到备忘录/云笔记保存'); }).catch(()=>{ try{ ok = document.execCommand('copy'); }catch(e2){} if(ok) toast('✅ 编号已复制！请粘贴到备忘录/云笔记保存'); else toast('复制失败，请手动长按全选复制','bad'); });
      return;
    }
  }catch(e){}
  try{ ok = document.execCommand('copy'); }catch(e){}
  if(ok) toast('✅ 编号已复制！请粘贴到备忘录/云笔记保存');
  else toast('复制失败，请手动长按全选复制','bad');
}

export function importCode(){
  const h = $('home'); if(h) h.style.display='none';
  $('modalRoot').innerHTML = `
  <div class="overlay"><div class="modal">
    <button class="cancel" onclick="closeCodeModal()">✕</button>
    <h2>📥 输入存档编号</h2>
    <div class="sub">粘贴之前导出的编号（自动忽略空格与换行）。导入会覆盖当前存档，建议先导出备份</div>
    <textarea id="codeInput" placeholder="在此粘贴编号…" style="width:100%;height:150px;background:#0d0e1f;color:#cde;border:1px solid rgba(166,108,255,.4);border-radius:10px;padding:10px;font-size:11px;line-height:1.6;word-break:break-all;font-family:Consolas,monospace"></textarea>
    <div class="btnrow" style="margin-top:10px">
      <button class="restart savebtn" onclick="confirmCodeImport()">✅ 确认导入</button>
      <button class="restart" onclick="closeCodeModal()">取消</button>
    </div>
  </div></div>`;
}

export function confirmCodeImport(){
  const ta = document.getElementById('codeInput');
  if(!ta) return;
  try{
    const d = decodeSaveCode(ta.value);
    mut.saveData = d; saveGame();
    closeCodeModal();
    renderSaveBox();
    toast('✅ 编号导入成功！存档已还原');
  }catch(e){
    toast('❌ 无效的存档编号（' + (e.message||'解析失败') + '），请检查是否复制完整', 'bad');
  }
}


export function exportSave(){
  const json = JSON.stringify(mut.saveData);
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent||'');
  if(isIOS){
    const ta = document.createElement('textarea');
    ta.value = json; ta.style.position='fixed'; ta.style.opacity='0';
    document.body.appendChild(ta); ta.focus(); ta.select();
    let copied = false;
    try{ copied = document.execCommand('copy'); }catch(e){}
    ta.remove();
    if(copied) toast('✅ 存档已复制到剪贴板（iOS 请粘贴到备忘录等应用保存）');
    else alert('请手动复制下方存档文本：\n\n'+json);
  } else {
    const a = document.createElement('a');
    a.download = '时代少年团_存档.json';
    a.href = 'data:application/json;charset=utf-8,'+encodeURIComponent(json);
    a.click();
    toast('✅ 存档已导出！');
  }
}

export function importSave(){
  const inp = $('importFile');
  if(inp) inp.click();
}

export function onImportFile(ev){
  const f = ev.target.files[0];
  if(!f) return;
  const r = new FileReader();
  r.onload = ()=>{
    try{
      const d = migrateSave(JSON.parse(r.result));
      if(!d || typeof d.count!=='number') throw new Error('bad');
      mut.saveData = d; saveGame();
      toast('✅ 存档导入成功！');
      renderSaveBox();
    }catch(e){ toast('❌ 存档文件无效','bad'); }
  };
  r.readAsText(f);
  ev.target.value='';
}


/* v1.2.1 的存档与图鉴都在首页内联展开，这里让按钮滚动定位过去 */
export function openSaveMgr(){
  const ov = $('saveOverlay');
  const sheet = $('saveSheet');
  if(!ov || !sheet) return;
  const avg = s => (s && s.n) ? (s.sum/s.n).toFixed(1) : '—';
  const std = mut.saveData.modeStats['标准'], hard = mut.saveData.modeStats['困难默认'];
  const hist = mut.saveData.history.map((h,i)=>
    `<button class="hist-row" data-hist="${i}">
      <span class="hr-score">${esc(String(h.score))}</span>
      <span class="hr-meta">${esc(h.mode)}${h.difficulty!=='标准'?' · '+esc(h.difficulty):''} · ${esc(String(h.days))} 天</span>
      <span class="hr-go">→</span>
    </button>`).join('');

  sheet.innerHTML = `
    <div class="sheet-head">
      <div class="sheet-emoji" style="--ac:var(--cyan)">💾</div>
      <div>
        <div class="sheet-title">存档与战绩</div>
        <div class="sheet-sub">数据保存在本浏览器 localStorage 中，清除缓存会丢失</div>
      </div>
      <button class="sheet-x" id="saveX">✕</button>
    </div>

    <div class="save-stats">
      <div class="ss-cell"><span>游戏次数</span><b class="num">${mut.saveData.count}</b></div>
      <div class="ss-cell"><span>标准均分</span><b class="num">${avg(std)}</b></div>
      <div class="ss-cell"><span>困难均分</span><b class="num">${avg(hard)}</b></div>
      <div class="ss-cell"><span>事件图鉴</span><b class="num">${Object.keys(mut.saveData.eventSeen).length}/${CHOICE_EVENTS.length}</b></div>
    </div>

    <div class="save-section" id="cloudSection"></div>

    <div class="save-section">
      <div class="save-title">📖 图鉴</div>
      <div class="encies">
        <button class="enc-entry" data-encyc="events">📖 事件图鉴<span>${Object.keys(mut.saveData.eventSeen).length}/${CHOICE_EVENTS.length}</span></button>
        <button class="enc-entry" data-encyc="ach">🏅 成就<span>${Object.keys(mut.saveData.achievements||{}).length}/${ACHIEVEMENTS.length}</span></button>
        <button class="enc-entry" data-encyc="end">🏁 结局图鉴<span>${Object.keys(mut.saveData.endings||{}).length}/${ENDINGS.length}</span></button>
      </div>
    </div>

    <div class="save-section">
      <div class="save-title">📋 存档编号（跨设备搬运）</div>
      <div class="save-hint">编号内含全部图鉴、成就与历史记录，可复制粘贴到任何设备还原。</div>
      <div class="save-btns">
        <button class="btn tiny" id="btnExportCode">📋 导出编号</button>
        <button class="btn tiny ghost" id="btnImportCode">📥 输入编号导入</button>
        <button class="btn tiny ghost" id="btnExportFile">📤 导出文件</button>
        <button class="btn tiny ghost" id="btnImportFile2">📁 导入文件</button>
        <input type="file" id="importFile" accept=".json,.txt,application/json,text/plain" style="display:none">
      </div>
    </div>

    <div class="save-section">
      <div class="save-title">📜 最近 ${mut.saveData.history.length} 局结算回顾</div>
      <div class="hist-list">${hist || '<div class="save-hint">暂无结算记录</div>'}</div>
    </div>

    <div class="save-warn">
      📤 导出：桌面端直接下载 .json；iOS 端自动复制文本，粘贴到备忘录后「存储到文件」。<br>
      📥 导入：选择之前保存的 .json / .txt 即可。导入会覆盖当前存档，建议先导出备份。
    </div>`;

  $('saveX').onclick = closeSaveMgr;
  renderCloudSection();                       // ☁️ 云存档区块（注册/登录/同步/冲突对比）
  initCloudSync().catch(()=>{});              // 打开时顺带核对云端版本，发现别处更新即转为冲突提示
  sheet.querySelectorAll('[data-encyc]').forEach(b=>{
    b.onclick = ()=>{ closeSaveMgr(); openEncyc(b.dataset.encyc); };
  });
  sheet.querySelectorAll('[data-hist]').forEach(b=>{
    b.onclick = ()=>{ closeSaveMgr(); showHistory(+b.dataset.hist); };
  });
  const bind = (id, fn)=>{ const n = $(id); if(n) n.onclick = fn; };
  bind('btnExportCode', exportCode);
  bind('btnImportCode', importCode);
  bind('btnExportFile', exportSave);
  bind('btnImportFile2', importSave);
  const imp = $('importFile');
  if(imp) imp.onchange = onImportFile;

  ov.classList.add('show');
}

export function closeSaveMgr(){
  const ov = $('saveOverlay');
  if(ov) ov.classList.remove('show');
  const sheet = $('saveSheet');
  if(sheet) sheet.innerHTML = '';
}

/* ═══════════ 云存档面板的外部能力注入（v1.17.0） ═══════════
   cloudPanel 不直接 import 本文件（避免 persist 内部循环依赖），
   这里把它需要的四件事交给它：写 localStorage、跑迁移、刷新首页卡片、弹 toast。 */
function applyCloudData(data){
  if(!data || typeof data.count !== 'number') return false;
  try{
    const clean = migrateSave(JSON.parse(JSON.stringify(data)));
    localStorage.setItem(SAVE_KEY, JSON.stringify(clean));
    syncAuxiliaryStorage(clean);
    mut.saveData = clean;
    return true;
  }catch(e){ return false; }
}

setCloudHooks({
  toast,
  saveGame,
  applyCloudData,
  normalizeSave(d){ try{ return migrateSave(JSON.parse(JSON.stringify(d))); }catch(e){ return d; } },
  refreshSaveBox: renderSaveBox,
});
