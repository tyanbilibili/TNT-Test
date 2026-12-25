/* game/event.js
   随机事件与图鉴
   —— v1.6.1 架构重构从单文件拆出，逻辑与 v1.6.0 一致
*/
import { mut } from '../core/store.js';
import { state } from '../core/store.js';
import { $, activeN, actives, checkMoodPenalty, clamp, esc, evKey, fmtM, hasStaff, rnd, specialTxt } from '../core/util.js';
import { CHOICE_EVENTS } from '../data/events.js';
import { TRAITS, TRAIT_BY_ID, traitHas } from '../data/members.js';
import { ACHIEVEMENTS, ENDINGS } from '../data/progress.js';
import { addBuff, applySpecial, finalizeDay } from './play.js';
import { achWallHtml, discoverTrait, endingWallHtml, saveGame } from '../persist/save.js';
import { addLog, burstConfetti, shatterFX, toast } from '../ui/fx.js';
import { sceneAudio } from '../ui/audio.js';
import { backToHome } from '../ui/home.js';
import { fmtN } from '../core/util.js';

/* v1.2.0：事件 → 股市舆情联动（影视股对本团舆情最敏感；负面事件同时也是做空/抄底信号） */
export function eventMarketImpact(delta, label){
  if(!delta) return;
  state.movieHeat = +(((state.movieHeat||0) + delta).toFixed(2));
  state.movieHeat = Math.max(-1, Math.min(1, state.movieHeat));
  addLog(`🎬 舆情${delta>0?'利好':'利空'}：${label} → 影视股明日${delta>0?'看涨':'看跌'}（强度 ${Math.abs(state.movieHeat).toFixed(2)}）`, delta>0?'good':'warn');
}

/* ═══════════ 多日事件链 ═══════════
   后续幕只在到期日出现；关闭弹窗不会吞掉队列，下一次日末仍会继续。 */
function applyCareerEventMitigation(out){
  const mult = state.careerEffects?.eventLossMult || 1;
  if(mult >= 1) return out;
  const copy = {...out};
  ['coins','fans','mood','stamina','skill','fame','player'].forEach(key => {
    if(Number(copy[key]) < 0) copy[key] = Math.round(Number(copy[key]) * mult);
  });
  return copy;
}

function chainEvent(chainId, step){
  return CHOICE_EVENTS.find(ev => ev.chain && ev.chain.id === chainId && ev.chain.step === step);
}

function chainBusy(chainId){
  const queue = state.eventChainQueue || [];
  return !!state.eventChainDone?.[chainId]
    || state.eventChainActive === chainId
    || queue.some(item => item.chainId === chainId);
}

export function hasDueEventChain(){
  const queue = state.eventChainQueue || [];
  return queue.some(item => item.dueDay <= state.day && chainEvent(item.chainId, item.step));
}

function dueEventChain(){
  const queue = state.eventChainQueue || [];
  const item = queue.find(item => item.dueDay <= state.day && chainEvent(item.chainId, item.step));
  if(!item) return null;
  const ev = chainEvent(item.chainId, item.step);
  state.eventChainActive = item.chainId;
  return ev;
}

function chainCareerAllowed(ev){
  return !ev.chain?.careerUnlock || state.careerUnlocks?.has(ev.chain.careerUnlock);
}

function pickNormalEvent(){
  const starts = CHOICE_EVENTS.filter(ev =>
    ev.chain && ev.chain.start && chainCareerAllowed(ev) && !chainBusy(ev.chain.id)
  );
  if(starts.length && mut.gameRng() < 0.18) return rnd(starts);
  const normal = CHOICE_EVENTS.filter(ev => !ev.chain);
  return rnd(normal);
}

