/* game/battle.js
   周榜对战 · 舞台指令战
   —— v1.15.0：指令/曝光/气势取代「手牌+骰子拼点」
*/
import { mut } from '../core/store.js';
import { stageHand } from './stage-plan.js';
import { MEMBERS, SPEED_FACTOR, state } from '../core/store.js';
import { $, actives, clamp, esc, fmtM, wait } from '../core/util.js';
import {
  BATTLE_EXPOSURE, BATTLE_SKILLS, BATTLE_STANCES, BATTLE_TEAMS, BATTLE_VENUES,
  EXPOSURE_LIST, STANCE_LIST, STYLE_STANCE_HINT,
} from '../data/battle.js';
import { traitHas } from '../data/members.js';
import { bestStageDuo } from './bonds.js';
import { addBuff, renderAll, journalPush } from './play.js';
import { addLog, burstConfetti, toast } from '../ui/fx.js';
import { battleAudio } from '../ui/audio.js';
import { discoverTrait, saveGame } from '../persist/save.js';

/* ══════════════════════════════════════════════════════════════
   ① 手牌点数 / 技能 / 指令可用性
   ══════════════════════════════════════════════════════════════ */

export function battleCardPower(m, venue){
  let p = (m.skill * 0.5 + m.fame * 0.3 + m.stamina * 0.1 + m.mood * 0.1) / 10;
  if(venue && traitHas(m, venue.trait)) p += 1;
  return Math.max(1, Math.floor(p));
}

export function battleSkillOf(m){
  const ids = (m && m.traits) || [];
  for(const id of ids){ if(BATTLE_SKILLS[id]) return BATTLE_SKILLS[id]; }
  return null;
}

/* 微随机 0~2（稳住归 0；改判固定 2；镜头用骰子替代） */
function microRoll(){
  return Math.floor(mut.gameRng() * 3);
}

/* 镜头骰 1~4（爆发 → 上限 6） */
function camDice(maxSide){
  return 1 + Math.floor(mut.gameRng() * maxSide);
}

/* 指令是否可选 */
export function stanceAvailable(bt, stanceId){
  const st = BATTLE_STANCES[stanceId];
  if(!st) return false;
  if(stanceId === 'scout'){
    if(bt.exposure < (st.costsExposure || 1)) return false;
    if(bt.scouted) return false;   /* 本回合已识破则无需再读 */
    return true;
  }
  if(stanceId === 'comeback'){
    /* 仅落后可用：1:2，或 R3 时 ≤ 落后 */
    if(bt.myWins < bt.oppWins) return true;
    if(bt.round >= 3 && bt.myWins <= bt.oppWins) return true;
    return false;
  }
  return true;
}

/* ══════════════════════════════════════════════════════════════
   ② 对手：手牌生成 + 预生成三回合意图（识破只是揭开，不改写未来）
   ══════════════════════════════════════════════════════════════ */

export function battleOppCards(weekIdx, difficulty, team){
  const diffMod = difficulty === '困难' ? 1 : (difficulty === '随心所欲' ? -1 : 0);
  /* v1.15.0：沿用平滑成长基准；v1.16.0 对手「赛季形态」——连胜队伍更稳、连败队伍更凶 */
  const rank = mut.saveData?.battleRank || { streak: 0 };
  const form = rank.streak >= 2 ? 0.45 : rank.streak <= -2 ? -0.2 : 0;
  const base = 6.2 + weekIdx * 0.25 + diffMod + form;
  const spread = { balanced:0.5, rush:2, comeback:1.5, steady:0.5, wild:3 }[team.style] || 1;
  const cards = [];
  for(let i = 0; i < 3; i++){
    let p = base + (mut.gameRng() * 2 - 1) * spread;
    if(team.style === 'comeback') p += (i === 2 ? 2.5 : -0.8);
    if(team.style === 'steady') p = Math.min(p, base + 0.4);
    if(team.style === 'rush' && i === 0) p += 1.2;
    /* 赛季后期微强化：第 4 周起 +0.3 */
    if(weekIdx >= 3) p += 0.3;
    cards.push(Math.max(1, Math.round(p)));
  }
  return cards;
}

/* 风格 → 三回合指令序列（预生成） */
function planOppStances(team, oppCards){
  const byPower = oppCards.map((p, i) => ({ p, i })).sort((a, b) => b.p - a.p);
  const plan = [];
  switch(team.style){
    case 'rush':
      plan.push('rush', 'rush', 'rush');
      break;
    case 'comeback':
      plan.push('guard', 'guard', 'comeback');
      break;
    case 'steady':
      plan.push('guard', 'guard', 'rush');
      break;
    case 'wild':
      for(let r = 0; r < 3; r++){
        const keys = Object.keys(BATTLE_STANCES).filter(id => id !== 'scout');
        plan.push(keys[Math.floor(mut.gameRng() * keys.length)]);
      }
      break;
    default: /* balanced：高牌配全力，其余偏稳/镜头 */
      plan.push('rush', 'cam', 'guard');
      break;
  }
  /* 指令与出牌顺序对齐：rush 首回合出最高；comeback 第三回合出最高 */
  let order;
  if(team.style === 'rush') order = byPower.map(x => x.i);
  else if(team.style === 'comeback') order = [byPower[byPower.length - 1].i, byPower[1].i, byPower[0].i].filter((v, i, a) => a.indexOf(v) === i);
  else if(team.style === 'steady') order = [byPower[Math.min(1, byPower.length - 1)].i, byPower[byPower.length - 1].i, byPower[0].i];
  else order = byPower.map(x => x.i);
  /* 补齐未覆盖的索引 */
  for(let i = 0; i < 3; i++){
    if(order.indexOf(i) < 0) order.push(i);
  }
  return { stances: plan, cardOrder: order.slice(0, 3) };
}

/* ══════════════════════════════════════════════════════════════
   ③ 开战
   ══════════════════════════════════════════════════════════════ */

