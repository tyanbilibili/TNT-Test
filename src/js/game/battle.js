/* game/battle.js
   周榜回合制对战
   —— v1.6.1 架构重构从单文件拆出，逻辑与 v1.6.0 一致
*/
import { mut } from '../core/store.js';
import { MEMBERS, SPEED_FACTOR, state } from '../core/store.js';
import { $, actives, clamp, esc, fmtM, wait } from '../core/util.js';
import { BATTLE_SKILLS, BATTLE_TEAMS, BATTLE_VENUES } from '../data/battle.js';
import { traitHas } from '../data/members.js';
import { addBuff, renderAll } from './play.js';
import { addLog, burstConfetti, toast } from '../ui/fx.js';

/* ①-b 手牌点数：直接由成员当前状态换算（养成员/管状态 → 直接变战力） */
export function battleCardPower(m, venue){
  let p = (m.skill * 0.5 + m.fame * 0.3 + m.stamina * 0.1 + m.mood * 0.1) / 10;
  /* 场地联动：带对应特性的成员 +1 */
  if(venue && traitHas(m, venue.trait)) p += 1;
  return Math.max(1, Math.floor(p));
}

/* 取成员第一个能映射成战斗技能的特性 */
export function battleSkillOf(m){
  const ids = (m && m.traits) || [];
  for(const id of ids){ if(BATTLE_SKILLS[id]) return BATTLE_SKILLS[id]; }
  return null;
}


/* ② 对手手牌生成：难度基准 + 周数成长 + 难度修正 + 随机浮动 */
export function battleOppCards(weekIdx, difficulty, team){
  const diffMod = difficulty === '困难' ? 1 : (difficulty === '随心所欲' ? -1 : 0);
  /* v1.5.0 平衡（实测扫描 5 组 (base, growth) 组合后的最优解）
     推导：我方手牌 = (实力×0.5+名气×0.3+体力×0.1+心情×0.1)/10，
     开局成员约 6 点，再叠场地 +1 与技能收益（平均 ≈0.9），有效战力 ≈6.9。
     - base 5.0 → 总胜率 74.6%（玩家白赢，违背「谁也不敢说稳赢」）
     - base 5.8/growth 0.3 → 64.5%，且第 3/5 周因 Math.floor 阶跃导致胜率掉到 37%
     - base 6.2/growth 0.25 → 57.4%，各周 54%~61%，曲线最平 ← 采用
     growth 用小数而非 Math.floor，避免阶段性跳升。 */
  /* v1.5.0：成长改为「平滑」而非阶跃。
     原式 Math.floor(weekIdx * 0.6) 会让第 3 周、第 5 周突然跳升 1 点，
     而玩家属性是渐进的 → 第 5 周对手均值 7.97、我方仅 6.64，胜率崩到 37%。
     改成 weekIdx * 0.3 平滑成长：前 5 周对手均值 5.8→7.0，与我方 5.9→6.6 基本同步。 */
  const base = 6.2 + weekIdx * 0.25 + diffMod;
  const spread = { balanced:0.5, rush:2, comeback:1.5, steady:0.5, wild:3 }[team.style] || 1;
  const cards = [];
  for(let i = 0; i < 3; i++){
    let p = base + (mut.gameRng() * 2 - 1) * spread;
    /* 黑马型：前两张偏低，第三张爆发 */
    if(team.style === 'comeback') p += (i === 2 ? 2.5 : -0.8);
    /* 稳健型：上限压低 */
    if(team.style === 'steady') p = Math.min(p, base + 0.4);
    /* 强攻型：首张最高 */
    if(team.style === 'rush' && i === 0) p += 1.2;
    cards.push(Math.max(1, Math.round(p)));
  }
  return cards;
}


