/* ui/fx.js
   视觉反馈：提示、飘字、彩带、幕布、雷达图、粒子
   —— v1.6.1 架构重构从单文件拆出，逻辑与 v1.6.0 一致
*/
import { GAME_VERSION } from '../data/index.js';
import { mut } from '../core/store.js';
import { state } from '../core/store.js';
import { $, esc, fmtM, rnd } from '../core/util.js';
import { cycleExecSpeed, skipDay } from '../game/play.js';
import { awardGems, checkAchievements, countSettle, renderSaveBox, saveGame } from '../persist/save.js';
import { clearActiveRun } from '../persist/runSave.js';
import { rankResultHtml, settleRankedRun } from '../persist/rank.js';
import { leaveRunToHome } from './home.js';
import { fmtN } from '../core/util.js';
import { createSkySparks } from './spark-skyland.js';
import { createChunSparks } from './spark-chunsheng.js';
import { createPaperSparks } from './spark-paperstage.js';
import { createSummerSparks } from './spark-shengxia.js';
import { createQfSparks } from './spark-qiufen.js';
import { createPosterSparks } from './spark-poster.js';
import { createMirrorSparks } from './spark-mirror.js';
import { createEnamelSparks } from './spark-enamel.js';
import { getParticleBudget, isSuperSkin } from './particle-budget.js';

/* ================= 动画工具 ================= */
/* 通知 toast（v1.1.2：替代阻塞式 alert，不打断操作流；错误类用 cls='bad'） */
export function toast(msg, cls){
  const d = document.createElement('div');
  d.className = 'gtoast ' + (cls||'');
  d.innerHTML = msg;
  document.body.appendChild(d);
  setTimeout(()=>{ d.style.opacity='0'; setTimeout(()=>d.remove(), 320); }, 2600);
}

export function floatText(txt, cls){
  const d=document.createElement('div');
  d.className='floatbox '+cls; d.innerHTML=txt;
  document.body.appendChild(d);
  setTimeout(()=>d.remove(),1200);
}

export function showCritPopup(title, msg, cls){
  const d=document.createElement('div');
  d.className='critpop '+cls;
  d.innerHTML=`<div class="critp-title">${title}</div><div class="critp-msg">${msg}</div>`;
  document.body.appendChild(d);
  if(cls==='good') burstConfetti(28);
  setTimeout(()=>d.remove(),1450);
}

export function burstConfetti(n=55){
  const colors=['#FF5A1F','#F0C75E','#F4EFE4','#4FD18B','#8FA8FF'];
  for(let i=0;i<n;i++){
    const c=document.createElement('div');
    c.className='confetti';
    c.style.left=Math.random()*100+'vw';
    c.style.background=colors[i%colors.length];
    c.style.animationDuration=(1.6+Math.random()*1.4)+'s';
    c.style.animationDelay=(Math.random()*0.5)+'s';
    c.style.borderRadius=Math.random()>.5?'50%':'2px';
    document.body.appendChild(c);
    setTimeout(()=>c.remove(),3600);
  }
}

export function shatterFX(){
  /* v1.1.0：事件结果「吃子」粒子散射特效（参照花样下棋 FX.burst ring 粒子，金色小粒子以不同速度向四周散射，不带文字） */
  try{
    const c = document.createElement('canvas');
    c.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:360;';
    c.width = window.innerWidth||document.documentElement.clientWidth;
    c.height = window.innerHeight||document.documentElement.clientHeight;
    document.body.appendChild(c);
    const ctx = c.getContext('2d');
    const W = c.width, H = c.height;
    const cx = W/2, cy = H*0.4;
    /* 吃子特效：多层 ring 粒子，各自不同速度散开 + 阻尼 + 由大变小，无重力 */
    const layers = [
      { count:36, color:[244,224,176], spd:5.0, spdVar:1.4, life:3.5, size:20, sizeEnd:5 },
      { count:24, color:[231,201,110], spd:4.5, spdVar:1.2, life:4.0, size:24, sizeEnd:6 },
      { count:14, color:[255,246,226], spd:4.8, spdVar:1.5, life:3.8, size:16, sizeEnd:4 }
    ];
    const parts = [];
    layers.forEach(ly=>{
      for(let i=0;i<ly.count;i++){
        const ang = Math.random()*Math.PI*2;
        const spd = (ly.spd + (Math.random()-0.5)*2*ly.spdVar) * 46;   // 像素/帧；不同速度散射
        const totalLife = ly.life;
        parts.push({ x:cx, y:cy, vx:Math.cos(ang)*spd, vy:Math.sin(ang)*spd, life:totalLife, maxLife:totalLife, size:ly.size, sizeEnd:ly.sizeEnd, color:ly.color, drag:0.985 });
      }
    });
    const t0 = performance.now();
    function frame(t){
      const dt = Math.min(0.05, (t-t0)/1000);
      ctx.clearRect(0,0,W,H);
      for(let i=parts.length-1;i>=0;i--){
        const p = parts[i];
        p.life -= dt;
        if(p.life<=0){ parts.splice(i,1); continue; }
        p.vx *= Math.pow(p.drag, dt*60); p.vy *= Math.pow(p.drag, dt*60);
        p.x += p.vx*dt; p.y += p.vy*dt;
        const k = p.life/p.maxLife;
        const r = p.sizeEnd + (p.size-p.sizeEnd)*k;
        ctx.globalAlpha = Math.min(1, k*1.6);
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.5, r), 0, Math.PI*2);
        ctx.fillStyle = 'rgba('+p.color[0]+','+p.color[1]+','+p.color[2]+',0.9)';
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if(parts.length) requestAnimationFrame(frame);
      else setTimeout(()=>c.remove(), 50);
    }
    requestAnimationFrame(frame);
  }catch(e){}
}

