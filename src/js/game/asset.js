/* game/asset.js
   资产中心：投资、基建、商务、贷款
   —— v1.6.1 架构重构从单文件拆出，逻辑与 v1.6.0 一致
*/
import { mut } from '../core/store.js';
import { ALBUM_NEED, state } from '../core/store.js';
import { $, activeN, actives, clamp, effTxt, esc, fmtM, hasStaff, marketValue } from '../core/util.js';
import { ALBUM_CONCEPTS, INFRA, INFRA_COST, INVEST_ASSETS, PROMO_TIERS, STAFF, investFeeOf } from '../data/economy.js';
import { WEEK_GOALS } from '../data/progress.js';
import { addBuff, finalizeDay, renderAll, weekProgress } from './play.js';
import { addLog, burstConfetti } from '../ui/fx.js';
import { ALBUM_COST, ALBUM_TAIL_DAYS } from '../core/store.js';
import { fmtN } from '../core/util.js';
import { journalPush } from './journal.js';
import { recordDiscographyWork } from '../persist/save.js';
import { saveActiveRun } from '../persist/runSave.js';

export function infraCost(id){ return INFRA_COST[state.infra[id]||0]; }

export function upgradeInfra(id){
  if(state.over || state.executing) return;
  const lvl = state.infra[id]||0;
  if(lvl>=5){ addLog('🏗️ 该设施已满级','warn'); return; }
  const cost = INFRA_COST[lvl];
  if(state.coins < cost){ addLog(`💰 资金不足（需 ${fmtM(cost)}）`,'bad'); return; }
  state.coins -= cost;
  state.infra[id] = lvl+1;
  state.track.maxInfra = Math.max(state.track.maxInfra, state.infra[id]);
  const it = INFRA.find(i=>i.id===id);
  addLog(`🏗️ ${it.emoji}${it.name} 升至 ${state.infra[id]} 级！`,'good');
  try{ journalPush({ kind:'infra', icon:'🏗️', text:`${it.name} 升至 Lv.${state.infra[id]}`, delta:-cost }); }catch(e){}
  renderAll();
  saveActiveRun();
}

export function buyPromo(id){
  if(state.over || state.executing) return;
  const t = PROMO_TIERS.find(x=>x.id===id); if(!t) return;
  if(state.coins < t.cost){ addLog(`💰 资金不足（需 ${fmtM(t.cost)}）`,'bad'); return; }
  state.coins -= t.cost;
  addBuff('fans', t.mult, t.days, `涨粉×${t.mult}`, `${t.emoji} ${t.name}宣发`, true);
  addLog(`📣 宣发投放「${t.name}」：花费 ${fmtM(t.cost)}，${t.days} 天内涨粉×${t.mult}`,'good');
  try{ journalPush({ kind:'promo', icon:'📣', text:`宣发「${t.name}」`, delta:-t.cost }); }catch(e){}
  renderAll();
  saveActiveRun();
}

export function releaseAlbum(conceptId){
  if(state.over || state.executing) return;
  if(state.album.releasedDay != null){ addLog('🎵 本季专辑已发行，等待长尾收益','warn'); return; }
  if(state.album.progress < ALBUM_NEED){ addLog(`🎵 专辑进度不足（${state.album.progress}/${ALBUM_NEED}，需累积训练档期）`,'bad'); return; }
  if(state.coins < ALBUM_COST){ addLog(`💰 制作费不足（需 ${fmtM(ALBUM_COST)}）`,'bad'); return; }
  const concept = ALBUM_CONCEPTS.find(c => c.id === (conceptId || mut.albumConcept)) || ALBUM_CONCEPTS[0];
  const list = actives();
  const avgSkill = Math.round(list.reduce((s,m)=>s+m.skill,0)/list.length);
  const titleIdx = Math.abs(((state.seed || 1) + state.day * 7)) % concept.titles.length;
  const title = concept.titles[titleIdx];
  state.coins -= ALBUM_COST;
  state.album.releasedDay = state.day;
  state.album.quality = avgSkill;
  state.album.concept = concept.id;
  state.album.title = title;
  if(concept.stageBoost) state.album.stageBoostWeek = Math.floor((state.day - 1) / 7);
  state.track.albums++;
  list.forEach(m=>{
    m.fans = Math.min(9999999, m.fans + Math.round(avgSkill*40));
    if(concept.fameBonus) m.fame = clamp(m.fame + concept.fameBonus);
    if(concept.moodBonus) m.mood = clamp(m.mood + concept.moodBonus);
  });
  addLog(`🎵 专辑${title}（${concept.emoji}${concept.name}）正式发行！质量 ${avgSkill} · 制作费 ${fmtM(ALBUM_COST)} · 立即涨粉 ${fmtN(Math.round(avgSkill*40*list.length))}，${ALBUM_TAIL_DAYS} 天内持续产出长尾收益`,'good');
  try{
    journalPush({ kind:'album', icon:'🎵', text:`发行专辑${title}（${concept.name} · 质量 ${avgSkill}）`, delta:-ALBUM_COST, ok:true });
    recordDiscographyWork({ kind:'album', title, concept:concept.name, quality:avgSkill, day:state.day });
  }catch(e){}
  burstConfetti(30);
  renderAll();
  saveActiveRun();
}

