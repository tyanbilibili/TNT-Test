/* game/settle.js
   结算：周结算、终局、评分
   —— v1.6.1 架构重构从单文件拆出，逻辑与 v1.6.0 一致
*/
import { GAME_VERSION } from '../data/index.js';
import { mut } from '../core/store.js';
import { ALBUM_NEED, MEMBERS, state } from '../core/store.js';
import { $, activeN, actives, buffMult, checkMoodPenalty, clamp, drainMultOf, esc, fanMult, fmtM, hasStaff, isIOSUA, marketValue, perfMult, rnd, seedToText, synergyOf, traitOf } from '../core/util.js';
import { ACTIVITIES } from '../data/activities.js';
import { INVEST_ASSETS } from '../data/economy.js';
import { MEMBER_DEFS, TRAIT_BY_ID, traitHas } from '../data/members.js';
import { ACCIDENTS, CRIT_POPUPS, CRIT_TEXTS, DAILY } from '../data/progress.js';
import { albumTailIncome } from './asset.js';
import { openChoiceEvent } from './event.js';
import { operationsSummary, recordProduction, recordTourStop, settleOperations } from './operations.js';
import { recordStagePractice } from './stage-plan.js';
import { bondListHtml, memberBondMult, bumpBonds } from './bonds.js';
import { journalHtml, adviceList, journalPush } from './journal.js';
import { closeSeason, careerSummaryHtml, logSeasonClose } from './career.js';
import { actCostNow, addBuff, applyAction, finalizeDay, grantStatus, refreshStats, renderAll, renderHeader, renderMembers, renderPredict, rollStatus, weekCountSlot, weekProgress } from './play.js';
import { awardGems, claimChallengeReward, discoverTrait, isDefaultDiff, recordSettle, renderSaveBox, saveGame } from '../persist/save.js';
import { rankResultHtml, settleRankedRun } from '../persist/rank.js';
import { settleChallengeRun } from '../persist/leaderboard.js';
import { clearActiveRun } from '../persist/runSave.js';
import { addLog, animateNum, burstConfetti, curtainProgress, downloadPNG, drawRadar, floatText, hideCurtain, hideExecToast, prepareCapture, renderPanelCanvas, showCritPopup, showRuin, toast } from '../ui/fx.js';
import { sceneAudio } from '../ui/audio.js';
import { leaveRunToHome, startGame } from '../ui/home.js';
import { fmtN } from '../core/util.js';

export function settleWeek(){
  const w = state.week; if(!w || w.resolved) return null;
  const p = weekProgress();
  w.resolved = true;
  state.track.weeksTotal++;
  if(p.done){
    state.track.weeksWon++;
    /* v1.3.0：周目标不再修正最终总分（原 state.player +4 / -3 机制移除） */
    addBuff('income', 1.2, 2, '演出赚钱×1.2', '🏅 周目标达成', false);
    addLog(`🏅 周目标达成！「${p.goal.label}」${p.cur}/${p.target} → 2 天内演出赚钱×1.2`,'good');
    journalPush({ kind:'week-win', icon:'🏅', text:`周目标达成「${p.goal.label}」${p.cur}/${p.target}`, delta:1, ok:true });
  } else {
    actives().forEach(m=>m.mood = clamp(m.mood - 5));
    addLog(`📉 周目标未达成：「${p.goal.label}」仅 ${p.cur}/${p.target} → 全员心情 -5`,'bad');
    journalPush({ kind:'week-miss', icon:'📉', text:`周目标未达成「${p.goal.label}」${p.cur}/${p.target}`, delta:-5, ok:false });
  }
  return p.done;
}

/* ===== 单人单档数值结算（v1.1.2：预估面板与实际执行共用，消除两套实现漂移） =====
   opts.stable=true  → 预估模式：不判事故/暴击，巡演按期望 1.075 计入（原 renderPredict 行为）
   opts.stable=false → 实际结算：按 rng 判事故/暴击/巡演，返回 critKind 供弹窗、statusPair 供一体两面状态
   opts.count        → 该成员今天第几档（连排消耗倍率）
   opts.synergy      → v1.2.0 当天档期连携 {drainPenalty, focusBonus, tag, note}
   副作用：直接改 m 的体力/心情/实力/名气/粉丝（与原实现一致）；不碰 state.coins，由调用方累加 income */