export function showExecToast(txt){
  const d=document.createElement('div');
  d.className='exectoast'; d.id='execToast';
  d.innerHTML=`<div class="spinner"></div><span>${txt}</span>`;
  document.body.appendChild(d);
}

export function hideExecToast(){ const d=$('execToast'); if(d) d.remove(); }


/* v1.2.0：商业运作面板——宣发投放 + 作品发行 */
/* ================= 日志 ================= */
export function addLog(msg, cls='normal'){
  const box = $('log');
  if(!box) return;
  const div = document.createElement('div');
  div.className = 'lg ' + (cls||'normal');
  div.innerHTML = `<span class="t">D${String(state.day).padStart(2,'0')}</span><span>${msg}</span>`;
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
  while(box.children.length > 150) box.removeChild(box.firstChild);
}


/* v1.0.4：五维雷达图（canvas） */
export function drawRadar(id, ratios){
  mut.lastRadarRatios = ratios;
  const cv = document.getElementById(id);
  if(!cv || !cv.getContext) return;
  const ctx = cv.getContext('2d');
  const dpr = 2;
  cv.width = 230*dpr; cv.height = 230*dpr;
  cv.style.width = '230px'; cv.style.height = '230px';
  ctx.scale(dpr,dpr);
  const W = 230, cx = W/2, cy = W/2, R = 82;
  const labels = ['名气','实力','状态','粉丝','财富'];
  /* 取色按「皮肤」而非「明暗」判断。
     竹林幽语是浅宣纸底（tone=ink 只表示它不跟随奶油微调），
     若按 tone!=='light' 落进深色分支，会在浅底上画出近乎看不见的白线。 */
  const root = document.documentElement;
  const skin = root.getAttribute('data-skin');
  const isInk = skin === 'zhulin';
  const isMi = skin === 'mirror';
  const light = root.getAttribute('data-tone')==='light' || isInk;
  /* 镜中残局：暗底玻璃——线用霜白、标签用冷灰蓝、面积图用残金（唯一暖色） */
  const line = isInk ? 'rgba(23,27,29,.20)' : isMi ? 'rgba(232,237,242,.18)' : (light ? 'rgba(160,120,100,.20)' : 'rgba(255,255,255,.13)');
  const lab  = isInk ? '#4C565A' : isMi ? '#8FA6BE' : (light ? '#7C6871' : '#B6AACE');
  const accent = isInk ? '#B23A2A' : isMi ? '#C9A45C' : (light ? '#F2786A' : '#FF4D9D');
  const n = labels.length;
  ctx.clearRect(0,0,W,W);
  for(let g=1; g<=4; g++){
    const r = R*g/4;
    ctx.beginPath();
    for(let i=0;i<n;i++){
      const a = -Math.PI/2 + i*2*Math.PI/n;
      const x = cx + r*Math.cos(a), y = cy + r*Math.sin(a);
      i===0 ? ctx.moveTo(x,y) : ctx.lineTo(x,y);
    }
    ctx.closePath(); ctx.strokeStyle = line; ctx.lineWidth = 1; ctx.stroke();
  }
  for(let i=0;i<n;i++){
    const a = -Math.PI/2 + i*2*Math.PI/n;
    ctx.beginPath(); ctx.moveTo(cx,cy); ctx.lineTo(cx+R*Math.cos(a), cy+R*Math.sin(a));
    ctx.strokeStyle = line; ctx.stroke();
  }
  ctx.beginPath();
  for(let i=0;i<n;i++){
    const a = -Math.PI/2 + i*2*Math.PI/n;
    const r = R * Math.max(0, Math.min(1, ratios[i]));
    const x = cx + r*Math.cos(a), y = cy + r*Math.sin(a);
    i===0 ? ctx.moveTo(x,y) : ctx.lineTo(x,y);
  }
  ctx.closePath();
  ctx.fillStyle = accent; ctx.globalAlpha = .24; ctx.fill(); ctx.globalAlpha = 1;
  ctx.strokeStyle = accent; ctx.lineWidth = 2; ctx.stroke();
  for(let i=0;i<n;i++){
    const a = -Math.PI/2 + i*2*Math.PI/n;
    const r = R * Math.max(0, Math.min(1, ratios[i]));
    const x = cx + r*Math.cos(a), y = cy + r*Math.sin(a);
    ctx.beginPath(); ctx.arc(x,y,3.5,0,2*Math.PI); ctx.fillStyle = accent; ctx.fill();
  }
  ctx.fillStyle = lab; ctx.font = '600 11px "Microsoft YaHei",sans-serif';
  ctx.textAlign='center'; ctx.textBaseline='middle';
  for(let i=0;i<n;i++){
    const a = -Math.PI/2 + i*2*Math.PI/n;
    const x = cx + (R+20)*Math.cos(a), y = cy + (R+20)*Math.sin(a);
    ctx.fillText(labels[i], x, y);
  }
}


/* ───────── 破产 ───────── */

