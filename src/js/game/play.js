/* game/play.js
   核心玩法：成员、行动、周目标、时间线
   —— v1.6.1 架构重构从单文件拆出，逻辑与 v1.6.0 一致
*/
import { mut } from '../core/store.js';
import { MEMBERS, SPEED_FACTOR, state } from '../core/store.js';
import { $, activeN, actives, buffMult, clamp, effHtml, effTxt, esc, fmtM, gRnd, marketValue, memberDayActs as _memberDayActs, perfMult, rnd, seedToText, statBar, synergyOf } from '../core/util.js';
import { saveActiveRun } from '../persist/runSave.js';
import { ACTIVITIES, GRP, REST, TRAIN } from '../data/activities.js';
import { INVEST_ASSETS, WEATHERS } from '../data/economy.js';
import { MEMBER_DEFS, TRAITS, TRAIT_BY_ID } from '../data/members.js';
import { STATUS_PAIRS, WEEK_GOALS } from '../data/progress.js';
import { SKINS, SKIN_BY_ID } from '../data/skins.js';
import { openAssets, renderAssets, updatePrices } from './asset.js';
import { canScheduleProduction, makeSeriesDecision, startSeries } from './operations.js';
import { createStagePlan } from './stage-plan.js';
import { operationsHtml, stagePlanHtml } from '../ui/operations.js';
import { openBattle } from './battle.js';
import { settleDayEnd, settleFinal, settleMemberSlot, settleSlot, settleWeek } from './settle.js';
import { addLog, showCurtain, toast } from '../ui/fx.js';
import { backHome, startGame } from '../ui/home.js';
import { openSkinShop } from '../ui/skin.js';
import { tutProbe } from '../ui/tutorial.js';
import { fmtN } from '../core/util.js';
import { journalPush as _journalPush, journalReset as _journalReset } from './journal.js';
import { bumpBonds, memberBondMult, resetBonds, seedBondsFlat, dayBondSummary } from './bonds.js';

/* v1.16.0：对外转出日志/羁绊，避免 battle/settle 循环 import journal 直连 */
export const journalPush = _journalPush;
export const journalReset = _journalReset;
function requireBonds(){ return { dayBondSummary }; }

export function resetMembers(){
  MEMBERS.forEach((m,i)=>{
    const d = MEMBER_DEFS[i];
    m.stamina=100; m.mood=100; m.hospital=false; m.moodHit=false;
    m.skill=d.baseSkill; m.fame=d.baseFame; m.fans=d.baseFans;
  });
}


export function assignTraits(){
  MEMBERS.forEach(m=>{
    const pool = TRAITS.slice();
    const n = gRnd(2) === 0 ? 1 : 2;          // 1 或 2 个
    const picked = [];
    for(let i=0;i<n && pool.length;i++){ picked.push(pool.splice(gRnd(pool.length),1)[0].id); }
    m.traits = picked;
  });
}

/* v1.1.2：行情运行时字段统一在此重置（原在 startGame 内联逐字段重置） */
export function resetMarket(){
  state.priceHistory = {};
  INVEST_ASSETS.forEach(a=>{
    a.price=a.initPrice; a.prevPrice=a.initPrice; a.changePct=0;
    state.priceHistory[a.id] = [a.initPrice];
  });
  state.movieHeat = 0;
}


export function rollWeather(silent){
  state.weather = rnd(WEATHERS);
  state.weatherCountdown = state.diff.weatherDays || 8;
  if(!silent) addLog(`🌦️ 天气变化：${state.weather.emoji} ${state.weather.name}`,'warn');
}

export function weatherTick(){
  if(!state.weather) return;
  state.weather.effects.forEach(e=>{
    if(e.tick && e.type==='mood')    actives().forEach(m=>m.mood=clamp(m.mood+e.tick));
    if(e.tick && e.type==='stamina') actives().forEach(m=>m.stamina=clamp(m.stamina+e.tick));
  });
  state.weatherCountdown--;
  if(state.weatherCountdown<=0) rollWeather(false);
}


export function rollStatus(pairIdx){
  if(mut.gameRng() > 0.65) return null;                  // 65% 概率触发状态（v1.2.0：走可播种 gameRng）
  const pair = STATUS_PAIRS[pairIdx];
  return mut.gameRng() < 0.5 ? pair.good : pair.bad;      // 一体两面，只出一个
}


/* ===== 暂时性 buff 系统（v1.0.5） =====
   type: income 演出赚钱 / fans 涨粉 / cost 活动成本 / train 训练效果 / rest 休息效果 */
export function addBuff(type, value, days, label, name, ready){
  state.buffs.push({type, value, days, label, name: name||label, ready: ready!==false});
  /* v1.0.8：暴击产生的状态在日志中显示状态名；普通事件 buff 保持原格式 */
  addLog(name ? `✨ 状态「${name}」生效：${label}（持续 ${days} 天）` : `✨ 获得临时效果：${label}（持续 ${days} 天）`,'good');
}

/* v1.0.8：暴击状态——同步加入（参与当天后续结算与当天结束时倒数），日志延迟显示。
   ⚠️ 修复：不能用 executeDay 的局部 add（会 ReferenceError 导致结算卡死），改用全局 setTimeout */
export function grantStatus(st){
  state.buffs.push({type:st.type, value:st.value, days:st.days, label:st.label, name:st.name, ready:true});
  setTimeout(()=>addLog(`✨ 状态「${st.name}」生效：${st.label}（持续 ${st.days} 天）`,'good'), 250);
}

export function tickBuffs(){
  /* v1.0.8：剩余天数语义——已参与当天结算的状态当天结束开始倒数（暴击）；
     当天结算后才获得的状态（如突发事件）次天才开始倒数 */
  state.buffs = state.buffs.filter(b=>{
    if(b.ready===false){ b.ready = true; }   // 获得当天不消耗，次日才开始倒数
    else { b.days--; }
    return b.days>0;
  });
}

/* 一次性特殊效果 */
export function applySpecial(s){
  if(s==='avgAll'){                       // 全员体力/心情/实力/名气取均值
    const list = actives();
    ['stamina','mood','skill','fame'].forEach(k=>{
      const avg = Math.round(list.reduce((x,m)=>x+m[k],0)/list.length);
      list.forEach(m=>m[k]=clamp(avg));
    });
  } else if(s==='avgFans'){               // 粉丝全员取均值
    const avg = Math.max(1000, Math.round(actives().reduce((x,m)=>x+m.fans,0)/activeN()));
    actives().forEach(m=>m.fans=avg);
  } else if(s==='coinsDouble'){ state.coins = Math.round(state.coins*2); }
  else if(s==='coinsHalf'){ state.coins = Math.round(state.coins/2); }
  else if(s==='stockUp'){ state.stockUp = 1; }
  else if(s==='healAll'){ actives().forEach(m=>{ m.stamina=100; m.mood=100; m.hospital=false; }); }
  else if(s==='fameBoost'){ actives().forEach(m=>m.fame=clamp(m.fame+8)); }
  else if(s==='skillBoost'){ actives().forEach(m=>m.skill=clamp(m.skill+5)); }
}

/* 沿用 core/util.js 的单一实现，保持对外导出兼容 */
export const memberDayActs = _memberDayActs;

/* 当天每人成本：基础值 ×(1 + costGrow×(day-1))（标准模式恒基础值；困难模式封顶 2 倍，随心所欲无上限） */
export function actCostNow(a){
  const p = state.difficulty!=='标准' ? (state.diff.costGrow||0) : 0;
  let mult = 1 + p*(state.day-1);
  if(state.difficulty==='困难') mult = Math.min(mult, 2);
  return Math.round(a.cost * mult * buffMult('cost') * (state.careerEffects?.costMult || 1));
}


