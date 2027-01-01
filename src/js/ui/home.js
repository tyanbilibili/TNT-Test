/* ui/home.js
   首页：模式、难度、开局、壳层
   —— v1.6.1 架构重构从单文件拆出，逻辑与 v1.6.0 一致
*/
import { mut } from '../core/store.js';
import { MEMBERS, state } from '../core/store.js';
import { $, clamp, fmtM, gRnd, makeRng, restoreHomeDisplay, seedToText, textToSeed } from '../core/util.js';
import { MEMBER_DEFS } from '../data/members.js';
import { DEFAULT_DIFF, DIFF_LABEL, DIFF_RANGES } from '../data/progress.js';
import { SKINS, SKIN_BY_ID } from '../data/skins.js';
import { openEncyc } from '../game/event.js';
import { assignTraits, beginWeek, closeModal, journalReset, renderAll, resetMarket, resetMembers, rollWeather } from '../game/play.js';
import { seedBondsFlat } from '../game/bonds.js';
import { openSaveMgr, renderSaveBox, saveGame } from '../persist/save.js';
import { closeSettings, openSettings } from './audio.js';
import { addLog, toast } from './fx.js';
import { closeSkinShop, openSkinShop } from './skin.js';
import { closeTutorial, showTutorial, tutProbe } from './tutorial.js';
import { dailyChallengeOf, decodeChallenge, encodeChallenge, mutationOf, todayKey } from '../data/challenge.js';
import { availableCommissions, commissionOf } from '../data/commissions.js';
import { rankEligibility, rankParameterBonus } from '../data/rank.js';
import { resetOperations } from '../game/operations.js';
import { journalPush } from '../game/journal.js';
import { applyCarryFans, applyCarryToState, peekCarry, takeCarry } from '../game/career.js';
import { applyCareerStartState, careerUnlocks, hasActiveCareerBonus, loadCareerGrowth } from '../persist/careerGrowth.js';
import { openRankPanel } from '../persist/rank.js';
import { openChallengeLeaderboard } from '../persist/leaderboard.js';
import { clearActiveRun, loadActiveRun, restoreActiveRun, saveActiveRun } from '../persist/runSave.js';
import { openCareerGrowthPanel } from './career-growth.js';

/* 超级皮肤首页舞台的开/关。
   它们是 position:fixed 的整屏插画，若游戏内不关掉会穿透面板，
   在数据区留下一片灰色斑块（实拍踩过）。
   v1.9.0：竹林、晴空、春声先至、纸上剧场共用同一套首页舞台开关。 */
const HERO_STAGES = [
  ['skyland',   'skyHero',     'hero-on'],
  ['chunsheng', 'chunHero',    'chun-on'],
  ['paperstage','paperHero',   'paper-on'],
  ['shengxia',  'shengxiaHero','sx-on'],
  ['qiufen',    'qiufenHero',  'qf-on'],
  ['poster',    'posterHero',  'po-on'],
  ['mirror',    'mirrorHero',  'mi-on'],
  ['enamel',    'enamelHero',  'en-on'],
];
function toggleZlinStage(on){
  const curSkin = document.documentElement.getAttribute('data-skin');
  for(const [sid, id, cls] of HERO_STAGES){
    const el = document.getElementById(id);
    if(!el) continue;
    el.classList.toggle(cls, Boolean(on && curSkin === sid));
  }
}

/* 无刷新返回首页（默认自动保存局内断点，也可传入 discard:true 清理已结束对局） */
export function leaveRunToHome(opts = {}){
  if(mut.tlTimer){ clearTimeout(mut.tlTimer); mut.tlTimer = null; }
  mut.tlSteps = [];
  if(opts.save && !state.over && state.seed) saveActiveRun();
  if(opts.discard) clearActiveRun();
  state.executing = false;
  state.eventOpen = false;
  state.battle = null;
  state.battleDone = null;
  document.body.classList.remove('executing');
  closeModal();
  const gameEl = $('game'); if(gameEl) gameEl.style.display = 'none';
  const settleEl = $('settle'); if(settleEl) settleEl.classList.remove('show');
  const battleEl = $('battle'); if(battleEl) battleEl.classList.remove('show');
  const curtainEl = $('curtain'); if(curtainEl) curtainEl.classList.remove('show');
  restoreHomeDisplay();
  toggleZlinStage(true);
  renderHome();
}