/* 每日专辑长尾收益（在日末结算时调用） */
export function albumTailIncome(add){
  if(state.album.releasedDay == null) return;
  const since = state.day - state.album.releasedDay;
  if(since >= ALBUM_TAIL_DAYS) return;
  const q = state.album.quality;
  const concept = ALBUM_CONCEPTS.find(c => c.id === state.album.concept);
  const coins = Math.round(q * 180 * (concept?.tailCoinsMult || 1));
  const fans = Math.round(q * 260 * (concept?.tailFansMult || 1));
  state.coins += coins;
  actives().forEach(m=>{ m.fans = Math.min(9999999, m.fans + Math.round(fans/activeN())); });
  add(()=>addLog(`🎵 专辑${state.album.title||''}长尾热度（${since+1}/${ALBUM_TAIL_DAYS} 天）：+${fmtM(coins)} · 涨粉 +${fmtN(fans)}`,'good'), 300);
}


/* v1.2.0：雇佣团队——一次性投入换长期操作性收益（与基建叠加，构成第二条成长曲线） */
export function hireStaff(id){
  if(state.over || state.executing) return;
  const s = STAFF.find(x=>x.id===id); if(!s) return;
  if(state.staff[id]){ addLog(`👥 ${s.name} 已在小队中`,'warn'); return; }
  if(id==='assistant' && state.solo!=null){ addLog('🧑‍💼 单人特训固定 3 档，不适用专职助理','bad'); return; }   // v1.2.0：单人模式禁用
  if(state.coins < s.cost){ addLog(`💰 资金不足（雇佣 ${s.name} 需 ${fmtM(s.cost)}）`,'bad'); return; }
  state.coins -= s.cost;
  state.staff[id] = true;
  addLog(`🤝 雇佣「${s.emoji} ${s.name}」（${fmtM(s.cost)}）：${s.desc}`,'good');
  if(id==='assistant' && state.solo==null){
    state.slotCount = Math.min(10, state.slotCount + 1);
    state.slots = state.slots.concat([null]);
    addLog(`🧑‍💼 专职助理到岗：每日档期增至 ${state.slotCount} 个`,'good');
  }
  renderAll();
  saveActiveRun();
}

export function openAssets(tab){
  mut.assetTab = tab || 'invest';
  const ov = $('assetOverlay');
  if(ov) ov.classList.add('show');
  renderAssets();
}

export function closeAssets(){
  const ov = $('assetOverlay');
  if(ov) ov.classList.remove('show');
}

export function renderAssets(){
  const sheet = $('assetSheet');
  if(!sheet) return;
  const tabs = [['invest','📈 投资'],['infra','🏗️ 基建'],['biz','🏢 商业运作'],['week','🎯 周目标']];
  sheet.innerHTML = `
    <div class="sheet-head">
      <div class="sheet-emoji" style="--ac:var(--gold)">💼</div>
      <div>
        <div class="sheet-title">资产中心</div>
        <div class="sheet-sub">可用资金 <b class="num">${fmtM(state.coins)}</b> · 持仓 <b class="num">${fmtM(marketValue())}</b> · 总资产 <b class="num">${fmtM(state.coins+marketValue()-state.debt)}</b></div>
      </div>
      <button class="sheet-x" id="assetX">✕</button>
    </div>
    <div class="asset-tabs">${tabs.map(([id,label])=>`<button class="asset-tab ${mut.assetTab===id?'on':''}" data-tab="${id}">${label}</button>`).join('')}</div>
    <div class="asset-body" id="assetBody"></div>`;
  $('assetX').onclick = closeAssets;
  sheet.querySelectorAll('.asset-tab').forEach(b=>{
    b.onclick = ()=>{ mut.assetTab = b.dataset.tab; renderAssets(); };
  });
  const body = $('assetBody');
  if(mut.assetTab==='invest') body.innerHTML = investHtml();
  else if(mut.assetTab==='infra') body.innerHTML = infraHtml();
  else if(mut.assetTab==='biz') body.innerHTML = bizHtml();
  else body.innerHTML = weekHtml();
  bindAssets();
}