/* ================= 渲染 ================= */
export function renderHeader(){
  const bar = $('topbar');
  if(!bar) return;
  const filled = state.slots.filter(s=>s).length;
  const soloTxt = state.solo!=null ? ' · '+MEMBERS[state.solo].name : '';
  const diffTxt = state.difficulty==='困难' ? ' · 困难' : (state.difficulty==='随心所欲' ? ' · 随心所欲' : '');
  const mutationTxt = state.mutation ? ` · ${state.mutation.icon}${state.mutation.name}` : '';
  const totalTxt = state.totalDays===Infinity ? '∞' : state.totalDays;
  const pct = state.totalDays===Infinity ? Math.min(state.day,100)/100 : state.day/state.totalDays;
  const C = 2*Math.PI*14;
  const endlessSettle = state.totalDays===Infinity && state.day>5 && !state.over;
  const totalFans = MEMBERS.reduce((s,m)=>s+m.fans,0);

  bar.innerHTML = `
    <div class="brand">
      <b>时代少年团经纪人</b>
        <small>${esc(state.mode)} · ${totalTxt}天${esc(soloTxt)}${esc(diffTxt)}${esc(mutationTxt)}</small>
    </div>
    <div class="day-dial">
      <div class="dial-ring">
        <svg width="34" height="34" viewBox="0 0 34 34">
          <circle class="track" cx="17" cy="17" r="14"/>
          <circle class="fill" cx="17" cy="17" r="14"
            stroke-dasharray="${C}" stroke-dashoffset="${C*(1-Math.min(1,pct))}"/>
        </svg>
        <span class="dial-num">${String(state.day).padStart(2,'0')}</span>
      </div>
      <div class="day-txt">
        <b>DAY ${String(state.day).padStart(2,'0')} / ${totalTxt}</b>
        <span>档期 ${filled}/${state.slotCount}</span>
      </div>
    </div>
    <div class="hstat-box"><span class="ico">💰</span><b id="hCoins">${fmtM(state.coins)}</b><span>资金</span></div>
    <div class="hstat-box hide-sm"><span class="ico">💖</span><b id="hFans">${fmtN(totalFans)}</b><span>粉丝</span></div>
    ${state.debt>0?`<div class="hstat-box debt hide-sm"><span class="ico">🏦</span><b id="hDebt">${fmtM(state.debt)}</b><span>欠款${state.loanDue!=null?'·D'+state.loanDue:''}</span></div>`:''}
    <div class="spacer"></div>
    <button class="tool-btn" id="btnAssets" onclick="openAssets()" title="投资 · 基建 · 宣发 · 周目标">
      <span class="tb-ico">💼</span><span class="tb-txt">资产</span>
    </button>
    <button class="tool-btn" onclick="quickRest()" title="给所有空档位安排休息">
      <span class="tb-ico">😴</span><span class="tb-txt">休息</span>
      ${filled<state.slotCount?`<span class="tb-badge">${state.slotCount-filled}</span>`:''}
    </button>
    <button class="tool-btn" onclick="clearSlots()" title="清空今天已排的全部档期">
      <span class="tb-ico">🧹</span><span class="tb-txt">清空</span>
    </button>
    <button class="tool-btn" id="btnTheme" onclick="openSkinShop()" title="皮肤商店">
      <span class="tb-ico">${(SKIN_BY_ID[document.documentElement.getAttribute('data-skin')]||SKINS[0]).emoji}</span>
      <span class="tb-txt">${esc((SKIN_BY_ID[document.documentElement.getAttribute('data-skin')]||SKINS[0]).name)}</span>
    </button>
    <button class="tool-btn" id="btnSettingsGame" onclick="openSettings()" title="游戏设置（音量与显示）">
      <span class="tb-ico">⚙️</span><span class="tb-txt">设置</span>
    </button>
    <button class="tool-btn" onclick="backHome()" title="放弃本局并回到主页">
      <span class="tb-ico">🏠</span><span class="tb-txt">主页</span>
    </button>
    ${endlessSettle?`<button class="tool-btn" onclick="settleFinal()" title="随时结束无尽模式并结算">
      <span class="tb-ico">🏁</span><span class="tb-txt">结算本局</span>
    </button>`:''}
    <button class="btn primary" id="execBtn" onclick="executeDay()" ${state.executing?'disabled':''}>
      <span class="exec-ico">${state.executing?'⏳':'▶'}</span>
      ${state.executing?'执行中…':'执行本日行程'}
      <span class="num" style="opacity:.8">${filled}/${state.slotCount}</span>
    </button>`;
}


/* 成员特性展示：实战触发前保密，首次在结算/事件中触发后即解锁词条说明并永久写入图鉴 */
export function traitsHtml(m){
  const ids = (m && m.traits) || [];
  if(!ids.length) return '';
  const seen = (mut.saveData && mut.saveData.traitSeen) || {};
  return `<div class="traits">${ids.map(id=>{
    const t = TRAIT_BY_ID[id]; if(!t) return '';
    const known = !!seen[id];
    const tip = known ? `${t.name}：${t.desc}` : '特性：实战触发后自动揭秘词条';
    return `<span class="trait ${known?'known':''}" title="${esc(tip)}">${t.icon} ${t.name}${known?' ✓':''}</span>`;
  }).join('')}</div>`;
}


export function renderMembers(){
  const box = $('memberList');
  if(!box) return;
  const list = state.solo!=null ? [state.solo] : MEMBERS.map((_,i)=>i);
  const meta = $('rosterMeta');
  if(meta) meta.textContent = mut.focusMember != null ? `${MEMBERS[mut.focusMember]?.name || ''} 已聚焦` : `${list.length} 人`;
  box.innerHTML = list.map(i=>{
    const m = MEMBERS[i];
    const def = MEMBER_DEFS[i] || {};
    const cnt = state.slots.reduce((n,s)=>n + (s && s.members.indexOf(i)>=0 ? 1 : 0), 0);
    const grpCnt = state.slots.reduce((n,s)=>n + (s && s.members.indexOf(i)>=0 && ACTIVITIES.find(a=>a.id===s.actId).type==='group' ? 1 : 0), 0);
    const fatiguePct = grpCnt>=2 ? Math.round(Math.min((grpCnt-1)*25,150)) : 0;
    const sy = synergyOf(i);
    const focused = mut.focusMember === i;
    const synLine = grpCnt >= 2
      ? `<div class="m-syn rush">🏃 演出连排 ${grpCnt} 档 · 体力消耗 +${fatiguePct}%</div>`
      : (sy.tag && sy.tag !== 'rush' ? `<div class="m-syn ${sy.tag}">🎯 ${sy.note}</div>` : '');
    return `<div class="member ${m.hospital?'hospital':''} ${focused?'focused':''}" style="--mc:${m.color};animation-delay:${(i*0.04).toFixed(2)}s" data-mi="${i}" title="点击聚焦该成员档期，选行动时自动预选">
      <div class="m-avatar">${m.emoji}</div>
      <div class="m-body">
        <div class="m-top">
          <span class="m-name">${m.name}</span>
          ${cnt?`<span class="m-slot-tag">${cnt} 档</span>`:''}
          ${m.hospital?`<span class="m-slot-tag" style="--mc:var(--bad)">住院</span>`:''}
          ${m.mood<30?`<span class="m-slot-tag" style="--mc:var(--gold)">低谷</span>`:''}
          ${m.stamina<15?`<span class="m-slot-tag" style="--mc:var(--bad)">疲劳</span>`:''}
        </div>
        ${def.specialtyLabel ? `<div class="m-role-line"><span class="m-spec-pill">${esc(def.specialtyLabel)}</span><span>${esc(def.role || '')}</span></div>` : ''}
        <div class="m-bars">
          ${statBar('体力','stam',m.stamina)}
          ${statBar('心情','mood',m.mood)}
          ${statBar('实力','skill',m.skill)}
          ${statBar('名气','fame',Math.min(100,m.fame))}
        </div>
        <div class="m-fans">
          <span>❤️ 粉丝</span><span class="fv" data-fans="${i}">${fmtN(m.fans)}</span>
          <span class="m-bonus">吸金 ${Math.round(perfMult(m)*100)}%</span>
        </div>
        ${traitsHtml(m)}
        ${synLine}
        ${(()=>{ try{
          const { dayBondSummary } = requireBonds();
          const bs = dayBondSummary(i);
          if(!bs) return '';
          return `<div class="m-syn bond">💞 ${bs.partner.name} · ${bs.tier.label}（${bs.value}）</div>`;
        }catch(e){ return ''; } })()}
        ${m.mood<30?`<div class="m-syn" style="color:var(--gold)">${m.mood<=0?'心情归零：吸金/吸粉固定 50%':'低谷期：实力/名气表现 ×0.5'}</div>`:''}
      </div>
    </div>`;
  }).join('');
  box.querySelectorAll('.member').forEach(node=>{
    node.onclick = ()=>{
      const i = +node.dataset.mi;
      state.lastMember = i;
      mut.focusMember = (mut.focusMember === i) ? null : i;
      box.querySelectorAll('.member').forEach(el => {
        el.classList.toggle('focused', Number(el.dataset.mi) === mut.focusMember);
      });
      if(meta) meta.textContent = mut.focusMember != null ? `${MEMBERS[mut.focusMember]?.name || ''} 已聚焦` : `${list.length} 人`;
      renderFlow();
    };
  });
}