export function showRuin(title, sub, txt){
  state.over = true;
  clearActiveRun();
  countSettle();
  /* 破产同样按排位规则结算（带 bankrupt 惩罚），避免逃跑规避扣分 */
  let rankRes = null;
  try{ rankRes = settleRankedRun(state, 0, { bankrupt: true }); }catch(e){}
  const rankBanner = rankResultHtml(rankRes);
  /* v1.4.0：破产也给少量钻石，避免挫败感 */
  const _g = awardGems(0, state.day, state.difficulty);
  const newlyAch = checkAchievements(0);
  const achLine = newlyAch.length
    ? `<div class="ach-line">🏅 新解锁：${newlyAch.map(a=>`<span class="ach-chip">${a.icon} ${a.name}</span>`).join('')}</div>`
    : '';
  const inner = $('settleInner');
  if(!inner) return;
  inner.innerHTML = `
    <div class="settle-hero">
      <div class="settle-eyebrow">GAME OVER · 运营终止</div>
      <div class="ruin">💥</div>
      <div class="rank-seal" style="--seal:#FF6B8A"><span style="font-size:20px">💥</span>${esc(title)}</div>
      <div class="settle-meta">${esc(sub)}</div>
      <div class="gem-reward show">
        <span class="gr-ico">💎</span>
        <span class="gr-txt">安慰奖励</span>
        <b class="gr-num">${_g}</b>
        <span class="gr-txt">钻石</span>
        <span class="gr-total">（共 ${fmtN(mut.saveData.gems || 0)} 💎）</span>
      </div>
      ${achLine}
      ${rankBanner}
    </div>
    <div class="settle-body">
      <section class="panel">
        <div class="p-head"><span class="p-idx">01</span><span class="p-title">运营终局</span></div>
        <div class="score-note" style="font-size:12.5px;line-height:2;color:var(--ink-2)">
          ${esc(txt)}<br><br>
          坚持了 <b>${state.day}</b> 天 · 最终资金 <b>${fmtM(state.coins)}</b> · 欠款 <b>${fmtM(state.debt)}</b>
        </div>
      </section>
    </div>
    <div class="settle-actions">
      <button class="btn primary" id="ruinHome">🏠 返回首页</button>
    </div>
    <div class="vtag">时代少年团 · 经纪人模拟器 · v${GAME_VERSION}</div>`;
  $('game').style.display = 'none';
  $('home').style.display = 'none';
  $('settle').classList.add('show');
  const b = $('ruinHome');
  if(b) b.onclick = ()=>leaveRunToHome({ discard: true });
  saveGame();
  renderSaveBox();
}


export function prepareCapture(el){
  /* 临时修复：去掉 overlay 毛玻璃/半透明背景（防灰蒙）；大评分改实色（html2canvas 不支持 background-clip:text） */
  const saved = [];
  const ov = el.closest ? el.closest('.overlay') : null;
  const bs = el.querySelector ? el.querySelector('.bigscore') : null;
  if(ov){ saved.push([ov,'backdropFilter',ov.style.backdropFilter],[ov,'background',ov.style.background]); ov.style.backdropFilter='none'; ov.style.background='transparent'; }
  if(bs){ saved.push([bs,'color',bs.style.color],[bs,'webkitTextFillColor',bs.style.webkitTextFillColor],[bs,'backgroundImage',bs.style.backgroundImage],[bs,'animation',bs.style.animation],[bs,'transform',bs.style.transform],[bs,'fontSize',bs.style.fontSize]);
    bs.style.color='#FF5A1F'; bs.style.webkitTextFillColor='#FF5A1F'; bs.style.backgroundImage='none';
    bs.style.animation='none'; bs.style.transform='none'; bs.style.fontSize='56px'; }  // 禁用入场动画防 scale 中间态，强制大字号
  saved.push([el,'animation',el.style.animation]); el.style.animation='none';
  saved.push([el,'maxHeight',el.style.maxHeight],[el,'overflow',el.style.overflow]);
  el.style.maxHeight='none'; el.style.overflow='visible';   // 长截图：展开全高，避免移动端截不全
  return ()=>saved.forEach(([e,k,v])=>{ e.style[k]=v; });    // 截图完成/失败后必须调用恢复
}

let h2cPromise = null;
export function ensureHtml2Canvas(){
  if(typeof window !== 'undefined' && typeof window.html2canvas === 'function') return Promise.resolve(window.html2canvas);
  if(h2cPromise) return h2cPromise;
  h2cPromise = new Promise((resolve, reject) => {
    if(typeof document === 'undefined'){ reject(new Error('no-dom')); return; }
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js';
    s.async = true;
    const timer = setTimeout(() => { h2cPromise = null; reject(new Error('timeout')); }, 8000);
    s.onload = () => {
      clearTimeout(timer);
      if(typeof window.html2canvas === 'function') resolve(window.html2canvas);
      else { h2cPromise = null; reject(new Error('missing-export')); }
    };
    s.onerror = () => { clearTimeout(timer); h2cPromise = null; reject(new Error('network-error')); };
    document.head.appendChild(s);
  });
  return h2cPromise;
}

export async function renderPanelCanvas(el){
  const h2c = await ensureHtml2Canvas();
  const bg = document.body.classList.contains('theme-light') ? '#e6ebf7' : '#12122b';
  const fullH = Math.max(el.scrollHeight||0, el.offsetHeight||0) + 40;
  return h2c(el,{backgroundColor:bg, scale:2, useCORS:true, height:fullH, windowHeight:fullH});
}