function sparkSvg(series, up){
  const pts = Array.isArray(series) && series.length >= 2 ? series : [1, 1];
  const min = Math.min(...pts), max = Math.max(...pts);
  const span = Math.max(1, max - min);
  const coords = pts.map((v, idx) => {
    const x = Math.round((idx / Math.max(1, pts.length - 1)) * 116) + 2;
    const y = Math.round(22 - ((v - min) / span) * 18) + 2;
    return `${x},${y}`;
  }).join(' ');
  const stroke = up ? 'var(--ok)' : 'var(--bad)';
  return `<svg class="inv-spark" viewBox="0 0 120 26" aria-hidden="true"><polyline fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="${coords}"/></svg>`;
}

export function investHtml(){
  const avgFame = Math.round(actives().reduce((s,m)=>s+m.fame,0)/activeN());
  const fameUpChance = Math.round((0.25 + Math.max(0, Math.min(1, (avgFame - 25) / 60)) * 0.65) * 100);
  const cards = INVEST_ASSETS.map(a=>{
    const have = state.holdings[a.id]||0;
    const ch = a.changePct||0;
    const chCls = ch>0?'up':(ch<0?'down':'');
    const hist = (state.priceHistory && state.priceHistory[a.id]) || [a.initPrice, a.price];
    const up = hist[hist.length - 1] >= hist[0];
    const hi = Math.max(...hist), lo = Math.min(...hist);
    return `<div class="inv-card">
      <div class="inv-top">
        <span class="inv-emoji">${a.emoji}</span>
        <div class="inv-info"><b>${esc(a.name)}</b><small>${esc(a.desc)} · 手续费 ${(investFeeOf(a)*100).toFixed(1)}%</small></div>
        <div class="inv-price">
          <b>${fmtM(a.price)}</b>
          <em class="${chCls}">${ch>=0?'+':''}${ch}%</em>
        </div>
      </div>
      <div class="inv-spark-wrap">
        ${sparkSvg(hist, up)}
        <span class="inv-spark-meta">近 ${hist.length} 日 · 低 ${fmtM(lo)} / 高 ${fmtM(hi)}</span>
      </div>
      <div class="inv-op">
        <span class="inv-hold">持有 ${have} 股 · 市值 ${fmtM(have*a.price)}</span>
        <div class="inv-btns">
          <button class="sell" data-trade="${a.id}" data-q="-5">-5</button>
          <button class="sell" data-trade="${a.id}" data-q="-1">-1</button>
          <button data-trade="${a.id}" data-q="1">+1</button>
          <button data-trade="${a.id}" data-q="5">+5</button>
        </div>
      </div>
    </div>`;
  }).join('');
  return `
    <div class="inv-heat ${(state.movieHeat||0)>=0?'up':'down'}">🎬 圈内风向：当前团体均名气 ${avgFame}（影视股看涨倾向 ${fameUpChance}%）${state.movieHeat ? ` · 舆情${state.movieHeat>0?'利好':'利空'} ${Math.abs(state.movieHeat).toFixed(2)}` : ' · 舆情平稳'}</div>
    <div class="inv-grid">${cards}</div>
    <div class="loan-area">
      <div class="loan-head">
        <span>🏦 贷款</span>
        <span class="loan-info">${state.debt>0?`欠款 <b>${fmtM(state.debt)}</b> · 到期 D${state.loanDue}（日息 5%）`:'暂无欠款'}</span>
      </div>
      <div class="loan-btns">
        <button class="btn tiny" data-borrow="20000">借 2 万</button>
        <button class="btn tiny" data-borrow="50000">借 5 万</button>
        <button class="btn tiny" data-borrow="100000">借 10 万</button>
        <button class="btn tiny ghost" data-repay="10000">还 1 万</button>
        <button class="btn tiny ghost" data-repay="0">全额还</button>
      </div>
    </div>`;
}