/* ③ 对手选牌策略 —— 决定「能不能读出它的套路」 */
export function battleOppPick(bt, round){
  const avail = bt.oppCards.map((p, i) => ({ p, i })).filter(x => !bt.oppUsed[x.i]);
  if(!avail.length) return -1;
  const team = bt.team;
  const byPower = avail.slice().sort((a, b) => b.p - a.p);   // 高→低
  switch(team.style){
    case 'rush':     return round === 1 ? byPower[0].i : byPower[0].i;   // 一直出最高
    case 'comeback': return round === 3 ? byPower[0].i : byPower[byPower.length - 1].i;
    case 'steady':
      /* 稳健 ≠ 白送：前期出中间牌保留最强，决胜局才掏底牌 */
      if(round >= 3) return byPower[0].i;
      return byPower[Math.min(1, byPower.length - 1)].i;
    case 'wild':     return avail[Math.floor(mut.gameRng() * avail.length)].i;
    default:         return byPower[0].i;                                 // 均衡：从高到低
  }
}


/* ④ 开销：骰子（走 gameRng） */
export function battleRoll(){
  return 1 + Math.floor(mut.gameRng() * 6);   // 1~6
}


/* ⑤ 开战：初始化一场战斗 */
export function battleInit(){
  const weekIdx = Math.floor((state.day - 1) / 7);   // 0-based 周序号
  /* 挑选本周对手：优先挑本局没出现过的 */
  const used = state.battleUsedTeams || (state.battleUsedTeams = []);
  const pool = BATTLE_TEAMS.filter(t => used.indexOf(t.name) < 0 && (!t.gag || mut.saveData.gags !== false));
  const team = pool.length ? pool[Math.floor(mut.gameRng() * pool.length)] : BATTLE_TEAMS[Math.floor(mut.gameRng() * BATTLE_TEAMS.length)];
  used.push(team.name);

  const venue = BATTLE_VENUES[Math.floor(mut.gameRng() * BATTLE_VENUES.length)];

  /* 我方手牌：默认取战力最高的 3 人 */
  const list = actives();
  const scored = list.map((m, i) => ({
    mi: state.solo != null ? state.solo : i,
    power: battleCardPower(m, venue),
  })).sort((a, b) => b.power - a.power);

  const hand = scored.slice(0, 3);
  /* 补足 3 张（单人特训只有 1 人时，用同一个人的不同「曲目」凑数） */
  while(hand.length < 3 && hand.length > 0){
    const base = hand[hand.length % Math.max(1, scored.length)];
    hand.push({ mi: base.mi, power: base.power, dup: true });
  }

  state.battle = {
    active: true,
    weekIdx,
    round: 1,
    myWins: 0, oppWins: 0,
    team,
    venue,
    hand: hand.map((h, i) => ({ ...h, idx: i, used: false, skill: battleSkillOf(MEMBERS[h.mi]) })),
    oppCards: battleOppCards(weekIdx, state.difficulty, team),
    oppUsed: [false, false, false],
    exposure: 2 + (hand.some(h => { const sk = battleSkillOf(MEMBERS[h.mi]); return sk && sk.id === 'gab'; }) ? 1 : 0),
    picked: -1,
    phase: 'pick',
    comboBonus: 0,
    log: [],
    lastOppPick: -1,
    rollMine: 0, rollOpp: 0,
    lastAdvantage: 0,
  };
  return state.battle;
}


