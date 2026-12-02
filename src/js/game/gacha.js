/* game/gacha.js
   幽篁卡池：抽取与演出
   —— v1.6.1 架构重构从单文件拆出，逻辑与 v1.6.0 一致
*/
import { mut } from '../core/store.js';
import { ZLIN_IMG } from '../data/assets.js';
import { $, esc } from '../core/util.js';
import { SKIN_BY_ID } from '../data/skins.js';
import { saveGame } from '../persist/save.js';
import { toast } from '../ui/fx.js';
import { applySkin, openSkinShop, renderSkinShop } from '../ui/skin.js';

/* ══════════════════════════════════════════════════════════════
   v1.6.0 · 竹林幽语 卡池
   规则：12 💎 一抽 · 4% 出率 · 80 抽保底
   钻石与拥有状态走 saveData（跨局持久化）
   ══════════════════════════════════════════════════════════════ */
export const ZL_PULL_COST = 12;

export const ZL_RATE      = 0.04;

export const ZL_PITY      = 80;


/* 卡池奖励池 */
export const ZL_POOL = [
  { id:'zhulin', name:'竹林幽语', ico:'竹', hit:true,  tag:'' },
  { id:'gems',   name:'钻石 ×2',  ico:'💎', addGems:2,  tag:'补偿' },
  { id:'seal',   name:'朱印 ×1',  ico:'印', tag:'素材' },
  { id:'paper',  name:'宣纸 ×1',  ico:'📜', tag:'素材' },
];


export function zlClearTimers(){ mut.zlTimers.forEach(clearTimeout); mut.zlTimers = []; }

export function zlPT(fn, ms){ mut.zlTimers.push(setTimeout(fn, ms)); }


/* ── 单抽：返回 {hit, byPity, reward} ── */
export function zlDrawOne(){
  if(!mut.saveData.zlPity) mut.saveData.zlPity = 0;   // 累计未出次数
  mut.saveData.zlPity++;
  const pityHit = mut.saveData.zlPity >= ZL_PITY;
  const hit = pityHit || Math.random() < ZL_RATE;
  if(hit){
    mut.saveData.zlPity = 0;
    mut.saveData.skins = mut.saveData.skins || [];
    if(mut.saveData.skins.indexOf('zhulin') < 0) mut.saveData.skins.push('zhulin');
    return { hit:true, byPity:pityHit, reward:ZL_POOL[0] };
  }
  const pool = ZL_POOL.slice(1);
  const r = pool[Math.floor(Math.random()*pool.length)];
  if(r.addGems) mut.saveData.gems = (mut.saveData.gems||0) + r.addGems;
  return { hit:false, byPity:false, reward:r };
}


/* ── 打开卡池 ── */
export function openZlGacha(){
  let ov = $('zlGachaOverlay');
  if(!ov){
    ov = document.createElement('div');
    ov.className = 'overlay';
    ov.id = 'zlGachaOverlay';
    ov.innerHTML = '<div class="sheet wide" id="zlGachaSheet"></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', e => { if(e.target === ov) closeZlGacha(); });
  }
  renderZlGacha();
  ov.classList.add('show');
}

export function closeZlGacha(){
  const ov = $('zlGachaOverlay');
  if(ov) ov.classList.remove('show');
}