/* 回到主页：保存当前局内进度并平滑返回首页（不重载全页、不打断 BGM） */
export function backHome(){
  const saved = !state.over && saveActiveRun();
  leaveRunToHome({ save: false });
  if(saved) toast('💾 本季进度已自动保存，可随时在首页继续', 'good');
}

/* 从断点快照恢复未完赛季 */
export function resumeSavedRun(){
  const snap = loadActiveRun();
  if(!snap){ toast('未找到可继续的赛季存档', 'bad'); renderDailyChallengeBar(); return false; }
  if(!restoreActiveRun(snap)){ toast('存档数据损坏，无法恢复', 'bad'); return false; }
  const homeEl = $('home'); if(homeEl) homeEl.style.display = 'none';
  const gameEl = $('game'); if(gameEl) gameEl.style.display = 'block';
  toggleZlinStage(false);
  const settleEl = $('settle'); if(settleEl) settleEl.classList.remove('show');
  const logEl = $('log'); if(logEl) logEl.innerHTML = '';
  addLog(`📂 已恢复至第 ${state.day} 天进度（${state.mode} · 种子 ${seedToText(state.seed)}，随机序列无缝衔接）`, 'good');
  renderAll();
  toast(`▶️ 已恢复第 ${state.day} 天行程`, 'good');
  return true;
}


export function backToHome(){
  $('modalRoot').innerHTML='';
  restoreHomeDisplay();
  toggleZlinStage(true);
  renderSaveBox();
}


/* 更新公告折叠 */
export function toggleUpd(){
  const b = $('updBody'), a = $('updArrow');
  if(!b) return;
  const open = b.style.display !== 'none';
  b.style.display = open ? 'none' : 'block';
  if(a) a.textContent = open ? '▼' : '▲';
}


/* ================= 启动 ================= */
/* v1.2.0：首页种子输入 —— seedArg() 读取输入框（留空返回 undefined → 真随机） */
export function seedArg(){
  const el = document.getElementById('seedInput');
  const v = el ? String(el.value||'').trim() : '';
  return v || undefined;
}

export function seedRandom(){
  const el = document.getElementById('seedInput');
  if(el) el.value = seedToText((Math.random()*0xFFFFFFFF)>>>0);
}