function advanceEventChain(ev, opt){
  if(!ev.chain) return null;
  const queue = state.eventChainQueue || (state.eventChainQueue = []);
  const current = queue.findIndex(item =>
    item.chainId === ev.chain.id && item.step === ev.chain.step
  );
  if(current >= 0) queue.splice(current, 1);

  if(ev.chain.step >= ev.chain.total){
    state.eventChainDone = state.eventChainDone || {};
    state.eventChainDone[ev.chain.id] = true;
    state.eventChainActive = null;
    return { done:true, id:ev.chain.id, step:ev.chain.step, total:ev.chain.total };
  }

  const nextStep = ev.chain.step + 1;
  const next = chainEvent(ev.chain.id, nextStep);
  if(!next) return null;
  const delay = Math.max(1, Math.round(Number(opt.chainDelay) || 1));
  queue.push({ chainId:ev.chain.id, step:nextStep, dueDay:state.day + delay });
  state.eventChainActive = ev.chain.id;
  /* 到期链优先于随机事件：把“连续两天无事件”保底借用为链回调度。 */
  state.noEvt = 2;
  return { done:false, id:ev.chain.id, step:nextStep, total:ev.chain.total, delay };
}


/* ================= 突发事件 ================= */
export function openChoiceEvent(){
  state.eventOpen = true;
  state.noEvt = 0;
  const ev = dueEventChain() || pickNormalEvent();
  mut.currentEvent = ev;
  const sheet = $('evSheet');
  if(!sheet) return;
  sheet.style.setProperty('--ac', '#FF4D9D');
  sheet.innerHTML = `
    <div class="sheet-head">
      <div class="sheet-emoji" style="--ac:var(--accent)">${ev.emoji}</div>
      <div>
        <div class="sheet-title">${esc(ev.title)}</div>
        <div class="sheet-sub">${ev.chain ? `事件链 · 第 ${ev.chain.step}/${ev.chain.total} 幕 · ` : ''}突发事件 · 你的抉择将影响${state.solo!=null?'特训成员':'七人'}的状态与团队资源</div>
      </div>
      <button class="sheet-x" id="evX">✕</button>
    </div>
    <div class="ev-desc">${esc(ev.desc)}</div>
    <div class="ev-choices">
      ${ev.options.map((o,i)=>`
        <button class="ev-choice" data-ci="${i}">
          <span class="ec-idx">${i+1}</span>
          <span class="ec-txt">
            <span class="ec-label">${esc(o.label)}</span>
            ${o.desc?`<span class="ec-hint">${esc(o.desc)}${o.outcomes?' · 🎲 结果随机':''}</span>`:''}
          </span>
          <span class="ec-arrow">→</span>
        </button>`).join('')}
    </div>`;
  const ov = $('evOverlay');
  if(ov) ov.classList.add('show');
  try{ sceneAudio.eventOpen(); }catch(e){}
  $('evX').onclick = closeEventDirect;
  sheet.querySelectorAll('.ev-choice').forEach(btn=>{
    btn.onclick = ()=>chooseEvent(+btn.dataset.ci);
  });
}