/* ⑥ 结算一回合（纯逻辑，不碰 DOM —— 供动画层分步播放） */
export function battleResolveRound(pickIdx, myDice, oppDice){
  const bt = state.battle;
  if(!bt || !bt.active || bt.phase !== 'rolling') return null;

  const myCard = bt.hand[pickIdx];
  myCard.used = true;

  const oppIdx = battleOppPick(bt, bt.round);
  if(oppIdx < 0) return null;
  bt.oppUsed[oppIdx] = true;
  bt.lastOppPick = oppIdx;
  let oppCard = bt.oppCards[oppIdx];

  /* ── 技能生效 ── */
  const sk = myCard.skill;
  let dice = myDice;
  let cardPow = myCard.power;
  const skillNotes = [];
  if(sk){
    switch(sk.id){
      case 'guard':  if(dice < 3){ dice = 3; skillNotes.push('骰子保底 3'); } break;
      case 'burst':  dice = Math.min(6, dice * 2); skillNotes.push('骰子翻倍'); break;
      case 'strike': cardPow += 1; skillNotes.push('手牌 +1'); break;
      case 'charm':  oppCard = Math.max(1, oppCard - 1); skillNotes.push('对手 -1'); break;
      case 'revive':
        if(bt.myWins < bt.oppWins || (bt.round === 3 && bt.myWins <= bt.oppWins)){
          cardPow += 2; skillNotes.push('落后手牌 +2');
        }
        break;
      case 'focus': skillNotes.push('碾压阈值 -1'); break;
      default: break;
    }
  }

  /* 连击加成：上一回合碾压 → 本回合骰子 +1 */
  const diceBonus = (bt.comboBonus || 0);
  const myDiceTotal = dice + diceBonus;
  const myTotal = cardPow + myDiceTotal;
  const oppTotal = oppCard + oppDice;

  let winner = 'draw';
  if(myTotal > oppTotal) winner = 'me';
  else if(oppTotal > myTotal) winner = 'opp';
  /* 平局处理：先看磐石技能，否则按「手牌点数 → 骰子点数 → 主场优势」依次打破平局。
     不能留着平局不收口 —— 三局里出现一局平，最终可能 1:1 无法分出胜负。 */
  if(winner === 'draw'){
    if(sk && sk.id === 'rock'){ winner = 'me'; skillNotes.push('磐石：平局判胜'); }
    else if(cardPow > oppCard){ winner = 'me'; skillNotes.push('平局→手牌高者胜'); }
    else if(cardPow < oppCard){ winner = 'opp'; }
    else if(dice > oppDice){ winner = 'me'; skillNotes.push('平局→骰子高者胜'); }
    else if(dice < oppDice){ winner = 'opp'; }
    else { winner = 'me'; skillNotes.push('完全平局→主场判胜'); }
  }

  if(winner === 'me') bt.myWins++;
  else if(winner === 'opp') bt.oppWins++;

  const adv = myTotal - oppTotal;
  bt.lastAdvantage = adv;
  /* 碾压奖励：赢够阈值 → 下回合 +1（精进把阈值从 3 降到 2） */
  const comboTh = (sk && sk.id === 'focus') ? 2 : 3;
  bt.comboBonus = (winner === 'me' && adv >= comboTh) ? 1 : 0;

  bt.log.push({
    round: bt.round,
    myCard: { ...myCard, power: cardPow },
    oppCard,
    myDice: dice, myDiceRaw: myDice, oppDice,
    myDiceTotal, myTotal, oppTotal,
    winner, adv, oppIdx,
    diceBonus,
    skill: sk, skillNotes,
  });

  bt.rollMine = myDice;
  bt.rollOpp = oppDice;

  /* 判定是否结束：先到 2 胜即结束；打满 3 局则按胜场多者（我方主场平手优先） */
  const need = 2;
  if(bt.myWins >= need || bt.oppWins >= need || bt.round >= 3){
    bt.phase = 'over';
    bt.won = bt.myWins > bt.oppWins;   // 平局收口后不会出现 myWins === oppWins
  } else {
    bt.round++;
    bt.phase = 'pick';
    bt.picked = -1;
  }
  return bt.log[bt.log.length - 1];
}


/* ⑦ 自动战斗：不解 DOM，直接按最优策略跑到结束（供「跳过动画」用） */
export function battleAutoPlay(){
  const bt = state.battle;
  if(!bt) return null;
  let guard = 0;
  while(bt.active && bt.phase === 'pick' && guard++ < 10){
    /* 策略：出当前剩余手牌里最高的一张 */
    const avail = bt.hand.map((h, i) => ({ h, i })).filter(x => !x.h.used).sort((a, b) => b.h.power - a.h.power);
    if(!avail.length) break;
    bt.phase = 'rolling';
    bt.picked = avail[0].i;
    battleResolveRound(avail[0].i, battleRoll(), battleRoll());
  }
  return bt;
}