export function renderHome(){
  const strip = $('idolStrip');
  if(strip) strip.innerHTML = MEMBER_DEFS.map((m,i)=>
    `<span class="idol-pill" style="--mc:${m.color};animation-delay:${(i*0.42).toFixed(2)}s">
      <span class="dot">${m.emoji}</span>${m.name}</span>`).join('');

  /* v1.2.2：视觉沿用 v1.2.3，模式组合与初始资金一律照抄 v1.2.1 */
  const modes = [
    {ico:'🎬', name:'标准模式', brief:'团体运营 · 30 天 · 7 档', featured:true,
     desc:'团体运营 · <b>30 天</b> · 初始资金 <b>8 万</b> · 每天 <b>7 个档期</b>',
     meta:['7 名成员','完整养成体验','排满后出预估'],
     quick:null, go:'开始运营', act:()=>startGame(30, 80000, '标准', seedArg())},
    {ico:'⚡', name:'团体模式', brief:'短局 10~15 天 · 6 万', desc:'<b>10~15 天</b>短局 · 初始资金 <b>6 万</b>',
     meta:['7 名成员','短局快节奏'],
     quick:[['10 天',()=>startGame(10, 60000, '团体', seedArg())],
            ['12 天',()=>startGame(12, 60000, '团体', seedArg())],
            ['15 天',()=>startGame(15, 60000, '团体', seedArg())],
            ['无尽',()=>startGame(Infinity, 60000, '无尽', seedArg())]],
     go:null, act:null},
    {ico:'🎯', name:'单人特训', brief:'1 人 · 每天 3 档', desc:'只管理 <b>1 人</b> · 每天 <b>3 个档期</b>',
     meta:['专注单体养成'],
     quick:[['标准 30 天',()=>startSolo(30, 40000, '特训·标准', seedArg())],
            ['10 天',()=>startSolo(10, 30000, '特训·快速', seedArg())],
            ['12 天',()=>startSolo(12, 30000, '特训·快速', seedArg())],
            ['15 天',()=>startSolo(15, 30000, '特训·快速', seedArg())],
            ['无尽',()=>startSolo(Infinity, 30000, '特训·无尽', seedArg())]],
     go:null, act:null}
  ];
  $('modeGrid').classList.add('mode-grid-3');
  /* ══════════════════════════════════════════════════════════════
     ⚠️ 这段 DOM 结构是所有 10 套皮肤共用的，**不能改**。
     v1.7.1 曾为了晴空首页的光轨排版，把它改成
     「mode-idx + mode-head(名称/副题) + mode-body(描述/meta/天数)」三层包裹，
     结果：竹林 / 围炉 / 其余付费皮肤全部依赖 `.mode-card > .mode-name`
     这类直接子选择器与平铺顺序，结构一变，整个首页全坏（围炉最严重）。
     结论：新皮肤的排版权限只在它自己的 CSS 里，不许动这里。
     ══════════════════════════════════════════════════════════════ */
  $('modeGrid').innerHTML = modes.map((m,i)=>`
    <div class="mode-card ${m.featured?'featured':''}" data-i="${i}">
      <div class="mode-ico">${m.ico}</div>
      <div class="mode-name">${m.name}</div>
      <div class="mode-desc">${m.desc}</div>
      <div class="mode-meta">${m.meta.map(x=>`<span>${x}</span>`).join('')}</div>
      ${m.quick?`<div class="quickdays">${m.quick.map(([t],j)=>`<button class="qdbtn" data-m="${i}" data-q="${j}">${t}</button>`).join('')}</div>`:''}
      ${m.go?`<div class="mode-go">${m.go} <span>→</span></div>`:''}
    </div>`).join('');

  $('modeGrid').querySelectorAll('.mode-card').forEach((card,i)=>{
    if(modes[i].act) card.addEventListener('click', modes[i].act);
  });

  $('modeGrid').querySelectorAll('.qdbtn').forEach(b=>{
    b.onclick = e=>{
      e.stopPropagation();
      const m = modes[+b.dataset.m];
      if(m && m.quick && m.quick[+b.dataset.q]) m.quick[+b.dataset.q][1]();
    };
  });

  renderSoloPicks();
  renderDiffRow();
  renderSaveBox();
  renderDailyChallengeBar();

  /* v1.4.0：首页主题条已替换为「皮肤商店」入口按钮 */
  const btnSkinHome = $('btnSkinHome');
  if(btnSkinHome) btnSkinHome.onclick = ()=>openSkinShop();
  const skbCur = $('skbCur');
  if(skbCur){
    const curSkin = SKIN_BY_ID[mut.saveData.skin || 'neon'] || SKINS[0];
    skbCur.textContent = curSkin.name;
  }
  $('seedRand').onclick = seedRandom;
  $('btnCodexHome').onclick = ()=>openEncyc();
  const saveMgr = $('btnSaveMgr');
  if(saveMgr) saveMgr.onclick = ()=>openSaveMgr();
  const settingsBtn = $('btnSettings');
  if(settingsBtn) settingsBtn.onclick = ()=>openSettings();
  const tutBtn = $('btnTut');
  if(tutBtn) tutBtn.onclick = ()=>showTutorial(true);
}

/* v1.16.0：若有生涯传承包则并入本局开局 */
function applyCarryIfAny(){
  try{
    const pack = takeCarry();
    if(pack) applyCarryToState(pack);
  }catch(e){}
}