export function moveSlot(fromIdx, toIdx){
  if(state.executing || state.over) return;
  if(fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= state.slotCount || toIdx >= state.slotCount) return;
  const tmp = state.slots[fromIdx];
  state.slots[fromIdx] = state.slots[toIdx];
  state.slots[toIdx] = tmp;
  renderAll();
  saveActiveRun();
}

export function renderFlow(){
  const box = $('slots');
  if(!box) return;
  const filled = state.slots.filter(s=>s).length;
  const meta = $('planMeta');
  if(meta) meta.textContent = `${filled} / ${state.slotCount} 档`;
  let dragFrom = -1;
  box.innerHTML = state.slots.map((s,i)=>{
    const num = String(i+1).padStart(2,'0');
    if(!s){
      return `<div class="slot empty ${state.target===i?'active':''}" data-si="${i}" title="点击设为插入位置">
        <span class="slot-num">${num}</span>
        <span class="slot-emoji" style="opacity:.28">＋</span>
        <div class="slot-main">
          <div class="slot-title" style="color:var(--ink-3);font-weight:700">空档位</div>
          <div class="slot-sub">点击设为插入位置</div>
        </div>
      </div>`;
    }
    const act = ACTIVITIES.find(a=>a.id===s.actId);
    const typeTxt = act.type==='group' ? '演出' : (act.type==='personal' ? '训练' : '休整');
    const cost = actCostNow(act) * s.members.length;
    const exp = act.risky ? 1.075 : 1;
    const inc = Math.round(s.members.reduce((sum,mi)=>sum + act.money*perfMult(MEMBERS[mi])*exp, 0));
    const memHl = mut.focusMember != null && s.members.includes(mut.focusMember);
    const hlColor = memHl ? MEMBERS[mut.focusMember].color : '';
    const mems = s.members.map(mi=>{
      const m = MEMBERS[mi];
      return `<span class="slot-mem" style="--mc:${m.color}"><i>${m.emoji}</i>${m.name}</span>`;
    }).join('');
    return `<div class="slot ${memHl?'mem-hl':''}" data-si="${i}" data-filled="1" draggable="true" style="--si:${i}${hlColor?`;--mc:${hlColor}`:''}">
      <span class="slot-num">${num}</span>
      <span class="slot-emoji">${act.emoji}</span>
      <div class="slot-main">
        <div class="slot-title">${act.name}<span class="slot-type" style="--ac:${act.ac||'var(--accent)'}">${typeTxt}</span></div>
        <div class="slot-sub"><span class="slot-members">${mems}</span></div>
      </div>
      <div class="slot-nums">
        ${cost?`<span class="slot-cost">-${fmtM(cost)}</span>`:''}
        ${inc?`<span class="slot-inc">+${fmtM(inc)}</span>`:''}
      </div>
      <div class="slot-move">
        <button class="slot-mv" data-mv-up="${i}" title="上移此档" ${i===0?'disabled':''}>▲</button>
        <button class="slot-mv" data-mv-dn="${i}" title="下移此档" ${i===state.slotCount-1?'disabled':''}>▼</button>
      </div>
      <button class="slot-del" data-del="${i}" title="撤销此档">✕</button>
    </div>`;
  }).join('');
  box.querySelectorAll('.slot.empty').forEach(n=>{
    n.onclick = ()=>setTarget(+n.dataset.si);
  });
  box.querySelectorAll('[data-del]').forEach(n=>{
    n.onclick = e=>{ e.stopPropagation(); removeSlot(+n.dataset.del); };
  });
  box.querySelectorAll('[data-mv-up]').forEach(n=>{
    n.onclick = e=>{ e.stopPropagation(); moveSlot(+n.dataset.mvUp, +n.dataset.mvUp - 1); };
  });
  box.querySelectorAll('[data-mv-dn]').forEach(n=>{
    n.onclick = e=>{ e.stopPropagation(); moveSlot(+n.dataset.mvDn, +n.dataset.mvDn + 1); };
  });
  box.querySelectorAll('.slot').forEach(n=>{
    const idx = +n.dataset.si;
    n.addEventListener('dragstart', e=>{
      dragFrom = idx;
      n.classList.add('dragging');
      if(e.dataTransfer){ e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(idx)); }
    });
    n.addEventListener('dragend', ()=>{ n.classList.remove('dragging'); box.querySelectorAll('.drag-over').forEach(el=>el.classList.remove('drag-over')); });
    n.addEventListener('dragover', e=>{ e.preventDefault(); n.classList.add('drag-over'); });
    n.addEventListener('dragleave', ()=>{ n.classList.remove('drag-over'); });
    n.addEventListener('drop', e=>{
      e.preventDefault();
      n.classList.remove('drag-over');
      const from = dragFrom >= 0 ? dragFrom : Number(e.dataTransfer?.getData('text/plain'));
      dragFrom = -1;
      if(Number.isInteger(from) && from >= 0 && from !== idx) moveSlot(from, idx);
    });
  });

  /* 快捷排班工具条（安全挂载在 #slotHint，不触碰 #slots 子节点结构） */
  const hint = $('slotHint');
  if(hint){
    const hasPrev = Array.isArray(state.prevSlots) && state.prevSlots.some(Boolean);
    const dis = state.executing || state.over ? 'disabled' : '';
    hint.innerHTML = `
      <div>点击任意行动卡排期 · 拖拽或点 ▲▼ 可调换顺序${mut.focusMember!=null?` · 当前聚焦：<b>${esc(MEMBERS[mut.focusMember].name)}</b>`:''}</div>
      <div class="slot-tools">
        <button type="button" class="slot-tool-btn" id="btnPrevSlots" ${(!hasPrev || dis)?'disabled':''} title="沿用上一天的排班（自动避开住院成员）">📋 套用昨日</button>
        <button type="button" class="slot-tool-btn" data-preset="money" ${dis} title="优先安排高回报演出，状态偏低者自动休整">💰 冲刺吸金</button>
        <button type="button" class="slot-tool-btn" data-preset="train" ${dis} title="结合本周周榜主题安排声乐/舞蹈训练">🎯 赛前集训</button>
        <button type="button" class="slot-tool-btn" data-preset="recover" ${dis} title="为低体力与低心情成员快速安排休息与调心">😴 状态休整</button>
      </div>`;
    const prevBtn = $('btnPrevSlots');
    if(prevBtn) prevBtn.onclick = ()=>applyPrevDaySlots();
    hint.querySelectorAll('[data-preset]').forEach(b=>{
      b.onclick = ()=>applyQuickPreset(b.dataset.preset);
    });
  }
}