export function battleInit(){
  const stage = state.week?.stage;
  const weekIdx = Math.floor((state.day - 1) / 7);
  const used = state.battleUsedTeams || (state.battleUsedTeams = []);
  const pool = BATTLE_TEAMS.filter(t => used.indexOf(t.name) < 0 && (!t.gag || state.fixedStart || mut.saveData.gags !== false));
  const team = pool.length
    ? pool[Math.floor(mut.gameRng() * pool.length)]
    : BATTLE_TEAMS[Math.floor(mut.gameRng() * BATTLE_TEAMS.length)];
  used.push(team.name);

  const venueRoll = mut.gameRng();
  const venue = stage?.venue || BATTLE_VENUES[Math.floor(venueRoll * BATTLE_VENUES.length)];

  const list = actives();
  const scored = list.map((m, i) => ({
    mi: state.solo != null ? state.solo : i,
    power: battleCardPower(m, venue),
  })).sort((a, b) => b.power - a.power);

  const hand = stageHand(scored, stage);
  while(hand.length < 3 && hand.length > 0){
    const base = hand[hand.length % Math.max(1, scored.length)];
    hand.push({ mi: base.mi, power: base.power, dup: true });
  }

  const oppCards = battleOppCards(weekIdx, state.difficulty, team);
  const plan = planOppStances(team, oppCards);

  /* 宿敌记忆（跨局 + 本季）：老对手再遇会触发针对性变阵与复仇赏金 */
  const histRival = (mut.saveData?.rivalries && mut.saveData.rivalries[team.name]) || null;
  const runRival = (state.rivals && state.rivals[team.name]) || null;
  const metTotal = (histRival ? (histRival.wins || 0) + (histRival.losses || 0) : 0);
  let rival = null;
  if(metTotal > 0){
    const revenge = histRival.lastWon === false;
    const adapted = (histRival.wins || 0) > (histRival.losses || 0);
    if(adapted){
      /* 上次被我们击败，本场中后局尝试变阵（用镜头/轮换打乱死板脚本） */
      plan.stances[1] = plan.stances[1] === 'rush' ? 'cam' : 'swap';
    }
    rival = {
      wins: histRival.wins || 0,
      losses: histRival.losses || 0,
      revenge,
      adapted,
      seasonMet: runRival ? runRival.met : 0,
    };
  }

  /* 唱跳燃曲专辑打歌联动：本周发行燃曲专辑，全员手牌 +1 */
  const albumBoost = state.album?.stageBoostWeek === weekIdx ? 1 : 0;
  /* 双人舞台小分队连携：手牌存在高羁绊/王牌搭档时开局气势 +1 */
  const duo = bestStageDuo(hand.map(h => h.mi));

  const hasGab = hand.some(h => {
    const sk = battleSkillOf(MEMBERS[h.mi]);
    return sk && sk.id === 'gab';
  });
  if(hasGab) try{ discoverTrait('eloquent'); }catch(e){}

  state.battle = {
    active: true,
    weekIdx,
    round: 1,
    myWins: 0, oppWins: 0,
    team,
    venue,
    rival,
    duo,
    albumBoost,
    rehearsalProtection: hand.some(card => stage?.practiced.includes(card.mi)),
    hand: hand.map((h, i) => ({
      ...h, power: h.power + albumBoost, idx: i, used: false,
      skill: battleSkillOf(MEMBERS[h.mi]),
      powerMod: 0,          /* 全力失败过劳 / 逆袭特技等临时修正 */
    })),
    oppCards,
    oppUsed: [false, false, false],
    oppPlan: plan,
    exposure: 2 + (hasGab ? 1 : 0),
    exposureMax: 2 + (hasGab ? 1 : 0),
    momentum: duo ? 1 : 0,
    momentumMax: 3,
    picked: -1,
    pickedStance: null,
    phase: 'pick',          /* pick | rolling | over */
    log: [],
    lastOppPick: -1,
    /* 本回合曝光状态 */
    scouted: false,
    useAdjust: false,
    useSurge: false,
    /* 上回合遗留 */
    overheatPenalty: 0,     /* 全力失败 → 下回合手牌 -1 */
    highlights: { scout: 0, surgeWins: 0, comebacks: 0 },
  };
  return state.battle;
}

/* ══════════════════════════════════════════════════════════════
   ④ 曝光度操作
   ══════════════════════════════════════════════════════════════ */

export function battleCanExposure(bt, id){
  if(!bt || bt.phase !== 'pick') return false;
  if(bt.exposure < (BATTLE_EXPOSURE[id]?.cost || 1)) return false;
  if(id === 'scout' && bt.scouted) return false;
  if(id === 'adjust' && bt.useAdjust) return false;
  if(id === 'surge' && bt.useSurge) return false;
  return true;
}

export function battleUseExposure(bt, id){
  if(!battleCanExposure(bt, id)) return false;
  const cost = BATTLE_EXPOSURE[id]?.cost || 1;
  bt.exposure -= cost;
  if(id === 'scout'){
    bt.scouted = true;
    bt.highlights.scout++;
  } else if(id === 'adjust'){
    bt.useAdjust = true;
  } else if(id === 'surge'){
    bt.useSurge = true;
  }
  return true;
}

/* 当前回合对手意图（预生成，识破只是揭开） */
export function battleOppIntent(bt){
  const r = Math.min(bt.round, 3) - 1;
  const cardIdx = bt.oppPlan.cardOrder[r];
  const stanceId = bt.oppPlan.stances[r];
  return {
    cardIdx,
    power: bt.oppCards[cardIdx],
    stance: BATTLE_STANCES[stanceId] || BATTLE_STANCES.guard,
  };
}

/* ══════════════════════════════════════════════════════════════
   ⑤ 结算一回合（纯逻辑，不碰 DOM）
   ══════════════════════════════════════════════════════════════ */