export function settleMemberSlot(m, act, n, opts){
  opts = opts || {};
  const stable = !!opts.stable;
  const rng = opts.rng || mut.gameRng;   // v1.2.0：默认走可播种 RNG
  const count = opts.count || 1;
  const syn = opts.synergy || {drainPenalty:1, focusBonus:1, tag:null, note:''};
  const isRest = act.type==='rest';
  /* 赶场惩罚只叠加在演出类档期的消耗上；专注加成作用于训练/休息的收益 */
  /* v1.2.1：特性「铁人体质」降低演出体力消耗（只作用于消耗，不动数值条上限） */
  const traitDrain = act.type==='group' ? traitOf(m,'drain') : 1;
  const drainMult = drainMultOf(act, count) * (act.type==='group' ? syn.drainPenalty : 1) * traitDrain;
  const focus = syn.focusBonus;
  /* v1.16.0：同档共演羁绊（最多 +8% 收益类） */
  const mi = (typeof opts.mi === 'number') ? opts.mi : MEMBERS.indexOf(m);
  const coIdxs = opts.coIdxs || (mi >= 0 ? [mi] : []);
  const bondM = coIdxs.length > 1 ? memberBondMult(mi, coIdxs) : 1;
  const favMatch = mi >= 0 && Array.isArray(MEMBER_DEFS[mi]?.favActs) && MEMBER_DEFS[mi].favActs.includes(act.id);
  const favGroupM = (act.type === 'group' && !act.production && favMatch) ? 1.06 : 1;
  const careerMult = state.careerEffects?.incomeMult || 1;
  const incM = (state.difficulty!=='标准' ? state.diff.incomeMult : 1) * bondM * careerMult * favGroupM;
  const exp = (stable && act.risky) ? 1.075 : 1;        // 预估：巡演按 25%×1.5+25%×0.8+50%×1 的期望
  const exhausted = !isRest && m.stamina<=0;
  const revealedTraits = [];
  const markTrait = id => {
    if(!stable && traitHas(m, id) && discoverTrait(id)) revealedTraits.push(id);
  };
  if(m.mood < 30) markTrait('comeback');
  if(act.type === 'group') markTrait('ironbody');
  let income=0, fansGain=0, msg='', cls='normal', stamRec=0, moodRec=0, skillRec=0;
  let crit=false, critKind=null, statusPair=-1;

  if(act.id==='mood'){
    // 调整心情：恢复心情 30 均分；体力按人数 +10/9/8/7/6（受休息 buff 与专注加成）
    const per = Math.round(act.effects.mood / n);
    const stamPer = 11 - n;
    const restM = buffMult('rest') * focus;
    applyAction(m, {stamina:Math.round(stamPer*restM), mood:Math.round(per*restM)}, 1, 1);
    stamRec = Math.round(stamPer*restM); moodRec = Math.round(per*restM);
    msg = `✔️ 心情调整 +${moodRec} 体力 +${stamRec}`;
  } else if(isRest){
    crit = !stable && rng() < 0.15;
    const mult = (crit ? 1.5 : 1) * buffMult('rest') * focus;
    applyAction(m, act.effects, mult, 1);
    stamRec = Math.round(act.effects.stamina*mult);
    moodRec = Math.round(act.effects.mood*mult);
    msg = crit ? '✨ 深度睡眠！体力暴击恢复' : '✔️ 安稳休息，恢复状态';
    cls = crit ? 'good' : 'normal';
    if(crit){ critKind='rest'; statusPair=0; }
  } else if(act.production){
    applyAction(m, act.effects, 1, drainMult);
    msg = '✔️ 制作档期完成';
  } else if(act.id==='dance' || act.id==='vocal'){
    // 训练类（v1.0.5）：稳定成长不判事故；舞蹈 25% ×1.5 暴击；受训练 buff 与专注加成
    const isDance = act.id==='dance';
    crit = !stable && isDance && rng() < 0.25;
    const mult = (crit ? 1.5 : 1) * buffMult('train') * focus * traitOf(m,'train') * (state.careerEffects?.trainingMult || 1);   // v1.2.1：勤学苦练
    const sk0 = m.skill;
    applyAction(m, {...act.effects, skill:0}, 1, drainMult);
    const favBonus = favMatch ? 1 : 0;
    m.skill = clamp(Math.round(m.skill + act.effects.skill*mult + favBonus));
    skillRec = m.skill - sk0;   // 实际实力提升（含暴击/buff/擅长契合，clamp 后取实际差值）
    markTrait('diligent');
    msg = (isDance ? (crit ? '✨ 舞蹈顿悟！实力暴击提升' : '✔️ 舞蹈训练') : (mult>1 ? '✨ 声乐顿悟！实力提升' : '✔️ 声乐训练')) + (favBonus ? ' · ⭐擅长契合' : '');
    cls = (crit || mult>1) ? 'good' : 'normal';
    if(crit){ critKind='dance'; statusPair=1; }
  } else {
    /* 演出类：预估走稳定分支并按期望计；实际按 roll 判 事故17% / 暴击21% / 稳定62%
       v1.2.1：特性可调整事故概率（稳如泰山，减半）与暴击概率（逢场作戏，翻倍），
       以及收入（吸金磁场）与涨粉（团宠担当）——预估与实战共用同一段代码，两边一致。 */
    const accP = 0.17 * traitOf(m,'accident');
    const critP = Math.min(0.95, 0.21 * traitOf(m,'crit'));
    const incT = traitOf(m,'income'), fanT = traitOf(m,'fans');
    const roll = stable ? 1 : (exhausted ? 0 : rng());
    if(roll < accP){
      const ev = rnd(ACCIDENTS);
      cls='bad';
      applyAction(m, ev.effects, 1, 1);
      // v1.0.4：事故先按正常收益结算，再额外扣钱（收益倍率只作用于正常部分）
      income = Math.round(act.money*perfMult(m)*exp*incM*incT) - ev.moneyLoss;
      fansGain = Math.round((act.effects.fans||0)*fanMult(m)*exp*incM*fanT) + (ev.effects.fans||0);
      msg = `⚠️ ${ev.text}`;
    } else if(roll < accP + critP){
      cls='good';
      applyAction(m, act.effects, 1.7, drainMult);
      income = Math.round(act.money*perfMult(m)*1.7*exp*incM*incT);
      fansGain = Math.round((act.effects.fans||0)*fanMult(m)*exp*incM*fanT) + Math.round(m.fans*0.03);
      msg = `✨ ${rnd(CRIT_TEXTS)}${favMatch?' · ⭐擅长契合':''}`;
      crit=true; critKind='show'; statusPair=2;
      markTrait('spotlight');
    } else {
      applyAction(m, act.effects, 1, drainMult);
      income = Math.round(act.money*perfMult(m)*exp*incM*incT);
      fansGain = Math.round((act.effects.fans||0)*fanMult(m)*exp*incM*fanT);
      msg = favMatch ? '✔️ 表现稳定 · ⭐擅长契合' : '✔️ 表现稳定';
      if(!stable && roll >= accP && roll < 0.17) markTrait('steady');
    }
    if(income > 0) markTrait('magnet');
    if(fansGain > 0) markTrait('favorite');
    /* 国际巡演：25%×1.5 / 25%×0.8 / 50%正常（预估已在上面按期望计入，跳过随机） */
    if(!stable && act.risky && roll >= accP){
      const rr = rng();
      if(rr < 0.25){
        income = Math.round(income*1.5); fansGain = Math.round(fansGain*1.5);
        msg += ' 💥 巡演票房爆炸！收益与吸粉 ×1.5！'; cls = 'good';
        crit=true; critKind='tour'; statusPair=3;
      } else if(rr < 0.5){
        income = Math.round(income*0.8); fansGain = Math.round(fansGain*0.8);
        msg += ' ⚠️ 票房不及预期 ×0.8'; cls = 'warn';
      }
    }
  }
  // v1.0.5：暂时性 buff（演出赚钱× / 涨粉×）最终乘算；粉丝统一上限 9999999（v1.1.2：原预估缺上限，已对齐）
  income = Math.round(income * buffMult('income'));
  fansGain = Math.round(fansGain * buffMult('fans'));
  m.fans = Math.min(9999999, Math.max(0, m.fans + fansGain));
  return {income, fansGain, stamRec, moodRec, skillRec, msg, cls, crit, critKind, exhausted, drainMult, statusPair, revealedTraits};
}