/* 实时增量预估面板（第 1 档起即实时推算资金、属性变化、连排疲劳与红线预警） */
export function renderPredict(){
  const el = $('predict');
  if(!el) return;
  const meta = $('predMeta');
  const filled = state.slots.filter(s=>s).length;
  if(meta) meta.textContent = filled ? `${filled} / ${state.slotCount} 档` : '';
  if(filled === 0 || state.over || state.executing || state.eventOpen){
    el.innerHTML = `<div class="pred-empty">排入第 1 个档期后<br>这里会<b>实时推算</b>资金、属性与风险预警<br><span style="opacity:.6">（含连排疲劳、低谷红线与宅家恢复）</span></div>`;
    return;
  }
  const sim = MEMBERS.map(m=>({...m, traits:(m.traits||[]).slice()}));
  const per = MEMBERS.map(()=>({stamina:0,mood:0,skill:0,fame:0,fans:0}));
  let coins = state.coins;
  let minCoins = coins;
  const counts = new Array(MEMBERS.length).fill(0);
  state.slots.forEach(s=>{
    if(!s) return;
    const act = ACTIVITIES.find(a=>a.id===s.actId);
    if(!act) return;
    s.members.forEach(mi=>{
      counts[mi]++;
      coins -= actCostNow(act);
      if(coins < minCoins) minCoins = coins;
      const r = settleMemberSlot(sim[mi], act, s.members.length, {stable:true, count:counts[mi], synergy:synergyOf(mi), mi, coIdxs:s.members.slice()});
      coins += r.income;
    });
  });
  const restEff = ACTIVITIES.find(a=>a.id==='rest').effects;
  const scheduled = new Set(state.slots.flatMap(s=>s?s.members:[]));
  sim.forEach((p,i)=>{
    if(!scheduled.has(i)){
      p.stamina = clamp(p.stamina + Math.round(restEff.stamina*0.5));
      p.mood    = clamp(p.mood    + Math.round(restEff.mood*0.5));
    }
  });
  sim.forEach((p,i)=>{
    per[i] = {
      stamina: Math.round(p.stamina - MEMBERS[i].stamina),
      mood:    Math.round(p.mood    - MEMBERS[i].mood),
      skill:   Math.round(p.skill   - MEMBERS[i].skill),
      fame:    Math.round(p.fame    - MEMBERS[i].fame),
      fans:    Math.round(p.fans    - MEMBERS[i].fans)
    };
  });

  const list = state.solo!=null ? [state.solo] : MEMBERS.map((_,i)=>i);

  /* 红线预警：住院风险 / 心情跌破 30 永久扣实力名气 -5 / 资金续贷风险 */
  const alerts = [];
  const hospRisk = list.filter(i => sim[i].stamina <= 0).map(i => MEMBERS[i].name);
  const moodDrop = list.filter(i => !MEMBERS[i].moodHit && MEMBERS[i].mood >= 30 && sim[i].mood < 30).map(i => MEMBERS[i].name);
  const lowStam = list.filter(i => sim[i].stamina > 0 && sim[i].stamina <= 15).map(i => MEMBERS[i].name);
  if(hospRisk.length) alerts.push({cls:'bad', txt:`🏥 住院高危：${hospRisk.join('、')} 预计体力归零，日末将送医并扣治疗费！`});
  if(moodDrop.length) alerts.push({cls:'bad', txt:`⚠️ 低谷红线：${moodDrop.join('、')} 心情将跌破 30，触发永久实力/名气 -5！`});
  if(minCoins < 0) alerts.push({cls:'warn', txt:`💳 现金流告急：执行中途资金不足，将触发自动续贷（5% 日息）。`});
  if(lowStam.length) alerts.push({cls:'warn', txt:`🪫 疲劳提醒：${lowStam.join('、')} 结算后体力 ≤ 15，下回合易透支。`});
  const alertsHtml = alerts.length
    ? `<div class="pred-alerts">${alerts.map(a=>`<div class="pred-alert ${a.cls}">${a.txt}</div>`).join('')}</div>`
    : '';

  const rows = list.map(i=>{
    const m = MEMBERS[i], p = per[i], after = sim[i];
    const idle = !scheduled.has(i);
    const dangerTag = after.stamina <= 0 ? `<span class="chip down">🏥 体力0</span>`
      : (after.mood < 30 && m.mood >= 30 ? `<span class="chip down">⚠️ 心情${Math.round(after.mood)}</span>` : '');
    const chips = idle
      ? `<span class="chip">宅家半休</span>${restChip(p)}`
      : dangerTag + [['体力',p.stamina],['心情',p.mood],['实力',p.skill],['名气',p.fame]]
          .filter(([,v])=>v!==0)
          .map(([k,v])=>`<span class="chip ${v>0?'up':'down'}">${k}${v>0?'+':''}${v}</span>`).join('')
        + (p.fans ? `<span class="chip ${p.fans>0?'up':'down'}">粉${p.fans>0?'+':''}${fmtN(p.fans)}</span>` : '');
    return `<div class="pred-row" style="--mc:${m.color}">
      <span class="pav">${m.emoji}</span>
      <div class="pred-info"><span class="pn">${m.name}</span><span class="pd">${chips}</span></div>
    </div>`;
  }).join('');

  const delta = coins - state.coins;
  el.innerHTML = `
    <div class="pred-coins">
      <span class="lb">${filled < state.slotCount ? `增量预估（${filled}/${state.slotCount}档）` : '预计资金'}</span>
      <span class="v ${delta<0?'neg':'pos'}">${fmtM(coins)}</span>
      <span class="chip ${delta>=0?'up':'down'}">${delta>=0?'+':''}${fmtM(delta)}</span>
    </div>
    ${alertsHtml}
    <div class="pred-list">${rows}</div>
    <div class="pred-note">💡 同场人数越多收益越高；同一成员连排多场演出，体力消耗按 <b>每场 +25%</b> 递增。心情跌破 30 将永久扣除实力与名气各 5 点。</div>`;
  function restChip(p){
    const st = Math.round(ACTIVITIES.find(a=>a.id==='rest').effects.stamina*0.5);
    return `<span class="chip up">体力+${st}</span>`;
  }
}


export function renderActs(){
  const tabs = [['group','演出'],['personal','训练'],['rest','休整']];
  const tabsBox = $('actTabs');
  if(tabsBox){
    tabsBox.innerHTML = tabs.map(([k,n])=>`<button class="act-tab ${mut.actTab===k?'on':''}" data-tab="${k}">${n}</button>`).join('');
    tabsBox.querySelectorAll('.act-tab').forEach(b=>{
      b.onclick = ()=>{ mut.actTab = b.dataset.tab; renderActs(); };
    });
  }
  const list = mut.actTab==='group' ? GRP.filter(canScheduleProduction) : (mut.actTab==='personal' ? TRAIN : REST);
  const meta = $('actMeta');
  if(meta) meta.textContent = `${list.length} 项`;
  const grid = $('actGrid');
  if(!grid) return;
  grid.innerHTML = list.map(a=>{
    const cost = actCostNow(a);
    const off = state.coins < cost;
    return `<button class="act-card ${off?'off':''}" data-act="${a.id}" style="--ac:${a.ac||'var(--accent)'}">
      <div class="act-top">
        <span class="act-emoji">${a.emoji}</span>
        <span class="act-name">${a.name}</span>
        <span class="act-cost">${cost?fmtM(cost):'免费'}</span>
      </div>
      <div class="act-desc">${a.desc}${a.risky?' · ⚠️随机':''}</div>
      <div class="act-eff">${effHtml(a)}</div>
      ${a.money>0?`<div class="act-inc">+${fmtM(a.money)} / 人</div>`:''}
    </button>`;
  }).join('');
  grid.querySelectorAll('.act-card').forEach(card=>{
    const a = ACTIVITIES.find(x=>x.id===card.dataset.act);
    card.addEventListener('mousemove', e=>{
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', (e.clientX-r.left)+'px');
      card.style.setProperty('--my', (e.clientY-r.top)+'px');
    });
    card.onclick = ()=>{ if(actCostNow(a) <= state.coins) openAddModal(a.id); else toast('资金不足，先接点赚钱的活吧'); };
  });
}