/* 打开对战界面：返回 Promise，战斗结束后 resolve(won) */
export function openBattle(){
  return new Promise(resolve => {
    const bt = battleInit();
    state.battleDone = resolve;

    const el = $('battle');
    if(!el){ resolve(false); return; }
    el.classList.add('show');
    renderBattle();
  });
}


export function closeBattleShell(){
  const el = $('battle');
  if(el) el.classList.remove('show');
  const wrap = $('battleWrap');
  if(wrap) wrap.innerHTML = '';
}


/* ── 主渲染 ── */
export function renderBattle(){
  const bt = state.battle;
  const wrap = $('battleWrap');
  if(!bt || !wrap) return;

  const list = actives();
  const venue = bt.venue;
  const team = bt.team;

  const handCards = bt.hand.map((h, i) => {
    const m = MEMBERS[h.mi] || list[0];
    const buffed = venue && traitHas(m, venue.trait);
    const dim = h.used || (bt.phase !== 'pick');
    return `<button class="bt-card ${bt.picked === i ? 'picked' : ''} ${h.used ? 'used' : ''} ${dim && !h.used ? 'dim' : ''}"
      data-card="${i}" style="--mc:${m.color}"
      ${h.used || bt.phase !== 'pick' ? 'disabled' : ''}>
      <div class="bt-card-top">
        <span class="bt-card-av">${m.emoji}</span>
        <span class="bt-card-name">${esc(m.name)}</span>
      </div>
      <div class="bt-power">⚔ ${h.power}</div>
      ${h.skill ? `<div class="bt-skill" title="${esc(h.skill.desc)}">
        <span class="bt-skill-ico">${h.skill.icon}</span>
        <span class="bt-skill-name">${esc(h.skill.name)}</span>
      </div>` : ''}
      <div class="bt-card-foot">
        ${buffed ? `<span class="bt-venue-buff">场地 +1</span>` : `<span>实力 ${Math.round(m.skill)} · 名气 ${Math.round(m.fame)}</span>`}
      </div>
    </button>`;
  }).join('');

  const oppCards = bt.oppCards.map((p, i) => {
    const used = bt.oppUsed[i];
    const reveal = used || bt.phase === 'over';
    return `<div class="bt-opp-card ${reveal ? 'revealed' : ''} ${used ? 'used' : ''}">
      ${reveal ? '⚔ ' + p : '？'}
    </div>`;
  }).join('');

  const lastLog = bt.log.length ? bt.log[bt.log.length - 1] : null;
  const myDiceShown = bt.rollMine || '?';
  const oppDiceShown = bt.rollOpp || '?';
  const myTotal = lastLog ? lastLog.myTotal : null;
  const oppTotal = lastLog ? lastLog.oppTotal : null;

  const verdictTxt = lastLog
    ? (lastLog.winner === 'me' ? '你赢下本回合！' : (lastLog.winner === 'opp' ? '对手拿下本回合' : '平局'))
    : '';
  const verdictCls = lastLog ? (lastLog.winner === 'me' ? 'win' : (lastLog.winner === 'opp' ? 'lose' : 'draw')) : '';

  const logRows = bt.log.map(l =>
    `<div class="bt-log-row ${l.winner === 'me' ? 'win' : (l.winner === 'opp' ? 'lose' : 'draw')}">
      <span class="r">R${l.round}</span>
      <span class="calc">⚔${l.myCard.power}+🎲${l.myDice}${l.diceBonus ? '(连击+1)' : ''}${l.exposureUsed ? ' 🎬' : ''}${l.skill ? ' ' + l.skill.icon : ''} = <b>${l.myTotal}</b></span>
      <span style="color:var(--ink-3)">vs</span>
      <span class="calc">⚔${l.oppCard}+🎲${l.oppDice} = <b>${l.oppTotal}</b></span>
      <span style="margin-left:auto">${l.winner === 'me' ? '✅' : (l.winner === 'opp' ? '❌' : '➖')}</span>
    </div>`).join('');

  wrap.innerHTML = `
    <div class="bt-head">
      <div class="bt-round">ROUND <b>${Math.min(bt.round, 3)}</b> / 3</div>
      <div class="bt-venue">${venue.emoji} ${esc(venue.name)} <small>${esc(venue.note)}</small></div>
      <div class="bt-score">
        <span class="me">${bt.myWins}</span>
        <span class="vs">:</span>
        <span class="op">${bt.oppWins}</span>
      </div>
    </div>

    <div class="bt-versus">
      <div class="bt-side" style="--ac:var(--ok)">
        <span class="bt-avatar">🎤</span>
        <div>
          <div class="bt-side-name">时代少年团</div>
          <div class="bt-side-tag">三局两胜 · 我方 ${bt.myWins} 胜</div>
        </div>
      </div>
      <div class="bt-mid">VS</div>
      <div class="bt-side op" style="--ac:${team.color}">
        <div>
          <div class="bt-side-name">${esc(team.name)}</div>
          <div class="bt-side-tag">${esc(team.kind)} · ${esc(team.desc)}</div>
        </div>
        <span class="bt-avatar">${team.emoji}</span>
      </div>
    </div>

    <div class="bt-label">我方手牌 · 点击选择（每张附带技能）</div>
    <div class="bt-hand">${handCards}</div>

    <div class="bt-label">对手手牌 · 出牌后揭晓</div>
    <div class="bt-opp">${oppCards}</div>

    <div class="bt-dice-row">
      <div class="bt-dice-side">
        <div class="bt-dice mine" id="diceMine">${myDiceShown}</div>
        <div class="bt-dice-lb">我方骰子</div>
        <div class="bt-total"><small>合计</small>${myTotal != null ? '<b style="color:var(--ok)">' + myTotal + '</b>' : '—'}</div>
      </div>
      <div class="bt-mid-col">
        <div class="bt-vs-badge">VS</div>
        <div class="bt-verdict ${verdictCls}" id="btVerdict">${verdictTxt}</div>
      </div>
      <div class="bt-dice-side">
        <div class="bt-dice opp" id="diceOpp">${oppDiceShown}</div>
        <div class="bt-dice-lb">对手骰子</div>
        <div class="bt-total"><small>合计</small>${oppTotal != null ? '<b style="color:var(--bad)">' + oppTotal + '</b>' : '—'}</div>
      </div>
    </div>

    <div class="bt-foot">
      <div class="bt-exposure ${bt.exposure > 0 ? '' : 'empty'}" id="btExposure">
        🎬 曝光度 ×${bt.exposure}
      </div>
      <span style="font-size:10px;color:var(--ink-3)">${
        bt.useExposure ? '🎬 本回合骰子将掷两次取优'
        : (bt.comboBonus ? '🔥 连击生效：本回合骰子 +1' : '连续碾压（≥3 点）可触发连击')
      }</span>
      <div class="spacer"></div>
      <button class="btn ghost tiny" id="btAuto">⏭ 自动战斗</button>
      <button class="btn primary" id="btGo" ${bt.picked < 0 ? 'disabled' : ''}>出招 →</button>
    </div>

    ${logRows ? `<div class="bt-logbox">${logRows}</div>` : ''}
  `;

  /* 绑定 */
  wrap.querySelectorAll('[data-card]').forEach(btn => {
    btn.onclick = () => {
      if(bt.phase !== 'pick') return;
      const i = +btn.dataset.card;
      if(bt.hand[i].used) return;
      bt.picked = i;
      renderBattle();
    };
  });

  const goBtn = $('btGo');
  if(goBtn) goBtn.onclick = () => playRound();

  const autoBtn = $('btAuto');
  if(autoBtn) autoBtn.onclick = () => autoBattle();

  /* 曝光度：出招前点击标记，本回合我方骰子掷两次取较大值（消耗 1 点） */
  const exp = $('btExposure');
  if(exp && bt.exposure > 0 && bt.phase === 'pick'){
    exp.classList.add('usable');
    exp.title = '消耗 1 点曝光度：本回合骰子掷两次，取较大值';
    exp.onclick = () => {
      bt.useExposure = !bt.useExposure;
      renderBattle();
    };
    if(bt.useExposure){
      exp.style.boxShadow = '0 0 0 2px color-mix(in srgb,var(--gold),transparent 55%)';
      exp.innerHTML = '🎬 曝光度 ×' + bt.exposure + ' <b style="margin-left:4px">已启用</b>';
    }
  }
}