/* v1.16.0：每日挑战条（独立节点，不改 mode-grid 共享结构） */
export function renderDailyChallengeBar(){
  const box = $('dailyChallenge');
  if(!box) return;
  let ch = null;
  const growth = loadCareerGrowth();
  const unlocks = careerUnlocks(growth);
  try{ ch = dailyChallengeOf(); }catch(e){ return; }
  const commission = commissionOf(ch.commission);
  const done = !!(mut.saveData.challengeDone && mut.saveData.challengeDone[ch.date]);
  const savedRun = loadActiveRun();
  const resumeHtml = savedRun ? `
    <div class="resume-run-bar" id="resumeRunBar">
      <span class="rr-ico" aria-hidden="true">💾</span>
      <div class="rr-txt">
        <b>继续未完赛季 · DAY ${savedRun.state.day}/${savedRun.state.totalDays === 'INF' ? '∞' : savedRun.state.totalDays}</b>
        <small>${savedRun.state.mode}${savedRun.state.difficulty !== '标准' ? ' · ' + savedRun.state.difficulty : ''} · 💰 ${fmtM(savedRun.state.coins)} · 种子 ${seedToText(savedRun.state.seed)}</small>
      </div>
      <div class="rr-actions">
        <button type="button" class="dc-go" id="btnResumeRun">▶️ 继续本季</button>
        <button type="button" class="dc-copy" id="btnDiscardRun" title="放弃此局断点">放弃</button>
      </div>
    </div>` : '';
  box.innerHTML = `
    ${resumeHtml}
    <div class="dc-inner">
      <span class="dc-ico" aria-hidden="true">🗓️</span>
      <div class="dc-txt">
        <b>${ch.title}</b>
        <small>${ch.desc}</small>
        <small>${commission.icon} ${commission.name} · ${commission.objective}</small>
      </div>
      <button type="button" class="dc-go" id="dcGo">${done ? '再打一局' : '接受挑战 →'}</button>
      <button type="button" class="dc-copy" id="dcCopy" title="复制分享码">复制码</button>
      <button type="button" class="dc-copy" id="dcLeaderboard" title="查看挑战排行榜">🏆 排行榜</button>
      <button type="button" class="dc-copy" id="dcRank" title="查看单机段位">🎖️ 段位</button>
      <button type="button" class="dc-copy" id="dcCareer" title="查看公司成长">🏢 公司</button>
    </div>
    <details class="commission-chooser">
      <summary>经纪人委托与分享码</summary>
      ${availableCommissions(unlocks).map(c => `<div class="commission-choice">
        <b>${c.icon} ${c.name}</b>
        <small>${c.objective} 启动资金 ${fmtM(c.coins)}。</small>
        <div class="ops-actions">
          <button type="button" class="dc-copy" data-commission="${c.id}" data-days="${c.days}">玩 ${c.days} 天短局</button>
          <button type="button" class="dc-copy" data-commission="${c.id}" data-days="30">加入 30 天赛季</button>
        </div>
      </div>`).join('')}
      <form id="commissionCodeForm" class="commission-code">
        <label for="commissionCode">分享码</label>
        <input id="commissionCode" placeholder="TNT2/TNT3-…" maxlength="40" required>
        <button type="submit" class="dc-copy">开局</button>
      </form>
    </details>`;
  const go = $('dcGo');
  if(go) go.onclick = ()=>{
    const seedInput = $('seedInput');
    if(seedInput) seedInput.value = seedToText(ch.seed);
    startCommissionRun(ch, {code:ch.code, date:ch.date, seed:ch.seed, mutation:ch.mutation});
    journalPush({ kind:'challenge', icon:'🗓️', text:`接受每日挑战 ${ch.code}`, ok:true });
  };
  const cp = $('dcCopy');
  if(cp) cp.onclick = ()=>{
    const code = encodeChallenge(ch.seed, ch.days, ch.mode, ch.commission, ch.mutation);
    try{
      if(navigator.clipboard && navigator.clipboard.writeText){
        navigator.clipboard.writeText(code).then(()=>toast('📋 分享码已复制：'+code), ()=>toast('分享码：'+code));
      } else toast('分享码：'+code);
    }catch(e){ toast('分享码：'+code); }
  };
  const lb = $('dcLeaderboard');
  if(lb) lb.onclick = ()=>openChallengeLeaderboard(todayKey(), '每日挑战排行榜');
  const rk = $('dcRank');
  if(rk) rk.onclick = ()=>openRankPanel();
  const cr = $('dcCareer');
  if(cr) cr.onclick = ()=>openCareerGrowthPanel();
  const resumeBtn = $('btnResumeRun');
  if(resumeBtn) resumeBtn.onclick = ()=>resumeSavedRun();
  const discardBtn = $('btnDiscardRun');
  if(discardBtn) discardBtn.onclick = ()=>{
    clearActiveRun();
    toast('已清除未完赛季断点');
    renderDailyChallengeBar();
  };
  box.querySelectorAll('[data-commission]').forEach(button => {
    button.onclick = () => startCommissionRun({
      days:Number(button.dataset.days), mode:'标准', seed:seedArg(), commission:button.dataset.commission
    });
  });
  $('commissionCodeForm').onsubmit = event => {
    event.preventDefault();
    const shared = decodeChallenge($('commissionCode').value);
    if(!shared){ toast('分享码无效，请核对后重试'); return; }
    startCommissionRun(shared);
  };
}

