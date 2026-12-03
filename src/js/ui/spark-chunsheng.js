/* ui/spark-chunsheng.js
   春声先至专属粒子：浮尘是底噪，声波是心跳，偶尔掠过的白花气息是事件。
   运动语法与前三套不同：不向下落、不向上飞，而是从人物/麦克风向外扩散。
*/
import { getParticleBudget } from './particle-budget.js';

export function createChunSparks(ctx, getSize) {
  const TAU = Math.PI * 2;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let budget = getParticleBudget(1, 1, { reducedMotion: reduced });
  let W = 0;
  let H = 0;
  let motes = [];
  let rings = [];
  let breath = [];
  let tick = 0;
  let ringClock = 0;
  let breathClock = 0;

  const rand = (a, b) => a + Math.random() * (b - a);

  function anchor() {
    const el = document.getElementById('csFigure');
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.width > 20 && r.height > 20) {
        return {
          x: r.left + r.width * 0.5,
          y: r.top + r.height * 0.28,
          rx: Math.max(18, r.width * 0.18),
        };
      }
    }
    return { x: W * 0.68, y: H * 0.37, rx: W * 0.04 };
  }

  function mote(initial) {
    return {
      x: rand(W * 0.08, W * 0.94),
      y: initial ? rand(H * 0.05, H * 0.88) : rand(H * 0.25, H),
      r: rand(0.55, 1.8),
      vx: rand(-0.04, 0.10),
      vy: rand(-0.10, 0.025),
      ph: rand(0, TAU),
      vph: rand(0.008, 0.022),
      alpha: rand(0.14, 0.46),
      warm: Math.random() < 0.34,
    };
  }

  function ring(origin) {
    return {
      x: origin.x + rand(-origin.rx, origin.rx),
      y: origin.y + rand(-8, 30),
      r: rand(4, 10),
      speed: rand(0.72, 1.18),
      alpha: rand(0.12, 0.30),
      life: 0,
      max: rand(82, 138),
      warm: Math.random() < 0.22,
    };
  }

  function breathPetal() {
    const side = Math.random() < 0.5 ? -1 : 1;
    return {
      x: side < 0 ? rand(-20, W * 0.08) : rand(W * 0.92, W + 20),
      y: rand(H * 0.08, H * 0.55),
      vx: -side * rand(0.18, 0.42),
      vy: rand(0.05, 0.22),
      size: rand(2.2, 4.8),
      rot: rand(0, TAU),
      vr: rand(-0.012, 0.012),
      alpha: rand(0.10, 0.28),
      life: 0,
      max: rand(180, 330),
    };
  }

  function reset() {
    const size = getSize();
    W = size.W;
    H = size.H;
    budget = getParticleBudget(W, H, { reducedMotion: reduced });
    const n = budget.count(W < 640 ? 30 : 62, 8);
    motes = Array.from({ length: n }, () => mote(true));
    rings = [];
    breath = [];
    tick = 0;
    ringClock = 0;
    const [breathMin, breathMax] = budget.interval(180, 420);
    breathClock = rand(breathMin, breathMax);
  }

  function drawMote(m) {
    const a = m.alpha * (0.46 + 0.54 * (0.5 + 0.5 * Math.sin(m.ph)));
    const g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r * 3.8);
    if (m.warm) {
      g.addColorStop(0, `rgba(255,241,203,${a})`);
      g.addColorStop(0.42, `rgba(222,178,95,${a * 0.38})`);
      g.addColorStop(1, 'rgba(222,178,95,0)');
    } else {
      g.addColorStop(0, `rgba(224,248,239,${a})`);
      g.addColorStop(0.42, `rgba(89,193,177,${a * 0.34})`);
      g.addColorStop(1, 'rgba(89,193,177,0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.r * 3.8, 0, TAU);
    ctx.fill();
  }

  function drawRing(r) {
    const p = r.life / r.max;
    const a = r.alpha * Math.sin(Math.PI * Math.min(1, p * 1.12));
    ctx.strokeStyle = r.warm
      ? `rgba(236,196,113,${a})`
      : `rgba(109,220,204,${a})`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, r.r, r.r * 0.58, -0.12, 0, TAU);
    ctx.stroke();
  }

  function drawBreath(b) {
    const p = b.life / b.max;
    const a = b.alpha * Math.sin(Math.PI * Math.min(1, p));
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.rot);
    ctx.fillStyle = `rgba(255,249,234,${a})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, b.size * 0.55, b.size * 1.35, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function frame() {
    tick++;
    for (const m of motes) {
      m.x += m.vx;
      m.y += m.vy;
      m.ph += m.vph;
      if (m.x < -20 || m.x > W + 20 || m.y < -30) {
        Object.assign(m, mote(false), { x: rand(W * 0.04, W * 0.96), y: H + 10 });
      }
      drawMote(m);
    }

    if (!reduced) {
      ringClock--;
      if (ringClock <= 0) {
        const [ringMin, ringMax] = budget.interval(42, 62); // 约 72 BPM，与试音主题同步
        ringClock = rand(ringMin, ringMax);
        rings.push(ring(anchor()));
        if (rings.length > budget.max(11, 3)) rings.shift();
      }
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        r.life++;
        r.r += r.speed;
        drawRing(r);
        if (r.life >= r.max) rings.splice(i, 1);
      }

      breathClock--;
      if (breathClock <= 0) {
        const [breathMin, breathMax] = budget.interval(420, 780);
        breathClock = rand(breathMin, breathMax);
        breath.push(breathPetal());
        if (Math.random() < (budget.portrait ? 0.12 : 0.34)) breath.push(breathPetal());
      }
      for (let i = breath.length - 1; i >= 0; i--) {
        const b = breath[i];
        b.life++;
        b.x += b.vx;
        b.y += b.vy;
        b.rot += b.vr;
        drawBreath(b);
        if (b.life >= b.max || b.y > H + 30) breath.splice(i, 1);
      }
    }
    ctx.globalAlpha = 1;
  }

  reset();
  return { frame, reset };
}