/* ── 打一回合（带动画）── */
export async function playRound(){
  const bt = state.battle;
  if(!bt || bt.phase !== 'pick' || bt.picked < 0) return;
  const pickIdx = bt.picked;
  bt.phase = 'rolling';
  renderBattle();

  /* 骰子滚动动画 */
  const dMine = $('diceMine'), dOpp = $('diceOpp');
  if(dMine) dMine.classList.add('rolling');
  if(dOpp) dOpp.classList.add('rolling');

  /* 曝光度：本回合骰子掷两次取较大值 */
  let myDice = battleRoll();
  let exposureUsed = false;
  if(bt.useExposure && bt.exposure > 0){
    const dice2 = battleRoll();
    myDice = Math.max(myDice, dice2);
    bt.exposure--;
    exposureUsed = true;
    bt.useExposure = false;
  }
  const oppDice = battleRoll();

  const dur = 620 / Math.max(1, (typeof SPEED_FACTOR !== 'undefined' ? SPEED_FACTOR : 1));
  const tick = 60;
  const t0 = Date.now();
  while(Date.now() - t0 < dur){
    if(dMine) dMine.textContent = 1 + Math.floor(Math.random() * 6);
    if(dOpp) dOpp.textContent = 1 + Math.floor(Math.random() * 6);
    await wait(tick);
  }
  if(dMine){ dMine.classList.remove('rolling'); dMine.classList.add('pop'); dMine.textContent = myDice; }
  if(dOpp){ dOpp.classList.remove('rolling'); dOpp.classList.add('pop'); dOpp.textContent = oppDice; }

  const res = battleResolveRound(pickIdx, myDice, oppDice);
  if(!res){ bt.phase = 'pick'; return; }
  if(exposureUsed && res){
    res.exposureUsed = true;
    toast('🎬 曝光度：本回合骰子取较大值');
  }

  /* 碾压连击提示 */
  if(res.winner === 'me' && res.adv >= 3){
    const wrap = $('battleWrap');
    const tip = document.createElement('div');
    tip.className = 'bt-combo';
    tip.textContent = res.adv >= 5 ? '🔥 高光时刻！' : '⚡ 全场沸腾！';
    if(wrap) wrap.appendChild(tip);
    setTimeout(() => tip.remove(), 1000);
  }

  await wait(420);
  renderBattle();

  /* 战斗是否结束 */
  if(bt.phase === 'over'){
    await wait(520);
    showBattleResult();
  }
}