/* 单个档期：资金不足按档位续贷 → 扣成本 → 逐人结算（共用 settleMemberSlot）→ 排队日志与实时刷新 */
export function settleSlot(slot, si, add, counts){
  const act = ACTIVITIES.find(a=>a.id===slot.actId);
  const n = slot.members.length;
  const cost = actCostNow(act)*n;
  if(state.coins < cost){
    /* v1.1.2 修复：贷款必须入账（原实现 coins 清零后只记债不加现金，导致 coins=-cost 必然濒临破产） */
    const need = cost - state.coins + 500;
    const TIERS = [20000, 50000, 100000];
    const loan = TIERS.find(x=>x>=need) || TIERS[TIERS.length-1];   // v1.1.2：箭头参数改名 x，避免遮蔽时间轴累加器 t
    state.coins += loan; state.debt += loan;
    state.track.loans++;
    if(state.loanDue==null) state.loanDue = state.day+5;
    add(()=>addLog(`⚠️ 档期${si+1}资金不足，被迫按档位续贷 ${fmtM(loan)}！欠款 ${fmtM(state.debt)}（到期 D${state.loanDue}）`,'bad'),320);
  }
  state.coins -= cost;
  if(act.production) recordProduction(act.production, slot.members);
  recordStagePractice(act, slot.members);
  weekCountSlot(act);   // v1.2.0：统计本周演出/休息场次（供周目标计分）
  if(act.type==='personal') state.album.progress = Math.min(ALBUM_NEED, state.album.progress + n);   // v1.2.0：训练累计专辑进度
  if(act.content){
    state.track.content = (state.track.content || 0) + 1;
    journalPush({ kind:'content', icon:act.emoji, text:`接下内容档期「${act.name}」`, delta:act.money, ok:true });
  }
  add(()=>addLog(`${act.emoji} 档期${si+1} · ${act.name}（${n}人参演 · 支出 ${fmtM(cost)}）`,'normal'),360);

  slot.members.forEach(mi=>{
    const m = MEMBERS[mi];
    counts[mi]++;
    /* v1.1.2：数值结算统一走 settleMemberSlot（与预估面板共用同一套公式），这里只负责副作用排队
       v1.2.0：传入当天档期连携（赶场体力惩罚 / 专注训练休息加成）
       v1.16.0：传入同档名单做羁绊加成，并累积羁绊点 */
    const syn = synergyOf(mi);
    if(slot.members.length > 1 && act.type !== 'rest') bumpBonds(slot.members, Math.round((act.type === 'group' ? 2 : 1) * (state.careerEffects?.bondGainMult || 1)));
    const r = settleMemberSlot(m, act, n, {count: counts[mi], synergy: syn, mi, coIdxs: slot.members.slice()});
    state.coins += r.income;
    if(r.statusPair>=0){ const st = rollStatus(r.statusPair); if(st) grantStatus(st); }   // 一体两面状态（原内联于各分支）
    if(r.revealedTraits && r.revealedTraits.length){
      r.revealedTraits.forEach(tid => {
        const t = TRAIT_BY_ID[tid];
        if(t) add(()=>{ addLog(`🔓 特性揭秘：「${t.icon}${t.name}」—— ${t.desc}`, 'good'); toast(`🔓 解锁特性词条：${t.name}`, 'good'); }, 120);
      });
    }
    if(r.critKind){ const p = CRIT_POPUPS[r.critKind]; if(p) add(()=>showCritPopup(p[0],p[1],p[2]),250); }
    const {income, fansGain, msg, cls, stamRec, moodRec, skillRec, crit, exhausted, drainMult} = r;
    const synTxt = syn.tag ? ` <span style="color:var(--accent-2)">[${syn.note}]</span>` : '';
    const isRest = act.type==='rest';
    add(()=>{
      const fatigueTxt = drainMult>1 && !isRest ? ` <span style="color:var(--warn)">[连轴消耗+${Math.round((drainMult-1)*100)}%]</span>` : '';
      if(exhausted) addLog(`　${m.emoji} ${m.name} 体力透支倒地，被工作人员抬走…`,'bad');
      if(isRest){
        addLog(`　${m.emoji} ${m.name}：${msg}${synTxt}${act.id==='mood'?` <span style="color:var(--ok)">(😊+${moodRec})</span>`:` <span style="color:var(--ok)">(⚡+${stamRec} 😊+${moodRec})</span>`}`, cls);
        floatText(act.id==='mood'?`💆 +${moodRec}😊`:`😴 +${stamRec}⚡`, crit?'good':'warn');
      } else if(act.production){
        addLog(`　${m.emoji} ${m.name}：${msg}${fatigueTxt}`, cls);
      } else if(act.id==='dance' || act.id==='vocal'){
        // 训练：显示实力提升，不显示收入（v1.0.5-fix2 修复 +0）
        addLog(`　${m.emoji} ${m.name}：${msg}${synTxt}${fatigueTxt} <span style="color:var(--ok)">(🎯+${skillRec})</span>`, cls);
        floatText(`🎯+${skillRec}`, 'good');
      } else {
        addLog(`　${m.emoji} ${m.name}：${msg}${synTxt}${fatigueTxt} <span style="color:var(--ok)">(钱${income>=0?'+':''}${fmtM(income)} ${fansGain!==0?('·粉'+(fansGain>0?'+':'')+fmtN(fansGain)):''})</span>`, cls);
        floatText(`${m.emoji} ${income>=0?'+':''}${fmtM(income)}`, income>=0?'good':'bad');
      }
    },240);
  });
  /* v1.0.9：每档结算后实时刷新成员卡片与资金（事件取的是结算后最新数据） */
  add(()=>{ renderMembers(); renderHeader(); refreshStats(); }, 250);
  /* v1.2.2：幕布进度按已结算档期数推进 */
  add(()=>{
    if(typeof mut.__execDone === 'number') mut.__execDone++;
    const total = state.slots.filter(Boolean).length || 1;
    curtainProgress(act.emoji, act.name, Math.min(mut.__execDone||0, total), total);
  }, 60);
  if(act.id === 'tour'){
    const text = recordTourStop(slot.members);
    if(text) add(() => addLog(text, 'good'));
  }
}


