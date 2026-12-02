/* ui/tutorial.js
   新手教程
   —— v1.6.1 架构重构从单文件拆出，逻辑与 v1.6.0 一致
*/
import { mut } from '../core/store.js';
import { state } from '../core/store.js';
import { $ } from '../core/util.js';
import { TUT_STEPS } from '../data/progress.js';
import { closeModal, executeDay, openAddModal, quickRest } from '../game/play.js';
import { claimDailyGems } from '../persist/save.js';
import { initSparks, toast } from './fx.js';
import { bindShell, renderHome, setDifficulty, startGame } from './home.js';
import { initTheme } from './skin.js';

export function showTutorial(){
  mut.tutStep = 0; mut.tutActive = true;
  renderTutorial();
  document.addEventListener('scroll', locateTut, true);   // capture：首页/弹窗容器内部滚动也能追踪
  window.addEventListener('resize', locateTut);
}

export function closeTutorial(){
  mut.tutActive = false;
  const r = $('tutRoot'); if(r) r.remove();
  document.removeEventListener('scroll', locateTut, true);
  window.removeEventListener('resize', locateTut);
}

export function renderTutorial(){
  const t = TUT_STEPS[mut.tutStep];
  let root = $('tutRoot');
  if(!root){ root = document.createElement('div'); root.id = 'tutRoot'; document.body.appendChild(root); }
  const dots = TUT_STEPS.map((_,i)=>`<span class="tut-dot ${i===mut.tutStep?'on':''}"></span>`).join('');
  const isLast = mut.tutStep === TUT_STEPS.length-1;
  root.innerHTML = `
    <svg class="tut-svg" id="tutSvg" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <mask id="tutMask" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
          <rect x="0" y="0" width="100%" height="100%" fill="white"/>
          <g id="tutHoles"></g>
        </mask>
      </defs>
      <rect id="tutShade" x="0" y="0" width="100%" height="100%" fill="rgba(5,6,18,.6)" mask="url(#tutMask)"/>
    </svg>
    <div class="tut-card" id="tutCard">
      <div class="tut-step">${t.icon} 第 ${mut.tutStep+1} / ${TUT_STEPS.length} 步</div>
      <div class="tut-title">${t.title}</div>
      <div class="tut-body">${t.body}</div>
      <div class="tut-nav">
        <div class="tut-dots">${dots}</div>
        <div style="display:flex;gap:8px">
          <button class="tut-btn ghost" onclick="closeTutorial()">跳过</button>
          ${mut.tutStep>0?`<button class="tut-btn ghost" onclick="tutPrev()">上一步</button>`:''}
          <button class="tut-btn main" onclick="${isLast?'closeTutorial()':'tutNext()'}">${isLast?'🎉 开始游戏':'下一步'}</button>
        </div>
      </div>
    </div>`;
  /* 进入本步：先执行演示动作（自动开始游戏/打开弹窗/排满档位），再滚动到目标 */
  if(t.enter) tutEnter(t.enter);
  const el0 = t.targets && t.targets.length ? document.querySelector(t.targets[0]) : null;
  if(el0){ try{ el0.scrollIntoView({block:'center', behavior:'smooth'}); }catch(e){ el0.scrollIntoView(); } }
  setTimeout(locateTut, 380);
  setTimeout(locateTut, 900);
}

export function tutEnter(name){
  try{
    if(name==='toGame'){
      if($('home')) startGame(30, 80000, '标准');              // 跳过第 1 步选择：自动开一局标准模式
    } else if(name==='openModal'){
      if(!$('modalRoot').innerHTML.trim()) openAddModal('show');  // 跳过：自动打开「综艺录制」弹窗
    } else if(name==='fillSlots'){
      if($('modalRoot').innerHTML.trim()) closeModal();          // 若成员弹窗还开着，先关掉
      if(state.slots.some(s=>!s)) quickRest();                 // 跳过：一键休息把剩余档位排满
    } else if(name==='execDay'){
      if(state.executing) return;
      if(!state.slots.some(s=>!s)) executeDay();               // 跳过：档位已满则自动执行本日
    }
  }catch(e){}
}

export function tutNext(){
  if(mut.tutStep<TUT_STEPS.length-1){ mut.tutStep++; renderTutorial(); }
}

export function tutPrev(){
  if(mut.tutStep>0){ mut.tutStep--; renderTutorial(); }
}

/* 游戏操作完成后自动进入下一步（在游戏函数中调用） */
export function tutProbe(key){
  if(!mut.tutActive || mut.tutPending) return;
  const t = TUT_STEPS[mut.tutStep];
  if(t && t.probe===key){
    mut.tutPending = true;
    setTimeout(()=>{ mut.tutPending = false; if(mut.tutStep<TUT_STEPS.length-1){ mut.tutStep++; renderTutorial(); } }, 700);
  }
}