export function infraHtml(){
  const cards = INFRA.map(i=>{
    const lvl = state.infra[i.id]||0;
    const cost = lvl<5 ? INFRA_COST[lvl] : 0;
    const pct = Math.round(lvl/5*100);
    const eff = Math.round(i.base*lvl*100);
    const effTxt = (i.id==='record'?'演出赚钱 +':i.id==='venue'?'涨粉 +':i.id==='studio'?'训练效果 +':'休息效果 +') + eff + '%';
    return `<div class="infra-card">
      <div class="infra-top">
        <span class="infra-emoji">${i.emoji}</span>
        <div class="infra-info"><b>${esc(i.name)}</b><small>${esc(i.desc)}</small></div>
        <span class="infra-lvl">Lv.${lvl}/5</span>
      </div>
      <div class="infra-bar"><i style="width:${pct}%"></i></div>
      <div class="infra-btns">
        <span class="infra-eff">${effTxt}</span>
        ${lvl<5
          ? `<button class="btn tiny ${state.coins<cost?'off':''}" data-infra="${i.id}">升级 ${fmtM(cost)}</button>`
          : `<span class="infra-max">已满级</span>`}
      </div>
    </div>`;
  }).join('');
  return `<div class="infra-grid">${cards}</div>`;
}


export function bizHtml(){
  const promo = PROMO_TIERS.map(t=>{
    const off = state.coins < t.cost;
    return `<button class="biz-btn ${off?'off':''}" data-promo="${t.id}">
      <b>${t.emoji} ${esc(t.name)}</b>
      <small>${fmtM(t.cost)} · 涨粉×${t.mult}<br>${t.days} 天</small>
    </button>`;
  }).join('');
  const a = state.album;
  const released = a.releasedDay != null;
  const pct = Math.round(a.progress / ALBUM_NEED * 100);
  const tailLeft = released ? Math.max(0, ALBUM_TAIL_DAYS - (state.day - a.releasedDay)) : 0;
  const curConcept = mut.albumConcept || ALBUM_CONCEPTS[0].id;
  const conceptPick = `<div class="album-concepts">${ALBUM_CONCEPTS.map(c => `
    <button type="button" class="ac-btn ${curConcept===c.id?'on':''}" data-concept="${c.id}">
      <b>${c.emoji} ${esc(c.name)}</b>
      <small>${esc(c.desc)}</small>
    </button>`).join('')}</div>`;
  const albumBox = released
    ? `<div class="album-card done">🎵 专辑${esc(a.title||'')}已发行（质量 ${a.quality}）· 长尾剩 ${tailLeft} 天</div>`
    : `<div class="album-card">
        <div class="album-top"><b>🎵 专辑企划进度</b><span>${a.progress}/${ALBUM_NEED}（训练档期累计）</span></div>
        <div class="wbar"><i style="width:${pct}%"></i></div>
        ${conceptPick}
        <button class="btn tiny ${a.progress<ALBUM_NEED||state.coins<ALBUM_COST?'off':''}" data-album="1">按所选企划发行专辑 ${fmtM(ALBUM_COST)}</button>
      </div>`;
  const staff = STAFF.map(s=>{
    const owned = hasStaff(s.id);
    const soloBlock = s.id==='assistant' && state.solo!=null;
    const off = !owned && (state.coins < s.cost || soloBlock);
    return `<button class="staff-card ${owned?'owned':''} ${off?'off':''}" ${owned||soloBlock?'disabled':''} data-staff="${s.id}">
      <span class="sc-main">${s.emoji} ${esc(s.name)}
        ${owned?'<b class="sc-on">已雇佣</b>':soloBlock?'<b class="sc-off">单人不可用</b>':`<small>${fmtM(s.cost)}</small>`}
      </span>
      <span class="sc-desc">${esc(s.desc)}</span>
    </button>`;
  }).join('');
  return `
    <div class="biz-sec">
      <div class="biz-title">📣 宣发投放（临时涨粉 buff）</div>
      <div class="biz-row">${promo}</div>
    </div>
    <div class="biz-sec">${albumBox}</div>
    <div class="biz-sec">
      <div class="biz-title">👥 雇佣团队</div>
      <div class="staff-col">${staff}</div>
    </div>`;
}


