/* game/gacha.js
   限定卡池：通用抽取引擎 + 演出
   —— v1.6.0 从单文件拆出
   —— v1.6.2 由「只服务竹林幽语」抽成「服务任意卡池」

   旧版把池参数（12 💎 / 4% / 80 保底 / 奖励池）写死在本文件顶部，
   新增第二个池必须整段复制。现在池的定义在 data/gacha-pools.js，
   本文件只负责：读池配置 → 抽 → 演 → 写存档。

   ⚠️ 随机调用顺序不可变：
     每抽固定消耗 1 次 Math.random() 判命中，未命中再消耗 1 次选补偿。
     顺序一旦调整，老玩家的出货序列会整体漂移，故 drawOne() 保持原序。
*/
import { mut } from '../core/store.js';
import { SKIN_IMG } from '../data/assets.js';
import { GACHA_POOLS, POOL_BY_ID, poolState } from '../data/gacha-pools.js';
import { $, esc } from '../core/util.js';
import { SKIN_BY_ID } from '../data/skins.js';
import { saveGame } from '../persist/save.js';
import { toast } from '../ui/fx.js';
import { applySkin, openSkinShop, renderSkinShop } from '../ui/skin.js';

/* ── 向后兼容常量（v1.6.0 的对外接口，保留避免破坏既有引用） ── */
export const ZL_POOL_ID   = 'zhulin';
export const ZL_PULL_COST = POOL_BY_ID.zhulin.cost;
export const ZL_RATE      = POOL_BY_ID.zhulin.rate;
export const ZL_PITY      = POOL_BY_ID.zhulin.pity;
export const ZL_POOL      = POOL_BY_ID.zhulin.rewards;


export function zlClearTimers(){ mut.zlTimers.forEach(clearTimeout); mut.zlTimers = []; }

export function zlPT(fn, ms){ mut.zlTimers.push(setTimeout(fn, ms)); }


/* ── 单抽：返回 {hit, byPity, reward} ──
   随机顺序：先判命中（1 次），未命中再选补偿（1 次）。
   与 v1.6.0 逐位一致，老玩家的抽卡序列不会漂移。 */
export function drawOne(poolId){
  const pool = POOL_BY_ID[poolId] || POOL_BY_ID.zhulin;
  const st = poolState(mut.saveData, pool.id);
  st.pity++;
  const pityHit = st.pity >= pool.pity;
  const hit = pityHit || Math.random() < pool.rate;
  if(hit){
    st.pity = 0;
    mut.saveData.skins = mut.saveData.skins || [];
    if(mut.saveData.skins.indexOf(pool.skin) < 0) mut.saveData.skins.push(pool.skin);
    return { hit:true, byPity:pityHit, reward:{ id:pool.skin, name:SKIN_BY_ID[pool.skin]?.name || pool.skin, ico:pool.emoji, hit:true, tag:'' } };
  }
  const rewards = pool.rewards;
  const r = rewards[Math.floor(Math.random()*rewards.length)];
  if(r.addGems) mut.saveData.gems = (mut.saveData.gems||0) + r.addGems;
  return { hit:false, byPity:false, reward:r };
}

/* v1.6.0 兼容别名 */
export const zlDrawOne = () => drawOne('zhulin');


/* ── 打开卡池 ── */
export function openGacha(poolId){
  mut.gachaPool = poolId || (mut.gachaPool || 'zhulin');
  let ov = $('zlGachaOverlay');
  if(!ov){
    ov = document.createElement('div');
    ov.className = 'overlay';
    ov.id = 'zlGachaOverlay';
    ov.innerHTML = '<div class="sheet wide" id="zlGachaSheet"></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', e => { if(e.target === ov) closeGacha(); });
  }
  renderGacha();
  ov.classList.add('show');
}

/* v1.6.0 兼容别名：首页的🎋按钮直接开竹林幽语 */
export const openZlGacha = () => openGacha('zhulin');

export function closeGacha(){
  const ov = $('zlGachaOverlay');
  if(ov) ov.classList.remove('show');
}

export const closeZlGacha = closeGacha;


/* ── 池切换条：四季常驻并列，任何时候都能回头补任意一季 ── */
function poolTabsHtml(){
  const cur = mut.gachaPool || 'zhulin';
  return `<div class="gp-tabs">${GACHA_POOLS.map(p=>{
    const owned = (mut.saveData.skins||[]).indexOf(p.skin) >= 0;
    return `<button class="gp-tab ${p.id===cur?'on':''}" data-pool="${p.id}">
      <span class="gp-tab-ico">${p.emoji}</span>
      <span class="gp-tab-nm">${esc(p.name.replace('卡池',''))}</span>
      <span class="gp-tab-sub">${esc(p.season)}限定</span>
      ${owned?'<span class="gp-tab-own">已拥有</span>':''}
    </button>`;
  }).join('')}</div>`;
}


