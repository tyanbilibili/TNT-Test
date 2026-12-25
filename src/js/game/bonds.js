/* game/bonds.js
   成员羁绊（v1.16.0）
   —— 同档共演 / 并肩训练累积熟练度；高羁绊小幅加成收益与状态恢复
   —— 纯数值层：game 不改 DOM；展示由 ui 读 bondOf
*/
import { state, MEMBERS } from '../core/store.js';
import { actives } from '../core/util.js';
import { duoProfileOf } from '../data/members.js';

const MAX_BOND = 100;

function pairKey(a, b){
  const i = Math.min(a, b), j = Math.max(a, b);
  return `${i}-${j}`;
}

export function bondOf(a, b){
  if(a === b) return 0;
  return state.bonds[pairKey(a, b)] || 0;
}

export function bondTier(v){
  if(v >= 80) return { key:'deep',   label:'默契深厚', mult:1.08 };
  if(v >= 50) return { key:'close',  label:'配合默契', mult:1.05 };
  if(v >= 25) return { key:'warm',   label:'渐渐熟络', mult:1.02 };
  if(v >= 10) return { key:'hello',  label:'点头之交', mult:1.0 };
  return { key:'stranger', label:'尚需磨合', mult:1.0 };
}

/* 本档所有成员两两 +N（同台即涨；演出类更多） */
export function bumpBonds(memberIdxs, amount){
  if(!Array.isArray(memberIdxs) || memberIdxs.length < 2) return;
  const list = memberIdxs.slice();
  for(let i = 0; i < list.length; i++){
    for(let j = i + 1; j < list.length; j++){
      const k = pairKey(list[i], list[j]);
      state.bonds[k] = Math.min(MAX_BOND, (state.bonds[k] || 0) + amount);
    }
  }
}

/* 该成员当日最强羁绊加成（用于 settle 预估与实际一致） */
export function memberBondMult(mi, coIdxs){
  const others = (coIdxs || []).filter(x => x !== mi);
  if(!others.length) return 1;
  let best = 0;
  for(const o of others){
    const v = bondOf(mi, o);
    if(v > best) best = v;
  }
  return bondTier(best).mult;
}

/* 当日共演名单 → 展示用摘要 */
export function dayBondSummary(mi){
  const acts = [];
  state.slots.forEach(s => {
    if(s && s.members.indexOf(mi) >= 0) acts.push(s.members);
  });
  const partners = new Set();
  acts.forEach(ms => ms.forEach(x => { if(x !== mi) partners.add(x); }));
  if(!partners.size) return null;
  let bestIdx = -1, bestV = -1;
  partners.forEach(o => {
    const v = bondOf(mi, o);
    if(v > bestV){ bestV = v; bestIdx = o; }
  });
  if(bestIdx < 0) return null;
  const t = bondTier(bestV);
  const profile = duoProfileOf(mi, bestIdx);
  return {
    partner: MEMBERS[bestIdx],
    partnerIdx: bestIdx,
    value: bestV,
    tier: t,
    profile,
    count: partners.size,
  };
}

/* 周榜舞台小分队连携：检查上场手牌中是否存在高羁绊/王牌双人组 */
export function bestStageDuo(memberIdxs){
  const uniq = [...new Set((memberIdxs || []).filter(i => Number.isInteger(i) && i >= 0))];
  let best = null;
  for(let a = 0; a < uniq.length; a++){
    for(let b = a + 1; b < uniq.length; b++){
      const i = uniq[a], j = uniq[b];
      const v = bondOf(i, j);
      const profile = duoProfileOf(i, j);
      const qualified = v >= 30 || (profile && v >= 15);
      if(!qualified) continue;
      if(!best || v > best.bond){
        best = {
          a: i,
          b: j,
          bond: v,
          profile,
          label: profile ? profile.name : `${MEMBERS[i]?.name || ''} × ${MEMBERS[j]?.name || ''}`,
          tag: profile ? profile.tag : bondTier(v).label,
          momentumBonus: 1,
        };
      }
    }
  }
  return best;
}

export function resetBonds(){
  state.bonds = {};
}

export function bondListHtml(){
  const rows = [];
  const n = MEMBERS.length;
  for(let i = 0; i < n; i++){
    for(let j = i + 1; j < n; j++){
      const v = bondOf(i, j);
      if(v <= 0) continue;
      const t = bondTier(v);
      const prof = duoProfileOf(i, j);
      const tagHtml = prof ? `<small style="color:var(--accent);margin-left:4px">「${prof.name}」</small>` : '';
      rows.push(`<div class="bond-row"><span>${MEMBERS[i].emoji}${MEMBERS[i].name}</span><span>×</span><span>${MEMBERS[j].emoji}${MEMBERS[j].name}${tagHtml}</span><b>${t.label} ${v}</b></div>`);
    }
  }
  if(!rows.length) return `<div class="bond-empty">还没有并肩作战的羁绊——同档安排两人以上会自动升温。</div>`;
  return `<div class="bond-list">${rows.join('')}</div>`;
}

/* 开局把已有高基础设定为极低初始好感（保持可复现：不走 rng） */
export function seedBondsFlat(){
  resetBonds();
}