/* ── 自动战斗（跳过动画）── */
export async function autoBattle(){
  const bt = state.battle;
  if(!bt) return;
  battleAutoPlay();
  renderBattle();
  await wait(300);
  showBattleResult();
}


/* ── 结果页 ── */
export function showBattleResult(){
  const bt = state.battle;
  const wrap = $('battleWrap');
  if(!bt || !wrap) return;

  const won = !!bt.won;
  const reward = battleApplyReward(won);
  const weekNo = bt.weekIdx + 1;

  const chips = won
    ? `<span class="bt-reward-chip up" style="animation-delay:.05s">💰 资金 +${fmtM(reward.money)}</span>
       <span class="bt-reward-chip up" style="animation-delay:.12s">⭐ 全员名气 +2</span>
       <span class="bt-reward-chip up" style="animation-delay:.19s">📣 涨粉 ×1.3（3 天）</span>
       <span class="bt-reward-chip up" style="animation-delay:.26s">🎖️ 经纪人评分 +2</span>`
    : `<span class="bt-reward-chip down" style="animation-delay:.05s">💸 资金 -${fmtM(reward.money)}</span>
       <span class="bt-reward-chip down" style="animation-delay:.12s">😔 全员心情 -3</span>
       <span class="bt-reward-chip down" style="animation-delay:.19s">🎖️ 经纪人评分 -1</span>`;

  const logRows = bt.log.map(l =>
    `<div class="bt-log-row ${l.winner === 'me' ? 'win' : (l.winner === 'opp' ? 'lose' : 'draw')}">
      <span class="r">R${l.round}</span>
      <span class="calc">⚔${l.myCard.power}+🎲${l.myDice} = <b>${l.myTotal}</b></span>
      <span style="color:var(--ink-3)">vs</span>
      <span class="calc">⚔${l.oppCard}+🎲${l.oppDice} = <b>${l.oppTotal}</b></span>
      <span style="margin-left:auto">${l.winner === 'me' ? '✅' : (l.winner === 'opp' ? '❌' : '➖')}</span>
    </div>`).join('');

  wrap.innerHTML = `
    <div class="bt-result">
      <div class="bt-result-ico">${won ? '🏆' : '💔'}</div>
      <div class="bt-result-title ${won ? 'win' : 'lose'}">${won ? '周榜夺冠！' : '遗憾落败'}</div>
      <div class="bt-result-sub">
        第 ${weekNo} 周 · ${esc(bt.venue.name)} · 击败「${esc(bt.team.name)}」${bt.myWins} : ${bt.oppWins}
      </div>
      <div class="bt-rewards">${chips}</div>
    </div>
    <div class="bt-label">回合回顾</div>
    <div class="bt-logbox">${logRows}</div>
    <div class="bt-foot" style="margin-top:14px">
      <div class="spacer"></div>
      <button class="btn primary" id="btFinish">继续运营 →</button>
    </div>
  `;

  if(won) burstConfetti(70);

  const fin = $('btFinish');
  if(fin) fin.onclick = () => finishBattle(won);
}