function startCommissionRun(run, challenge = null){
  state.difficulty = run.mode;
  state.diff = {...DEFAULT_DIFF};
  const def = commissionOf(run.commission);
  const coins = def?.coins ?? (run.mode === '困难' ? 60000 : 80000);
  const mutId = run.mutation || challenge?.mutation || null;
  startGame(run.days, coins, challenge ? '每日挑战' : def?.name || '种子挑战', run.seed, {
    commission:run.commission, challenge, fixedStart:true,
    mutation:mutId ? mutationOf(mutId) : null,
    rankCode:challenge?.code || run.code || null,
  });
}

export function renderSoloPicks(){
  const box = $('soloPicks');
  if(!box) return;
  box.innerHTML = MEMBER_DEFS.map((m,i)=>
    `<button class="soloPick ${i===mut.soloPick?'on':''}" style="--mc:${m.color}" data-solo="${i}" title="${m.name}">${m.name}</button>`
  ).join('');
  box.querySelectorAll('[data-solo]').forEach(b=>{
    b.onclick = ()=>{ mut.soloPick = +b.dataset.solo; renderSoloPicks(); };
  });
}


/* 把数值夹进当前难度的合法区间（与 v1.2.1 setDifficulty 的夹取行为一致） */
export function clampDiffToRange(d){
  const cfg = DIFF_RANGES[d];
  if(!cfg) return;
  Object.keys(cfg).forEach(k=>{
    const lo = cfg[k][0], hi = cfg[k][1];
    const v = state.diff[k];
    state.diff[k] = (k==='slots'||k==='weatherDays')
      ? Math.round(Math.min(Math.max(v, lo), hi))
      : Math.min(Math.max(v, lo), hi);
  });
}

export function setDifficulty(d){
  const prev = state.difficulty;
  state.difficulty = d;
  /* v1.2.1 行为：切到非标准难度且确实换了档位时，把参数夹进该难度区间 */
  if(d!=='标准' && prev!==d) clampDiffToRange(d);
  renderDiffRow();
}

export function renderDiffRow(){
  const box = $('diffRow');
  if(!box) return;
  box.innerHTML = ['标准','困难','随心所欲'].map(d=>
    `<button class="diffbtn ${state.difficulty===d?'on':''}" data-diff="${d}">${d}</button>`
  ).join('');
  box.querySelectorAll('[data-diff]').forEach(b=>{
    b.onclick = ()=>setDifficulty(b.dataset.diff);
  });
  renderDiffPanel();
}

function runSettings(){
  if(!mut.saveData.settings) mut.saveData.settings = {energySaver:false, reducedFx:false, autoSyncCloud:true, pureRanked:true, useCarry:false};
  return mut.saveData.settings;
}

function updateRankEligBar(panel){
  const bar = panel && panel.querySelector('#rankEligBar');
  if(!bar) return;
  const s = runSettings();
  const carry = peekCarry();
  const useCarry = !s.pureRanked && !!s.useCarry && !!carry;
  const careerActive = !s.pureRanked && hasActiveCareerBonus();
  const elig = rankEligibility({
    difficulty: state.difficulty,
    totalDays: 30,
    solo: null,
    diff: state.diff,
    careerCarry: useCarry,
    careerGrowthApplied: careerActive,
  });
  const bonus = rankParameterBonus(state.diff);
  if(elig.eligible){
    bar.className = 'rank-elig-bar ok';
    bar.innerHTML = `<span>🎖️ <b>30 天团体开局可计排位分</b>${bonus.total ? ` · 当前难度加成 <b>+${bonus.total}%</b>` : ' · 困难基准倍率'}</span>`;
  } else {
    bar.className = 'rank-elig-bar warn';
    bar.innerHTML = `<span>⚠️ <b>当前配置不计段位</b>：${elig.reasons.join('、')}</span>
      <button type="button" class="dc-copy" id="btnAlignRank">一键对齐排位标准</button>`;
    const alignBtn = bar.querySelector('#btnAlignRank');
    if(alignBtn) alignBtn.onclick = () => {
      state.diff.stamMult = Math.max(state.diff.stamMult, DEFAULT_DIFF.stamMult);
      state.diff.moodMult = Math.max(state.diff.moodMult, DEFAULT_DIFF.moodMult);
      state.diff.incomeMult = Math.min(state.diff.incomeMult, DEFAULT_DIFF.incomeMult);
      state.diff.slots = Math.min(state.diff.slots, DEFAULT_DIFF.slots);
      state.diff.costGrow = Math.max(state.diff.costGrow, DEFAULT_DIFF.costGrow);
      state.diff.weatherDays = Math.min(state.diff.weatherDays, DEFAULT_DIFF.weatherDays);
      s.pureRanked = true;
      s.useCarry = false;
      saveGame();
      renderDiffPanel();
      toast('✅ 已对齐纯净排位标准，30 天团体局将计入段位分', 'good');
    };
  }
}