/* ── 渲染卡池 ── */
export function renderGacha(){
  const sheet = $('zlGachaSheet');
  if(!sheet) return;
  const poolId = mut.gachaPool || 'zhulin';
  const pool = POOL_BY_ID[poolId] || POOL_BY_ID.zhulin;
  const st = poolState(mut.saveData, pool.id);
  const gems  = mut.saveData.gems || 0;
  const left  = Math.max(0, pool.pity - st.pity);
  const owned = (mut.saveData.skins||[]).indexOf(pool.skin) >= 0;
  const can1  = gems >= pool.cost && !owned;
  const can10 = gems >= pool.cost*10 && !owned;
  const skinName = SKIN_BY_ID[pool.skin]?.name || pool.skin;

  sheet.innerHTML = `
    <div class="sheet-head">
      <div class="sheet-emoji" style="--ac:var(--accent)">${pool.emoji}</div>
      <div>
        <div class="sheet-title">${esc(pool.name)}</div>
        <div class="sheet-sub">限定皮肤「${esc(skinName)}」· ${pool.cost} 💎 一抽 · ${(pool.rate*100).toFixed(0)}% 出率</div>
      </div>
      <button class="sheet-x" id="zlGachaX">✕</button>
    </div>

    ${poolTabsHtml()}

    <div class="zl-gacha">
      <div class="zl-banner">
        <div class="zl-banner-img" id="zlBannerImg"></div>
        <div class="zl-banner-glow"></div>
        <div class="zl-banner-info">
          <div class="zl-banner-tag">${esc(pool.banner.tag)}</div>
          <div class="zl-banner-name">${esc(pool.banner.name)}</div>
          <div class="zl-banner-desc">${esc(pool.banner.desc)}</div>
        </div>
        <div class="zl-rate-box">
          <span class="zl-rate-num">${(pool.rate*100).toFixed(0)}<small>%</small></span>
          <span class="zl-rate-txt">出 率</span>
        </div>
      </div>

      <div class="zl-stat-row">
        <div class="zl-stat"><span class="zl-stat-lb">当前钻石</span><span class="zl-stat-val gem" id="zlGem">${gems}</span></div>
        <div class="vrule" style="width:1px;align-self:stretch;background:var(--line)"></div>
        <div class="zl-stat"><span class="zl-stat-lb">本池已抽</span><span class="zl-stat-val">${st.pulls}</span></div>
        <div class="vrule" style="width:1px;align-self:stretch;background:var(--line)"></div>
        <div class="zl-stat"><span class="zl-stat-lb">距离保底</span><span class="zl-stat-val">${left}</span></div>
      </div>

      ${owned
        ? `<div class="zl-note" style="color:var(--accent);font-size:13px;padding:14px 0">
             ✓ 你已拥有「${esc(skinName)}」，可在皮肤商店中切换使用
           </div>
           <div class="zl-btns"><button class="zl-scroll-btn" id="zlUseNow">前 往 皮 肤 商 店</button></div>`
        : `<div class="zl-btns">
             <button class="zl-scroll-btn" id="zlPull1" ${can1?'':'disabled'}>单 抽 · ${pool.cost} 💎</button>
             <button class="btn" id="zlPull10" ${can10?'':'disabled'}>十 连 · ${pool.cost*10} 💎</button>
           </div>
           <div class="zl-note">
             每抽消耗 <b>${pool.cost} 💎</b>，<b>${(pool.rate*100).toFixed(0)}%</b> 概率获得「${esc(skinName)}」。<br>
             累计 <b>${pool.pity}</b> 抽未获得时，下一次必定获得。本池已累计 <b>${st.pity}</b> 抽。
             ${gems < pool.cost ? '<br><span style="color:var(--accent)">钻石不足，去打一局赚取钻石吧。</span>' : ''}
           </div>`}
    </div>`;

  const img = $('zlBannerImg');
  const assets = SKIN_IMG[pool.assets];
  if(img && assets && assets.bg_main) img.style.backgroundImage = `url("${assets.bg_main}")`;

  const x = $('zlGachaX'); if(x) x.onclick = closeGacha;
  const b1 = $('zlPull1'); if(b1) b1.onclick = ()=>pull(1);
  const b10 = $('zlPull10'); if(b10) b10.onclick = ()=>pull(10);
  const useNow = $('zlUseNow');
  if(useNow) useNow.onclick = ()=>{ closeGacha(); openSkinShop(); };
  sheet.querySelectorAll('[data-pool]').forEach(b=>{
    b.onclick = ()=>{ mut.gachaPool = b.dataset.pool; renderGacha(); };
  });
}