export function chooseEvent(i){
  const ev = mut.currentEvent;
  const opt = ev.options[i];
  /* v1.2.1：特性「能言善辩」——随机事件判定时给一次"重摇"机会，更容易落在好结果上
     （只影响随机 outcomes 类选项，不影响确定性选项） */
  let out = opt.outcomes ? rnd(opt.outcomes) : opt;
  out = applyCareerEventMitigation(out);
  if(opt.outcomes){
    const best = m => (m.fans||0) + (m.coins||0)*0.01 + (m.mood||0) + (m.stamina||0) + (m.skill||0) + (m.fame||0);
    actives().forEach(m=>{
      if(!traitHas(m,'eloquent')) return;
      if(mut.gameRng() > TRAIT_BY_ID.eloquent.eventLuck) return;      // 按特性概率触发
      const alt = rnd(opt.outcomes);
      if(best(alt) > best(out)){
        out = alt;
        addLog(`💬 ${m.name} 的「能言善辩」发挥作用：趁势扭转局面`,'good');
        if(discoverTrait('eloquent')){
          const t = TRAIT_BY_ID.eloquent;
          addLog(`🔓 特性揭秘：「${t.icon}${t.name}」—— ${t.desc}`, 'good');
          toast(`🔓 解锁特性词条：${t.name}`, 'good');
        }
      }
    });
  }
  /* v1.2.0：公关顾问——负面事件（净损失）各项减半 */
  if(hasStaff('pr')){
    const net = (out.coins||0) + (out.fans||0)*0.01 + (out.mood||0) + (out.stamina||0) + (out.skill||0) + (out.fame||0);
    if(net < 0){
      const half = v => (v===undefined ? undefined : Math.round(v*0.5));
      out = Object.assign({}, out, {
        coins: half(out.coins), fans: half(out.fans), mood: half(out.mood),
        stamina: half(out.stamina), skill: half(out.skill), fame: half(out.fame)
      });
      addLog('🎩 公关顾问介入：本次负面事件损失减半','good');
    }
  }
  const fansD = Math.round((out.fans||0)/activeN());
  actives().forEach(m=>{
    m.fans = Math.max(0, m.fans + fansD);
    m.mood=clamp(m.mood+(out.mood||0));
    m.stamina=clamp(m.stamina+(out.stamina||0));
    m.skill=clamp(m.skill+(out.skill||0));
    m.fame=clamp(m.fame+(out.fame||0));
  });
  state.coins += (out.coins||0);
  const chainResult = advanceEventChain(ev, opt);
  // 存档：记录本局遇到的事件与选择支（v1.0.7）
  const ekey = evKey(CHOICE_EVENTS.indexOf(ev));   // v1.1.2：索引键（原以 title 为键，改标题会丢图鉴进度）
  mut.saveData.eventSeen[ekey] = mut.saveData.eventSeen[ekey] || {chosen:[]};
  if(!mut.saveData.eventSeen[ekey].chosen.includes(i)) mut.saveData.eventSeen[ekey].chosen.push(i);
  saveGame();
  if(out.buffs) out.buffs.forEach(b=>addBuff(b.type, b.value, b.days, b.label, undefined, false));   // v1.0.8：事件 buff 当天结算后才获得，次日才开始倒数
  if(out.special) applySpecial(out.special);                                         // v1.0.5 特殊效果
  /* v1.2.0：事件舆情联动影视股——按粉丝/名气变化的方向与幅度折算舆情强度 */
  (()=>{
    const fameD = (out.fame||0), fansAbs = Math.abs(out.fans||0);
    let delta = fameD*0.15 + Math.min(0.6, fansAbs/60000)*Math.sign(out.fans||0);
    if(delta) eventMarketImpact(Math.max(-1,Math.min(1,+delta.toFixed(2))), ev.title);
  })();
  // 经纪人评分：全程保密，仅结算揭晓（此处静默结算）
  if(out.player) state.player = clamp(state.player + out.player, 0, 100);
  checkMoodPenalty();   // 事件可能改变心情，检查低谷惩罚
  addLog(`⚡ 突发事件「${ev.title}」→ 选择了「${opt.label}」`,'warn');
  if(chainResult){
    addLog(chainResult.done
      ? `🧩 事件链「${ev.chain.id}」已收束`
      : `🧩 事件链将在第 ${state.day + chainResult.delay} 天继续（第 ${chainResult.step}/${chainResult.total} 幕）`,
      chainResult.done ? 'good' : 'warn');
  }
  showEventResult(ev, opt, out, chainResult);
}

