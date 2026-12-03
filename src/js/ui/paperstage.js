/* ui/paperstage.js
   纸上剧场的交互层。

   首页的纸页、远景、台口、幕布、演员和前景不是一张图，而是按深度拆开。
   指针只负责给 CSS 变量一个目标值，实际移动用 requestAnimationFrame 做惯性，
   这样偶发的高频 mousemove 不会直接抖动所有层。
*/

export function initPaperStage(){
  const root = document.documentElement;
  const finePointer = window.matchMedia?.('(pointer: fine)').matches === true;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  const enabled = finePointer && !reduced;
  let targetX = 0;
  let targetY = 0;
  let currentX = 0;
  let currentY = 0;
  let raf = 0;

  function write(x, y){
    root.style.setProperty('--ps-px', x.toFixed(4));
    root.style.setProperty('--ps-py', y.toFixed(4));
    root.style.setProperty('--ps-tilt-x', `${(x * 1.4).toFixed(3)}deg`);
    root.style.setProperty('--ps-tilt-y', `${(-y * 1.1).toFixed(3)}deg`);
    root.style.setProperty('--ps-back-x', `${(x * -9).toFixed(2)}px`);
    root.style.setProperty('--ps-back-y', `${(y * -6).toFixed(2)}px`);
    root.style.setProperty('--ps-mid-x', `${(x * 15).toFixed(2)}px`);
    root.style.setProperty('--ps-mid-y', `${(y * 10).toFixed(2)}px`);
    root.style.setProperty('--ps-front-x', `${(x * 28).toFixed(2)}px`);
    root.style.setProperty('--ps-front-y', `${(y * 17).toFixed(2)}px`);
  }

  function tick(){
    const dx = targetX - currentX;
    const dy = targetY - currentY;
    currentX += dx * 0.12;
    currentY += dy * 0.12;
    write(currentX, currentY);
    if (Math.abs(dx) + Math.abs(dy) > 0.0015) {
      raf = requestAnimationFrame(tick);
    } else {
      currentX = targetX;
      currentY = targetY;
      write(currentX, currentY);
      raf = 0;
    }
  }

  function requestFrame(){
    if (!raf) raf = requestAnimationFrame(tick);
  }

  function onMove(event){
    if (!enabled || root.dataset.skin !== 'paperstage') return;
    const hero = document.getElementById('paperHero');
    if (!hero?.classList.contains('paper-on')) return;
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    targetX = Math.max(-1, Math.min(1, event.clientX / w * 2 - 1));
    targetY = Math.max(-1, Math.min(1, event.clientY / h * 2 - 1));
    requestFrame();
  }

  function reset(){
    targetX = 0;
    targetY = 0;
    requestFrame();
  }

  write(0, 0);
  if (enabled) {
    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('mouseleave', reset);
    window.addEventListener('blur', reset);
  }
  window.addEventListener('resize', reset, { passive: true });
}