/* ===== v1.2.0 周目标系统：每 7 天一个考核周期，给"每天独立"的循环加上中期规划 ===== */
export function weekNetWorth(){ return state.coins - state.debt + marketValue(); }

export function weekSnapshot(){
  const list = actives();
  return {
    net:  weekNetWorth(),
    fans: list.reduce((s,m)=>s+m.fans,0),
    skill:list.reduce((s,m)=>s+m.skill,0),
    fame: list.reduce((s,m)=>s+m.fame,0)
  };
}

export function beginWeek(){
  const idx = Math.floor((state.day-1)/7);
  /* 周目标轮换但避免与上周重复，保证节奏有变化 */
  let goal = WEEK_GOALS[(idx*2+1) % WEEK_GOALS.length];
  const lastGoalId = state.week ? state.week.goalId : null;
  if(goal.id===lastGoalId) goal = WEEK_GOALS[(WEEK_GOALS.indexOf(goal)+1) % WEEK_GOALS.length];
  state.week = {idx, goalId:goal.id, start:weekSnapshot(), shows:0, rests:0, resolved:false, stage:createStagePlan(idx)};
  addLog(`🎯 第 ${idx+1} 周目标：${goal.label} · ${goal.desc}`,'warn');
}

export function weekProgress(){
  const w = state.week; if(!w) return null;
  const goal = WEEK_GOALS.find(g=>g.id===w.goalId) || WEEK_GOALS[0];
  const now = weekSnapshot();
  let cur = 0;
  if(goal.type==='coins')      cur = now.net   - w.start.net;
  else if(goal.type==='fans')  cur = now.fans  - w.start.fans;
  else if(goal.type==='skill') cur = now.skill - w.start.skill;
  else if(goal.type==='fame')  cur = now.fame  - w.start.fame;
  else if(goal.type==='shows') cur = w.shows;
  else if(goal.type==='rests') cur = w.rests;
  cur = Math.round(cur);
  return {goal, cur, target:goal.target, pct:clamp(goal.target>0?cur/goal.target:0,0,1), done:cur>=goal.target};
}

/* 统计当日演出/休息场次（供 shows / rests 类周目标计分） */
export function weekCountSlot(act){
  if(!state.week) return;
  if(act.type==='group' && !act.production) state.week.shows++;
  else if(act.type==='rest') state.week.rests++;
}


/* ─—— 今日运势：周目标 + 天气 + 临时效果 ─—— */
export function weekGoalHtml(){
  const wp = state.week && !state.week.resolved ? weekProgress() : null;
  if(!wp) return '<div class="wtag"><span class="chip">本周目标已结算</span></div>';
  const pct = Math.round(wp.pct*100);
  const curTxt = wp.goal.type==='coins' ? fmtM(wp.cur) : fmtN(wp.cur);
  const tgtTxt = wp.goal.type==='coins' ? fmtM(wp.target) : fmtN(wp.target);
  const left = Math.max(0, 7 - ((state.day-1) % 7) - (state.slots.every(Boolean)?1:0));
  return `<div class="wtag ${wp.done?'done':''}">
    <b>🎯 ${wp.goal.label}</b>
    <span class="w-num">${curTxt}/${tgtTxt} ${wp.goal.unit}${wp.done?' ✅':` · 剩 ${left} 天`}</span>
    <span class="wbar"><i style="width:${pct}%"></i></span>
  </div>`;
}

export function renderStatus(){
  const box = $('luckBox');
  if(!box) return;
  const avg = k => actives().reduce((s,m)=>s+m[k],0)/activeN();
  const st = avg('stamina'), md = avg('mood');
  const w = state.weather || {emoji:'🌤️', name:'多云', effects:[]};
  const lvl = st>72&&md>72 ? ['火热','var(--ok)'] : (st>45&&md>45 ? ['平稳','var(--gold)'] : ['警戒','var(--bad)']);

  /* v1.0.8：同名状态聚合成层数（天气除外，可无限叠加） */
  const agg = {};
  state.buffs.forEach(b=>{
    const key = b.name || b.label;
    (agg[key] = agg[key] || []).push(b);
  });
  const buffChips = Object.entries(agg).map(([k,list])=>{
    const days = Math.max(...list.map(b=>b.days));
    const effs = [...new Set(list.map(b=>b.label))].join('；');
    const bad = list.some(b=>(b.type==='cost' && b.value>1) || (b.type!=='cost' && b.value<1));
    return `<span class="chip ${bad?'down':'up'}">${esc(k)}（${list.length}层）（剩${days}天）${effs===k?'':`：${esc(effs)}`}</span>`;
  }).join('');

  box.innerHTML = `
    ${weekGoalHtml()}
    ${state.mutation ? `<div class="luck-weather">
      <div class="lw-emoji">${state.mutation.icon}</div>
      <div class="lw-body">
        <div class="lw-name">挑战变异 · ${esc(state.mutation.name)}</div>
        <div class="lw-desc">${esc(state.mutation.desc)}</div>
      </div>
    </div>` : ''}
    <fieldset class="ops-fieldset" ${state.executing || state.eventOpen || state.week?.resolved || state.over ? 'disabled' : ''}>
      ${operationsHtml()}
      ${stagePlanHtml()}
    </fieldset>
    <div class="luck-weather">
      <div class="lw-emoji">${w.emoji}</div>
      <div class="lw-body">
        <div class="lw-name">${esc(w.name)}（剩${state.weatherCountdown}天）
          <span class="chip" style="color:${lvl[1]};border-color:${lvl[1]};background:transparent">团队${lvl[0]}</span>
        </div>
        <div class="lw-desc">${w.effects.length ? w.effects.map(effTxt).join('；') : '无特殊影响'}</div>
      </div>
    </div>
    <div class="luck-stats">
      <div class="ls-cell"><span>平均体力</span><b class="num">${Math.round(st)}</b></div>
      <div class="ls-cell"><span>平均心情</span><b class="num">${Math.round(md)}</b></div>
    </div>
    <div class="luck-buffs">${buffChips || '<span class="chip" style="opacity:.6">暂无临时效果</span>'}</div>
    <div class="luck-seed">本局种子 <b class="num">${seedToText(state.seed)}</b></div>`;
  const start = $('startSeries');
  if(start) start.onclick = () => { startSeries(); renderAll(); };
  box.querySelectorAll('[data-series]').forEach(button => {
    button.onclick = () => {
      const text = makeSeriesDecision(button.dataset.series);
      if(text) addLog(text, 'warn');
      renderAll();
    };
  });
  const plan = state.week?.stage;
  const toggle = $('toggleStage');
  if(toggle) toggle.onclick = () => { plan.skip = !plan.skip; renderStatus(); };
  box.querySelectorAll('[data-stage-cast]').forEach(button => {
    button.onclick = () => {
      const index = Number(button.dataset.stageCast);
      plan.cast = plan.cast.includes(index) ? plan.cast.filter(i => i !== index) : [...plan.cast, index];
      renderStatus();
      box.querySelector(`[data-stage-cast="${index}"]`)?.focus();
    };
  });
}


export function renderAll(){
  renderHeader();
  renderMembers();
  renderStatus();
  renderFlow();
  renderPredict();
  renderActs();
  const assetOv = $('assetOverlay');
  if(assetOv && assetOv.classList.contains('show')) renderAssets();
}


/* 数值局部刷新：结算过程中只改数字，避免整块重绘导致动画抖动 */
export function updateTopbarNumbers(){
  const hc = $('hCoins'); if(hc) hc.textContent = fmtM(state.coins);
  const hf = $('hFans');  if(hf) hf.textContent = fmtN(MEMBERS.reduce((s,m)=>s+m.fans,0));
  const hd = $('hDebt');  if(hd) hd.textContent = fmtM(state.debt);
}