export function battleResolveRound(pickIdx, stanceId){
  const bt = state.battle;
  if(!bt || !bt.active || bt.phase !== 'rolling') return null;

  const myCard = bt.hand[pickIdx];
  if(!myCard || myCard.used) return null;
  if(!BATTLE_STANCES[stanceId]) return null;
  /* 读破站位只买情报，不作为最终作战指令落子 */
  if(stanceId === 'scout') return null;

  const intent = battleOppIntent(bt);
  const oppIdx = intent.cardIdx;
  if(bt.oppUsed[oppIdx]) return null;
  myCard.used = true;
  bt.oppUsed[oppIdx] = true;
  bt.lastOppPick = oppIdx;

  const oppStance = intent.stance;
  const myStance = BATTLE_STANCES[stanceId] || BATTLE_STANCES.guard;
  const sk = myCard.skill;

  /* ── 我方表现 ── */
  let myCardPow = myCard.power + (myCard.powerMod || 0);
  let myBonus = 0;
  let myMicro = microRoll();
  let myCam = 0;
  const myNotes = [];

  /* 逆袭特技：落后时手牌 +1 */
  if(sk && sk.id === 'revive' && bt.myWins < bt.oppWins){
    myCardPow += 1;
    myNotes.push('逆袭特技 +1');
  }
  /* 场地已在建牌时计入；过劳 */
  if(bt.overheatPenalty){
    myCardPow = Math.max(1, myCardPow - bt.overheatPenalty);
    if(bt.overheatPenalty) myNotes.push(`过劳 −${bt.overheatPenalty}`);
  }

  switch(myStance.id){
    case 'guard':
      myMicro = (sk && sk.id === 'guard') ? Math.max(1, myMicro) : 0;
      myNotes.push(myMicro ? '稳守地板' : '微随机 0');
      break;
    case 'rush':
      myBonus += 2;
      if(sk && sk.id === 'strike'){ myBonus += 1; myNotes.push('强攻 +1'); }
      myNotes.push('全力 +2');
      break;
    case 'cam': {
      const side = (sk && sk.id === 'burst') ? 6 : 4;
      myCam = camDice(side);
      myMicro = 0;
      myNotes.push(`镜头 +${myCam}${side === 6 ? '（爆发）' : ''}`);
      break;
    }
    case 'swap': {
      myCardPow = Math.max(1, myCardPow - 1);
      /* 轮换奇袭：取手牌中另一张未用成员的特技强效；无特技则 +2 */
      const other = bt.hand.find((h, i) => i !== pickIdx && !h.used);
      const altSk = other && other.skill;
      if(altSk){
        myBonus += 3;
        myNotes.push(`轮换·${altSk.name} 强效 +3`);
      } else {
        myBonus += 2;
        myNotes.push('轮换 +2');
      }
      myMicro = Math.min(myMicro, 1);
      break;
    }
    case 'comeback':
      myBonus += 3;
      myNotes.push('逆袭 +3');
      myMicro = Math.min(myMicro, 1);
      break;
    default: break;
  }

  if(bt.useAdjust){
    myMicro = 2;
    myNotes.push('改判拉满');
  }

  /* ── 对手表现 ── */
  let oppCardPow = intent.power;
  let oppBonus = 0;
  let oppMicro = microRoll();
  let oppCam = 0;
  const oppNotes = [];

  switch(oppStance.id){
    case 'guard':
      oppMicro = 0;
      oppNotes.push('稳住');
      break;
    case 'rush':
      /* 硬克制：我方「稳住」完全接住「全力」——加成与微随机一并清零 */
      if(myStance.id === 'guard'){
        oppBonus = 0;
        oppMicro = 0;
        oppNotes.push('全力被稳住完全接住');
      } else if(myStance.id === 'comeback'){
        oppBonus = 2;
        oppNotes.push('全力 +2（逆袭无视稳守减伤语境下仍全力）');
      } else {
        oppBonus += 2;
        oppNotes.push('全力 +2');
      }
      break;
    case 'cam':
      oppCam = camDice(4);
      oppMicro = 0;
      oppNotes.push(`镜头 +${oppCam}`);
      break;
    case 'swap':
      oppCardPow = Math.max(1, oppCardPow - 1);
      oppBonus += 2;
      oppNotes.push('轮换 +2');
      break;
    case 'comeback':
      oppBonus += 3;
      oppNotes.push('逆袭 +3');
      break;
    default: break;
  }

  /* 我方人气：对手 −1 */
  if(sk && sk.id === 'charm'){
    oppCardPow = Math.max(1, oppCardPow - 1);
    oppNotes.push('人气 −1');
  }

  /* 我方稳住 vs 对手逆袭：设计为逆袭无视稳住减伤——仅针对我方 rush 被 guard 压制的情形；
     对手 comeback 的 +3 不受我方 guard 削减（已在 rush 分支处理）。 */

  const myMomentum = bt.momentum;
  const myTotal = myCardPow + myBonus + myMomentum + myCam + myMicro;
  const oppTotal = oppCardPow + oppBonus + oppCam + oppMicro;

  let winner = 'draw';
  if(myTotal > oppTotal) winner = 'me';
  else if(oppTotal > myTotal) winner = 'opp';

  /* 平局：磐石 → 手牌 → 镜头/微随机 → 主场 */
  if(winner === 'draw'){
    if(sk && sk.id === 'rock'){ winner = 'me'; myNotes.push('磐石判胜'); }
    else if(myCardPow > oppCardPow){ winner = 'me'; myNotes.push('平局→手牌高'); }
    else if(myCardPow < oppCardPow){ winner = 'opp'; }
    else if((myCam + myMicro) > (oppCam + oppMicro)){ winner = 'me'; myNotes.push('平局→表现高'); }
    else if((myCam + myMicro) < (oppCam + oppMicro)){ winner = 'opp'; }
    else { winner = 'me'; myNotes.push('完全平局→主场'); }
  }

  const adv = myTotal - oppTotal;
  const comboTh = (sk && sk.id === 'focus') ? 2 : 3;

  /* 气势：本回合用的是旧值，结算后更新给下一回合 */
  let momentumGain = 0;
  if(winner === 'me' && adv >= comboTh){
    momentumGain = 1;
    if(bt.useSurge) momentumGain += 1;
  } else if(winner === 'me' && adv > 0){
    momentumGain = 0;
  }
  const momentumBefore = bt.momentum;
  if(winner === 'me'){
    bt.momentum = clamp(bt.momentum + momentumGain, 0, bt.momentumMax);
    if(momentumGain >= 1 && bt.useSurge) bt.highlights.surgeWins++;
  } else if(winner === 'opp'){
    /* 小幅回落，避免气势只涨不跌 */
    bt.momentum = Math.max(0, bt.momentum - 1);
  }

  /* 全力失败过劳 */
  let nextOverheat = 0;
  if(myStance.id === 'rush' && winner === 'opp') nextOverheat = 1;

  /* 记录 */
  const logEntry = {
    round: bt.round,
    myCard: { ...myCard, power: myCardPow },
    oppCard: oppCardPow,
    myStance, oppStance,
    myBonus, oppBonus,
    myMicro, oppMicro,
    myCam, oppCam,
    myMomentum, momentumGain,
    myTotal, oppTotal,
    winner, adv, oppIdx,
    skill: sk, myNotes, oppNotes,
    exposureUsed: {
      scout: bt.scouted,
      adjust: bt.useAdjust,
      surge: bt.useSurge && winner === 'me' && momentumGain > 0,
    },
    scouted: bt.scouted,
  };
  bt.log.push(logEntry);

  if(winner === 'me') bt.myWins++;
  else if(winner === 'opp') bt.oppWins++;

  if(bt.round === 3 && winner === 'me' && bt.myWins <= bt.oppWins + 1){
    /* R3 翻盘计入高光 */
    if(bt.oppWins >= 1 || adv >= 3) bt.highlights.comebacks++;
  } else if(myStance.id === 'comeback' && winner === 'me'){
    bt.highlights.comebacks++;
  }

  /* 重置本回合曝光开关 */
  bt.scouted = false;
  bt.useAdjust = false;
  bt.useSurge = false;
  if(nextOverheat && bt.rehearsalProtection){
    bt.rehearsalProtection = false;
    nextOverheat = 0;
    bt.log.at(-1).myNotes.push('赛前排练抵消了过劳');
  }
  bt.overheatPenalty = nextOverheat;
  bt.picked = -1;
  bt.pickedStance = null;

  const need = 2;
  if(bt.myWins >= need || bt.oppWins >= need || bt.round >= 3){
    bt.phase = 'over';
    bt.won = bt.myWins > bt.oppWins;
  } else {
    bt.round++;
    bt.phase = 'pick';
  }
  return logEntry;
}