export function renderDiffPanel(){
  const panel = $('diffPanel');
  if(!panel) return;
  const s = runSettings();
  const carry = peekCarry();
  if(state.difficulty==='标准'){
    if(!carry){
      panel.style.display='none'; panel.innerHTML=''; return;
    }
    panel.style.display='block';
    panel.innerHTML = `
      <div class="run-policy-row">
        <label class="rp-check"><input type="checkbox" id="chkUseCarry" ${s.useCarry?'checked':''}>
          <span>📦 带入上季传承包（💰 +${fmtM(carry.coins)} · 粉丝 +${fmtM(carry.fanBase)} · 保留基建班底）</span>
        </label>
      </div>`;
    const cInp = panel.querySelector('#chkUseCarry');
    if(cInp) cInp.onchange = () => { s.useCarry = cInp.checked; saveGame(); };
    return;
  }
  panel.style.display = 'block';
  const cfg = DIFF_RANGES[state.difficulty] || DIFF_RANGES['困难'];
  const keys = ['stamMult','moodMult','incomeMult','slots','costGrow','weatherDays'];
  const title = state.difficulty==='困难'
    ? '⚙️ 难度调节（困难模式专属）'
    : '⚙️ 难度调节（随心所欲模式 · 范围更广）';
  const fmtV = (k,v)=> k==='weatherDays' ? v+' 天'
    : k==='slots' ? v+' 个'
    : v>=10 ? v.toFixed(0)+'x' : (v>=1 ? v.toFixed(1)+'x' : v.toFixed(2)+'x');
  panel.innerHTML = `
    <b class="diff-title">${title}</b>
    ${keys.map(k=>{
      const lo = cfg[k][0], hi = cfg[k][1], step = cfg[k][2];
      return `<div class="diffrow"><span class="dlb">${DIFF_LABEL[k]}</span>
        <input type="range" data-diffkey="${k}" min="${lo}" max="${hi}" step="${step}" value="${state.diff[k]}">
        <span class="dval" data-dval="${k}">${fmtV(k, state.diff[k])}</span></div>`;
    }).join('')}
    <div class="run-policy-row">
      <label class="rp-check"><input type="checkbox" id="chkPureRanked" ${s.pureRanked?'checked':''}>
        <span>🎖️ 纯净排位（暂停公司数值加成与传承包，确保本局计入段位）</span>
      </label>
      ${carry ? `<label class="rp-check ${s.pureRanked?'dim':''}"><input type="checkbox" id="chkUseCarry" ${!s.pureRanked && s.useCarry?'checked':''} ${s.pureRanked?'disabled':''}>
        <span>📦 带入上季传承包（💰 +${fmtM(carry.coins)}，开启后不计段位）</span>
      </label>` : ''}
    </div>
    <div id="rankEligBar" class="rank-elig-bar"></div>
    <div class="diffnote">收益倍率最终乘算，作用于演出收入与涨粉；档期次数仅团体模式生效（单人特训固定 3 档）。成本倍率 p：第 y 天开销 = 基础×(1+p×(y-1))；困难封顶 2 倍，随心所欲无上限。</div>`;
  panel.querySelectorAll('[data-diffkey]').forEach(inp=>{
    inp.oninput = ()=>{
      const k = inp.dataset.diffkey;
      state.diff[k] = (k==='slots'||k==='weatherDays') ? parseInt(inp.value,10) : parseFloat(inp.value);
      const val = panel.querySelector(`[data-dval="${k}"]`);
      if(val) val.textContent = fmtV(k, state.diff[k]);
      updateRankEligBar(panel);
    };
  });
  const pInp = panel.querySelector('#chkPureRanked');
  if(pInp) pInp.onchange = () => {
    s.pureRanked = pInp.checked;
    if(s.pureRanked) s.useCarry = false;
    saveGame();
    renderDiffPanel();
  };
  const cInp = panel.querySelector('#chkUseCarry');
  if(cInp) cInp.onchange = () => {
    s.useCarry = cInp.checked;
    saveGame();
    updateRankEligBar(panel);
  };
  updateRankEligBar(panel);
}