/* v1.6.0 兼容别名 */
export const renderZlGacha = renderGacha;


/* ── 抽卡入口 ── */
export function pull(n){
  if(mut.zlPulling) return;
  const pool = POOL_BY_ID[mut.gachaPool] || POOL_BY_ID.zhulin;
  const cost = pool.cost * n;
  if((mut.saveData.gems||0) < cost){ toast('💎 钻石不足'); return; }

  mut.zlPulling = true;
  mut.saveData.gems -= cost;
  const st = poolState(mut.saveData, pool.id);
  st.pulls += n;
  const results = [];
  for(let i=0;i<n;i++) results.push(drawOne(pool.id));
  saveGame();
  renderGacha();
  playShow(results, pool);
}

/* v1.6.0 兼容别名 */
export const zlPull = (n) => { mut.gachaPool = 'zhulin'; return pull(n); };


/* ── 抽卡演出 ── */
export function playShow(results, pool){
  pool = pool || POOL_BY_ID[mut.gachaPool] || POOL_BY_ID.zhulin;
  const assets = SKIN_IMG[pool.assets] || {};
  let stage = $('zlPullStage');
  if(!stage){
    stage = document.createElement('div');
    stage.id = 'zlPullStage';
    stage.innerHTML = `
      <canvas id="zlPullCanvas"></canvas>
      <div class="zl-pull-bg" id="zlPullBg"></div>
      <div class="zl-pull-ink" id="zlPullInk"></div>
      <div class="zl-pull-result" id="zlPullResult">
        <div class="zl-pr-inner" id="zlPrInner"></div>
        <button class="btn" id="zlPullDone">收 起</button>
      </div>
      <div class="zl-pull-skip" id="zlPullSkip">跳过 ▸</div>`;
    document.body.appendChild(stage);
    $('zlPullDone').onclick = closeShow;
    $('zlPullSkip').onclick = closeShow;
  }
  /* 演出配色跟随当前池 */
  stage.setAttribute('data-pool', pool.id);

  {
    const bg = $('zlPullBg'), ink = $('zlPullInk');
    if(bg && assets.bg_main) bg.style.backgroundImage = `url("${assets.bg_main}")`;
    if(ink) ink.style.backgroundImage = assets.fx_ink ? `url("${assets.fx_ink}")` : 'none';
  }

  const anyHit = results.some(r=>r.hit);
  zlClearTimers();
  stage.classList.remove('reveal','burst');
  $('zlPrInner').innerHTML = '';
  stage.classList.add('show');
  void stage.offsetWidth;

  /* 1) 墨爆 */
  zlPT(()=>{
    stage.classList.add('burst');
    burst($('zlPullCanvas'), anyHit?200:90, pool);
  }, 120);

  /* 2) 命中光柱 */
  if(anyHit){
    zlPT(()=>{
      const beam = document.createElement('div');
      beam.className = 'zl-rare-beam';
      stage.appendChild(beam);
      zlPT(()=>beam.remove(), 1600);
    }, 900);
  }

  /* 3) 揭晓 */
  const skinName = SKIN_BY_ID[pool.skin]?.name || pool.skin;
  const spaced = skinName.split('').join(' ');
  zlPT(()=>{
    stage.classList.add('reveal');
    const inner = $('zlPrInner');
    const hitN = results.filter(r=>r.hit).length;
    const pityHit = results.some(r=>r.byPity);
    const title = hitN>0
      ? `<div class="zl-pr-title">${pityHit?`保 底 · ${spaced}`:spaced}<b style="letter-spacing:.1em;opacity:.75;font-size:12px;margin-left:12px">×${hitN}</b></div>`
      : `<div class="zl-pr-title">所 得</div>`;
    inner.innerHTML = title + results.map((r,i)=>{
      const tag = r.hit ? (r.byPity?'★ 保底获得':'★ 获得') : r.reward.tag;
      return `<div class="zl-pri-card ${r.hit?'hit':''}" style="animation-delay:${i*0.09}s">
        <div class="zl-pri-ico">${r.hit ? pool.emoji : r.reward.ico}</div>
        <div class="zl-pri-nm">${esc(r.reward.name)}</div>
        <div class="zl-pri-tag">${tag}</div>
      </div>`;
    }).join('');
    /* 命中后同步皮肤商店（新解锁要能直接看到） */
    if(hitN>0 && typeof renderSkinShop === 'function'){ try{ renderSkinShop(); }catch(e){} }
  }, anyHit?1500:1250);
}