export function finishBattle(won){
  closeBattleShell();
  const resolve = state.battleDone;
  state.battleDone = null;
  state.battle = null;
  renderAll();
  if(resolve) resolve(won);
}


/* ⑧ 胜负奖励 */
export function battleApplyReward(won){
  const bt = state.battle;
  const weekNo = Math.floor(bt.weekIdx) + 1;
  if(won){
    const money = Math.round(15000 * (1 + bt.weekIdx * 0.15));
    state.coins += money;
    addBuff('fans', 1.3, 3, '涨粉×1.3', '🏆 周榜夺冠', false);
    actives().forEach(m => { m.fame = clamp(m.fame + 2); });
    state.player = clamp(state.player + 2, 0, 100);
    addLog(`🏆 周榜对战胜利！击败「${bt.team.name}」${bt.myWins}:${bt.oppWins} → 资金 +${fmtM(money)}、全员名气 +2、涨粉×1.3（3 天）、经纪人评分 +2`, 'good');
    return { won: true, money };
  } else {
    const money = Math.min(8000, Math.round(state.coins * 0.2));
    state.coins -= money;
    actives().forEach(m => { m.mood = clamp(m.mood - 3); });
    state.player = clamp(state.player - 1, 0, 100);
    addLog(`📉 周榜对战落败… 不敌「${bt.team.name}」${bt.myWins}:${bt.oppWins} → 资金 -${fmtM(money)}、全员心情 -3、经纪人评分 -1`, 'bad');
    return { won: false, money };
  }
}