export function downloadPNG(canvas, fname){
  const a=document.createElement('a'); a.download=fname; a.href=canvas.toDataURL('image/png'); a.click();
}

export function animateNum(node, from, to, dur, fmt){
  if(!node) return;
  const t0 = performance.now();
  function step(t){
    const p = Math.min(1, (t - t0) / dur);
    const e = 1 - Math.pow(1 - p, 3);
    node.textContent = fmt(from + (to - from) * e);
    if(p < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}


/* 破产页：v1.2.3 视觉 */

export function showCurtain(label){
  const c = $('curtain');
  if(!c) return;
  c.classList.add('show');
  const t = $('curTitle'); if(t) t.textContent = '正在执行今日行程';
  const s = $('curSub');   if(s) s.textContent = `${label} · 0 / ${state.slotCount}`;
  const b = $('curBar');   if(b) b.style.width = '0%';
  const e = $('curEmoji'); if(e) e.textContent = '🎬';
  const sp = $('curSpeed'); if(sp) sp.textContent = '⏩ ' + mut.execSpeed + '×';
  const sk = $('curSkip');  if(sk) sk.textContent = '⏭ 跳过动画';
  if(sp) sp.onclick = cycleExecSpeed;
  if(sk) sk.onclick = skipDay;
}


export function hideCurtain(){
  const c = $('curtain');
  if(c) c.classList.remove('show');
}


export function curtainProgress(emoji, title, done, total){
  const e = $('curEmoji'); if(e && emoji) e.textContent = emoji;
  const t = $('curTitle'); if(t && title) t.textContent = title;
  const pct = total ? done/total : 0;
  const b = $('curBar'); if(b) b.style.width = (pct*100).toFixed(1)+'%';
  const bar = $('execBar'); if(bar) bar.style.width = (pct*100).toFixed(1)+'%';
  const pc = $('execPct');  if(pc) pc.textContent = Math.round(pct*100)+'%';
  const s = $('curSub'); if(s) s.textContent = `DAY ${String(state.day).padStart(2,'0')} · ${done} / ${total}`;
  const sp = $('curSpeed'); if(sp) sp.textContent = '⏩ ' + mut.execSpeed + '×';
}


/* ══════════════════════════════════════════════════════════════
   v1.6.0 · 竹林幽语 粒子层
   替换 initSparks：默认走原霓虹粒子，data-skin="zhulin" 时走水墨粒子
   保证同一时刻只有一个 raf 循环，不会互相 clearRect
   ══════════════════════════════════════════════════════════════ */
export function initSparks(){
  const cv = $('sparkCanvas');
  if(!cv) return;
  const ctx = cv.getContext('2d');
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let activeSkin = document.documentElement.getAttribute('data-skin');
  let budget = getParticleBudget(1, 1, { reducedMotion });
  let W=0, H=0, parts=[], raf=0;
  /* 水墨专用容器 */
  let zLeaves=[], zMotes=[], zBirds=[], zInks=[];
  let zBirdTimer=0, zInkTimer=0, zSeeded=false;
  /* v1.7.0 晴空巡礼：独立模块，首次切到该皮肤时创建 */
  let sky = null;
  let chun = null;
  let paper = null;
  let summer = null;
  let qf = null;
  let poster = null;
  let mirror = null;
  let enamel = null;
  const TAU = Math.PI*2;
  const rnd = (a,b)=>a+Math.random()*(b-a);

  function resize(){
    W = cv.clientWidth; H = cv.clientHeight;
    budget = getParticleBudget(W, H, { reducedMotion });
    const dprCap = isSuperSkin(activeSkin) ? budget.dprLimit : 2;
    const dpr = Math.min(window.devicePixelRatio||1, dprCap);
    cv.width = W*dpr; cv.height = H*dpr;
    ctx.setTransform(dpr,0,0,dpr,0,0);
    zSeeded = false;   // 尺寸变化后重新播种水墨粒子
    if(sky) sky.reset();   // v1.7.0：晴空粒子同样需要重播种
    if(chun) chun.reset();
    if(paper) paper.reset();
    if(qf) qf.reset();
    if(poster) poster.reset();
    if(mirror) mirror.reset();
    if(enamel) enamel.reset();
  }

  /* ── 霓虹原逻辑 ── */
  function spawn(){
    return {
      x: Math.random()*W, y: H + Math.random()*80,
      vy: -.18 - Math.random()*.55, vx: (Math.random()-.5)*.28,
      r: .7 + Math.random()*1.9, a: .16 + Math.random()*.5,
      hue: Math.random()<.5 ? 328 : 176, tw: Math.random()*Math.PI*2
    };
  }

  /* ── v1.6.2 冬季「围炉听雪」粒子 ──
     三类分工，缺一不可：
       ① 雪：常驻基础运动，保证画面永远有东西在动
       ② 火星：0.3~0.8s 一颗，是「生命感」的最低频率保底
       ③ 风阵 / 落雪：低频事件，制造节奏，避免匀速导致催眠
     另外雪花分三种形态（颗粒 / 六角 / 团簇），避免整齐划一的假感。 */
  let wFlakes=[], wEmbers=[], wClumps=[];
  let wSeeded=false, wGustT=0, wGustAmp=0, wGustCd=0, wGusting=0;
  const W_GUST_LEN = 120;   // 风阵持续帧数 ≈ 2s @60fps
  let wEmberTimer=0, wFallTimer=0;

  function wSeed(){
    const n = budget.count(W<640 ? 42 : 74, 12);
    wFlakes = Array.from({length:n}, ()=>wFlake(true));
    wEmbers = [];
    wClumps = [];
    wGustT = 0; wGustAmp = 0;
    {
      const [min, max] = budget.interval(180, 420);
      wGustCd = rnd(min, max);
    }
    wEmberTimer = 0;
    {
      const [min, max] = budget.interval(320, 560);
      wFallTimer = rnd(min, max);
    }
    wSeeded = true;
  }
  function wFlake(init){
    /* kind: 0 细颗粒 1 六角 2 团簇 */
    const r = Math.random();
    const kind = r < 0.62 ? 0 : (r < 0.87 ? 1 : 2);
    return {
      x: rnd(-40,W+40), y: init ? rnd(-H*0.2,H) : rnd(-70,-14),
      kind,
      r: kind===0 ? rnd(0.7,1.5) : kind===1 ? rnd(1.8,3.0) : rnd(2.6,4.6),
      vy: kind===0 ? rnd(0.22,0.55) : kind===2 ? rnd(0.42,0.85) : rnd(0.30,0.62),
      vx: rnd(-0.12,0.12),
      rot: rnd(0,TAU), vr: rnd(-0.012,0.012),
      sway: rnd(0.004,0.014), swayPh: rnd(0,TAU), swayAmp: rnd(6,20),
      alpha: kind===0 ? rnd(0.30,0.62) : rnd(0.42,0.82)
    };
  }
  function wEmber(){
    return {
      x: 0, y: 0,       // 由 emberAnchor() 按实际布局赋值，见 frame
      vx: rnd(-0.16,0.16), vy: rnd(-0.85,-0.38),
      r: rnd(0.7,1.9), life: 0, max: rnd(46,104),
      ph: rnd(0,TAU), vph: rnd(0.05,0.11), alpha: rnd(0.45,0.95)
    };
  }
  /* 火星源点：读 .wl-lamp 的包围盒中心。
     布局一变（响应式、换分辨率）火星自动跟过去，不会跑到画面中央。
     元素不可见时退回右下角，保持行为可预期。 */
  function emberAnchor(){
    const el = document.getElementById('wlLamp');
    if(el){
      const r = el.getBoundingClientRect();
      if(r.width > 4 && r.height > 4)
        return { x: r.left + r.width*0.5, y: r.top + r.height*0.5, rx: Math.max(6, r.width*0.16) };
    }
    return { x: W*0.74, y: H*0.72, rx: W*0.05 };
  }
  function drawWFlake(F){
    const a = F.alpha * (F.kind===2 ? 0.86 : 1);
    ctx.save();
    ctx.translate(F.x, F.y);
    ctx.globalAlpha = a;
    if(F.kind === 0){
      ctx.fillStyle = 'rgba(255,255,255,1)';
      ctx.beginPath(); ctx.arc(0,0,F.r,0,TAU); ctx.fill();
    } else if(F.kind === 1){
      /* 六角：六根短枝 + 中心点，笔画轻，远景不会被喧宾夺主 */
      ctx.rotate(F.rot);
      ctx.strokeStyle = 'rgba(255,255,255,1)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      for(let k=0;k<6;k++){
        const ang = (k/6)*TAU;
        ctx.moveTo(0,0);
        ctx.lineTo(Math.cos(ang)*F.r, Math.sin(ang)*F.r);
      }
      ctx.stroke();
      ctx.beginPath(); ctx.arc(0,0,F.r*0.30,0,TAU);
      ctx.fillStyle = 'rgba(255,255,255,1)'; ctx.fill();
    } else {
      /* 团簇：三团叠加的边缘柔光，像一片被风卷起的雪沫 */
      const g = ctx.createRadialGradient(0,0,0,0,0,F.r*1.9);
      g.addColorStop(0,'rgba(255,255,255,.92)');
      g.addColorStop(0.5,'rgba(244,250,255,.42)');
      g.addColorStop(1,'rgba(244,250,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0,0,F.r*1.9,0,TAU); ctx.fill();
    }
    ctx.restore();
  }
  function drawWEmber(E){    const t = E.life/E.max;
    const a = E.alpha * (0.5+0.5*Math.sin(E.ph)) * (1-t*0.75);
    const rr = E.r * (1-t*0.35);
    const g = ctx.createRadialGradient(E.x,E.y,0,E.x,E.y,rr*5.2);
    g.addColorStop(0,'rgba(255,214,150,.95)');
    g.addColorStop(0.30,'rgba(236,146,60,.62)');
    g.addColorStop(0.62,'rgba(205,96,34,.24)');
    g.addColorStop(1,'rgba(205,96,34,0)');
    ctx.globalAlpha = Math.max(0,a);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(E.x,E.y,rr*5.2,0,TAU); ctx.fill();
  }
  function drawWClump(C){
    const t = C.life/C.max;
    const a = C.alpha * Math.sin(Math.PI*Math.min(1,t*1.15)) * (1-t*0.2);
    ctx.save();
    ctx.translate(C.x, C.y);
    ctx.globalAlpha = Math.max(0,a);
    ctx.fillStyle = 'rgba(255,255,255,.92)';
    for(let k=0;k<4;k++){
      const ang = C.seed + k*1.7;
      const d = C.r*(0.5 + 0.4*Math.sin(C.life*0.07+k));
      ctx.beginPath();
      ctx.arc(Math.cos(ang)*d, Math.sin(ang)*d*0.6 + k*C.r*0.5, C.r*(0.42+0.18*Math.cos(k*2.1)), 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function zSeed(){
    zLeaves = Array.from({length: budget.count(W<640?34:58, 10)}, ()=>zLeaf(true));
    zMotes  = Array.from({length: budget.count(W<640?26:48, 8)}, ()=>zMote(true));
    zBirds = []; zInks = [];
    {
      const [min, max] = budget.interval(60, 160);
      zBirdTimer = rnd(min, max);
    }
    {
      const [min, max] = budget.interval(40, 110);
      zInkTimer = rnd(min, max);
    }
    zSeeded = true;
  }
  function zLeaf(init){
    return {
      x: rnd(-60, W+60), y: init ? rnd(-40,H) : rnd(-90,-20),
      len: rnd(9,21), wid: rnd(2.2,4.6),
      rot: rnd(0,TAU), vr: rnd(-0.016,0.016),
      vy: rnd(0.22,0.62),
      sway: rnd(0.006,0.019), swayPh: rnd(0,TAU), swayAmp: rnd(7,23),
      alpha: rnd(0.22,0.58),
      tone: Math.random()<0.72 ? 'green' : 'ink',
      flip: rnd(0,TAU), vflip: rnd(0.008,0.024)
    };
  }
  function zMote(init){
    return {
      x: rnd(0,W), y: init ? rnd(0,H) : rnd(H*0.3,H+30),
      r: rnd(0.7,2.5), vy: rnd(-0.34,-0.10), vx: rnd(-0.16,0.16),
      ph: rnd(0,TAU), vph: rnd(0.010,0.030), alpha: rnd(0.14,0.52)
    };
  }
  function zBird(){
    const left = Math.random()<0.5;
    const b = {
      x: left ? -70 : W+70, y: rnd(H*0.12,H*0.52),
      vx: (left?1:-1)*rnd(0.72,1.45), size: rnd(5,10.5),
      flap: rnd(0,TAU), vflap: rnd(0.10,0.17), alpha: rnd(0.28,0.62)
    };
    // 1/3 概率是贴着山脊的高远鸟群
    if(Math.random()<0.34){ b.y = rnd(H*0.16,H*0.30); b.size *= rnd(0.6,0.82); b.alpha *= 0.8; }
    return b;
  }
  function zInk(){
    return {
      x: rnd(W*0.10,W*0.90), y: rnd(H*0.18,H*0.72),
      r: rnd(1.4,4.2), grow: rnd(0.10,0.30), alpha: rnd(0.20,0.46),
      life: 0, max: rnd(52,110), drift: rnd(-0.22,0.22)
    };
  }
  function drawZLeaf(L){
    const cw = Math.abs(Math.cos(L.flip))*L.wid + 0.6;
    ctx.save();
    ctx.translate(L.x, L.y);
    ctx.rotate(L.rot);
    ctx.globalAlpha = L.alpha * (0.55 + 0.45*Math.abs(Math.cos(L.flip)));
    ctx.fillStyle = L.tone==='green' ? 'rgba(61,90,60,1)' : 'rgba(23,27,29,1)';
    ctx.beginPath();
    ctx.moveTo(0, -L.len/2);
    ctx.quadraticCurveTo(cw, -L.len*0.12, 0, L.len/2);
    ctx.quadraticCurveTo(-cw, -L.len*0.12, 0, -L.len/2);
    ctx.fill();
    ctx.globalAlpha *= 0.5;
    ctx.strokeStyle = 'rgba(246,242,232,.6)';
    ctx.lineWidth = 0.4;
    ctx.beginPath(); ctx.moveTo(0,-L.len*0.36); ctx.lineTo(0,L.len*0.34); ctx.stroke();
    ctx.restore();
  }
  function drawZMote(M){
    const a = M.alpha * (0.42 + 0.58*(0.5+0.5*Math.sin(M.ph)));
    const g = ctx.createRadialGradient(M.x,M.y,0,M.x,M.y,M.r*3.4);
    g.addColorStop(0,'rgba(255,252,240,.95)');
    g.addColorStop(0.45,'rgba(240,232,210,.42)');
    g.addColorStop(1,'rgba(240,232,210,0)');
    ctx.globalAlpha = a;
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(M.x,M.y,M.r*3.4,0,TAU); ctx.fill();
  }
  function drawZBird(B){
    const s = B.size;
    const wing = Math.sin(B.flap)*0.55 + 0.45;
    ctx.save();
    ctx.translate(B.x, B.y);
    ctx.globalAlpha = B.alpha;
    ctx.strokeStyle = 'rgba(23,27,29,1)';
    ctx.lineWidth = Math.max(1, s*0.16);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-s, -s*0.34*wing);
    ctx.quadraticCurveTo(-s*0.42, s*0.20*wing, 0, 0);
    ctx.quadraticCurveTo(s*0.42, s*0.20*wing, s, -s*0.34*wing);
    ctx.stroke();
    ctx.restore();
  }
  function drawZInk(I){
    const t = I.life/I.max;
    const rr = I.r + I.grow*I.life*(1-t*0.55);
    const a = I.alpha*Math.sin(Math.PI*Math.min(1,t))*(1-t*0.3);
    ctx.globalAlpha = Math.max(0,a);
    ctx.fillStyle = 'rgba(23,27,29,1)';
    ctx.beginPath(); ctx.arc(I.x,I.y,rr,0,TAU); ctx.fill();
    ctx.globalAlpha = Math.max(0, a*0.5);
    for(let k=0;k<3;k++){
      const ang = (k/3)*TAU + I.life*0.04;
      const d = rr*(1.5 + Math.sin(I.life*0.09+k)*0.5);
      ctx.beginPath(); ctx.arc(I.x+Math.cos(ang)*d, I.y+Math.sin(ang)*d, rr*0.30, 0, TAU); ctx.fill();
    }
  }

  function frame(){
    ctx.clearRect(0,0,W,H);
    const skin = document.documentElement.getAttribute('data-skin');
    const isZL = skin === 'zhulin';
    const isWL = skin === 'weilu';

    if(isWL){
      /* ── v1.6.2 围炉听雪 ──
         雪是底噪，火星是心跳，风阵与落雪是节奏。三者分工不可互相替代。 */
      if(!wSeeded) wSeed();

      /* 风阵：蓄势 → 峰值 → 消散，把匀速下落打断成有呼吸的段落 */
      wGustT++;
      if(wGusting > 0){
        wGusting--;
        wGustAmp = Math.sin((1 - wGusting/W_GUST_LEN) * Math.PI);
      } else {
        wGustAmp = 0;
        if(--wGustCd <= 0){ wGusting = W_GUST_LEN; wGustCd = rnd(220, 520); }
      }

      /* 雪花 */
      for(let i=0;i<wFlakes.length;i++){
        const F = wFlakes[i];
        F.y += F.vy * (1 + wGustAmp*0.55);
        F.x += F.vx + Math.sin(F.swayPh + F.y*0.008) * F.swayAmp * 0.045 + wGustAmp*2.4;
        F.swayPh += F.sway;
        F.rot += F.vr;
        if(F.y > H+50 || F.x < -80 || F.x > W+80) wFlakes[i] = wFlake(false);
        drawWFlake(F);
      }

      /* 火星：从炉火位置升起，是「生命感」的最低频率保底。
         位置不硬编码，而是读 .wl-lamp 的实际包围盒 ——
         这样改布局、换分辨率、响应式收缩时火星都不会跑到别处。 */
      if(--wEmberTimer <= 0){
        const [min, max] = budget.interval(20, 46);
        wEmberTimer = rnd(min, max);
        if(wEmbers.length < budget.max(26, 8)){
          const box = emberAnchor();
          const e = wEmber();
          e.x = box.x + rnd(-box.rx, box.rx);
          e.y = box.y + rnd(-4, 14);
          wEmbers.push(e);
        }
      }
      for(let i=wEmbers.length-1;i>=0;i--){
        const E = wEmbers[i];
        E.life++;
        E.x += E.vx + Math.sin(E.ph)*0.28 + wGustAmp*0.9;
        E.y += E.vy;
        E.ph += E.vph;
        drawWEmber(E);
        if(E.life >= E.max) wEmbers.splice(i,1);
      }

      /* 落雪团：低频事件，每 6~10 秒一簇，最能提「活」 */
      if(--wFallTimer <= 0){
        const [min, max] = budget.interval(360, 600);
        wFallTimer = rnd(min, max);
        const n = budget.portrait ? 1 : 1 + Math.floor(Math.random()*2);
        for(let k=0;k<n;k++){
          wClumps.push({
            x: rnd(W*0.08, W*0.92), y: rnd(-60, H*0.05),
            r: rnd(2.4, 5.2), vx: rnd(-0.35, 0.35), vy: rnd(0.55, 1.15),
            life: 0, max: rnd(90, 190), alpha: rnd(0.30, 0.62),
            seed: rnd(0, TAU)
          });
        }
      }
      for(let i=wClumps.length-1;i>=0;i--){
        const C = wClumps[i];
        C.life++;
        C.x += C.vx + wGustAmp*1.8;
        C.y += C.vy;
        drawWClump(C);
        if(C.life >= C.max || C.y > H+40) wClumps.splice(i,1);
      }
      ctx.globalAlpha = 1;
    } else if(isZL){
      if(!zSeeded) zSeed();

      /* 竹叶 */
      for(let i=0;i<zLeaves.length;i++){
        const L = zLeaves[i];
        L.y += L.vy; L.swayPh += L.sway;
        L.x += Math.sin(L.swayPh)*L.swayAmp*0.030;
        L.rot += L.vr; L.flip += L.vflip;
        if(L.y > H+60) zLeaves[i] = zLeaf(false);
        drawZLeaf(L);
      }
      /* 浮尘 */
      for(let i=0;i<zMotes.length;i++){
        const M = zMotes[i];
        M.y += M.vy; M.x += M.vx; M.ph += M.vph;
        if(M.y < -30) zMotes[i] = zMote(false);
        drawZMote(M);
      }
      /* 飞鸟 */
      zBirdTimer--;
      if(zBirdTimer <= 0){
        const [min, max] = budget.interval(210, 360);
        zBirdTimer = rnd(min, max);
        const n = budget.portrait ? 1 : (Math.random()<0.45 ? 1 : (Math.random()<0.7 ? 2 : 3));
        const base = zBird();
        for(let k=0;k<n;k++){
          const b = Object.assign({}, base);
          b.x += (base.vx>0?-1:1)*rnd(8,44)*k;
          b.y += rnd(-22,22)*k*0.6;
          b.size *= rnd(0.78,1.0);
          b.flap += rnd(0,TAU);
          zBirds.push(b);
        }
      }
      for(let i=zBirds.length-1;i>=0;i--){
        const B = zBirds[i];
        B.x += B.vx; B.flap += B.vflap;
        B.y += Math.sin(B.flap*0.34)*0.20;
        drawZBird(B);
        if(B.x < -110 || B.x > W+110) zBirds.splice(i,1);
      }
      /* 墨滴 */
      zInkTimer--;
      if(zInkTimer <= 0){
        const [min, max] = budget.interval(96, 190);
        zInkTimer = rnd(min, max);
        if(zInks.length < budget.max(6, 2)) zInks.push(zInk());
      }
      for(let i=zInks.length-1;i>=0;i--){
        const I = zInks[i];
        I.life++; I.x += I.drift;
        drawZInk(I);
        if(I.life > I.max) zInks.splice(i,1);
      }
      ctx.globalAlpha = 1;
    } else if(skin === 'skyland'){
      /* ── v1.7.0 晴空巡礼 ──
         逻辑在 ui/spark-skyland.js，这里只转发尺寸。
         之所以不把那段代码搬进来：initSparks 已经是三分支，
         第四套再塞会让它奔着 900 行去，而每加一套都要改这里一次。 */
      if(!sky) sky = createSkySparks(ctx, () => ({ W, H }));
      sky.frame();
    } else if(skin === 'chunsheng'){
      /* 春季的运动语法是「从人物向外扩散」：
         浮尘是底噪、声波环是心跳、白花气息是低频事件。 */
      if(!chun) chun = createChunSparks(ctx, () => ({ W, H }));
      chun.frame();
    } else if(skin === 'paperstage'){
      /* 纸纤维与折片沿气流横移，服务于折页舞台的纸张材质。 */
      if(!paper) paper = createPaperSparks(ctx, () => ({ W, H }));
      paper.frame();
    } else if(skin === 'shengxia'){
      /* 盛夏的运动全部沿环线与弧线：气泡绕轨道、彩纸做弧线滑翔。 */
      if(!summer) summer = createSummerSparks(ctx, () => ({ W, H }));
      summer.frame();
    } else if(skin === 'qiufen'){
      /* 秋分的运动语法是「跳变与往复的节拍」：浮尘底噪、秒点 1Hz 嘀嗒、
         铜屑下落、对时脉冲齐闪、摆锤弧光跟随 9s 摆动周期。 */
      if(!qf) qf = createQfSparks(ctx, () => ({ W, H }));
      qf.frame();
    } else if(skin === 'poster'){
      /* 构成的运动语法是「一切沿斜线运动」：墨粉尘斜漂、色屑翻面斜落、
         网点闪逐列亮起、换版色块从画外整块滑入。 */
      if(!poster) poster = createPosterSparks(ctx, () => ({ W, H }));
      poster.frame();
    } else if(skin === 'mirror'){
      /* 镜中残局的运动语法是「静中之动」：碎光尘缓升、棋子落定轻震、
         反光斜掠、倒影涟漪偶起——棋局的克制，没有大开大合。 */
      if(!mirror) mirror = createMirrorSparks(ctx, () => ({ W, H }));
      mirror.frame();
    } else if(skin === 'enamel'){
      /* 珐琅万象的运动语法是「工序」：金屑缓沉底噪、釉光斑飘出、
         偶发描金线划过、珠光气泡上升——掐丝 → 点釉 → 流光。 */
      if(!enamel) enamel = createEnamelSparks(ctx, () => ({ W, H }));
      enamel.frame();
    } else {
      /* ── 原霓虹粒子（行为完全不变） ── */
      /* 竹林幽语有独立的水墨分支，走不到这里；但 tone=ink 不属于 dark，
         所以显式把非 dark 也归到浅色取色，避免落入 hsla 高饱和色。 */
      const toneAttr = document.documentElement.getAttribute('data-tone');
      const light = toneAttr === 'light' || toneAttr === 'ink';
      const drawCount = isSuperSkin(skin) ? budget.count(parts.length, 8) : parts.length;
      for(let i=0;i<drawCount;i++){
        const p = parts[i];
        p.x += p.vx; p.y += p.vy; p.tw += .02;
        const alpha = p.a * (.62 + .38*Math.sin(p.tw));
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI*2);
        ctx.fillStyle = light
          ? `rgba(${p.hue===328?242:110},${p.hue===328?150:190},${p.hue===328?130:180},${alpha*.5})`
          : `hsla(${p.hue},90%,68%,${alpha})`;
        ctx.fill();
        if(p.y < -20 || p.x < -30 || p.x > W+30){ parts[i] = spawn(); parts[i].y = H + 10; }
      }
    }
    raf = requestAnimationFrame(frame);
  }

  const skinObserver = new MutationObserver(() => {
    const nextSkin = document.documentElement.getAttribute('data-skin');
    if(nextSkin === activeSkin) return;
    activeSkin = nextSkin;
    resize();
  });
  skinObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-skin'],
  });
  resize();
  parts = Array.from({length: W<640?26:52}, ()=>spawn());
  parts.forEach(p=>{ p.y = Math.random()*H; });
  window.addEventListener('resize', resize);
  frame();
  document.addEventListener('visibilitychange', ()=>{
    cancelAnimationFrame(raf);
    if(!document.hidden) frame();
  });
}

