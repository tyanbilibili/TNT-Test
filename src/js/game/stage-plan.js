import { MEMBERS, state } from '../core/store.js';
import { makeRng } from '../core/util.js';
import { BATTLE_VENUES } from '../data/battle.js';

export function createStagePlan(weekIndex){
  const rng = makeRng((state.seed ^ Math.imul(weekIndex + 1, 0x9e3779b9)) >>> 0);
  return {
    venue: BATTLE_VENUES[Math.floor(rng() * BATTLE_VENUES.length)],
    cast:[], practiced:[], skip:false
  };
}

export function recordStagePractice(act, cast){
  const plan = state.week?.stage;
  if(!plan || act.id !== plan.venue.prep) return;
  plan.practiced = [...new Set([...plan.practiced, ...cast])];
}

export function stageHand(scored, plan){
  const healthy = scored.filter(card => !MEMBERS[card.mi].hospital);
  const available = healthy.length >= Math.min(3, scored.length) ? healthy : scored;
  const selected = available.filter(card => plan?.cast.includes(card.mi));
  return [...selected, ...available.filter(card => !selected.includes(card))].slice(0, 3);
}