/* v1.6.0 兼容别名 */
export const zlPlayShow = (results) => playShow(results, POOL_BY_ID.zhulin);


export function closeShow(){
  zlClearTimers();
  const stage = $('zlPullStage');
  if(stage) stage.classList.remove('show','reveal','burst');
  const inner = $('zlPrInner');
  if(inner) inner.innerHTML = '';
  mut.zlPulling = false;
  renderGacha();
  /* 弹窗背后可能有人正看着皮肤商店 */
  if(typeof mut.saveData !== 'undefined'){
    const skbCur = $('skbCur');
    if(skbCur && typeof SKIN_BY_ID !== 'undefined' && mut.saveData.skin) skbCur.textContent = SKIN_BY_ID[mut.saveData.skin].name;
  }
}

export const zlCloseShow = closeShow;


/* ── 墨爆粒子：配色按池取 ── */
export function burst(canvas, count, pool){
  if(!canvas) return;
  pool = pool || POOL_BY_ID.zhulin;
  /* 竹林幽语：墨与朱；围炉听雪：墨与炉火 */
  const warm = pool.id === 'weilu' ? 'rgba(217,118,47,1)' : 'rgba(196,74,54,1)';
  const cold = pool.id === 'weilu' ? 'rgba(86,126,151,1)' : 'rgba(12,14,14,1)';
  const warmRate = pool.id === 'weilu' ? 0.30 : 0.22;
  const c = canvas.getContext('2d');
  const W2 = canvas.width = canvas.clientWidth;
  const H2 = canvas.height = canvas.clientHeight;
  const cx = W2/2, cy = H2/2;
  const parts = [];
  const TAU = Math.PI*2;
  for(let i=0;i<count;i++){
    const a = Math.random()*TAU, sp = 1.6 + Math.random()*9.4;
    parts.push({
      x:cx, y:cy, vx:Math.cos(a)*sp, vy:Math.sin(a)*sp,
      r:1.2+Math.random()*4.4, life:0, max:38+Math.random()*58,
      warm: Math.random() < warmRate
    });
  }
  let f = 0;
  function run(){
    c.clearRect(0,0,W2,H2);
    let alive = 0;
    for(const p of parts){
      if(p.life >= p.max) continue;
      alive++; p.life++;
      p.x += p.vx; p.y += p.vy;
      p.vx *= 0.972; p.vy *= 0.972; p.vy += 0.055;
      const t = p.life/p.max;
      c.globalAlpha = Math.max(0,(1-t)*0.86);
      c.fillStyle = p.warm ? warm : cold;
      c.beginPath(); c.arc(p.x, p.y, p.r*(1-t*0.5), 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
    f++;
    if(alive>0 && f<260) requestAnimationFrame(run);
    else c.clearRect(0,0,W2,H2);
  }
  requestAnimationFrame(run);
}

export const zlBurst = (canvas, count) => burst(canvas, count, POOL_BY_ID.zhulin);


/* ══════ 背景素材填充 ══════
   原单文件用一个立即执行的 IIFE 包裹 paintZlin，并把 applySkin 包一层；
   ES Module 下覆盖导入绑定无效，改为导出函数，由 main.js 调用，
   并通过 onSkinApplied 钩子在切到对应皮肤时补画。 */
export function paintSkinAssets(skinId){
  const assets = SKIN_IMG[skinId];
  if(!assets) return;
  const map = skinId === 'weilu' ? {
    wlMtn: 'bg_mtn', wlForest: 'bg_forest', wlHouse: 'fig_hero',
    wlLamp: 'fx_moon', wlInk1: 'fx_ink',
    wlDeco1: 'deco', wlDeco2: 'deco', wlDeco3: 'deco',
  } : {
    zlMtn: 'bg_mtn', zlForest: 'bg_forest', zlMoon: 'fx_moon',
    zlBlot1: 'fx_ink', zlBlot2: 'fx_ink',
    zlBam1: 'deco', zlBam2: 'deco', zlBam3: 'deco',
  };
  for(const id of Object.keys(map)){
    const el = document.getElementById(id);
    if(el && assets[map[id]]) el.style.backgroundImage = `url("${assets[map[id]]}")`;
  }
}

export const paintZlinAssets = () => paintSkinAssets('zhulin');