/* ── 渲染卡池 ── */
export function renderZlGacha(){
  const sheet = $('zlGachaSheet');
  if(!sheet) return;
  const gems  = mut.saveData.gems || 0;
  const pulls = mut.saveData.zlPulls || 0;
  const pity  = mut.saveData.zlPity || 0;
  const left  = Math.max(0, ZL_PITY - pity);
  const owned = (mut.saveData.skins||[]).indexOf('zhulin') >= 0;
  const can1  = gems >= ZL_PULL_COST && !owned;
  const can10 = gems >= ZL_PULL_COST*10 && !owned;

  sheet.innerHTML = `
    <div class="sheet-head">
      <div class="sheet-emoji" style="--ac:var(--accent)">🎋</div>
      <div>
        <div class="sheet-title">幽篁卡池</div>
        <div class="sheet-sub">限定皮肤「竹林幽语」· 12 💎 一抽 · 4% 出率</div>
      </div>
      <button class="sheet-x" id="zlGachaX">✕</button>
    </div>

    <div class="zl-gacha">
      <div class="zl-banner">
        <div class="zl-banner-img" id="zlBannerImg"></div>
        <div class="zl-banner-glow"></div>
        <div class="zl-banner-info">
          <div class="zl-banner-tag">限 定 皮 肤</div>
          <div class="zl-banner-name">竹 林 幽 语</div>
          <div class="zl-banner-desc">水墨国风 · 竹墨纸朱 · 背景与粒子全重制</div>
        </div>
        <div class="zl-rate-box">
          <span class="zl-rate-num">4<small>%</small></span>
          <span class="zl-rate-txt">出 率</span>
        </div>
      </div>

      <div class="zl-stat-row">
        <div class="zl-stat"><span class="zl-stat-lb">当前钻石</span><span class="zl-stat-val gem" id="zlGem">${gems}</span></div>
        <div class="vrule" style="width:1px;align-self:stretch;background:var(--line)"></div>
        <div class="zl-stat"><span class="zl-stat-lb">已抽次数</span><span class="zl-stat-val">${pulls}</span></div>
        <div class="vrule" style="width:1px;align-self:stretch;background:var(--line)"></div>
        <div class="zl-stat"><span class="zl-stat-lb">距离保底</span><span class="zl-stat-val">${left}</span></div>
      </div>

      ${owned
        ? `<div class="zl-note" style="color:var(--accent);font-size:13px;padding:14px 0">
             ✓ 你已拥有「竹林幽语」，可在皮肤商店中切换使用
           </div>
           <div class="zl-btns"><button class="zl-scroll-btn" id="zlUseNow">前 往 皮 肤 商 店</button></div>`
        : `<div class="zl-btns">
             <button class="zl-scroll-btn" id="zlPull1" ${can1?'':'disabled'}>单 抽 · 12 💎</button>
             <button class="btn" id="zlPull10" ${can10?'':'disabled'}>十 连 · 120 💎</button>
           </div>
           <div class="zl-note">
             每抽消耗 <b>12 💎</b>，<b>4%</b> 概率获得「竹林幽语」。<br>
             累计 <b>80</b> 抽未获得时，下一次必定获得。当前已累计 <b>${pity}</b> 抽。
             ${gems < ZL_PULL_COST ? '<br><span style="color:var(--accent)">钻石不足，去打一局赚取钻石吧。</span>' : ''}
           </div>`}
    </div>`;

  const img = $('zlBannerImg');
  if(img && ZLIN_IMG.bg_main)
    img.style.backgroundImage = `url("${ZLIN_IMG.bg_main}")`;

  const x = $('zlGachaX'); if(x) x.onclick = closeZlGacha;
  const b1 = $('zlPull1'); if(b1) b1.onclick = ()=>zlPull(1);
  const b10 = $('zlPull10'); if(b10) b10.onclick = ()=>zlPull(10);
  const useNow = $('zlUseNow');
  if(useNow) useNow.onclick = ()=>{ closeZlGacha(); openSkinShop(); };
}


/* ── 抽卡入口 ── */
export function zlPull(n){
  if(mut.zlPulling) return;
  const cost = ZL_PULL_COST * n;
  if((mut.saveData.gems||0) < cost){ toast('💎 钻石不足'); return; }

  mut.zlPulling = true;
  mut.saveData.gems -= cost;
  mut.saveData.zlPulls = (mut.saveData.zlPulls||0) + n;
  const results = [];
  for(let i=0;i<n;i++) results.push(zlDrawOne());
  saveGame();
  renderZlGacha();
  zlPlayShow(results);
}