/* 日末阶段：宅家半恢复 → 团队随机事件 → 贷款利息 → 出院/住院 → 心情低谷 → 自动卖股 → 破产/事件/收尾 */
export function settleDayEnd(add){
  // 无档期成员视为休息（0.5 倍恢复）
  const restEff = ACTIVITIES.find(a=>a.id==='rest').effects;
  const scheduledIdx = new Set(state.slots.flatMap(s=>s.members));
  const idleMembers = actives().filter(m=>!scheduledIdx.has(MEMBERS.indexOf(m)));
  if(idleMembers.length){
    const idleInfo = idleMembers.map(m=>{
      const stam = Math.round(restEff.stamina*0.5), mood = Math.round(restEff.mood*0.5);
      m.stamina = clamp(m.stamina + stam);
      m.mood    = clamp(m.mood    + mood);
      return `${m.emoji} ${m.name} ⚡+${stam} 😊+${mood}`;
    }).join('　');
    add(()=>{ addLog(`🏠 今日无活动的成员视为休息（恢复体力 15、心情 8）：${idleInfo}`,'normal'); },340);
  }

  settleOperations(text => add(() => addLog(text, 'warn'), 340));
  albumTailIncome(add);   // v1.2.0：专辑发行后的长尾收益

  // 团队随机事件
  if(mut.gameRng()<0.45){
    const ev = rnd(DAILY);
    actives().forEach(m=>{
      if(ev.fans) m.fans = Math.max(0, Math.round(m.fans + ev.fans/activeN()));
      if(ev.mood) m.mood = clamp(m.mood + ev.mood);
      if(ev.stamina) m.stamina = clamp(m.stamina + ev.stamina);
    });
    if(ev.money) state.coins += ev.money;
    const evTxt = ev.text, evCls = ev.cls;
    add(()=>{ addLog(`📣 团队事件：${evTxt}`, evCls); floatText(evTxt.split('，')[0], evCls==='good'?'good':'bad'); },360);
  }

  // 贷款利息
  let interestInfo=null;
  if(state.debt>0){
    const interest = Math.ceil(state.debt*0.05);
    if(state.coins >= interest){
      state.coins -= interest;
      interestInfo = {txt:`💳 偿还利息 ${fmtM(interest)}，剩余欠款 ${fmtM(state.debt)}（到期 D${state.loanDue}）`};
    } else {
      const need = interest - state.coins + 1000;
      state.coins = 0; state.debt += need;
      if(state.loanDue==null) state.loanDue = state.day+5;
      interestInfo = {txt:`⚠️ 无力付息，被迫续贷 ${fmtM(need)}！欠款 ${fmtM(state.debt)}（到期 D${state.loanDue}）`, cls:'bad'};
    }
    add(()=>addLog(interestInfo.txt, interestInfo.cls||'warn'),340);
  }

  // 出院结算（昨日住院的今日康复）+ 今日住院判定（体力为 0 → 送医，花 5000 元）
  const discharged = MEMBERS.filter(m=>m.hospital);
  MEMBERS.forEach(m=>m.hospital=false);
  if(discharged.length){
    const names = discharged.map(m=>m.emoji+' '+m.name).join('、');
    if(hasStaff('doctor')){
      /* v1.2.0：随队队医——出院即恢复 25 体力 */
      discharged.forEach(m=>{ m.stamina = clamp(m.stamina + 25); });
      add(()=>addLog(`🏥 ${names} 康复出院（队医护理 +25 体力），恢复工作`,'good'),300);
    } else {
      add(()=>addLog(`🏥 ${names} 康复出院，恢复工作`,'good'),300);
    }
  }
  const hospitalList = [];
  MEMBERS.forEach(m=>{ if(m.stamina<=0){
    m.hospital=true; hospitalList.push(m); state.track.hospital++;
    state.coins -= hasStaff('doctor') ? 1500 : 5000;   // v1.2.0：队医降低治疗费
  }});
  if(hospitalList.length){
    const names = hospitalList.map(m=>m.emoji+' '+m.name).join('、');
    const fee = hasStaff('doctor') ? '1,500（队医折扣）' : '5,000';
    add(()=>addLog(`🚑 ${names} 体力透支被送医，各支付治疗费 ${fee} 元，明天只能安排休息`,'bad'),340);
  }

  // 心情低谷：实力/名气永久 -5（每次跌入低谷触发）
  checkMoodPenalty();

  /* v1.0.9：流动资金不足时自动卖出部分股票解围（卖出后仍不足才判定破产） */
  if(state.coins<=0){
    const sellable = INVEST_ASSETS.filter(a=>(state.holdings[a.id]||0)>0);
    if(sellable.length){
      sellable.sort((a,b)=>(state.holdings[b.id]||0)*b.price - (state.holdings[a.id]||0)*a.price);
      let got = 0;
      const need = 1 - state.coins;
      for(const a of sellable){
        if(got >= need) break;
        const have = state.holdings[a.id]||0;
        const sellShares = Math.min(have, Math.max(1, Math.ceil((need-got)/a.price)));
        got += sellShares * a.price;
        state.holdings[a.id] = have - sellShares;
      }
      state.coins += got;
      add(()=>addLog(`📉 流动资金不足，自动卖出部分股票回笼 ${fmtM(got)} 解围`,'warn'),300);
    }
  }

  // 破产判定：贷款逾期 / 资金归零（不再按欠款 30 万）
  let ruinReason=null;
  if(state.debt>0 && state.loanDue!=null && state.day>=state.loanDue){
    ruinReason = {title:'💸 贷款逾期破产', sub:'贷款到期未还清，公司信用破产', txt:`欠款 ${fmtM(state.debt)} 未在期限内还清，贷款方直接冻结并清算了公司的全部资产。`};
  } else if(state.coins<=0){
    ruinReason = {title:'💥 资金归零破产', sub:'公司账户余额为 0，宣告破产', txt:'连一分钱都掏不出来了，成员们被拖欠工资，公司就地解散。'};
  }
  if(ruinReason){
    const rr = ruinReason;
    add(()=>{ document.body.classList.remove('executing'); hideExecToast(); hideCurtain(); const __line=$('execLine'); if(__line) __line.style.display='none'; state.executing=false; showRuin(rr.title, rr.sub, rr.txt); },200);
  } else if(mut.gameRng()<0.60 || state.noEvt>=2){   // v1.1.0：连续 2 天没事件则第 3 天必出现
    add(()=>{ document.body.classList.remove('executing'); hideExecToast(); hideCurtain(); const __line=$('execLine'); if(__line) __line.style.display='none'; state.executing=false; renderAll(); openChoiceEvent(); },250);
  } else {
    add(()=>{ document.body.classList.remove('executing'); hideExecToast(); hideCurtain(); const __line=$('execLine'); if(__line) __line.style.display='none'; finalizeDay(); },250);
  }
}


