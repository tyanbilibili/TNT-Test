/* core/util.js
   业务工具：属性派生、倍率、显示文本
   —— v1.6.1 架构重构从单文件拆出，逻辑与 v1.6.0 一致
*/
import { mut } from './store.js';
import { MEMBERS, state } from './store.js';
import { ACTIVITIES } from '../data/activities.js';
import { INVEST_ASSETS } from '../data/economy.js';
import { TRAIT_BY_ID, traitHas } from '../data/members.js';

/* 当日某成员已排入的所有行动对象（原在 game/play.js，下沉至 core 以切断 core→game 逆向依赖） */
export function memberDayActs(mi){
  const out = [];
  (state.slots || []).forEach(s=>{
    if(s && Array.isArray(s.members) && s.members.indexOf(mi) >= 0){
      const a = ACTIVITIES.find(x=>x.id===s.actId);
      if(a) out.push(a);
    }
  });
  return out;
}

/* 恢复首页默认显示（清除内联 display:none，交还给各皮肤 CSS 控制 flex/block/grid） */
export function restoreHomeDisplay(){
  if(typeof document === 'undefined') return;
  const h = document.getElementById('home');
  if(h) h.style.display = '';
}

/* 汇总某成员某个钩子的效果（多个特性叠加） */
export function traitOf(m, key){
  if(!m || !m.traits) return 1;
  let v = 1;
  m.traits.forEach(id=>{
    const t = TRAIT_BY_ID[id];
    if(!t || t[key]===undefined) return;
    if(key==='drain' || key==='accident') v *= t[key];
    else if(key==='crit') v *= t[key];
    else v *= t[key];
  });
  return v;
}

export const clamp = (v,lo=0,hi=100)=>Math.max(lo,Math.min(hi,v));

/* 所有玩家可见数值一律整数（千分位），仅最终结算评分保留小数 */
export const fmtI = n => {
  const sign = n<0 ? '-' : '';
  const a = Math.abs(Math.round(n));
  return sign + (a>=1000000 ? Math.round(a/10000)+'万' : a.toLocaleString('zh-CN'));
};

export const fmtM = fmtI;
export const fmtN = fmtI;