export function startGame(days, coins, mode, seed, options = {}){
  state.solo = options.solo ?? null;
  /* v1.2.0：种子挑战——传 seed 则整局随机序列可复现；不传则用真随机种子并记录 */
  const useSeed = (seed === undefined || seed === null || seed === '') ? ((Math.random()*0xFFFFFFFF)>>>0) : (typeof seed==='number' ? (seed>>>0) : textToSeed(seed));
  state.seed = useSeed;
  mut.gameRng = makeRng(useSeed);
  state.totalDays = days; state.coins = coins; state.mode = mode;
  state.day = 1; state.debt = 0; state.loanDue = null; state.over = false; state.player = 50;
  state.slotCount = (state.solo!=null) ? 3 : (state.difficulty==='标准' ? 7 : state.diff.slots);
  state.noEvt = 0; state.executing = false; state.eventOpen = false;
  state.slots = Array(state.slotCount).fill(null); state.target = null;
  state.holdings = {};
  state.buffs = []; state.stockUp = 0; state.weather = null; state.weatherCountdown = 0;
  state.infra = {studio:0, dorm:0, record:0, venue:0};
  state.week = null;   // v1.2.0：周目标由 beginWeek() 在开局生成
  state.album = {progress:0, releasedDay:null, quality:0};   // v1.2.0：作品发行状态重置
  state.staff = {assistant:false, doctor:false, pr:false};   // v1.2.0：雇佣团队重置
  state.track = {loans:0, hospital:0, weeksWon:0, weeksTotal:0, albums:0, maxInfra:0, content:0, battleWins:0, battleLosses:0};   // v1.2.0 + v1.16.0
  /* v1.5.0：对战状态重置（必须重置，否则上一局用过的对手会残留 → 破坏种子可复现） */
  state.battle = null;
  state.battleUsedTeams = [];
  /* v1.16.0：决策日志 / 羁绊 / 挑战 / 生涯传承 */
  state.journal = [];
  state.bonds = {};
  state.challenge = options.challenge || null;
  state.rankCode = options.rankCode || null;
  state.mutation = options.mutation
    ? (typeof options.mutation === 'string' ? mutationOf(options.mutation) : options.mutation)
    : null;
  state.fixedStart = !!options.fixedStart;
  const s = mut.saveData?.settings || {};
  const pureRanked = options.pureRanked !== undefined
    ? !!options.pureRanked
    : (state.difficulty !== '标准' && !state.fixedStart && s.pureRanked !== false);
  state.pureRanked = pureRanked;
  state.prevSlots = null;
  state.rivals = {};
  state.priceHistory = {};
  mut.focusMember = null;
  resetOperations(options.commission);
  state.careerCarry = null;
  applyCareerStartState(state, {fixedStart:state.fixedStart, pureRanked});
  if(['brand','festival','documentary'].includes(state.commission?.id)) state.careerGrowthApplied = true;
  try{ journalReset(); seedBondsFlat(); }catch(e){}
  resetMarket(); resetMembers();   // v1.1.2：运行时状态统一重置（原为两处内联逐字段重置）
  assignTraits();                  // v1.2.1：每局随机 1~2 个特性（走 gameRng，种子可复现）
  MEMBERS.forEach(m=>{
    /* v1.1.0：初始实力/名气显著随机，让每局开局都不一样 */
    m.skill = clamp(m.baseSkill + (gRnd(15)-7));            // 实力 -7 ~ +7
    m.fame  = clamp(m.baseFame  + (gRnd(11)-5));            // 名气 -5 ~ +5
    m.fans  = Math.max(1000, Math.round(m.baseFans * (0.85 + mut.gameRng()*0.30))); // 粉丝 85%~115%
  });
  /* 生涯传承包只在非固定开局、非纯净排位且玩家主动勾选启用时才消耗并注入 */
  const wantCarry = options.useCarry !== undefined ? !!options.useCarry : !!s.useCarry;
  if(!state.fixedStart && !pureRanked && wantCarry){
    applyCarryIfAny();
    applyCarryFans();
  }
  /* v1.2.2：外壳改为 #home / #game 双容器（视觉层），玩法数值不变 */
  const homeEl = $('home'); if(homeEl) homeEl.style.display = 'none';
  const gameEl = $('game'); if(gameEl) gameEl.style.display = 'block';
  /* 进入游戏即收起首页的超级皮肤舞台：它们是 fixed 整屏插画，
     留着会穿透面板，在数据区留下一片灰斑。
     内嵌式首页场景跟随 #home 自行隐藏。 */
  { const sk = document.getElementById('skyHero'); if(sk) sk.classList.remove('hero-on'); }
  { const cs = document.getElementById('chunHero'); if(cs) cs.classList.remove('chun-on'); }
  { const ps = document.getElementById('paperHero'); if(ps) ps.classList.remove('paper-on'); }
  { const sx = document.getElementById('shengxiaHero'); if(sx) sx.classList.remove('sx-on'); }
  { const qf = document.getElementById('qiufenHero'); if(qf) qf.classList.remove('qf-on'); }
  { const po = document.getElementById('posterHero'); if(po) po.classList.remove('po-on'); }
  { const mi = document.getElementById('mirrorHero'); if(mi) mi.classList.remove('mi-on'); }
  { const en = document.getElementById('enamelHero'); if(en) en.classList.remove('en-on'); }
  $('settle').classList.remove('show');
  $('log').innerHTML='';
  addLog('🎉 欢迎成为时代少年团的经纪人！' ,'good');
  addLog(`📖 ${state.solo!=null?'单人特训·'+MEMBERS[state.solo].name+'：每天 '+state.slotCount+' 个档位':'每天 '+state.slotCount+' 个档期'}：选行动 → 选成员 → 加入流程图，排满后出现🔮预估面板`,'normal');
  addLog('😴 休息先恢复再结算（15%暴击1.5倍）；演出连排消耗递增、个人训练不递增；无档期成员自动休息（半恢复）','warn');
  if(state.difficulty!=='标准') addLog(`🔥 ${state.difficulty}模式：体力消耗×${state.diff.stamMult.toFixed(1)} · 心情消耗×${state.diff.moodMult.toFixed(1)} · 收益×${state.diff.incomeMult>=1?state.diff.incomeMult.toFixed(1):state.diff.incomeMult.toFixed(2)} · 每天 ${state.diff.slots} 档`,'warn');
  addLog('📈 投资市场不占档期，每日波动可随时买卖；收益随实力/名气成长','warn');
  addLog(`🎲 本局种子：${seedToText(state.seed)}（同种子 + 同操作 = 同结果，可分享比拼）`,'warn');
  rollWeather(false);
  beginWeek();   // v1.2.0：生成第 1 周目标
  renderAll();
  saveActiveRun();
  tutProbe('startGame');   // v1.0.10：新手教程操作探测（用户点击模式卡片后自动下一步）
}


export function startSolo(days, coins, mode, seed){
  startGame(days, coins, mode, seed, {solo:mut.soloPick});
}



export function bindShell(){
  const ov = (id, fn)=>{ const n = $(id); if(n) n.addEventListener('click', e=>{ if(e.target===n) fn(); }); };
  ov('addOverlay', ()=>closeModal());
  ov('assetOverlay', ()=>closeModal());
  ov('codexOverlay', ()=>closeModal());
  ov('saveOverlay', ()=>closeModal());
  ov('settingsOverlay', ()=>closeSettings());
  ov('skinOverlay', ()=>closeSkinShop());
  ov('tutOverlay', ()=>closeTutorial());
  ov('confirmOverlay', ()=>closeModal());
  document.addEventListener('keydown', e=>{
    if(e.key!=='Escape') return;
    closeModal();
    closeTutorial();
  });
}