/* v1.0.2-fix1：最后一天自动清仓 + 还清贷款，再进入最终结算 */
export function settleFinal(){
  let soldMoney = 0;
  INVEST_ASSETS.forEach(a=>{
    const have = state.holdings[a.id]||0;
    if(have>0){ soldMoney += have*a.price; state.coins += have*a.price; state.holdings[a.id]=0; }
  });
  if(soldMoney>0) addLog(`📤 已自动卖出全部股票，回笼资金 ${fmtM(soldMoney)}`,'warn');
  if(state.debt>0){
    const pay = Math.min(state.coins, state.debt);
    state.coins -= pay; state.debt -= pay;
    if(state.debt<=0){ state.loanDue=null; addLog('💳 已自动还清全部贷款','good'); }
    else addLog(`⚠️ 自动还款 ${fmtM(pay)} 后仍欠 ${fmtM(state.debt)}`,'bad');
  }
  showSettle();
}


/* v1.0.3：结算页难度摘要（全部默认值时显示「默认难度」） */
export function diffSummary(){
  if(state.difficulty==='标准') return '标准模式';
  const d = state.diff;
  if(isDefaultDiff()) return `${state.difficulty}模式（默认难度）`;   // v1.1.2：与 isDefaultDiff 共用同一判断，消掉重复的默认值比对
  const f = v => v>=10 ? v.toFixed(0) : (v>=1 ? v.toFixed(1) : v.toFixed(2));
  return `${state.difficulty}模式 · 体力×${f(d.stamMult)} 心情×${f(d.moodMult)} 收益×${f(d.incomeMult)} 档期${d.slots} 成本增长×${f(d.costGrow)} 天气${d.weatherDays}天`;
}