export function showEventResult(ev, opt, out, chainResult){
  const deltas = [];
  if(out.fans)    deltas.push(['粉丝', fmtN(out.fans)]);
  if(out.coins)   deltas.push(['公司资金', fmtM(out.coins)]);
  if(out.mood)    deltas.push(['心情', out.mood]);
  if(out.stamina) deltas.push(['体力', out.stamina]);
  if(out.skill)   deltas.push(['实力', out.skill]);
  if(out.fame)    deltas.push(['名气', out.fame]);
  if(out.buffs)   deltas.push(['临时效果', out.buffs.map(b=>b.label+'（'+b.days+'天）').join('、')]);
  if(out.special) deltas.push(['特殊效果', specialTxt(out.special)]);
  if(chainResult){
    deltas.push(['事件链', chainResult.done
      ? '已收束'
      : `第 ${state.day + chainResult.delay} 天继续 · 第 ${chainResult.step}/${chainResult.total} 幕`]);
  }

  /* v1.1.2：按「利好项数 vs 利空项数」计数，量纲无关 */
  let pos = 0, neg = 0;
  [out.coins, out.fans, out.mood, out.stamina, out.skill, out.fame].forEach(v=>{
    if(v>0) pos++; else if(v<0) neg++;
  });
  if(out.buffs){ if(out.buffs.some(b=>b.value<1)) neg++; else pos++; }
  if(out.special){ out.special==='coinsHalf' ? neg++ : pos++; }
  const celebrate = pos>neg, shake = neg>pos;
  const ac = celebrate ? 'var(--ok)' : (shake ? 'var(--bad)' : 'var(--gold)');

  const rows = deltas.length
    ? deltas.map(d=>`<div class="ef-row"><span>${esc(d[0])}</span><b>${esc(String(d[1]))}</b></div>`).join('')
    : `<div class="ef-row"><span>没有直接数值变化，但团队士气仍在暗流涌动…</span></div>`;

  const sheet = $('evSheet');
  if(!sheet) return;
  sheet.innerHTML = `
    <div class="sheet-head">
      <div class="sheet-emoji" style="--ac:${ac}">${ev.emoji}</div>
      <div>
        <div class="sheet-title">${esc(ev.title)}</div>
        <div class="sheet-sub">你选择了「${esc(opt.label)}」</div>
      </div>
      <button class="sheet-x" id="evX2">✕</button>
    </div>
    <div class="ev-desc">${esc(opt.desc || ev.desc)}</div>
    <div class="ev-result ${celebrate?'good':(shake?'bad':'')}">
      <div class="er-title">${celebrate?'✨ 好运降临':(shake?'⚠️ 事与愿违':'😐 平淡收场')}</div>
      <div class="ef-list">${rows}</div>
    </div>
    <div class="sheet-foot">
      <div class="foot-info">事件已记入图鉴</div>
      <button class="btn primary" id="evDone">继续 →</button>
    </div>`;
  $('evX2').onclick = closeResult;
  $('evDone').onclick = closeResult;
  const ov = $('evOverlay'); if(ov) ov.classList.add('show');
  try{ sceneAudio.eventOutcome(celebrate, shake); }catch(e){}
  if(celebrate){ burstConfetti(25); shatterFX(); }   // v1.1.0：正向结果播放玻璃碎裂特效；v1.1.2 按项计数判定
}

export function closeResult(){
  state.eventOpen = false;
  try{ sceneAudio.eventClose(); }catch(e){}
  const ov = $('evOverlay'); if(ov) ov.classList.remove('show');
  const sheet = $('evSheet'); if(sheet) sheet.innerHTML = '';
  Promise.resolve(finalizeDay()).catch(e => console.error('finalizeDay 出错', e));
}

export function closeEventDirect(){
  state.eventOpen = false;
  try{ sceneAudio.eventClose(); }catch(e){}
  const ov = $('evOverlay'); if(ov) ov.classList.remove('show');
  mut.currentEvent = null;
  Promise.resolve(finalizeDay()).catch(e => console.error('finalizeDay 出错', e));
}