/* ══════════════════════════════════════════════════════════════
   ⑥ 自动战斗（启发式；脚本胜率应显著低于会玩的玩家）
   ══════════════════════════════════════════════════════════════ */

function autoChoose(bt){
  const intent = battleOppIntent(bt);
  const avail = bt.hand
    .map((h, i) => ({ h, i }))
    .filter(x => !x.h.used)
    .sort((a, b) => (b.h.power + (b.h.powerMod || 0)) - (a.h.power + (a.h.powerMod || 0)));
  const pickIdx = avail.length ? avail[0].i : 0;

  /* 关键局或有气势时识破 */
  if(bt.exposure >= 1 && !bt.scouted && (bt.round === 3 || bt.momentum >= 2 || bt.myWins === 1)){
    battleUseExposure(bt, 'scout');
  }
  /* 落后且能逆袭 */
  let stanceId = 'guard';
  const behind = bt.myWins < bt.oppWins || (bt.round >= 3 && bt.myWins <= bt.oppWins);

  /* 已识破 → 硬反制 */
  if(bt.scouted){
    const os = intent.stance.id;
    if(os === 'rush') stanceId = 'guard';
    else if(os === 'guard') stanceId = 'rush';
    else if(os === 'cam') stanceId = 'guard';
    else if(os === 'comeback' && behind) stanceId = 'guard';
    else if(os === 'swap') stanceId = 'rush';
    else stanceId = 'rush';
    if(behind && stanceAvailable(bt, 'comeback') && (bt.exposure >= 0) && bt.round >= 3){
      stanceId = 'comeback';
    }
  } else {
    /* 未识破 → 按风格先验 */
    switch(bt.team.style){
      case 'rush':
        stanceId = behind && stanceAvailable(bt, 'comeback') ? 'comeback' : 'guard';
        break;
      case 'comeback':
        stanceId = (bt.round >= 3) ? (stanceAvailable(bt, 'comeback') ? 'comeback' : 'rush') : 'guard';
        break;
      case 'steady':
        stanceId = (bt.round >= 3) ? 'rush' : 'guard';
        break;
      case 'wild':
        stanceId = bt.exposure >= 1 ? 'scout' : 'cam';
        break;
      default:
        stanceId = (bt.round === 2) ? 'cam' : 'rush';
        break;
    }
  }

  /* 读破站位：有曝光且未识破时，R1 可买情报 */
  if(stanceId !== 'scout' && !bt.scouted && bt.exposure >= 1 && bt.round === 1 && bt.team.style === 'wild'){
    stanceId = 'scout';
  }
  if(!stanceAvailable(bt, stanceId)){
    stanceId = stanceAvailable(bt, 'guard') ? 'guard'
      : stanceAvailable(bt, 'rush') ? 'rush'
      : stanceAvailable(bt, 'cam') ? 'cam' : 'guard';
  }

  return { pickIdx, stanceId };
}

export function battleAutoPlay(){
  const bt = state.battle;
  if(!bt) return null;
  let guard = 0;
  while(bt.active && bt.phase === 'pick' && guard++ < 12){
    const { pickIdx, stanceId } = autoChoose(bt);
    /* scout 指令：买情报后立刻改用实际作战指令 */
    let finalStance = stanceId;
    if(finalStance === 'scout'){
      battleUseExposure(bt, 'scout');
      const again = autoChoose(bt);
      finalStance = again.stanceId === 'scout' ? 'guard' : again.stanceId;
    }
    bt.phase = 'rolling';
    bt.picked = pickIdx;
    bt.pickedStance = finalStance;
    battleResolveRound(pickIdx, finalStance);
  }
  return bt;
}

/* ══════════════════════════════════════════════════════════════
   ⑦ UI 壳
   ══════════════════════════════════════════════════════════════ */

