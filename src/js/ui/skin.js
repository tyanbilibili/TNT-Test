/* ui/skin.js
   皮肤系统：主题、切换、商店
   —— v1.6.1 架构重构从单文件拆出，逻辑与 v1.6.0 一致
*/
import { mut } from '../core/store.js';
import { $, esc } from '../core/util.js';
import { SKINS, SKIN_BY_ID, SKIN_GROUPS } from '../data/skins.js';
import { loadGame, saveGame } from '../persist/save.js';
import { burstConfetti, drawRadar, toast } from './fx.js';
import { fmtN } from '../core/util.js';

/* ══════ 皮肤切换钩子 ══════
   单文件版里，卡池模块用 window.applySkin = 包装函数 的方式在切到竹林幽语时
   补画背景。ES Module 下这种"覆盖导入绑定"的做法无效——其他模块 import 的
   仍是原始函数。改为注册回调，由 applySkin 在末尾统一触发。 */
const skinAppliedHooks = [];
export function onSkinApplied(fn){ skinAppliedHooks.push(fn); }

let skinFilter = 'all';

function triggerSkinWipe(prevSkinId, ev){
  try{
    if(typeof window === 'undefined' || !document.body) return;
    if(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const prev = SKIN_BY_ID[prevSkinId] || SKINS[0];
    const x = ev && typeof ev.clientX === 'number' && ev.clientX > 0 ? `${Math.round(ev.clientX)}px` : '50%';
    const y = ev && typeof ev.clientY === 'number' && ev.clientY > 0 ? `${Math.round(ev.clientY)}px` : '50%';
    const old = document.querySelector('.skin-wipe');
    if(old) old.remove();
    const veil = document.createElement('div');
    veil.className = 'skin-wipe';
    veil.style.setProperty('--wx', x);
    veil.style.setProperty('--wy', y);
    veil.style.setProperty('--w-bg', prev.pv.bg);
    veil.style.setProperty('--w-ac', prev.pv.accent);
    document.body.appendChild(veil);
    const cleanup = ()=>{ if(veil.parentNode) veil.remove(); };
    veil.addEventListener('animationend', cleanup, { once:true });
    setTimeout(cleanup, 460);
  }catch(_e){}
}

/* ═══════ v1.4.0 皮肤商店 ═══════ */
export function openSkinShop(){
  const ov = $('skinOverlay');
  if(!ov) return;
  skinFilter = 'all';
  renderSkinShop();
  ov.classList.add('show');
}

export function closeSkinShop(){
  const ov = $('skinOverlay');
  if(ov) ov.classList.remove('show');
}


/* 用皮肤预览色渲染一个迷你界面缩略图 */
export function skinPreviewHtml(k){
  const p = k.pv;
  return `<div class="sk-pv" style="--p-bg:${p.bg};--p-bg2:${p.bg2};--p-ink:${p.ink};--p-ac:${p.accent};--p-ac2:${p.accent2};--p-sub:${p.sub}">
    <div class="sk-pv-bar"><i style="background:${p.accent}"></i><i style="background:${p.accent2}"></i></div>
    <div class="sk-pv-body">
      <div class="sk-pv-side">
        <span></span><span></span><span></span>
      </div>
      <div class="sk-pv-main">
        <div class="sk-pv-hero"></div>
        <div class="sk-pv-row"><i></i><i></i></div>
        <div class="sk-pv-row"><i></i><i></i></div>
      </div>
    </div>
    <div class="sk-pv-glow" style="background:${p.accent}"></div>
  </div>`;
}


export function renderSkinShop(){
  const sheet = $('skinSheet');
  if(!sheet) return;
  const owned = mut.saveData.skins || [];
  const cur = mut.saveData.skin || 'neon';
  const gems = mut.saveData.gems || 0;

  const list = skinFilter === 'all' ? SKINS : SKINS.filter(k => k.group === skinFilter);
  const filtersHtml = SKIN_GROUPS.map(g=>{
    const cnt = g.id === 'all' ? SKINS.length : SKINS.filter(k => k.group === g.id).length;
    return `<button class="sk-fbtn ${skinFilter===g.id?'on':''}" data-sk-filter="${g.id}">${g.label} (${cnt})</button>`;
  }).join('');

  const cards = list.map(k=>{
    const have = owned.indexOf(k.id) >= 0;
    const active = cur === k.id;
    /* v1.6.0：gachaOnly 的皮肤价格无意义（price:0 会让 gems>=0 恒真），必须单独拦掉 */
    const canBuy = !have && !k.gachaOnly && k.price > 0 && gems >= k.price;
    let action;
    if(active){
      action = `<div class="sk-act using">✓ 使用中</div>`;
    } else if(have){
      action = `<button class="sk-act use" data-use="${k.id}">使用</button>`;
    } else if(k.gachaOnly){
      action = `<div class="sk-act lack">🀄 卡池限定 · 仅抽取</div>`;
    } else if(canBuy){
      action = `<button class="sk-act buy" data-buy="${k.id}">${k.price} 💎 购买</button>`;
    } else {
      action = `<div class="sk-act lack">还差 ${k.price - gems} 💎</div>`;
    }
    return `<div class="sk-card ${active?'active':''} ${have?'owned':''}" data-skin-card="${k.id}">
      ${skinPreviewHtml(k)}
      <div class="sk-meta">
        <div class="sk-name">
          <span class="sk-emoji">${k.emoji}</span>${esc(k.name)}
          ${k.tag?`<span class="sk-tag">${k.tag}</span>`:''}
        </div>
        <div class="sk-desc">${esc(k.desc)}</div>
      </div>
      ${action}
    </div>`;
  }).join('');

  sheet.innerHTML = `
    <div class="sheet-head">
      <div class="sheet-emoji" style="--ac:var(--accent-2)">💎</div>
      <div>
        <div class="sheet-title">皮肤商店</div>
        <div class="sheet-sub">每局结算与每日登录可获得钻石 · 已拥有 <b class="num">${owned.length}</b> / ${SKINS.length} 套</div>
      </div>
      <button class="sheet-x" id="skinX">✕</button>
    </div>

    <div class="sk-wallet">
      <span class="skw-ico">💎</span>
      <b class="skw-num" id="skwNum">${fmtN(gems)}</b>
      <span class="skw-lb">我的钻石</span>
      <span class="skw-hint">打一局 30 天标准约 +22 ~ +34 💎</span>
    </div>

    <div class="sk-filters">${filtersHtml}</div>

    <div class="sk-grid">${cards}</div>

    <div class="sheet-foot">
      <div class="foot-info">皮肤只影响外观，不影响任何数值</div>
      <button class="btn primary" id="skinDone">完成</button>
    </div>`;

  $('skinX').onclick = closeSkinShop;
  $('skinDone').onclick = closeSkinShop;

  sheet.querySelectorAll('[data-sk-filter]').forEach(b=>{
    b.onclick = ()=>{
      skinFilter = b.dataset.skFilter || 'all';
      renderSkinShop();
    };
  });

  sheet.querySelectorAll('[data-use]').forEach(b=>{
    b.onclick = (ev)=>{
      const prevId = document.documentElement.getAttribute('data-skin') || cur;
      applySkin(b.dataset.use);
      if(prevId !== b.dataset.use) triggerSkinWipe(prevId, ev);
      renderSkinShop();
      toast(`🎨 已切换为「${SKIN_BY_ID[b.dataset.use].name}」`);
    };
  });
  sheet.querySelectorAll('[data-buy]').forEach(b=>{
    b.onclick = (ev)=>{
      const k = SKIN_BY_ID[b.dataset.buy];
      if(!k) return;
      /* v1.6.0：卡池限定皮肤不允许走购买通道 */
      if(k.gachaOnly){ toast('🀄 「' + k.name + '」只能通过皮肤卡池抽取'); return; }
      if((mut.saveData.gems||0) < k.price){ toast('💎 钻石不足'); return; }
      mut.saveData.gems -= k.price;
      if(!mut.saveData.skins) mut.saveData.skins = [];
      if(mut.saveData.skins.indexOf(k.id) < 0) mut.saveData.skins.push(k.id);
      saveGame();
      const prevId = document.documentElement.getAttribute('data-skin') || cur;
      applySkin(k.id);
      if(prevId !== k.id) triggerSkinWipe(prevId, ev);
      renderSkinShop();
      burstConfetti(40);
      toast(`🎉 已购买并启用「${k.name}」`);
    };
  });
}


export function applySkin(skinId){
  const sk = SKIN_BY_ID[skinId] || SKINS[0];
  document.documentElement.setAttribute('data-skin', sk.id);
  document.documentElement.setAttribute('data-tone', sk.tone);
  /* 注意：不要在 body 上也设 data-tone —— body 没有 data-skin，
     它自身的 [data-tone="light"] 规则会覆盖皮肤变量，导致浅色皮肤的背景色不生效。
     只设在 html 上，body 自然继承正确的变量。 */
  document.body.removeAttribute('data-tone');
  try{ localStorage.setItem('tst_skin', sk.id); }catch(e){}
  /* 只有「已拥有」的皮肤才写入存档 —— 否则 loadGame() 的合法性校验会把它打回默认值。
     两套免费皮肤视为永远拥有。 */
  if(typeof mut.saveData !== 'undefined' && mut.saveData){
    const owned = Array.isArray(mut.saveData.skins) ? mut.saveData.skins : ['neon','cream'];
    if(owned.indexOf(sk.id) >= 0){
      mut.saveData.skin = sk.id;
      if(typeof saveGame === 'function') saveGame();
    }
  }

  /* 同步首页主题条 / 商店卡片的选中态 */
  const skbCur = document.getElementById('skbCur');
  if(skbCur) skbCur.textContent = sk.name;
  /* 顶栏按钮显示当前皮肤 */
  const tb = document.getElementById('btnTheme');
  if(tb) tb.innerHTML = `<span class="tb-ico">${sk.emoji}</span><span class="tb-txt">${esc(sk.name)}</span>`;
  /* 结算页雷达图重绘（颜色随皮肤变化） */
  const rcv = document.getElementById('radarCv');
  if(rcv && typeof drawRadar === 'function'){ try{ drawRadar('radarCv', mut.lastRadarRatios || [0,0,0,0,0]); }catch(e){} }

  /* 通知注册过钩子的模块（如竹林幽语的背景补画） */
  for(const fn of skinAppliedHooks){ try{ fn(sk.id); }catch(e){} }
}

/* 兼容层：旧调用 applyTheme('light'/'dark') 映射到免费皮肤 */
export function applyTheme(t){
  applySkin(t === 'light' ? 'cream' : 'neon');
}

export function setTheme(t){ applyTheme(t); }

export function toggleTheme(){
  /* v1.4.0：顶栏按钮改为打开皮肤商店（皮肤不再是二选一） */
  if(typeof openSkinShop === 'function') openSkinShop();
}

export function initTheme(){
  /* v1.4.0：优先读存档里的 skin，其次读 localStorage 缓存，
     最后回退到旧版 tst_theme（老玩家外观不突变） */
  let id = (mut.saveData && mut.saveData.skin) || null;
  if(!id){ try{ id = localStorage.getItem('tst_skin'); }catch(e){} }
  if(!id){
    let legacy = 'dark';
    try{ legacy = localStorage.getItem('tst_theme') || 'dark'; }catch(e){}
    id = legacy === 'light' ? 'cream' : 'neon';
  }
  if(!SKIN_BY_ID[id]) id = 'neon';
  applySkin(id);
}