/* v1.1.2：HTML 转义——存档字段（date/mode/solo 等）来自可导入的外部 JSON，插入 innerHTML 前必须转义 */
export const esc = s => String(s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* 事件图鉴键：v1.1.2 统一为索引键 'e0'..'eN'（原以事件标题为键，改标题会丢图鉴进度） */
export const evKey = i => 'e'+i;

/* ===== v1.2.0 随机种子挑战 =====
   游戏逻辑统一走 gameRng（可播种），视觉特效走 Math.random（避免污染种子序列）。
   同一 seed + 同一套操作 → 完全相同的结果，便于分享种子比拼分数。
   支持 getState() / restoreState() 以便局内中途存档在 O(1) 内精确恢复随机序列。 */
export function makeRng(seed, savedInternal = null, savedCalls = 0){
  const init = (seed >>> 0) || 1;
  let s = (savedInternal !== null && savedInternal !== undefined) ? (savedInternal >>> 0) : init;
  let calls = Math.max(0, Number(savedCalls) || 0);
  const fn = function(){
    calls++;
    s = (s + 0x6D2B79F5) >>> 0;                       // mulberry32
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  fn.getState = () => ({ seed: init, internal: s, calls });
  fn.restoreState = (st) => {
    if(!st || typeof st !== 'object') return;
    if(typeof st.internal === 'number') s = st.internal >>> 0;
    if(typeof st.calls === 'number') calls = Math.max(0, st.calls);
  };
  return fn;
}

export function seedToText(n){ return (n>>>0).toString(36).toUpperCase(); }

/* 与 seedToText 互逆：按 36 进制逐位累积（32 位内中间值不会溢出精度） */
export function textToSeed(t){
  const clean = String(t==null?'':t).trim().replace(/[^0-9a-zA-Z]/g,'').toLowerCase();
  if(!clean) return 0;
  let acc = 0;
  for(const c of clean){
    const v = parseInt(c, 36);
    if(Number.isNaN(v)) continue;
    acc = (acc*36 + v) >>> 0;
  }
  return acc;
}

export const gRnd = n => Math.floor(mut.gameRng()*n);               // 整数 [0, n)

export const rnd = a=>a[gRnd(a.length)];

export const $ = id=>document.getElementById(id);

export const actives = ()=> state.solo!=null ? [MEMBERS[state.solo]] : MEMBERS;

export const activeN = ()=> state.solo!=null ? 1 : 7;

export const marketValue = ()=> INVEST_ASSETS.reduce((s,a)=>s+(state.holdings[a.id]||0)*a.price,0);


/* ===== 收益成长函数 ===== */
/* 心情影响（v1.0.2）：心情<30 表现×0.5；心情归零吸金/吸粉固定 50% */
export function perfMult(m){
  /* v1.2.1：特性「逆风翻盘」可免除心情低迷时的表现打折 */
  const noPenalty = traitHas(m,'comeback');
  if(m.mood<=0 && !noPenalty) return 0.5;
  let fam = m.fame, ski = m.skill;
  if(m.mood<30 && !noPenalty){ fam = Math.round(fam*0.5); ski = Math.round(ski*0.5); }
  return 1 + (ski*0.75 + fam*0.25)/100;          // 吸金 1.0x~2.0x（v1.0.9：75% 实力 + 25% 名气）
}

export function fanMult(m){
  const noPenalty = traitHas(m,'comeback');
  if(m.mood<=0 && !noPenalty) return 0.5;
  let fam = m.fame;
  if(m.mood<30 && !noPenalty) fam = Math.round(fam*0.5);
  return 1 + fam/100;                          // 吸粉 1.0x~2.0x
}

/* 心情<30 时实力/名气永久 -5（每次跌入低谷触发一次，恢复后不返还） */
export function checkMoodPenalty(){
  actives().forEach(m=>{
    if(m.mood<30){
      if(!m.moodHit){ m.moodHit=true; m.skill=clamp(m.skill-5); m.fame=clamp(m.fame-5); }
    } else {
      m.moodHit=false;
    }
  });
}


export const hasStaff = id => !!(state.staff && state.staff[id]);


export function buffMult(type){
  let m = 1;
  state.buffs.forEach(b=>{ if(b.type===type) m *= b.value; });
  if(state.weather) state.weather.effects.forEach(e=>{ if(e.type===type) m *= e.value; });   // 天气并入
  if(state.infra){                                                                          // 基建永久加成（v1.0.6）
    if(type==='train')  m *= 1 + (state.infra.studio||0)*0.03;
    if(type==='rest')   m *= 1 + (state.infra.dorm||0)*0.03;
    if(type==='income') m *= 1 + (state.infra.record||0)*0.04 + (state.infra.venue||0)*0.05;
    if(type==='fans')   m *= 1 + (state.infra.venue||0)*0.05;
  }
  m *= mutationMult(type);
  return m;
}

/* 每日挑战变异：只改挑战局，不影响普通局与皮肤数值 */
export function mutationMult(type){
  const id = state.mutation && state.mutation.id;
  if(id === 'lean' && (type === 'income' || type === 'fans')) return 0.85;
  if(id === 'training' && type === 'train') return 1.25;
  if(id === 'training' && type === 'income') return 0.9;
  if(id === 'restless' && type === 'rest') return 0.8;
  if(id === 'focus' && (type === 'train' || type === 'income' || type === 'fans')) return 1.1;
  return 1;
}

export function specialTxt(s){
  const t = {
    avgAll:'全员体力/心情/实力/名气变为平均值', avgFans:'全员粉丝变为平均值',
    coinsDouble:'公司资金翻倍', coinsHalf:'公司资金减半', stockUp:'明天股市必定上涨（涨幅减半）',
    healAll:'全员状态恢复满', fameBoost:'全员名气 +8', skillBoost:'全员实力 +5'
  };
  return t[s]||s;
}

/* 个人行动（声乐/舞蹈/休息）连排消耗恒为 1 倍，团体演出连排消耗递增 */
export function drainMultOf(act, cnt){ return act.type==='group' ? Math.min(1+(cnt-1)*0.25, 2.5) : 1; }


export function synergyOf(mi){
  const acts = memberDayActs(mi);
  const r = {drainPenalty:1, focusBonus:1, tag:null, note:''};
  if(acts.length < 2) return r;
  const shows = acts.filter(a=>a.type==='group').length;
  const tracks = [...new Set(acts.map(a=>a.type))];
  if(shows >= 2){
    /* v1.3.0：删除「赶场」额外的每场 +12% 体力惩罚——
       它与 drainMultOf 的「每场 +25% 连排递增」语义重复，两者相乘会让 3 场演出的
       体力消耗达到 1.86 倍。现只保留 25% 这一套（回到 1.1.x 手感）。 */
    r.drainPenalty = 1;
    r.tag = 'rush';
    r.note = `连排 ${shows} 场 · 体力消耗按每场 +25% 递增`;
  } else if(tracks.length === 1 && tracks[0] !== 'group'){
    r.focusBonus = 1.12;
    r.tag = 'focus';
    r.note = tracks[0]==='personal' ? `专注训练 ×${r.focusBonus}` : `专注休整 ×${r.focusBonus}`;
  }
  return r;
}

export function slotCountOf(i){
  return state.slots.reduce((n,s)=> n + (s && s.members.indexOf(i)>=0 ? 1 : 0), 0);
}

export function statBar(label, kind, val){
  return `<div class="m-stat"><span class="lb">${label}</span>
    <div class="bar"><i class="b-${kind}" style="width:${clamp(val,0,100)}%"></i></div>
    <span class="val">${Math.round(val)}</span></div>`;
}


/* 活动效果：困难 / 随心所欲下体力、心情消耗显示倍率后的数值（v1.0.4 行为） */
export function effHtml(a){
  const label = {stamina:'体力', mood:'心情', skill:'实力', fame:'名气', fans:'粉丝'};
  return Object.entries(a.effects).filter(([k,v])=>v!==0)
    .map(([k,v])=>{
      /* v1.0.4：困难 / 随心所欲下，体力与心情消耗显示倍率后的数值 */
      let shown = v;
      if(state.difficulty!=='标准' && (k==='stamina'||k==='mood') && v<0){
        shown = Math.round(v * (k==='stamina'?state.diff.stamMult:state.diff.moodMult));
      }
      const disp = k==='fans' ? fmtN(shown) : shown;
      return `<span class="chip ${v>0?'up':'down'}">${label[k]||k}${shown>0?'+':''}${disp}</span>`;
    }).join('');
}


/* 投资市场 */
/* v1.0.5-fix1：状态效果文案（天气含状态名+效果，buff 直接效果+剩余天数） */
export function effTxt(e){
  const v = e.value;
  if(e.type==='mood')    return '每日心情'+(e.tick>0?'+':'')+e.tick;
  if(e.type==='stamina') return '每日体力'+(e.tick>0?'+':'')+e.tick;
  const f = x => { const s = String(x); return s.length<=3 ? s : x.toFixed(2); };
  const label = {income:'演出赚钱', fans:'涨粉', cost:'活动成本', train:'训练效果', rest:'休息效果'}[e.type]||e.type;
  return `${label}×${f(v)}`;
}

export function weatherTxt(w){
  return `${w.emoji} ${w.name}：${w.effects.map(effTxt).join('；')}`;
}


/* ══════════════════════════════════════════════════════════════════
   对战界面层辅助：逻辑在 game/battle.js，这里只留通用 wait
   ══════════════════════════════════════════════════════════════════ */

export const wait = ms => new Promise(r => setTimeout(r, ms));


/* ================= 结局 ================= */
export function styleLabel(p){
  if(p>=60) return '✅ 及格 · 职业经纪人（60 分为及格线）';
  if(p>=40) return '⚠️ 不及格 · 有待成长';
  return '❌ 严重不及格 · 圈内口碑堪忧';
}

export const isIOSUA = ()=> /iphone|ipad|ipod/i.test(navigator.userAgent||'');