export function openBattle(){
  return new Promise(resolve => {
    const bt = battleInit();
    state.battleDone = resolve;
    const el = $('battle');
    if(!el){ resolve(false); return; }
    el.classList.add('show');
    battleAudio.open();
    renderBattle();
  });
}

export function closeBattleShell(){
  const el = $('battle');
  if(el) el.classList.remove('show');
  const wrap = $('battleWrap');
  if(wrap) wrap.innerHTML = '';
  battleAudio.close();
}

function pips(n, max){
  let s = '';
  for(let i = 0; i < max; i++) s += i < n ? '●' : '○';
  return s;
}

function exposureBar(n){
  let s = '';
  for(let i = 0; i < Math.max(n, 0); i++) s += '▮';
  if(n <= 0) s = '▯▯';
  return s;
}

/* ── 主渲染 ── */
export function renderBattle(){
  const bt = state.battle;
  const wrap = $('battleWrap');
  if(!bt || !wrap) return;

  const list = actives();
  const venue = bt.venue;
  const team = bt.team;
  const intent = battleOppIntent(bt);

  const handCards = bt.hand.map((h, i) => {
    const m = MEMBERS[h.mi] || list[0];
    const buffed = venue && traitHas(m, venue.trait);
    const dim = h.used || bt.phase !== 'pick';
    const effPow = h.used ? h.power : Math.max(1, h.power + (h.powerMod || 0) - (bt.overheatPenalty || 0));
    return `<button class="bt-card ${bt.picked === i ? 'picked' : ''} ${h.used ? 'used' : ''} ${dim && !h.used ? 'dim' : ''}"
      data-card="${i}" style="--mc:${m.color}"
      ${h.used || bt.phase !== 'pick' ? 'disabled' : ''}>
      <div class="bt-card-top">
        <span class="bt-card-av">${m.emoji}</span>
        <span class="bt-card-name">${esc(m.name)}</span>
      </div>
      <div class="bt-power">⚔ ${effPow}</div>
      ${h.skill ? `<div class="bt-skill" title="${esc(h.skill.desc)}">
        <span class="bt-skill-ico">${h.skill.icon}</span>
        <span class="bt-skill-name">${esc(h.skill.name)}</span>
      </div>` : ''}
      <div class="bt-card-foot">
        ${buffed ? `<span class="bt-venue-buff">场地 +1</span>` : `<span>实力 ${Math.round(m.skill)} · 名气 ${Math.round(m.fame)}</span>`}
        ${!h.used && bt.overheatPenalty ? `<span class="bt-overheat">过劳 −${bt.overheatPenalty}</span>` : ''}
      </div>
    </button>`;
  }).join('');

  const oppCards = bt.oppCards.map((p, i) => {
    const used = bt.oppUsed[i];
    /* 识破：亮出本回合对手将出的那张；已用过的照常亮 */
    const isThisRound = bt.scouted && intent.cardIdx === i && !used;
    const reveal = used || isThisRound || bt.phase === 'over';
    return `<div class="bt-opp-card ${reveal ? 'revealed' : ''} ${used ? 'used' : ''} ${isThisRound ? 'scout-hint' : ''}">
      ${reveal ? '⚔ ' + p : '？'}
      ${isThisRound ? `<span class="bt-scout-tag">本回合</span>` : ''}
    </div>`;
  }).join('');

  const lastLog = bt.log.length ? bt.log[bt.log.length - 1] : null;
  const myScoreShown = lastLog && bt.phase !== 'pick' ? lastLog.myTotal : '—';
  const oppScoreShown = lastLog && bt.phase !== 'pick' ? lastLog.oppTotal : '—';
  const verdictTxt = lastLog && bt.phase !== 'pick'
    ? (lastLog.winner === 'me' ? '你赢下本回合！' : '对手拿下本回合')
    : '';
  const verdictCls = lastLog && bt.phase !== 'pick'
    ? (lastLog.winner === 'me' ? 'win' : (lastLog.winner === 'opp' ? 'lose' : 'draw'))
    : '';

  const stancesHtml = STANCE_LIST.map(st => {
    const avail = stanceAvailable(bt, st.id);
    const picked = bt.pickedStance === st.id;
    const locked = bt.phase !== 'pick';
    let descText = st.desc;
    if(st.id === 'swap'){
      const other = bt.hand.find((h, i) => i !== bt.picked && !h.used);
      const otherM = other ? MEMBERS[other.mi] : null;
      descText = other && other.skill && otherM
        ? `当前接管：${otherM.name} · ${other.skill.icon}${other.skill.name}（强效 +3，手牌 −1）`
        : '表现=手牌−1，替补支援 +2（无可用特技）';
    }
    return `<button class="bt-stance ${picked ? 'picked' : ''} ${!avail ? 'off' : ''}"
      data-stance="${st.id}" ${!avail || locked ? 'disabled' : ''}
      title="${esc(descText)}">
      <span class="bt-stance-ico">${st.icon}</span>
      <span class="bt-stance-name">${esc(st.name)}</span>
      <span class="bt-stance-desc">${esc(descText)}</span>
      ${st.costsExposure ? `<span class="bt-stance-cost">曝光 −${st.costsExposure}</span>` : ''}
    </button>`;
  }).join('');

  const expHtml = EXPOSURE_LIST.map(ex => {
    const can = battleCanExposure(bt, ex.id);
    const active = (ex.id === 'scout' && bt.scouted)
      || (ex.id === 'adjust' && bt.useAdjust)
      || (ex.id === 'surge' && bt.useSurge);
    return `<button class="bt-exp-btn ${active ? 'on' : ''} ${can ? 'usable' : 'off'}"
      data-exp="${ex.id}" ${!can ? 'disabled' : ''} title="${esc(ex.desc)}">
      <b>${ex.icon} ${esc(ex.name)}</b>
      <small>${esc(ex.desc)}</small>
      <i>−${ex.cost}</i>
    </button>`;
  }).join('');

  const intelHtml = bt.scouted
    ? `<div class="bt-intel on">
        <span class="bt-intel-ico">🔍</span>
        <span><b>读破！</b> 对手本回合：⚔ ${intent.power} · ${intent.stance.icon} ${esc(intent.stance.name)}</span>
        <small>${esc(intent.stance.desc)}</small>
      </div>`
    : `<div class="bt-intel">
        <span class="bt-intel-ico">🎭</span>
        <span>对手风格：<b>${esc(team.kind)}</b> · ${esc(team.desc)}</span>
        <small>破绽：${esc(STYLE_STANCE_HINT[team.style] || '观察出牌节奏')}</small>
      </div>`;

  const logRows = bt.log.map(l => {
    const myCalc = `⚔${l.myCard.power}${l.myBonus ? '+' + l.myBonus : ''}${l.myCam ? '+🎲' + l.myCam : ''}${l.myMomentum ? '+气势' + l.myMomentum : ''}${l.myMicro ? '+微' + l.myMicro : ''}`;
    const oppCalc = `⚔${l.oppCard}${l.oppBonus ? '+' + l.oppBonus : ''}${l.oppCam ? '+🎲' + l.oppCam : ''}${l.oppMicro ? '+微' + l.oppMicro : ''}`;
    return `<div class="bt-log-row ${l.winner === 'me' ? 'win' : 'lose'}">
      <span class="r">R${l.round}</span>
      <span class="bt-log-stance">${l.myStance.icon}</span>
      <span class="calc">${myCalc} = <b>${l.myTotal}</b></span>
      <span style="color:var(--ink-3)">vs</span>
      <span class="bt-log-stance">${l.oppStance.icon}</span>
      <span class="calc">${oppCalc} = <b>${l.oppTotal}</b></span>
      <span style="margin-left:auto">${l.winner === 'me' ? '✅' : '❌'}</span>
    </div>`;
  }).join('');

  const comboTip = lastLog && lastLog.winner === 'me' && lastLog.adv >= 3
    ? (lastLog.adv >= 5 ? '🔥 高光时刻！' : '⚡ 全场沸腾！')
    : '';

  wrap.innerHTML = `
    <div class="bt-head">
      <div class="bt-round">ROUND <b>${Math.min(bt.round, 3)}</b> / 3</div>
      <div class="bt-venue">${venue.emoji} ${esc(venue.name)} <small>${esc(venue.note)}${bt.rehearsalProtection ? ' · 排练保护 1 次' : ''}</small></div>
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

    <div class="bt-res-bars">
      <div class="bt-res-bar me">
        <span class="bt-res-lb">气势</span>
        <span class="bt-res-pips mom">${pips(bt.momentum, bt.momentumMax)}</span>
        <span class="bt-res-lb">曝光</span>
        <span class="bt-res-pips exp">${exposureBar(bt.exposure)} <em>×${bt.exposure}</em></span>
      </div>
      <div class="bt-res-note">${bt.overheatPenalty ? '⚠️ 下回合手牌过劳 −' + bt.overheatPenalty : (bt.momentum ? '🔥 气势 +' + bt.momentum + ' 已注入本回合' : '读风格 · 花曝光 · 下指令')}</div>
      <div class="bt-res-bar op">
        <span class="bt-res-lb">对手</span>
        <span class="bt-res-pips">${team.emoji} ${esc(team.name)}</span>
      </div>
    </div>

    ${bt.rival ? `<div class="bt-rival-banner">
      <span>🔥 <b>宿敌重逢</b> · 历史交手 ${bt.rival.wins} 胜 ${bt.rival.losses} 负</span>
      <small>${bt.rival.revenge ? '上次惜败！本场复仇夺冠奖金额外 +25%' : (bt.rival.adapted ? '对手已针对我方习惯微调中局战术' : '老对手再度同台')}</small>
    </div>` : ''}
    ${bt.duo || bt.albumBoost ? `<div class="bt-duo-banner">
      ${bt.duo ? `<span>💞 <b>舞台连携</b> · ${esc(bt.duo.label)}（${esc(bt.duo.tag)}）→ 开局气势 +1</span>` : ''}
      ${bt.albumBoost ? `<span>💿 <b>唱跳燃曲打歌加成</b> → 全员手牌 +1</span>` : ''}
    </div>` : ''}

    ${intelHtml}

    <div class="bt-label">我方手牌 · 点击选择</div>
    <div class="bt-hand">${handCards}</div>

    <div class="bt-label">对手手牌 · 出招后揭晓${bt.scouted ? '（已读破本回合）' : ''}</div>
    <div class="bt-opp">${oppCards}</div>

    <div class="bt-label">舞台指令 · 选 1 条（手牌管底盘，指令管打法）</div>
    <div class="bt-stances">${stancesHtml}</div>

    <div class="bt-dice-row">
      <div class="bt-dice-side">
        <div class="bt-dice mine" id="diceMine">${myScoreShown}</div>
        <div class="bt-dice-lb">我方表现</div>
        <div class="bt-total"><small>合计</small>${lastLog && bt.phase !== 'pick' ? '<b style="color:var(--ok)">' + lastLog.myTotal + '</b>' : '—'}</div>
      </div>
      <div class="bt-mid-col">
        <div class="bt-vs-badge">VS</div>
        <div class="bt-verdict ${verdictCls}" id="btVerdict">${verdictTxt}</div>
        ${comboTip ? `<div class="bt-combo-inline">${comboTip}</div>` : ''}
      </div>
      <div class="bt-dice-side">
        <div class="bt-dice opp" id="diceOpp">${oppScoreShown}</div>
        <div class="bt-dice-lb">对手表现</div>
        <div class="bt-total"><small>合计</small>${lastLog && bt.phase !== 'pick' ? '<b style="color:var(--bad)">' + lastLog.oppTotal + '</b>' : '—'}</div>
      </div>
    </div>

    ${lastLog && bt.phase !== 'pick' ? `
      <div class="bt-breakdown">
        <div class="bt-bd-col me">
          <span>${lastLog.myStance.icon} ${esc(lastLog.myStance.name)}</span>
          <small>${lastLog.myNotes.map(esc).join(' · ') || '—'}</small>
        </div>
        <div class="bt-bd-col op">
          <span>${lastLog.oppStance.icon} ${esc(lastLog.oppStance.name)}</span>
          <small>${lastLog.oppNotes.map(esc).join(' · ') || '—'}</small>
        </div>
      </div>` : ''}

    <div class="bt-label">曝光度 · 每场重置 · 决策前花掉</div>
    <div class="bt-exp-row">${expHtml}</div>

    <div class="bt-foot">
      <span style="font-size:10px;color:var(--ink-3)">${
        bt.phase === 'pick'
          ? (bt.picked >= 0 && bt.pickedStance ? '就绪 → 出招' : '先选手牌，再选指令')
          : '…'
      }</span>
      <div class="spacer"></div>
      <button class="btn ghost tiny" id="btAuto">⏭ 自动战斗</button>
      <button class="btn primary" id="btGo"
        ${bt.phase !== 'pick' || bt.picked < 0 || !bt.pickedStance ? 'disabled' : ''}>出招 →</button>
    </div>

    ${logRows ? `<div class="bt-logbox">${logRows}</div>` : ''}
  `;

  /* 绑定：手牌 */
  wrap.querySelectorAll('[data-card]').forEach(btn => {
    btn.onclick = () => {
      if(bt.phase !== 'pick') return;
      const i = +btn.dataset.card;
      if(bt.hand[i].used) return;
      bt.picked = i;
      battleAudio.pickCard();
      renderBattle();
    };
  });

  /* 绑定：指令 */
  wrap.querySelectorAll('[data-stance]').forEach(btn => {
    btn.onclick = () => {
      if(bt.phase !== 'pick') return;
      const id = btn.dataset.stance;
      if(!stanceAvailable(bt, id)) return;
      /* 读破站位：点选即花曝光识破，并保持可换实际指令 */
      if(id === 'scout'){
        if(battleUseExposure(bt, 'scout')){
          bt.pickedStance = null;   /* 识破后必须另选作战指令 */
          battleAudio.scout();
          toast('🔍 读破站位：对手意图已揭开');
          renderBattle();
        }
        return;
      }
      bt.pickedStance = id;
      battleAudio.pickStance(id);
      renderBattle();
    };
  });

  /* 绑定：曝光按钮 */
  wrap.querySelectorAll('[data-exp]').forEach(btn => {
    btn.onclick = () => {
      if(bt.phase !== 'pick') return;
      const id = btn.dataset.exp;
      if(!battleUseExposure(bt, id)) return;
      const label = BATTLE_EXPOSURE[id]?.name || id;
      toast(`${BATTLE_EXPOSURE[id]?.icon || ''} ${label}生效`);
      renderBattle();
    };
  });

  const goBtn = $('btGo');
  if(goBtn) goBtn.onclick = () => playRound();

  const autoBtn = $('btAuto');
  if(autoBtn) autoBtn.onclick = () => autoBattle();
}