/* 选项数值摘要（不显示保密中的经纪人评分 player） */
export function optionDetail(o){
  const parts=[];
  if(o.coins)   parts.push('💰'+(o.coins>0?'+':'')+fmtM(o.coins));
  if(o.fans)    parts.push('👥'+(o.fans>0?'+':'')+fmtN(o.fans));
  if(o.mood)    parts.push('😊'+(o.mood>0?'+':'')+o.mood);
  if(o.stamina) parts.push('⚡'+(o.stamina>0?'+':'')+o.stamina);
  if(o.skill)   parts.push('🎯'+(o.skill>0?'+':'')+o.skill);
  if(o.fame)    parts.push('📈'+(o.fame>0?'+':'')+o.fame);
  if(o.buffs)   o.buffs.forEach(b=>parts.push('✨'+b.label));
  if(o.special) parts.push('🌟'+specialTxt(o.special));
  if(o.outcomes) parts.push('🎲 随机：'+o.outcomes.map(x=>`${x.label}（${optionDetail(x)}）`).join(' / '));
  return parts.join(' ');
}

export function toggleEncyc(i){
  if(mut.encycOpen.has(i)) mut.encycOpen.delete(i); else mut.encycOpen.add(i);
  const body = $('encBody_'+i), arrow = $('encArrow_'+i);
  if(body) body.style.display = mut.encycOpen.has(i) ? 'block' : 'none';
  if(arrow) arrow.textContent = mut.encycOpen.has(i) ? '▲' : '▼';
  // v1.0.7-fix2：只切换当前事件卡片的展开状态，不重渲染整个图鉴（不再闪烁、不再跳回顶部）
}

export function openEncyc(tab){
  const h = $('home'); if(h) h.style.display='none';
  mut.encycTab = tab || 'events';
  renderEncyc();
}

export function switchEncycTab(tab){ mut.encycTab = tab; renderEncyc(); }

export function eventsBody(){
  const total = CHOICE_EVENTS.length;
  const seen = Object.keys(mut.saveData.eventSeen).length;
  const pct = Math.round(seen/total*100);
  const items = CHOICE_EVENTS.map((ev, ei)=>{
    const s = mut.saveData.eventSeen[evKey(ei)];
    const open = mut.encycOpen.has(ei);
    const opts = s ? ev.options.map((o, oi)=>{
      const chosen = s.chosen.includes(oi);
      const detail = chosen ? optionDetail(o) : '';
      return `<div class="enc-opt ${chosen?'chosen':'lock'}">${chosen?`✅ <b>${o.label}</b>${o.desc?`<span class="enc-desc">${o.desc}</span>`:''}${detail?`<span class="enc-num">${detail}</span>`:''}`:`🔒 ${o.label}`}</div>`;
    }).join('') : '';
    const chainTag = ev.chain ? `<small style="color:var(--gold)">事件链 ${ev.chain.step}/${ev.chain.total}</small>` : '';
    const head = s
      ? `<div class="enc-head" onclick="toggleEncyc(${ei})">${ev.emoji} ${ev.title} ${chainTag} <span id="encArrow_${ei}">${open?'▲':'▼'}</span></div>`
      : `<div class="enc-head lock">？？？</div>`;
    return `<div class="enc-card ${s?'':'locked'}">${head}${s?`<div class="enc-options" id="encBody_${ei}" style="display:${open?'block':'none'}">${opts}</div>`:''}</div>`;
  }).join('');
  return `<div class="sub">遇到才能查看，选过的选择支才能看到具体加成</div>
    <div class="enc-progress"><div class="enc-bar"><i style="width:${pct}%"></i></div><span>已解锁 ${seen} / ${total}（${pct}%）</span></div>
    <div class="enc-grid">${items}</div>`;
}