export function saveRecord(){
  const el = document.getElementById('settleModal') || document.getElementById('settleInner');
  if(!el){ toast('结算面板未找到','bad'); return; }
  const isIOS = isIOSUA();
  /* v1.0.9：iOS 在点击时（用户手势内）同步打开新窗口，避免异步后被浏览器拦截；
     截图完成后把图片写入该窗口，长按即可保存到相册 */
  let popup = null;
  if(isIOS){
    try{ popup = window.open('', '_blank'); }catch(e){ popup = null; }
  }
  const restore = prepareCapture(el);
  const fname = `时代少年团战绩_${state.mode}_${state.totalDays}天_${Date.now()}.png`;
  renderPanelCanvas(el).then(canvas=>{
    restore();
    if(isIOS){
      /* iOS：写入已打开的新窗口，长按图片即可保存到相册（不依赖 Web Share） */
      if(popup && popup.document){
        try{
          popup.document.write(`<title>长按图片保存战绩</title><body style="margin:0;background:#111;display:flex;align-items:center;justify-content:center;min-height:100vh"><img src="${canvas.toDataURL('image/png')}" style="width:100%;max-width:640px;display:block;height:auto"></body>`);
          popup.document.title = '长按图片保存战绩';
        }catch(e2){
          try{ popup.close(); }catch(e3){}
          popup = null;
        }
      }
      if(!popup){
        /* 新窗口被拦截：回退到直接下载（iOS 支持部分，至少尝试） */
        try{ downloadPNG(canvas, fname); }catch(e4){}
        toast('已尝试保存战绩图片，如未弹出请长按屏幕保存');
      }
    } else {
      downloadPNG(canvas, fname);
      toast('✅ 战绩已保存为图片！');
    }
  }).catch(()=>{
    restore();
    if(popup){ try{ popup.close(); }catch(e){} }
    toast('截图失败，请重试','bad');
  });
}

export function computeScore(){
  const list = actives();
  const avg = f => list.reduce((s,m)=>s+f(m),0)/list.length;
  const avgFame = avg(m=>m.fame), avgSkill = avg(m=>m.skill),
        avgMood = avg(m=>m.mood), avgStam = avg(m=>m.stamina), avgState = (avgMood+avgStam)/2;
  const totalFans = list.reduce((s,m)=>s+m.fans,0);
  const net = state.coins - state.debt + marketValue();
  const dur = state.totalDays===Infinity ? state.day : state.totalDays;

  /* v1.3.0 平衡：赚钱与涨粉能力增强，上调三项结算标准（实力与状态不变）
     名气 +5%、粉丝 +20%、财富 +20% */
  const FAME_STD = 1.05, FAN_STD = 1.20, WEALTH_STD = 1.20;
  const fanMult2 = 1 + 9*(dur/30) * FAN_STD;
  const wealthTarget = 1000000*(dur/30) * WEALTH_STD;   // v1.0.1：财富目标上调，金额评分更严格
  const fameS   = avgFame / FAME_STD * 0.30;   // v1.3.0：名气标准上调 5%
  const skillS  = avgSkill * 0.20;
  const stateS  = avgState * 0.10;
  const fanS    = clamp(Math.log10(Math.max(totalFans,70000)/70000)/Math.log10(fanMult2),0,1)*20;
  const wealthS = clamp((net+100000)/(wealthTarget+100000),0,1)*20;
  const base    = fameS + skillS + stateS + fanS + wealthS;
  /* v1.2.1：经纪人评分（事件选项 player / 周目标 +4·-3）计入总分，60 分为及格线 */
  const bonus   = (state.player - 60)/5;
  const total   = Math.round(clamp(base + bonus, 0, 100)*10)/10;
  const rank = total>=90?['S','S级 · 传奇经纪人','👑'] :
               total>=75?['A','A级 · 金牌经纪人','🌟'] :
               total>=60?['B','B级 · 合格经纪人','✅'] :
               total>=40?['C','C级 · 新晋经纪人','🐣'] : ['D','D级 · 被粉丝爆破的失业经纪人','💥'];
  return {
    rows:[['名气',fameS,30],['实力',skillS,20],['状态',stateS,10],['粉丝',fanS,20],['财富',wealthS,20]],
    total, rank, totalFans, net, avgFame, dur, bonus, base
  };
}