/* ── 抽卡演出 ── */
export function zlPlayShow(results){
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
    $('zlPullDone').onclick = zlCloseShow;
    $('zlPullSkip').onclick = zlCloseShow;
  }

  {
    const bg = $('zlPullBg'), ink = $('zlPullInk');
    if(bg && ZLIN_IMG.bg_main) bg.style.backgroundImage = `url("${ZLIN_IMG.bg_main}")`;
    if(ink && ZLIN_IMG.fx_ink) ink.style.backgroundImage = `url("${ZLIN_IMG.fx_ink}")`;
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
    zlBurst($('zlPullCanvas'), anyHit?200:90);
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
  zlPT(()=>{
    stage.classList.add('reveal');
    const inner = $('zlPrInner');
    const hitN = results.filter(r=>r.hit).length;
    const pityHit = results.some(r=>r.byPity);
    const title = hitN>0
      ? `<div class="zl-pr-title">${pityHit?'保 底 · 竹 林 幽 语':'竹 林 幽 语'}<b style="letter-spacing:.1em;opacity:.75;font-size:12px;margin-left:12px">×${hitN}</b></div>`
      : `<div class="zl-pr-title">所 得</div>`;
    inner.innerHTML = title + results.map((r,i)=>{
      const tag = r.hit ? (r.byPity?'★ 保底获得':'★ 获得') : r.reward.tag;
      return `<div class="zl-pri-card ${r.hit?'hit':''}" style="animation-delay:${i*0.09}s">
        <div class="zl-pri-ico">${r.reward.ico}</div>
        <div class="zl-pri-nm">${esc(r.reward.name)}</div>
        <div class="zl-pri-tag">${tag}</div>
      </div>`;
    }).join('');
    /* 命中后同步皮肤商店（新解锁要能直接看到） */
    if(hitN>0 && typeof renderSkinShop === 'function'){ try{ renderSkinShop(); }catch(e){} }
  }, anyHit?1500:1250);
}


export function zlCloseShow(){
  zlClearTimers();
  const stage = $('zlPullStage');
  if(stage) stage.classList.remove('show','reveal','burst');
  const inner = $('zlPrInner');
  if(inner) inner.innerHTML = '';
  mut.zlPulling = false;
  renderZlGacha();
  /* 弹窗背后可能有人正看着皮肤商店 */
  if(typeof mut.saveData !== 'undefined'){
    const skbCur = $('skbCur');
    if(skbCur && typeof SKIN_BY_ID !== 'undefined' && mut.saveData.skin) skbCur.textContent = SKIN_BY_ID[mut.saveData.skin].name;
  }
}


/* ── 墨爆粒子 ── */
export function zlBurst(canvas, count){
  if(!canvas) return;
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
      red: Math.random()<0.22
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
      c.fillStyle = p.red ? 'rgba(196,74,54,1)' : 'rgba(12,14,14,1)';
      c.beginPath(); c.arc(p.x, p.y, p.r*(1-t*0.5), 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
    f++;
    if(alive>0 && f<260) requestAnimationFrame(run);
    else c.clearRect(0,0,W2,H2);
  }
  requestAnimationFrame(run);
}


/* ══════ v1.6.0 竹林幽语：背景素材填充 ══════
   原单文件用一个立即执行的 IIFE 在这里包裹 paintZlin，并把 applySkin 包一层；
   ES Module 下覆盖导入绑定无效，改为导出 initZlinAssets()，由 main.js 调用，
   并通过 onSkinApplied 钩子在切到竹林幽语时补画。 */
export function paintZlinAssets(){
  const map = {
    zlMtn: 'bg_mtn', zlForest: 'bg_forest', zlMoon: 'fx_moon',
    zlBlot1: 'fx_ink', zlBlot2: 'fx_ink',
    zlBam1: 'deco_bam', zlBam2: 'deco_bam', zlBam3: 'deco_bam',
  };
  for(const id of Object.keys(map)){
    const el = document.getElementById(id);
    if(el && ZLIN_IMG[map[id]]) el.style.backgroundImage = `url("${ZLIN_IMG[map[id]]}")`;
  }
}