export function locateTut(){
  const t = TUT_STEPS[mut.tutStep];
  const root = $('tutRoot'); if(!root) return;
  root.querySelectorAll('.tut-hl, .tut-tip').forEach(e=>e.remove());
  const holes = document.getElementById('tutHoles');
  if(holes) holes.innerHTML = '';
  const shade = document.getElementById('tutShade');
  /* v1.2.2：遮罩跟随主题——浅色主题下深色遮罩会在浅底上糊成灰蒙蒙一大片 */
  if(shade){
    const a = (t.shade!=null) ? t.shade : 0.6;
    const light = document.documentElement.getAttribute('data-tone')==='light';
    shade.setAttribute('fill', light
      ? 'rgba(70,52,44,' + Math.min(0.9, a*0.6).toFixed(2) + ')'
      : 'rgba(5,6,18,' + a + ')');
  }
  const svg = document.getElementById('tutSvg');
  if(svg){
    const w = window.innerWidth||document.documentElement.clientWidth||0;
    const h = window.innerHeight||document.documentElement.clientHeight||0;
    svg.setAttribute('width', w); svg.setAttribute('height', h);
  }
  let firstRect = null;
  (t.targets||[]).forEach((sel, idx)=>{
    let el = null;
    try{ el = document.querySelector(sel); }catch(e){}
    if(!el) return;
    const r = el.getBoundingClientRect();
    if(!r.width && !r.height) return;
    if(idx===0) firstRect = r;
    const pad = 6;
    const hole = document.createElementNS('http://www.w3.org/2000/svg','rect');
    hole.setAttribute('x', r.left-pad); hole.setAttribute('y', r.top-pad);
    hole.setAttribute('width', r.width+pad*2); hole.setAttribute('height', r.height+pad*2);
    hole.setAttribute('rx', 12); hole.setAttribute('fill', 'black');
    if(holes) holes.appendChild(hole);
    const hl = document.createElement('div');
    hl.className = 'tut-hl';
    hl.style.left = (r.left-pad)+'px'; hl.style.top = (r.top-pad)+'px';
    hl.style.width = (r.width+pad*2)+'px'; hl.style.height = (r.height+pad*2)+'px';
    root.appendChild(hl);
    if(idx===0){
      const tip = document.createElement('div');
      tip.className = 'tut-tip';
      tip.textContent = '👆 看这里';
      tip.style.left = Math.max(8, Math.min(r.left, (window.innerWidth||800) - 90))+'px';
      tip.style.top = Math.max(2, r.top-30)+'px';
      root.appendChild(tip);
    }
  });

  /* v1.3.0 重写放置逻辑：
     原实现把所有按钮都算成竖向障碍，完全不看水平位置——左栏成员卡、右栏按钮
     在水平方向根本碰不到居中的卡片，却把可用空间挤到几乎没有，卡片被压扁成一条。
     现在改为二维矩形避让：只避让与卡片「水平方向有重叠」的元素。 */
  const card = document.getElementById('tutCard');
  if(!card) return;
  const vw = window.innerWidth || document.documentElement.clientWidth || 1200;
  const vh = window.innerHeight || document.documentElement.clientHeight || 800;

  /* 卡片宽度与水平位置（与 CSS 的 width:min(560px,94vw) + left:50% 一致） */
  const cardW = Math.min(560, vw * 0.94);
  const cardL = (vw - cardW) / 2;
  const cardR = cardL + cardW;

  /* 收集水平方向与卡片有重叠的「障碍矩形」 */
  const rects = [];
  const pushRect = r => {
    if(!r || !r.width || !r.height) return;
    if(r.bottom < 0 || r.top > vh) return;
    if(r.right <= cardL || r.left >= cardR) return;   // 水平不重叠 → 不会挡住卡片
    rects.push({ top: Math.max(0, r.top), bottom: Math.min(vh, r.bottom) });
  };
  (t.targets||[]).forEach(sel=>{
    let el = null;
    try{ el = document.querySelector(sel); }catch(e){}
    if(el) pushRect(el.getBoundingClientRect());
  });
  document.querySelectorAll('button, [onclick], a, input, .chip-mem, .enc-entry, .enc-tab, .mode-card')
    .forEach(n=>{ if(!root.contains(n)) pushRect(n.getBoundingClientRect()); });

  /* 合并成竖向「禁区」 */
  rects.sort((a,b)=>a.top - b.top);
  const banned = [];
  rects.forEach(b=>{
    const last = banned[banned.length-1];
    if(last && b.top <= last.bottom) last.bottom = Math.max(last.bottom, b.bottom);
    else banned.push({ top:b.top, bottom:b.bottom });
  });

  /* 求可用竖向空隙 */
  const gaps = [];
  let cursor = 0;
  banned.forEach(b=>{
    if(b.top - cursor > 0) gaps.push({ top: cursor, bottom: b.top });
    cursor = Math.max(cursor, b.bottom);
  });
  if(vh - cursor > 0) gaps.push({ top: cursor, bottom: vh });

  /* 重置内联样式后测量卡片自然高度 */
  card.style.top = ''; card.style.bottom = ''; card.style.maxHeight = '';
  const natural = card.offsetHeight || 260;
  const margin = 16;

  /* 优先：能完整放下卡片的空隙（取最大者，居中放置） */
  const fits = gaps.filter(g => (g.bottom - g.top) >= natural + margin * 2)
                   .sort((a,b)=> (b.bottom - b.top) - (a.bottom - a.top));
  if(fits.length){
    const g = fits[0];
    const room = g.bottom - g.top;
    card.style.top = Math.round(g.top + (room - natural) / 2) + 'px';
    card.style.maxHeight = 'none';
    return;
  }

  /* 次选：放不下时，取最大空隙并把卡片高度压缩到刚好填满（正文内部滚动，按钮区固定） */
  const big = gaps.slice().sort((a,b)=> (b.bottom - b.top) - (a.bottom - a.top))[0];
  if(big && (big.bottom - big.top) > 120){
    const h = Math.max(150, big.bottom - big.top - margin);
    card.style.maxHeight = h + 'px';
    card.style.top = Math.round(big.top + margin / 2) + 'px';
  } else {
    /* 极端情况（视口极小）：贴顶显示，正文滚动 */
    card.style.top = '12px';
    card.style.maxHeight = Math.max(160, Math.round(vh * 0.5)) + 'px';
  }
}