/* ── 出招（带动画）── */
export async function playRound(){
  const bt = state.battle;
  if(!bt || bt.phase !== 'pick' || bt.picked < 0 || !bt.pickedStance) return;
  const pickIdx = bt.picked;
  const stanceId = bt.pickedStance;
  bt.phase = 'rolling';
  renderBattle();

  const dMine = $('diceMine'), dOpp = $('diceOpp');
  if(dMine) dMine.classList.add('rolling');
  if(dOpp) dOpp.classList.add('rolling');

  const dur = 480 / Math.max(1, (typeof SPEED_FACTOR !== 'undefined' ? SPEED_FACTOR : 1));
  const t0 = Date.now();
  while(Date.now() - t0 < dur){
    /* 视觉滚动走 Math.random，避免污染 gameRng 种子序列 */
    if(dMine) dMine.textContent = Math.floor(Math.random() * 12) + 5;
    if(dOpp) dOpp.textContent = Math.floor(Math.random() * 12) + 5;
    await wait(50);
  }
  if(dMine) dMine.classList.remove('rolling');
  if(dOpp) dOpp.classList.remove('rolling');

  const res = battleResolveRound(pickIdx, stanceId);
  if(!res){ bt.phase = 'pick'; renderBattle(); return; }

  battleAudio.round(stanceId, res.winner, res.adv);
  if(res.exposureUsed.scout) toast('🔍 读破成功：按情报反制');
  if(res.exposureUsed.adjust) toast('🎲 改判拉满：微随机 = 2');
  if(res.winner === 'me' && res.adv >= 3){
    const wrap = $('battleWrap');
    const tip = document.createElement('div');
    tip.className = 'bt-combo';
    tip.textContent = res.adv >= 5 ? '🔥 高光时刻！' : '⚡ 全场沸腾！';
    if(wrap) wrap.appendChild(tip);
    setTimeout(() => tip.remove(), 1000);
  }

  await wait(360);
  renderBattle();

  if(bt.phase === 'over'){
    await wait(480);
    showBattleResult();
  }
}

