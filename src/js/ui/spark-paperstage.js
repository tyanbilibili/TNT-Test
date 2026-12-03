/* ui/spark-paperstage.js
   纸上剧场粒子：纸纤维、细小纸屑与极少量彩色折片。
   纸屑沿同一股缓慢气流横移、翻转，避免变成普通“雪花下落”。
*/
import { getParticleBudget } from './particle-budget.js';

export function createPaperSparks(ctx, getSize){
  const TAU = Math.PI * 2;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let budget = getParticleBudget(1, 1, { reducedMotion: reduced });
  let W = 0;
  let H = 0;
  let fibers = [];
  let scraps = [];
  let scrapClock = 0;
  let gustPh = 0;
  const rnd = (a, b) => a + Math.random() * (b - a);

  function fiber(initial){
    return {
      x: rnd(-20, W + 20),
      y: initial ? rnd(0, H) : rnd(-30, H * 0.8),
      len: rnd(3, 11),
      wid: rnd(.35, 1.05),
      rot: rnd(0, TAU),
      vr: rnd(-.008, .008),
      vx: rnd(.06, .22),
      vy: rnd(.02, .11),
      ph: rnd(0, TAU),
      vph: rnd(.012, .028),
      alpha: rnd(.12, .34),
      tone: Math.random() < .52 ? 'cream' : (Math.random() < .55 ? 'red' : 'teal'),
    };
  }

  function scrap(){
    const palette = ['#A33D35', '#F1DFC2', '#28524F', '#C99A47'];
    return {
      x: rnd(-30, W + 20),
      y: rnd(H * .10, H * .75),
      size: rnd(2.2, 6.2),
      rot: rnd(0, TAU),
      vr: rnd(-.022, .022),
      vx: rnd(.16, .44),
      vy: rnd(-.03, .12),
      flip: rnd(0, TAU),
      vflip: rnd(.014, .034),
      alpha: rnd(.22, .50),
      color: palette[Math.floor(Math.random() * palette.length)],
    };
  }

  function reset(){
    const size = getSize();
    W = size.W;
    H = size.H;
    budget = getParticleBudget(W, H, { reducedMotion: reduced });
    fibers = Array.from({ length: budget.count(W < 640 ? 30 : 66, 10) }, () => fiber(true));
    scraps = [];
    scrapClock = budget.interval(150, 330)[0];
    gustPh = rnd(0, TAU);
  }

  function drawFiber(p){
    const color = p.tone === 'red'
      ? 'rgba(126,47,43,1)'
      : p.tone === 'teal'
        ? 'rgba(31,78,74,1)'
        : 'rgba(251,240,216,1)';
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.globalAlpha = p.alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = p.wid;
    ctx.beginPath();
    ctx.moveTo(-p.len * .5, 0);
    ctx.quadraticCurveTo(0, Math.sin(p.ph) * 2.8, p.len * .5, 0);
    ctx.stroke();
    ctx.restore();
  }

  function drawScrap(p){
    const squash = .25 + .75 * Math.abs(Math.cos(p.flip));
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.scale(squash, 1);
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.moveTo(-p.size, -p.size * .55);
    ctx.lineTo(p.size * .82, -p.size * .28);
    ctx.lineTo(p.size, p.size * .56);
    ctx.lineTo(-p.size * .74, p.size * .39);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function frame(){
    gustPh += .002;
    const gust = Math.sin(gustPh) * .40 + Math.sin(gustPh * .47 + 1.6) * .23;

    for (const p of fibers) {
      p.x += p.vx + gust * .42;
      p.y += p.vy + Math.sin(p.ph) * .035;
      p.ph += p.vph;
      p.rot += p.vr;
      if (p.x > W + 30 || p.y > H + 24) {
        Object.assign(p, fiber(false), {
          x: p.x > W + 30 ? -20 : rnd(0, W),
          y: p.y > H + 24 ? rnd(-40, H * .2) : rnd(0, H),
        });
      }
      drawFiber(p);
    }

    if (!reduced) {
      scrapClock--;
      if (scrapClock <= 0) {
        const [min, max] = budget.interval(150, 330);
        scrapClock = rnd(min, max);
        if (scraps.length < budget.max(10, 2)) scraps.push(scrap());
      }
      for (let i = scraps.length - 1; i >= 0; i--) {
        const p = scraps[i];
        p.x += p.vx + gust * .76;
        p.y += p.vy + Math.sin(p.flip) * .11;
        p.rot += p.vr;
        p.flip += p.vflip;
        drawScrap(p);
        if (p.x > W + 40 || p.y > H + 30) scraps.splice(i, 1);
      }
    }
    ctx.globalAlpha = 1;
  }

  reset();
  return { frame, reset };
}