export function refreshStats(){
  updateTopbarNumbers();
  const box = $('memberList');
  if(!box) return;
  MEMBERS.forEach((m,i)=>{
    const node = box.querySelector(`.member[data-mi="${i}"]`);
    if(!node) return;
    const bars = node.querySelectorAll('.m-stat');
    const vals = [m.stamina, m.mood, m.skill, Math.min(100,m.fame)];
    bars.forEach((b,k)=>{
      const fill = b.querySelector('.bar > i');
      const val = b.querySelector('.val');
      if(fill) fill.style.width = clamp(vals[k],0,100)+'%';
      if(val) val.textContent = Math.round(vals[k]);
    });
    const fv = node.querySelector('.fv');
    if(fv) fv.textContent = fmtN(m.fans);
    node.classList.toggle('hospital', !!m.hospital);
  });
}


/* ================= 档期操作 ================= */
export function setTarget(i){
  if(state.slots[i] || state.executing) return;
  state.target = state.target===i ? null : i;
  renderFlow();
}

export function removeSlot(i){
  if(state.executing) return;
  state.slots.splice(i,1);      // v1.0.9：删除后后续档期自动前移补位
  state.slots.push(null);       // 尾部补空位，保持档期总数不变
  if(state.target===i) state.target=null;
  else if(state.target!=null && state.target>i) state.target--;
  addLog(`🗑️ 撤销了第 ${i+1} 档，后续档期已自动前移`,'warn');
  renderAll();
  saveActiveRun();
}

export function clearSlots(){
  if(state.executing) return;
  state.slots = Array(state.slotCount).fill(null); state.target=null;
  addLog('🗑️ 已清空今日全部安排','warn');
  renderAll();
  saveActiveRun();
}

export function quickRest(){
  if(state.executing) return;
  const empty = state.slots.map((s,i)=>s?null:i).filter(i=>i!==null);
  if(!empty.length){ addLog('⚠️ 今日档期已满','bad'); return; }
  if(state.solo!=null){
    empty.forEach(idx=>{ state.slots[idx]={actId:'rest', members:[state.solo]}; });
  } else {
    const order = MEMBERS.map((m,i)=>i).sort((x,y)=>MEMBERS[x].stamina-MEMBERS[y].stamina);
    empty.forEach((idx,k)=>{ state.slots[idx]={actId:'rest', members:[order[k % order.length]]}; });  // 档位可能多于 7 人，按序循环分配
  }
  state.target=null;
  addLog(`😴 一键休息：已为 ${empty.length} 个体力告急的档位安排休息`,'good');
  renderAll();
  saveActiveRun();
}

/* 快捷工具：一键套用昨日排班（自动过滤住院成员与过期制作项，不超支） */
export function applyPrevDaySlots(){
  if(state.executing || state.over) return;
  if(!Array.isArray(state.prevSlots) || !state.prevSlots.some(Boolean)){
    toast('暂无昨日排班记录'); return;
  }
  const next = Array(state.slotCount).fill(null);
  let budget = state.coins;
  let copied = 0;
  let skipped = 0;
  for(let i = 0; i < Math.min(state.slotCount, state.prevSlots.length); i++){
    const src = state.prevSlots[i];
    if(!src) continue;
    const act = ACTIVITIES.find(a => a.id === src.actId);
    if(!act || !canScheduleProduction(act)){ skipped++; continue; }
    const validMembers = (src.members || []).filter(mi => MEMBERS[mi] && (act.id === 'rest' || !MEMBERS[mi].hospital));
    if(validMembers.length < (act.min || 1)){ skipped++; continue; }
    const cost = actCostNow(act) * validMembers.length;
    if(cost > budget){ skipped++; continue; }
    budget -= cost;
    next[copied++] = { actId: act.id, members: validMembers };
  }
  if(!copied){ toast('昨日排班因成员住院、制作状态或资金限制无法套用', 'bad'); return; }
  state.slots = next;
  state.target = next.findIndex(s => !s);
  if(state.target < 0) state.target = null;
  addLog(`📋 已套用昨日 ${copied} 个档期${skipped ? `（跳过 ${skipped} 个不可用档期）` : ''}`, 'good');
  renderAll();
  saveActiveRun();
}

/* 快捷排班预设：money(冲刺吸金) / train(赛前集训) / recover(状态休整) */
export function applyQuickPreset(kind){
  if(state.executing || state.over) return;
  const pool = state.solo != null ? [state.solo] : MEMBERS.map((_, i) => i);
  const next = Array(state.slotCount).fill(null);
  let budget = state.coins;
  const load = new Array(MEMBERS.length).fill(0);
  const pickHealthy = (n, minStam = 34, minMood = 34) => pool
    .filter(i => !MEMBERS[i].hospital && MEMBERS[i].stamina >= minStam && MEMBERS[i].mood >= minMood)
    .sort((a, b) => (load[a] - load[b]) || ((MEMBERS[b].stamina + MEMBERS[b].mood) - (MEMBERS[a].stamina + MEMBERS[a].mood)))
    .slice(0, n);
  const pickTired = (n, byMood = false) => pool
    .slice()
    .sort((a, b) => (load[a] - load[b]) || (byMood ? MEMBERS[a].mood - MEMBERS[b].mood : MEMBERS[a].stamina - MEMBERS[b].stamina))
    .slice(0, n);

  const stagePrep = state.week?.stage?.venue?.prep || 'vocal';
  for(let si = 0; si < state.slotCount; si++){
    if(kind === 'recover'){
      const lowMood = pool.filter(i => !MEMBERS[i].hospital && MEMBERS[i].mood < 55);
      if(lowMood.length >= 2 && si % 2 === 1){
        const grp = pickTired(Math.min(5, lowMood.length), true);
        next[si] = { actId: 'mood', members: grp };
        grp.forEach(i => load[i]++);
      } else {
        const one = pickTired(1, false);
        next[si] = { actId: 'rest', members: one };
        one.forEach(i => load[i]++);
      }
      continue;
    }

    if(kind === 'train'){
      const healthy = pickHealthy(state.solo != null ? 1 : 7, 28, 32);
      const wantDance = stagePrep === 'dance' || si % 2 === 1;
      const danceAct = ACTIVITIES.find(a => a.id === 'dance');
      const vocalAct = ACTIVITIES.find(a => a.id === 'vocal');
      if(healthy.length && wantDance && actCostNow(danceAct) <= budget){
        const one = healthy.slice(0, 1);
        budget -= actCostNow(danceAct);
        next[si] = { actId: 'dance', members: one };
        one.forEach(i => load[i]++);
      } else if(healthy.length && actCostNow(vocalAct) <= budget){
        const maxAfford = Math.max(1, Math.min(healthy.length, Math.floor(budget / Math.max(1, actCostNow(vocalAct)))));
        const grp = healthy.slice(0, maxAfford);
        budget -= actCostNow(vocalAct) * grp.length;
        next[si] = { actId: 'vocal', members: grp };
        grp.forEach(i => load[i]++);
      } else {
        const one = pickTired(1, false);
        next[si] = { actId: 'rest', members: one };
        one.forEach(i => load[i]++);
      }
      continue;
    }

    /* money：冲刺吸金，优先广告/商演/综艺，确保状态偏低者不透支 */
    const candidates = ['ad', 'com', 'show', 'live'].map(id => ACTIVITIES.find(a => a.id === id)).filter(Boolean);
    const healthy = pickHealthy(state.solo != null ? 1 : 3, 38, 36);
    let placed = false;
    if(healthy.length){
      for(const act of candidates){
        const count = Math.min(act.max, healthy.length);
        const minStamNeed = Math.abs(act.effects.stamina || 0) + 12;
        const fit = healthy.filter(i => MEMBERS[i].stamina >= minStamNeed && load[i] < 2).slice(0, count);
        if(!fit.length) continue;
        const cost = actCostNow(act) * fit.length;
        if(cost <= budget){
          budget -= cost;
          next[si] = { actId: act.id, members: fit.sort((a,b)=>a-b) };
          fit.forEach(i => load[i]++);
          placed = true;
          break;
        }
      }
    }
    if(!placed){
      const one = pickTired(1, false);
      next[si] = { actId: 'rest', members: one };
      one.forEach(i => load[i]++);
    }
  }
  state.slots = next;
  state.target = null;
  const label = kind === 'money' ? '💰 冲刺吸金' : kind === 'train' ? '🎯 赛前集训' : '😴 状态休整';
  addLog(`⚡ 已套用快捷排班「${label}」，可在右侧确认预估后微调`, 'good');
  renderAll();
  saveActiveRun();
}