/* ════════ 结算页（v1.2.3 视觉；评分公式与加成一律 v1.2.1） ════════ */

export function showSettle(){
  state.over = true;
  clearActiveRun();
  const r = computeScore();
  const { rows, total, rank, totalFans, net, avgFame, dur, bonus } = r;
  const dims = {fameS:rows[0][1], skillS:rows[1][1], stateS:rows[2][1], fanS:rows[3][1], wealthS:rows[4][1]};
  const newly = recordSettle(total, dims, dur) || [];
  /* 精确同步结算段位与每日挑战榜（直接用 computeScore 的 exact total，杜绝 DOM 动画读分竞态） */
  let rankRes = null;
  let lbRes = null;
  try{ rankRes = settleRankedRun(state, total); }catch(e){}
  try{ lbRes = settleChallengeRun(state, total); }catch(e){}
  /* v1.16.0：生涯收官 + 复盘数据 */
  try{ closeSeason(total); logSeasonClose(total); }catch(e){}
  const hist = (mut.saveData.history || []).filter(h => typeof h.score === 'number');
  const histBest = hist.reduce((b, h) => Math.max(b, h.score), 0);
  const histAvg = hist.length ? hist.reduce((s, h) => s + h.score, 0) / hist.length : null;
  const advice = adviceList();
  const adviceHtml = advice.map(a =>
    `<div class="adv-row tone-${a.tone || 'info'}"><span class="adv-ico">${a.icon}</span><span>${a.text}</span></div>`
  ).join('');
  const cmpHtml = histBest
    ? `<div class="cmp-row"><span>历史最佳</span><b>${histBest.toFixed(1)}</b><i>${total >= histBest ? '新纪录 🎉' : `差 ${(histBest - total).toFixed(1)}`}</i></div>
       <div class="cmp-row"><span>历史均分</span><b>${histAvg != null ? histAvg.toFixed(1) : '—'}</b><i>共 ${hist.length} 局</i></div>`
    : `<div class="cmp-row"><span>首局完成</span><b>${total.toFixed(1)}</b><i>已写入历史</i></div>`;
  const achLine = newly.length
    ? `<div class="ach-line">🏅 新解锁：${newly.map(a=>`<span class="ach-chip">${a.icon} ${a.name}</span>`).join('')}</div>`
    : '';
  const rankBanner = rankResultHtml(rankRes);
  const lbBanner = lbRes
    ? `<div class="score-note" style="margin-top:8px"><b>🏆 每日挑战榜</b> · ${lbRes.improved ? `已刷新今日个人成绩（本机第 #${lbRes.rank}）` : `今日已有更高成绩（本机第 #${lbRes.rank}）`}</div>`
    : '';

  const inner = $('settleInner');
  if(!inner) return;
  inner.innerHTML = `
    <div class="settle-hero">
      <div class="settle-eyebrow">${dur} DAYS · 养成结算</div>
      <div class="settle-score"><span class="sm" id="scNum">0.0</span><span class="st">分</span></div>
      <div class="rank-seal" style="--seal:${total>=75?'#FF4D9D':total>=60?'#38E8E0':'#9B6BFF'}">
        <span style="font-size:20px">${rank[2]}</span>${rank[1]}
      </div>
      <div class="settle-meta">
        种子 <b class="num">${seedToText(state.seed)}</b> ·
        总粉丝 <b class="num">${fmtN(totalFans)}</b> ·
        净资产 <b class="num">${fmtM(net)}</b> ·
        平均名气 <b class="num">${avgFame.toFixed(0)}</b>
      </div>
      <div class="settle-meta">${esc(state.mode==='标准'&&state.difficulty==='标准'?'标准模式':state.mode+' · '+diffSummary())}${state.solo!=null?' · 特训成员 '+esc(MEMBERS[state.solo].name):''}</div>
      <div class="settle-meta">突发事件总分修正 <b class="num" style="color:var(--gold)">${bonus>=0?'+':''}${bonus.toFixed(1)}</b>（经纪人评分 ${state.player}）</div>
      <div class="gem-reward" id="gemReward">
        <span class="gr-ico">💎</span>
        <span class="gr-txt">本局获得</span>
        <b class="gr-num" id="gemNum">0</b>
        <span class="gr-txt">钻石</span>
        <span class="gr-total">（共 <b id="gemTotal">0</b> 💎）</span>
      </div>
      ${achLine}
      ${rankBanner}
      ${lbBanner}
    </div>

    <div class="settle-body">
      <section class="panel">
        <div class="p-head"><span class="p-idx">01</span><span class="p-title">五维评分</span></div>
        <div class="settle-score-wrap">
          <div id="scoreRows">
            ${rows.map(([k,v,mx])=>`
              <div class="score-row">
                <span class="sr-lb">${k}</span>
                <div class="sr-bar"><i data-w="${Math.min(100,v/mx*100)}" style="width:0%;background:linear-gradient(90deg,var(--pink),var(--violet))"></i></div>
                <span class="sr-pt">${v.toFixed(1)}/${mx}</span>
              </div>`).join('')}
          </div>
          <canvas id="radarCv" width="230" height="230" class="radar"></canvas>
        </div>
        <div class="score-note">
          评分构成：<b>名气 30</b> + <b>实力 20</b> + <b>状态 10</b> + <b>粉丝 20</b> + <b>财富 20</b> = 100 分，
          再叠加经纪人评分修正。<br>60 分及格 · 75 分金牌 · 90 分传奇。
        </div>
        <div class="settle-cmp">${cmpHtml}</div>
      </section>
      <section class="panel">
        <div class="p-head"><span class="p-idx">02</span><span class="p-title">成员终局档案</span><span class="p-meta">${actives().length} 人</span></div>
        <div class="settle-members">
          ${actives().map((m,i)=>`
            <div class="sm-card" style="--mc:${m.color};animation-delay:${i*0.05}s">
              <span class="sm-av">${m.emoji}</span>
              <div class="sm-info">
                <div class="sm-n">${esc(m.name)}</div>
                <div class="sm-d">实力 ${Math.round(m.skill)} · 名气 ${Math.round(m.fame)} · 粉 ${fmtN(m.fans)}</div>
                <div class="sm-d">吸金 +${Math.round((perfMult(m)-1)*100)}%</div>
                ${(m.traits&&m.traits.length)?`<div class="sm-traits">${m.traits.map(id=>{
                  const t = TRAIT_BY_ID[id]; return t?`<span>${t.icon}${esc(t.name)}</span>`:'';
                }).join('')}</div>`:''}
              </div>
            </div>`).join('')}
        </div>
      </section>
      <section class="panel settle-wide">
        <div class="p-head"><span class="p-idx">03</span><span class="p-title">决策复盘</span><span class="p-meta">关键路径</span></div>
        ${operationsSummary().map(text => `<p class="score-note">${esc(text)}</p>`).join('')}
        ${journalHtml(20)}
      </section>
      <section class="panel settle-wide">
        <div class="p-head"><span class="p-idx">04</span><span class="p-title">改进建议</span></div>
        <div class="adv-list">${adviceHtml}</div>
      </section>
      <section class="panel settle-wide">
        <div class="p-head"><span class="p-idx">05</span><span class="p-title">羁绊一览</span></div>
        ${bondListHtml()}
      </section>
      <section class="panel settle-wide">
        <div class="p-head"><span class="p-idx">06</span><span class="p-title">生涯档案</span></div>
        ${careerSummaryHtml()}
      </section>
    </div>

    <div class="settle-actions">
      <button class="btn ghost" id="stHome">🏠 回到首页</button>
      <button class="btn" id="stSave">📸 保存我的战绩</button>
      <button class="btn primary" id="stAgain">🔄 再运营一季</button>
    </div>
    <div class="vtag">时代少年团 · 经纪人模拟器 · v${GAME_VERSION}</div>`;

  $('game').style.display = 'none';
  $('home').style.display = 'none';
  $('settle').classList.add('show');
  const replayCfg = {
    days: state.totalDays,
    mode: state.mode,
    solo: state.solo,
    commission: state.commission?.id || null,
    isChallenge: !!state.challenge,
    coins: state.solo != null ? (state.totalDays === 30 ? 40000 : 30000) : (state.totalDays === 30 ? 80000 : 60000),
  };
  $('stHome').onclick = ()=>{ leaveRunToHome({ discard: true }); };
  $('stSave').onclick = ()=>saveRecord();
  $('stAgain').onclick = ()=>{
    if(replayCfg.isChallenge){
      leaveRunToHome({ discard: true });
      return;
    }
    startGame(replayCfg.days, replayCfg.coins, replayCfg.mode, undefined, {
      solo: replayCfg.solo,
      commission: replayCfg.commission,
    });
  };

  animateNum($('scNum'), 0, total, 1500, v=>v.toFixed(1));
  /* v1.4.0：发放本局钻石，并做一段数字滚动 */
  const challengeGems = state.challenge && state.commission?.result === 'success'
    ? claimChallengeReward(total, state.challenge.date) : 0;
  const _g = awardGems(total, dur, state.difficulty) + challengeGems;
  const gemNum = $('gemNum'), gemTotal = $('gemTotal');
  if(gemNum){
    setTimeout(()=>{
      animateNum(gemNum, 0, _g, 1100, v=>String(Math.round(v)));
      if(gemTotal) gemTotal.textContent = fmtN(mut.saveData.gems || 0);
      $('gemReward').classList.add('show');
    }, 700);
  }
  requestAnimationFrame(()=>{
    setTimeout(()=>{
      $('scoreRows').querySelectorAll('.sr-bar > i').forEach(b=>{ b.style.width = (b.dataset.w||0)+'%'; });
    }, 220);
  });
  drawRadar('radarCv', [rows[0][1]/30, rows[1][1]/20, rows[2][1]/10, rows[3][1]/20, rows[4][1]/20]);
  saveGame();
  renderSaveBox();
  burstConfetti(80);
  try{ sceneAudio.settle(total); }catch(e){}
}

