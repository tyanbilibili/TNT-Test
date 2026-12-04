/* ui/spark-shengxia.js
   盛夏环游粒子：汽水气泡、彩纸屑与日光尘。

   运动语法与前三套刻意不同：
     竹林 = 风把墨点横推；
     围炉 = 雪向下落；
     春声 = 从人物向外扩散的声波；
     纸上 = 纸纤维沿气流横移；
     盛夏 = 全部沿**环线与弧线**运动 —— 气泡沿椭圆轨道绕行、彩纸被阵风
            成组甩出后做弧线滑翔、日光尘缓慢上升并在半空打旋。

   所有数量、事件间隔与画布分辨率都走 getParticleBudget()，与其它超级皮肤一致。
*/
import { getParticleBudget } from './particle-budget.js';

export function createSummerSparks(ctx, getSize) {
  const TAU = Math.PI * 2;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let budget = getParticleBudget(1, 1, { reducedMotion: reduced });
  let W = 0;
  let H = 0;
  let motes = [];
  let bubbles = [];
  let confetti = [];
  let moteClock = 0;
  let confettiClock = 0;
  let gustPh = 0;

  const rnd = (a, b) => a + Math.random() * (b - a);

  /* 日光尘：上升 + 半空打旋，是最低层的“底噪” */
  function mote(initial) {
    return {
      x: rnd(0, W),
      y: initial ? rnd(0, H) : rnd(H * 0.55, H + 20),
      r: rnd(0.5, 1.7),
      vy: rnd(-0.22, -0.07),
      vx: rnd(-0.05, 0.09),
      ph: rnd(0, TAU),
      vph: rnd(0.010, 0.024),
      swirl: rnd(0.10, 0.42),
      alpha: rnd(0.12, 0.40),
      warm: Math.random() < 0.62,
    };
  }

  /* 气泡：沿椭圆轨道绕自己的中心走，同时整体缓慢上升 */
  function bubble() {
    const rx = rnd(14, 46);
    const ry = rx * rnd(0.45, 0.8);
    return {
      cx: rnd(W * 0.06, W * 0.94),
      cy: rnd(H * 0.18, H * 0.92),
      rx,
      ry,
      ang: rnd(0, TAU),
      vang: rnd(0.004, 0.013) * (Math.random() < 0.5 ? -1 : 1),
      rise: rnd(0.06, 0.20),
      size: rnd(1.4, 4.6),
      alpha: rnd(0.16, 0.42),
      life: 0,
      max: rnd(220, 460),
    };
  }

  /* 彩纸：阵风时成组甩出，做弧线滑翔后淡出 */
  function paper() {
    const fromLeft = Math.random() < 0.5;
    return {
      x: fromLeft ? rnd(-60, W * 0.12) : rnd(W * 0.88, W + 60),
      y: rnd(H * 0.06, H * 0.55),
      vx: fromLeft ? rnd(0.5, 1.5) : rnd(-1.5, -0.5),
      vy: rnd(-0.35, 0.15),
      gravity: rnd(0.0022, 0.0062),
      size: rnd(2.4, 6.4),
      rot: rnd(0, TAU),
      vr: rnd(-0.055, 0.055),
      flip: rnd(0, TAU),
      vflip: rnd(0.030, 0.078),
      alpha: rnd(0.26, 0.58),
      life: 0,
      max: rnd(200, 380),
      color: Math.random() < 0.5 ? 'orange' : Math.random() < 0.55 ? 'cyan' : 'cream',
    };
  }

  function reset() {
    const size = getSize();
    W = size.W;
    H = size.H;
    budget = getParticleBudget(W, H, { reducedMotion: reduced });
    motes = Array.from({ length: budget.count(W < 640 ? 30 : 68, 10) }, () => mote(true));
    bubbles = Array.from({ length: budget.count(W < 640 ? 6 : 15, 2) }, () => {
      const b = bubble();
      b.life = rnd(0, b.max * 0.6);
      return b;
    });
    confetti = [];
    moteClock = 0;
    confettiClock = budget.interval(150, 340)[0];
    gustPh = rnd(0, TAU);
  }

  function drawMote(m) {
    const a = m.alpha * (0.42 + 0.58 * (0.5 + 0.5 * Math.sin(m.ph)));
    ctx.fillStyle = m.warm
      ? `rgba(255,226,160,${a})`
      : `rgba(190,246,246,${a * 0.8})`;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.r, 0, TAU);
    ctx.fill();
  }

  function drawBubble(b) {
    const p = b.life / b.max;
    const a = b.alpha * Math.sin(Math.PI * Math.min(1, p));
    const x = b.cx + Math.cos(b.ang) * b.rx;
    const y = b.cy + Math.sin(b.ang) * b.ry;
    ctx.strokeStyle = `rgba(255,255,255,${a * 0.9})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, b.size, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = `rgba(190,246,246,${a * 0.30})`;
    ctx.beginPath();
    ctx.arc(x, y, b.size * 0.7, 0, TAU);
    ctx.fill();
    /* 高光点：让气泡读起来是「汽水」而不是「雪球」 */
    ctx.fillStyle = `rgba(255,255,255,${a * 0.85})`;
    ctx.beginPath();
    ctx.arc(x - b.size * 0.32, y - b.size * 0.34, Math.max(0.4, b.size * 0.26), 0, TAU);
    ctx.fill();
  }

  function drawPaper(p) {
    const a = p.alpha * Math.sin(Math.PI * Math.min(1, p.life / p.max));
    const squash = 0.22 + 0.78 * Math.abs(Math.cos(p.flip));
    const color = p.color === 'orange'
      ? '255,106,61'
      : p.color === 'cyan'
        ? '22,184,196'
        : '255,244,214';
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.scale(squash, 1);
    ctx.fillStyle = `rgba(${color},${a})`;
    ctx.fillRect(-p.size, -p.size * 0.62, p.size * 2, p.size * 1.24);
    ctx.restore();
  }

  function frame() {
    gustPh += 0.0032;
    /* 阵风：两条不同周期的正弦叠加，避免出现机械的均匀节奏 */
    const gust = Math.sin(gustPh) * 0.5 + Math.sin(gustPh * 0.43 + 1.4) * 0.28;

    for (const m of motes) {
      m.ph += m.vph;
      m.x += m.vx + Math.sin(m.ph) * m.swirl * 0.22 + gust * 0.30;
      m.y += m.vy;
      if (m.y < -20 || m.x < -30 || m.x > W + 30) {
        Object.assign(m, mote(false), { x: rnd(0, W), y: H + 14 });
      }
      drawMote(m);
    }

    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      b.life++;
      b.ang += b.vang;
      b.cy -= b.rise;
      b.cx += gust * 0.24;
      drawBubble(b);
      if (b.life >= b.max || b.cy < -60) bubbles.splice(i, 1);
    }

    if (!reduced) {
      moteClock--;
      if (moteClock <= 0) {
        const [min, max] = budget.interval(420, 900);
        moteClock = rnd(min, max);
        if (bubbles.length < budget.max(15, 3)) bubbles.push(bubble());
      }

      confettiClock--;
      if (confettiClock <= 0) {
        const [min, max] = budget.interval(150, 340);
        confettiClock = rnd(min, max);
        /* 阵风峰值时成组甩出，平时只零星一两片 */
        const burst = Math.abs(gust) > 0.42 ? (budget.portrait ? 2 : 4) : 1;
        for (let k = 0; k < burst; k++) {
          if (confetti.length < budget.max(16, 4)) confetti.push(paper());
        }
      }
      for (let i = confetti.length - 1; i >= 0; i--) {
        const p = confetti[i];
        p.life++;
        p.vx += gust * 0.020;
        p.vy += p.gravity;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        p.flip += p.vflip;
        drawPaper(p);
        if (p.life >= p.max || p.y > H + 40 || p.x < -80 || p.x > W + 80) confetti.splice(i, 1);
      }
    }
    ctx.globalAlpha = 1;
  }

  reset();
  return { frame, reset };
}