/* 周目标：惩罚口径与 v1.2.1 完全一致（达成 +4 评分、未达成 -3 且全员心情 -5） */
export function weekHtml(){
  const w = state.week;
  if(!w) return '<div class="pred-empty">本周尚未开始考核</div>';
  const goal = WEEK_GOALS.find(g=>g.id===w.goalId) || WEEK_GOALS[0];
  const wp = weekProgress();
  const pct = Math.round((wp?wp.pct:0)*100);
  const left = Math.max(0, 7 - ((state.day-1) % 7) - (state.slots.every(Boolean)?1:0));
  const done = wp && wp.done;
  const curTxt = goal.type==='coins' ? fmtM(wp?wp.cur:0) : fmtN(wp?wp.cur:0);
  const tgtTxt = goal.type==='coins' ? fmtM(goal.target) : fmtN(goal.target);
  return `<div class="week-detail">
    <div class="wd-head">
      <span class="wd-idx">第 ${w.idx+1} 周</span>
      <span class="wd-badge ${done?'ok':''}">${done?'已达成 ✅':`剩 ${left} 天`}</span>
    </div>
    <div class="wd-title">🎯 ${esc(goal.label)}</div>
    <div class="wd-desc">${esc(goal.desc)}</div>
    <div class="wd-progress">
      <div class="wbar big"><i style="width:${pct}%"></i></div>
      <div class="wd-nums"><b>${curTxt}</b> / ${tgtTxt} ${goal.unit} <span>（${pct}%）</span></div>
    </div>
    <div class="wd-note">达成：经纪人评分 +4，2 天内演出赚钱 ×1.2　未达成：评分 -3，全员心情 -5</div>
  </div>`;
}


export function bindAssets(){
  const body = $('assetBody');
  if(!body) return;
  body.querySelectorAll('[data-trade]').forEach(b=>{
    b.onclick = ()=>investTrade(b.dataset.trade, +b.dataset.q);
  });
  body.querySelectorAll('[data-borrow]').forEach(b=>{
    b.onclick = ()=>borrow(+b.dataset.borrow);
  });
  body.querySelectorAll('[data-repay]').forEach(b=>{
    b.onclick = ()=>repay(+b.dataset.repay);
  });
  body.querySelectorAll('[data-infra]').forEach(b=>{
    b.onclick = ()=>upgradeInfra(b.dataset.infra);
  });
  body.querySelectorAll('[data-promo]').forEach(b=>{
    b.onclick = ()=>buyPromo(b.dataset.promo);
  });
  body.querySelectorAll('[data-concept]').forEach(b=>{
    b.onclick = ()=>{ mut.albumConcept = b.dataset.concept; renderAssets(); };
  });
  const albumBtn = body.querySelector('[data-album]');
  if(albumBtn) albumBtn.onclick = ()=>releaseAlbum(mut.albumConcept);
  body.querySelectorAll('[data-staff]').forEach(b=>{
    b.onclick = ()=>{ if(!b.disabled) hireStaff(b.dataset.staff); };
  });
}

/* ================= 资金 / 投资 ================= */
export function borrow(amt){
  if(state.over || state.executing) return;
  if(state.debt>0){ addLog('🏦 已有欠款，必须先还清才能再次借贷！（贷款分 2万/5万/10万 三档）','bad'); return; }
  state.debt += amt; state.coins += amt;
  state.track.loans++;
  state.loanDue = state.day + 5;
  addLog(`🏦 借款 ${fmtM(amt)}，日息 5% · 必须还清后才能再借，第 ${state.loanDue} 天结算前未还清直接破产！`,'warn');
  try{ journalPush({ kind:'loan', icon:'🏦', text:`借款 ${fmtM(amt)}（D${state.loanDue} 到期）`, delta:amt, day:state.day }); }catch(e){}
  renderAll();
  saveActiveRun();
}

export function repay(amt){
  if(state.over || state.executing) return;
  if(state.debt<=0){ addLog('✅ 暂无欠款','normal'); return; }
  if(amt===0) amt = Math.min(state.coins, state.debt);
  if(state.coins < amt || amt<=0){ addLog('💸 资金不足，无法还款','bad'); return; }
  state.coins -= amt; state.debt -= amt;
  if(state.debt<=0){ state.loanDue=null; addLog(`💳 已还清全部贷款！剩余资金 ${fmtM(state.coins)}`,'good'); }
  else { addLog(`💳 还款 ${fmtM(amt)}，剩余欠款 ${fmtM(state.debt)}（到期 D${state.loanDue}）`,'good'); }
  renderAll();
  saveActiveRun();
}