/* ================= 成员选择弹窗 ================= */
export function openAddModal(actId){
  if(state.over || state.executing) return;
  const act = ACTIVITIES.find(a=>a.id===actId);
  if(!act || !canScheduleProduction(act)) return;
  if(state.solo!=null){
    if(act.id!=='rest' && MEMBERS[state.solo].hospital){
      addLog(`🏥 ${MEMBERS[state.solo].name} 正在住院，今天只能安排休息！`,'bad'); return;
    }
    mut.modal = {actId, picked:new Set([state.solo])};
    confirmAdd();
    return;
  }
  mut.modal = {actId, picked:new Set()};
  if(mut.focusMember != null && (act.id === 'rest' || !MEMBERS[mut.focusMember]?.hospital)){
    mut.modal.picked.add(mut.focusMember);
  } else if(act.type!=='group' && state.lastMember!=null && (act.id === 'rest' || !MEMBERS[state.lastMember]?.hospital)){
    mut.modal.picked.add(state.lastMember);
  }
  renderModal();
  tutProbe('openModal');   // v1.0.10：新手教程操作探测（弹窗打开后自动下一步）
}

export function togglePick(i){
  const act = ACTIVITIES.find(a=>a.id===mut.modal.actId);
  if(act.id!=='rest' && MEMBERS[i].hospital){
    addLog(`🏥 ${MEMBERS[i].name} 正在住院，今天只能安排休息！`,'bad'); return;
  }
  const mx = act.max || 3;
  if(mx===1){
    mut.modal.picked = new Set([i]);
  } else {
    if(mut.modal.picked.has(i)){ mut.modal.picked.delete(i); }
    else {
      if(mut.modal.picked.size>=mx){ addLog(`⚠️ ${act.name} 最多 ${mx} 人同场`,'bad'); return; }
      mut.modal.picked.add(i);
    }
  }
  updateModalPicks();     // v1.0.8：只更新选中状态，不再整弹窗重绘（不闪不跳）
}

/* v1.0.8：局部更新成员选择弹窗的选中状态 / 费用 / 预计收入 */
export function updateModalPicks(){
  const act = ACTIVITIES.find(a=>a.id===mut.modal.actId);
  if(!act) return;
  const mx = act.max || 3;
  const full = mx>1 && mut.modal.picked.size>=mx;
  const total = actCostNow(act) * mut.modal.picked.size;
  MEMBERS.forEach((m,i)=>{
    const chip = $('cm_'+i);
    if(!chip) return;
    const on = mut.modal.picked.has(i);
    const blocked = act.id!=='rest' && m.hospital;
    const dim = blocked || (mx>1 && !on && full);
    chip.classList.toggle('on', on);
    chip.classList.toggle('dim', dim);
  });
  const costEl = $('modalCost');
  if(costEl) costEl.innerHTML = `已选 <b>${mut.modal.picked.size}</b> 人 · 费用 <b style="color:${state.coins>=total?'var(--ok)':'var(--bad)'}">${fmtM(total)}</b>${state.coins>=total?'':`<br><span style="color:var(--bad);font-size:10.5px">资金不足，请减少人数或先赚钱</span>`}`;
  const incEl = $('modalInc');
  if(incEl) incEl.innerHTML = (act.money>0 && mut.modal.picked.size)
    ? `<span class="k">预计收入</span><b style="color:var(--ok)">+${fmtM([...mut.modal.picked].reduce((s,i)=>s+Math.round(act.money*perfMult(MEMBERS[i])*(act.risky?1.075:1)),0))}</b>`
    : '';
  const btn = $('addConfirm');
  if(btn) btn.disabled = !(mut.modal.picked.size >= (act.min || 1) && total<=state.coins);
}

export function renderModal(){
  const act = ACTIVITIES.find(a=>a.id===mut.modal.actId);
  if(!act) return;
  const mx = act.max || 3;
  const full = mx>1 && mut.modal.picked.size>=mx;
  const ov = $('addOverlay');
  if(ov) ov.classList.add('show');

  const chips = MEMBERS.map((m,i)=>{
    const on = mut.modal.picked.has(i);
    const blocked = act.id!=='rest' && m.hospital;
    const dim = blocked || (mx>1 && !on && full);
    const fav = Array.isArray(MEMBER_DEFS[i]?.favActs) && MEMBER_DEFS[i].favActs.includes(act.id);
    return `<button class="chip-mem ${on?'on':''} ${dim?'dim':''}" id="cm_${i}" data-mi="${i}" style="--mc:${m.color}">
      <span class="cm-av">${m.emoji}</span>
      <span class="cm-body">
        <span class="cm-name">${m.name}${fav?' <small style="color:var(--gold)">⭐擅长</small>':''}</span>
        <span class="cm-mini"><span>体<b>${Math.round(m.stamina)}</b></span><span>心<b>${Math.round(m.mood)}</b></span></span>
      </span>
      ${blocked?`<span class="hosp">🏥</span>`:`<span class="cm-check">✓</span>`}
    </button>`;
  }).join('');

  $('addSheet').innerHTML = `
    <div class="sheet-head">
      <div class="sheet-emoji" style="--ac:${act.ac||'var(--accent)'}">${act.emoji}</div>
      <div>
        <div class="sheet-title">${esc(act.name)}</div>
        <div class="sheet-sub">${esc(act.desc)} · 最多 ${mx} 人同场${mx===1?'（单选）':''} · 费用 ${fmtM(actCostNow(act))}/人</div>
      </div>
      <button class="sheet-x" id="addX">✕</button>
    </div>
    <div class="minfo" style="margin-bottom:12px">${effHtml(act)}${act.money>0?`<span class="chip up">预期 +${fmtM(act.money)}/人</span>`:''}</div>
    <div class="pick-grid">${chips}</div>
    <div class="sheet-foot">
      <div class="foot-info" id="modalCost"></div>
      <div class="foot-info" id="modalInc"></div>
      <button class="btn primary" id="addConfirm">确认加入档期 →</button>
    </div>`;
  $('addX').onclick = closeModal;
  $('addConfirm').onclick = confirmAdd;
  $('addSheet').querySelectorAll('.chip-mem').forEach(node=>{
    node.onclick = ()=>togglePick(+node.dataset.mi);
  });
  updateModalPicks();     // v1.0.8：初始同步（默认选中成员时）
}

export function closeModal(){
  /* v1.4.0 修复：原实现只关 addOverlay（选人弹窗），
     完全不管 #modalRoot 里的旧弹窗（存档编号 / 输入编号 / 历史回顾 / 图鉴），
     于是那些弹窗里的「完成」「✕」点了没反应 —— 看起来就是按钮点不动。
     Esc 键和点击遮罩也都走这里，所以一并修复。 */
  const ov = $('addOverlay');
  if(ov) ov.classList.remove('show');
  const sheet = $('addSheet');
  if(sheet) sheet.innerHTML = '';
  const root = $('modalRoot');
  if(root) root.innerHTML = '';
  /* 同步关掉其他可能残留的弹层 */
  ['evOverlay','assetOverlay','codexOverlay','saveOverlay','settingsOverlay','skinOverlay','confirmOverlay'].forEach(id=>{
    const n = $(id); if(n) n.classList.remove('show');
  });
}