function traitsCodexBody(){
  const seen = mut.saveData.traitSeen || {};
  const knownCount = TRAITS.filter(t => seen[t.id]).length;
  const rows = TRAITS.map(t => {
    const cnt = seen[t.id] || 0;
    const ok = cnt > 0;
    return `<div class="enc-card ${ok?'':'locked'}">
      <div class="enc-head">${t.icon} ${esc(t.name)} <small style="color:var(--ink-3)">${ok ? `已揭秘 · 触发 ${cnt} 次` : '未揭秘'}</small></div>
      <div class="enc-options" style="display:block"><div class="enc-opt ${ok?'chosen':'lock'}">${ok ? `✅ ${esc(t.desc)}` : '🔒 在排班实战、事件或周榜中触发一次即可永久揭秘效果'}</div></div>
    </div>`;
  }).join('');
  return `<div class="sub">成员特性在实战触发后自动揭秘，跨局永久收录（已揭秘 ${knownCount}/${TRAITS.length}）</div><div class="enc-grid">${rows}</div>`;
}

function worksCodexBody(){
  const list = mut.saveData.discography || [];
  if(!list.length){
    return `<div class="sub">在赛季中发行专辑或完成团综正片/特辑播出后，代表作会陈列于此。</div>
      <div class="save-hint" style="padding:18px 0;text-align:center">暂无代表作档案</div>`;
  }
  const rows = list.map(w => `<div class="discog-item">
    <div><b>${w.kind==='series'?'📺':'💿'} ${esc(w.title)}</b> <small>${esc(w.concept || '')}</small></div>
    <div><span class="chip up">品质 ${w.quality}</span> <small>${esc(w.mode)} · D${w.day} · ${esc(w.date)}</small></div>
  </div>`).join('');
  return `<div class="sub">跨赛季沉淀的专辑与团综代表作（共 ${list.length} 部）</div><div class="discog-list">${rows}</div>`;
}

/* 事件图鉴 / 成就 / 结局 / 特性词条 / 时代作品库 五大标签页 */
export function renderEncyc(){
  const seenTraits = TRAITS.filter(t => mut.saveData.traitSeen && mut.saveData.traitSeen[t.id]).length;
  const worksN = (mut.saveData.discography || []).length;
  const tabs = [
    {id:'events', label:'📖 事件图鉴', n:`${Object.keys(mut.saveData.eventSeen).length}/${CHOICE_EVENTS.length}`},
    {id:'traits', label:'✨ 特性图鉴', n:`${seenTraits}/${TRAITS.length}`},
    {id:'works',  label:'💿 作品陈列', n:`${worksN}`},
    {id:'ach',    label:'🏅 成就',     n:`${Object.keys(mut.saveData.achievements||{}).length}/${ACHIEVEMENTS.length}`},
    {id:'end',    label:'🏁 结局图鉴', n:`${Object.keys(mut.saveData.endings||{}).length}/${ENDINGS.length}`}
  ];
  const tabBar = `<div class="enc-tabs">${tabs.map(t=>
    `<button class="enc-tab ${mut.encycTab===t.id?'on':''}" onclick="switchEncycTab('${t.id}')">${t.label}<span>${t.n}</span></button>`).join('')}</div>`;
  let body;
  if(mut.encycTab==='ach'){
    body = `<div class="sub">满足条件后自动解锁，未解锁的显示为「？？？」</div>
      <div class="enc-wall">${achWallHtml().replace(/^<div class="wall-title">[^<]*<\/div>/, '')}</div>`;
  } else if(mut.encycTab==='end'){
    body = `<div class="sub">五个段位各自记录解锁次数与历史最高分</div>
      <div class="enc-wall">${endingWallHtml().replace(/^<div class="wall-title">[^<]*<\/div>/, '')}</div>`;
  } else if(mut.encycTab==='traits'){
    body = traitsCodexBody();
  } else if(mut.encycTab==='works'){
    body = worksCodexBody();
  } else {
    body = eventsBody();
  }
  $('modalRoot').innerHTML = `
  <div class="overlay"><div class="modal enc-modal">
    <h2>📖 图鉴</h2>
    ${tabBar}
    ${body}
    <div class="btnrow"><button class="restart" onclick="backToHome()">🏠 回到首页</button></div>
  </div></div>`;
}


