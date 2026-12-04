/* ui/shengxia.js
   盛夏环游的交互层：风向 + 三层视差 + 巡游路线点亮。

   与纸上剧场的区别：
     纸上剧场让「纸片」按深度位移，本质是平面视差；
     盛夏让指针改变**风向**，进而驱动彩旗倾角、衣角与路线光带，
     位移只是结果，不是主体。这样两套皮肤的手感不会撞车。

   指针只写入目标值，实际插值在 requestAnimationFrame 里做，
   避免高频 mousemove 直接抖动所有层。
*/

export function initSummerStage(){
  const root = document.documentElement;
  const finePointer = window.matchMedia?.('(pointer: fine)').matches === true;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  const enabled = finePointer && !reduced;

  let targetX = 0;
  let targetY = 0;
  let curX = 0;
  let curY = 0;
  let raf = 0;

  function write(x, y){
    root.style.setProperty('--sx-px', x.toFixed(4));
    root.style.setProperty('--sx-py', y.toFixed(4));
    /* 风向：指针在左半屏 = 逆风，右半屏 = 顺风，幅度刻意压小，
       只让彩旗与衣角「有反应」，不把画面吹变形 */
    root.style.setProperty('--sx-wind', (x * 1.15).toFixed(3));
    root.style.setProperty('--sx-far-x', `${(x * -7).toFixed(2)}px`);
    root.style.setProperty('--sx-far-y', `${(y * -4).toFixed(2)}px`);
    root.style.setProperty('--sx-mid-x', `${(x * 12).toFixed(2)}px`);
    root.style.setProperty('--sx-mid-y', `${(y * 7).toFixed(2)}px`);
    root.style.setProperty('--sx-front-x', `${(x * 22).toFixed(2)}px`);
    root.style.setProperty('--sx-front-y', `${(y * 13).toFixed(2)}px`);
  }

  function tick(){
    const dx = targetX - curX;
    const dy = targetY - curY;
    curX += dx * 0.11;
    curY += dy * 0.11;
    write(curX, curY);
    if (Math.abs(dx) + Math.abs(dy) > 0.0015) {
      raf = requestAnimationFrame(tick);
    } else {
      curX = targetX;
      curY = targetY;
      write(curX, curY);
      raf = 0;
    }
  }

  function onMove(event){
    if (!enabled || root.dataset.skin !== 'shengxia') return;
    const hero = document.getElementById('shengxiaHero');
    if (!hero?.classList.contains('sx-on')) return;
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    targetX = Math.max(-1, Math.min(1, event.clientX / w * 2 - 1));
    targetY = Math.max(-1, Math.min(1, event.clientY / h * 2 - 1));
    if (!raf) raf = requestAnimationFrame(tick);
  }

  function reset(){
    targetX = 0;
    targetY = 0;
    if (!raf) raf = requestAnimationFrame(tick);
  }

  /* ── 巡游路线：悬停第 n 张模式卡，路线点亮到第 n 个站点 ──
     ⚠️ 不能只在启动时绑一次：main.js 里 initSummerStage() 早于 renderHome()，
     那时 #modeGrid 还是空的。用事件委托挂在容器上，
     卡片后来才渲染也能响应。 */
  const LIT = [0.36, 0.68, 1];

  function bindRoute(){
    const grid = document.getElementById('modeGrid');
    if (!grid) return;
    grid.addEventListener('pointerover', (event)=>{
      if (root.dataset.skin !== 'shengxia') return;
      const card = event.target.closest?.(':scope > .mode-card') || event.target.closest?.('.mode-card');
      if (!card || !grid.contains(card)) return;
      const index = [...grid.children].indexOf(card);
      root.style.setProperty('--sx-route', String(LIT[index] ?? 1));
    });
    grid.addEventListener('pointerleave', ()=>{
      root.style.setProperty('--sx-route', '0.12');
    });
  }

  write(0, 0);
  bindRoute();
  if (enabled) {
    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('mouseleave', reset);
    window.addEventListener('blur', reset);
  }
  window.addEventListener('resize', reset, { passive: true });
  /* 初始路线只留一点点微光，表示「灯已经亮了但还没巡到站」 */
  root.style.setProperty('--sx-route', '0.12');
}