export function confirmAdd(){
  const act = ACTIVITIES.find(a=>a.id===mut.modal.actId);
  if(!act || !canScheduleProduction(act) || state.executing || state.over) return;
  if(mut.modal.picked.size < (act.min || 1)){
    addLog(`⚠️ 请至少选择 ${act.min || 1} 名成员`, 'bad');
    return;
  }
  const hosp = [...mut.modal.picked].filter(i=>MEMBERS[i].hospital);
  if(act.id!=='rest' && hosp.length){
    addLog(`🏥 ${hosp.map(i=>MEMBERS[i].name).join('、')} 正在住院，今天只能安排休息！`,'bad'); return;
  }
  const total = actCostNow(act) * mut.modal.picked.size;
  if(state.coins < total){ addLog(`💰 资金不足（需 ${fmtM(total)}），请先借款或换更便宜的行动`,'bad'); return; }
  let idx = state.target;
  if(idx==null || state.slots[idx]) idx = state.slots.findIndex(s=>!s);
  if(idx<0){ addLog(`⚠️ 今日 ${state.slotCount} 个档期已满，可撤销部分安排`,'bad'); return; }
  state.slots[idx] = {actId:act.id, members:[...mut.modal.picked].sort((a,b)=>a-b)};
  addLog(`📌 档期${idx+1} ← ${act.emoji}${act.name}（${mut.modal.picked.size}人参演）`,'normal');
  const next = state.slots.findIndex((s,i)=>i>idx && !s);
  state.target = next>=0?next:null;
  closeModal(); renderAll();
  saveActiveRun();
  tutProbe('slotAdd');     // v1.0.10：新手教程操作探测（档期加入后自动下一步）
}


/* ================= 执行一天（带动画队列） ================= */
export function applyAction(m, eff, mult=1, drainMult=1){
  const sd = eff.stamina||0, md = eff.mood||0;
  const d = state.diff || {stamMult:1, moodMult:1};
  const sMult = (state.difficulty!=='标准' && sd<0) ? d.stamMult : 1;
  const mMood = (state.difficulty!=='标准' && md<0) ? d.moodMult : 1;
  /* 计算结果一律取整，避免困难模式倍率产生小数 */
  m.stamina = clamp(Math.round(m.stamina + (sd<0 ? sd*mult*drainMult*sMult : sd*mult)));
  m.mood    = clamp(Math.round(m.mood    + (md<0 ? md*mult*drainMult*mMood : md*mult)));
  m.skill   = clamp(Math.round(m.skill   + (eff.skill||0)*mult));
  m.fame    = clamp(Math.round(m.fame    + (eff.fame||0)*mult));
}


export function runTimeline(steps){
  clearTimeout(mut.tlTimer); mut.tlTimer = null;
  mut.tlSteps = steps; mut.tlCursor = 0; mut.execSpeed = 1;
  scheduleNext();
}

export function scheduleNext(){
  if(mut.tlCursor >= mut.tlSteps.length){ mut.tlSteps = []; mut.tlTimer = null; return; }
  const [d, fn] = mut.tlSteps[mut.tlCursor];
  mut.tlTimer = setTimeout(()=>{
    mut.tlTimer = null; mut.tlCursor++;
    try{ fn(); }catch(e){ console.error('结算步骤执行出错', e); }
    scheduleNext();
  }, Math.max(0, Math.round(d / (mut.execSpeed * SPEED_FACTOR))));
}

export function cycleExecSpeed(){
  mut.execSpeed = mut.execSpeed>=4 ? 1 : mut.execSpeed*2;      // 1× → 2× → 4× → 1×
  renderHeader();                                   // 刷新顶栏按钮文案
  /* v1.2.2：幕布上的倍速按钮同样要跟着变（原来只更新顶栏，幕布永远显示 1×） */
  const sp = $('curSpeed');
  if(sp) sp.textContent = '⏩ ' + mut.execSpeed + '×';
  addLog(`⏩ 结算动画倍速：${mut.execSpeed}×`,'warn');
}

export function skipDay(){
  if(!mut.tlSteps.length) return;
  clearTimeout(mut.tlTimer); mut.tlTimer = null;
  while(mut.tlCursor < mut.tlSteps.length){                 // 同步执行剩余步骤，保持原有顺序
    const fn = mut.tlSteps[mut.tlCursor][1];
    mut.tlCursor++;
    try{ fn(); }catch(e){ console.error('结算步骤执行出错', e); }
  }
  mut.tlSteps = [];
}


export function executeDay(){
  if(state.over || state.executing) return;
  if(state.slots.some(s=>!s)){ addLog('⚠️ 还有空档未安排，无法执行','bad'); return; }
  /* 记录今日排班快照，次日可一键套用 */
  state.prevSlots = state.slots.map(s => s ? { actId: s.actId, members: s.members.slice() } : null);
  state.executing = true;
  mut.execSpeed = 1;
  document.body.classList.add('executing');   // v1.3.0：执行期间右栏日志提升层级
  renderAll();
  const line = $('execLine'); if(line) line.style.display = 'flex';
  const eb = $('execBar'); if(eb) eb.style.width = '0%';
  const ep = $('execPct'); if(ep) ep.textContent = '0%';
  showCurtain('DAY ' + String(state.day).padStart(2,'0'));
  tutProbe('execDay');     // v1.0.10：新手教程操作探测（执行本日后自动下一步）
  runTimeline(buildDayTimeline());   // v1.1.2：原 240 行主体拆为 buildDayTimeline + settleSlot + settleDayEnd
}


/* 构建当日结算时间轴：全部数值副作用在构建期同步完成，steps 只负责日志/动画排队 */
export function buildDayTimeline(){
  const steps=[]; let t=0;
  const add=(fn,d=280)=>{ steps.push([t,fn]); t+=d; };
  const counts = new Array(7).fill(0);
  mut.__execDone = 0;

  add(()=>addLog(`━━━ 📅 第 ${state.day} 天 行程开始 ━━━`,'warn'),450);

  state.slots.forEach((slot, si)=>{ if(!slot) return; settleSlot(slot, si, add, counts); });   // v1.2.0：防御空档（正常入口 executeDay 已校验，此处兜底）
  settleDayEnd(add);
  return steps;
}


export async function finalizeDay(){
  tutProbe('dayDone');     // v1.0.10：新手教程操作探测（一天结算完成后自动下一步）
  state.executing = false;
  state.day++;
  state.noEvt++;
  if((state.eventChainQueue || []).some(item => item.dueDay <= state.day)) state.noEvt = 2;
  weatherTick();                       // v1.0.5-fix1：天气每日影响与周期刷新
  tickBuffs();                       // v1.0.5：临时效果每日递减
  state.slots = Array(state.slotCount).fill(null);
  state.target = null;
  /* v1.2.0：跨周结算——新的一周开始前先考核上周目标（最后一天也计入） */
  if((state.day-1) % 7 === 0){
    const wp = state.week && !state.week.resolved ? weekProgress() : null;
    settleWeek();
    if(wp) addLog(`📊 第 ${Math.floor((state.day-2)/7)+1} 周收官：${wp.goal.label} ${wp.cur}/${wp.target}`,'warn');

    /* ═══ v1.5.0：周榜对战（拦截式，必须打完）═══
       位置：周目标结算之后、下周目标生成之前。
       这样对战给的名气/资金会计入新一周的起点，而不去冲淡新周目标的进度。 */
    if(!state.over && state.week && state.week.idx >= 0){
      renderAll();                    // 先让周结算结果落到界面上
      if(state.week.stage?.skip){
        const text = `第 ${state.week.idx + 1} 周放弃打榜`;
        addLog(`📅 ${text}`, 'warn');
        journalPush({ kind:'stage-skip', icon:'📅', text });
      } else {
        await openBattle();
      }
      if(state.over) return;         // 万一战斗中触发了破产判定
    }

    if(state.day <= state.totalDays){ beginWeek(); }
  }
  if(state.day > state.totalDays){ settleFinal(); return; }
  updatePrices();                 // ★ 每日股价波动
  renderAll();
  saveActiveRun();                // ★ 每日结算完毕自动落盘局内断点
  addLog(`🌅 第 ${state.day} 天开始，请安排今日 ${state.slotCount} 个档期～`,'normal');
}