export async function autoBattle(){
  const bt = state.battle;
  if(!bt) return;
  battleAutoPlay();
  renderBattle();
  await wait(280);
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
  battleAudio.over(won);
  try{
    journalPush({
      kind:'battle', icon: won ? '⚔️' : '🛡️',
      text: `${won ? '周榜胜' : '周榜负'} vs「${bt.team.name}」${bt.myWins}:${bt.oppWins}`,
      delta: won ? reward.money : -reward.money,
      ok: won,
    });
  }catch(e){}

  const chips = won
    ? `<span class="bt-reward-chip up" style="animation-delay:.05s">💰 资金 +${fmtM(reward.money)}</span>
       <span class="bt-reward-chip up" style="animation-delay:.12s">⭐ 全员名气 +2</span>
       <span class="bt-reward-chip up" style="animation-delay:.19s">📣 涨粉 ×1.3（3 天）</span>
       <span class="bt-reward-chip up" style="animation-delay:.26s">🎖️ 经纪人评分 +2</span>`
    : `<span class="bt-reward-chip down" style="animation-delay:.05s">💸 资金 -${fmtM(reward.money)}</span>
       <span class="bt-reward-chip down" style="animation-delay:.12s">😔 全员心情 -3</span>
       <span class="bt-reward-chip down" style="animation-delay:.19s">🎖️ 经纪人评分 -1</span>`;

  const hl = bt.highlights || { scout: 0, surgeWins: 0, comebacks: 0 };
  const hlChips = [];
  if(hl.scout) hlChips.push(`<span class="bt-reward-chip up">🔍 读破 ×${hl.scout}</span>`);
  if(hl.surgeWins) hlChips.push(`<span class="bt-reward-chip up">🔥 催更滚雪球 ×${hl.surgeWins}</span>`);
  if(hl.comebacks) hlChips.push(`<span class="bt-reward-chip up">🌪️ 逆袭演出 ×${hl.comebacks}</span>`);
  if(bt.momentum >= 2) hlChips.push(`<span class="bt-reward-chip up">⭐ 收官气势 ${bt.momentum}</span>`);

  const logRows = bt.log.map(l => {
    const myCalc = `⚔${l.myCard.power}${l.myBonus ? '+' + l.myBonus : ''}${l.myCam ? '+🎲' + l.myCam : ''}${l.myMomentum ? '+气势' + l.myMomentum : ''}${l.myMicro ? '+微' + l.myMicro : ''} = <b>${l.myTotal}</b>`;
    const oppCalc = `⚔${l.oppCard}${l.oppBonus ? '+' + l.oppBonus : ''}${l.oppCam ? '+🎲' + l.oppCam : ''}${l.oppMicro ? '+微' + l.oppMicro : ''} = <b>${l.oppTotal}</b>`;
    return `<div class="bt-log-row ${l.winner === 'me' ? 'win' : 'lose'}">
      <span class="r">R${l.round}</span>
      <span class="bt-log-stance">${l.myStance.icon}</span>
      <span class="calc">${myCalc}</span>
      <span style="color:var(--ink-3)">vs</span>
      <span class="bt-log-stance">${l.oppStance.icon}</span>
      <span class="calc">${oppCalc}</span>
      <span style="margin-left:auto">${l.winner === 'me' ? '✅' : '❌'}</span>
    </div>`;
  }).join('');

  wrap.innerHTML = `
    <div class="bt-result">
      <div class="bt-result-ico">${won ? '🏆' : '💔'}</div>
      <div class="bt-result-title ${won ? 'win' : 'lose'}">${won ? '周榜夺冠！' : '遗憾落败'}</div>
      <div class="bt-result-sub">
        第 ${weekNo} 周 · ${esc(bt.venue.name)} · 击败「${esc(bt.team.name)}」${bt.myWins} : ${bt.oppWins}
      </div>
      <div class="bt-rewards">${chips}</div>
      ${hlChips.length ? `<div class="bt-rewards bt-hl-rewards">${hlChips.join('')}</div>` : ''}
    </div>
    <div class="bt-label">回合回顾 · 看清每一步操作</div>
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

/* ⑧ 胜负奖励（量级与 v1.5.0 一致，不主导总评）+ v1.16.0 赛季积分 */
export function battleApplyReward(won){
  const bt = state.battle;
  const rank = mut.saveData.battleRank || (mut.saveData.battleRank = {wins:0, losses:0, points:0, bestStreak:0, streak:0});
  /* 写入本季与跨局宿敌记忆 */
  if(bt && bt.team){
    const tn = bt.team.name;
    if(!state.rivals) state.rivals = {};
    const sr = state.rivals[tn] || { met:0, lastWon:null };
    sr.met++; sr.lastWon = !!won;
    state.rivals[tn] = sr;
    if(!mut.saveData.rivalries || typeof mut.saveData.rivalries !== 'object') mut.saveData.rivalries = {};
    const gr = mut.saveData.rivalries[tn] || { wins:0, losses:0, lastWon:null };
    if(won) gr.wins++; else gr.losses++;
    gr.lastWon = !!won;
    mut.saveData.rivalries[tn] = gr;
  }
  if(won){
    const revengeBonus = bt.rival?.revenge ? 1.25 : 1;
    const money = Math.round(15000 * (1 + bt.weekIdx * 0.15) * revengeBonus);
    state.coins += money;
    addBuff('fans', 1.3, 3, '涨粉×1.3', '🏆 周榜夺冠', false);
    actives().forEach(m => { m.fame = clamp(m.fame + 2); });
    state.player = clamp(state.player + 2, 0, 100);
    rank.wins++;
    state.track.battleWins = (state.track.battleWins || 0) + 1;
    rank.points += 3;
    rank.streak = Math.max(0, rank.streak) + 1;
    rank.bestStreak = Math.max(rank.bestStreak || 0, rank.streak);
    addLog(`🏆 周榜对战胜利！击败「${bt.team.name}」${bt.myWins}:${bt.oppWins}${bt.rival?.revenge?'（🔥宿敌复仇赏金 +25%）':''} → 资金 +${fmtM(money)}、全员名气 +2、涨粉×1.3（3 天）、经纪人评分 +2 · 赛季积分 +3（当前 ${rank.points}）`, 'good');
    try{ saveGame(); }catch(e){}
    return { won: true, money };
  } else {
    const money = Math.min(8000, Math.round(state.coins * 0.2));
    state.coins -= money;
    actives().forEach(m => { m.mood = clamp(m.mood - 3); });
    state.player = clamp(state.player - 1, 0, 100);
    rank.losses++;
    state.track.battleLosses = (state.track.battleLosses || 0) + 1;
    rank.points = Math.max(0, rank.points - 1);
    rank.streak = Math.min(0, rank.streak) - 1;
    addLog(`📉 周榜对战落败… 不敌「${bt.team.name}」${bt.myWins}:${bt.oppWins} → 资金 -${fmtM(money)}、全员心情 -3、经纪人评分 -1 · 赛季积分 -1（当前 ${rank.points}）`, 'bad');
    try{ saveGame(); }catch(e){}
    return { won: false, money };
  }
}