export function investTrade(assetId, delta){
  if(state.over || state.executing) return;
  const a = INVEST_ASSETS.find(x=>x.id===assetId);
  const qty = Math.abs(delta);
  const feeRate = investFeeOf(a) * (state.careerEffects?.investmentFeeMult || 1);        // v1.2.0 + 公司投资风控减免
  if(delta>0){
    const gross = a.price*qty;
    const fee = Math.max(1, Math.round(gross*feeRate));
    const cost = gross + fee;
    if(state.coins < cost){ addLog(`💰 资金不足（含手续费 ${fmtM(fee)}，共需 ${fmtM(cost)}）`,'bad'); return; }
    state.coins -= cost;
    state.holdings[assetId] = (state.holdings[assetId]||0)+qty;
    addLog(`📈 买入 ${a.emoji}${a.name} ${qty} 股（${fmtM(gross)} + 手续费 ${fmtM(fee)}）`,'good');
  } else {
    const have = state.holdings[assetId]||0;
    if(have <= 0){ addLog('⚠️ 没有持仓，无法卖出','bad'); return; }
    const sell = Math.min(have, qty);       // 持仓不足时卖出全部（v1.0.2-fix1）
    const gross = a.price*sell;
    const fee = Math.max(1, Math.round(gross*feeRate));
    state.holdings[assetId] = have - sell;
    state.coins += gross - fee;
    addLog(`📉 卖出 ${a.emoji}${a.name} ${sell} 股（+${fmtM(gross)} - 手续费 ${fmtM(fee)}）`,'warn');
  }
  renderAll();
  saveActiveRun();
}

/* 每日股价波动（在 finalizeDay 结算后更新）v1.0.2-fix1：稳健稳赚1%/黄金看涨中波动/影视随热度/科技±10~20% */
export function updatePrices(){
  const report=[];
  /* v1.1.2 修复：stockUp 递减原写在 forEach 内（4 支股票一天递减 4 次，且首支 safe 又被排除），
     导致「明天股市必涨」特效永远无法生效；改为整轮结束后递减一次 */
  const stockUp = state.stockUp>0;
  const heat = state.movieHeat || 0;    // v1.2.0：事件舆情，-1 利空 ~ +1 利好（每日衰减）
  INVEST_ASSETS.forEach(a=>{
    let change;
    if(a.id==='safe'){
      change = 0.004;                                       // v1.2.0 再平衡：稳赚 1% → 0.4%（扣费后已非最优解）
    } else if(a.id==='gold'){
      change = 0.02 + (mut.gameRng()*2-1)*a.vol;            // 黄金：总体看涨 + 中等波动
    } else if(a.id==='movie'){
      const avgFame = actives().reduce((s,m)=>s+m.fame,0)/activeN();
      const fameHeat = Math.max(0, Math.min(1, (avgFame-25)/60));   // 团体热度 0~1（名气 25→0, 85+→1）
      if(mut.gameRng() < 0.25 + fameHeat*0.65){             // 上涨概率 25% → 90%
        change = Math.abs((mut.gameRng()*2-1)*a.vol) + fameHeat*0.08;
      } else {
        change = -(mut.gameRng()*a.vol*0.8);
      }
      change += heat*0.12;                                  // v1.2.0：舆情直接叠加（利好最多 +12%，利空最多 -12%）
    } else {                                                // tech：下跌 -8%~-16%，上涨 +10%~+20%
      change = mut.gameRng()<0.5 ? -(0.08 + mut.gameRng()*0.08) : (0.10 + mut.gameRng()*0.10);
    }
    if(stockUp && a.id!=='safe') change = Math.abs(change)*0.5;   // 明天股市必涨（涨幅减半）
    const np = Math.max(10, Math.round(a.price*(1+change)));
    a.prevPrice = a.price;
    a.price = np;
    a.changePct = Math.round((np/a.prevPrice-1)*100);
    if(!state.priceHistory || typeof state.priceHistory !== 'object') state.priceHistory = {};
    const h = state.priceHistory[a.id] || [a.prevPrice];
    h.push(np);
    state.priceHistory[a.id] = h.slice(-10);
    report.push(`${a.emoji}${a.name} ${a.changePct>=0?'+':''}${a.changePct}%`);
  });
  if(stockUp) state.stockUp--;      // v1.1.2：整轮波动结束后才消耗「明天股市必涨」
  /* v1.2.0：舆情每日衰减，避免长期锁定单边行情 */
  if(heat !== 0){
    state.movieHeat = Math.abs(heat) <= 0.25 ? 0 : +(heat*0.6).toFixed(2);
    report.push(`🎬 舆情${heat>0?'利好':'利空'}（剩 ${Math.abs(state.movieHeat).toFixed(2)}）`);
  }
  addLog(`📊 投资日报：${report.join('　')}`,'warn');
}

