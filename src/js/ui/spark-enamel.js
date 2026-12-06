/* ui/spark-enamel.js
   珐琅万象粒子：金屑缓沉、釉光斑飘出、描金线划过、珠光气泡上升。

   运动语法对应三道工序，与前九套刻意不同：
     竹林 = 风把墨点横推；围炉 = 雪向下落；春声 = 从人物向外扩散；
     纸上 = 纸纤维沿气流横移；盛夏 = 沿环线与弧线；秋分 = 跳变节拍；
     构成 = 一切沿斜线；镜中 = 静中之动；
     珐琅 = **金屑极慢下沉（掐丝的金属感）+ 釉光斑自开光飘出（点釉）
             + 偶发描金线横掠（勾丝）+ 珠光气泡缓升（釉料气泡）**。

   所有数量、事件间隔与画布分辨率都走 getParticleBudget()。
*/
import { getParticleBudget } from './particle-budget.js';

export function createEnamelSparks(ctx, getSize) {
  const TAU = Math.PI * 2;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let budget = getParticleBudget(1, 1, { reducedMotion: reduced });
  let W = 0;
  let H = 0;
  let chips = [];   // 金屑：极慢下沉的金属微光（底噪常驻）
  let glazes = [];  // 釉光斑：绿/胭脂/金的低频色点
  let wires = [];   // 描金线：偶发横掠的细金线
  let bubbles = []; // 珠光泡：釉料气泡缓升
  let glazeClock = 0;
  let wireClock = 0;
  let bubbleClock = 0;

  const rnd = (a, b) => a + Math.random() * (b - a);
  const GOLD = [201, 162, 39];
  const GREEN = [47, 122, 110];
  const CARMINE = [184, 74, 92];
  const IVORY = [242, 237, 227];

  /* 金屑：向下极慢飘，带微摆——像掐丝时落下的金属碎屑 */
  function chip(initial) {
    return {
      x: rnd(0, W),
      y: initial ? rnd(0, H) : rnd(-20, H * 0.25),
      r: rnd(0.5, 1.8),
      vy: rnd(0.12, 0.38),
      vx: rnd(-0.05, 0.05),
      swayPh: rnd(0, TAU),
      sway: rnd(0.005, 0.014),
      swayAmp: rnd(3, 12),
      alpha: rnd(0.16, 0.46),
      tw: rnd(0, TAU),
    };
  }

  /* 釉光斑：从画面中右侧「开光」区域飘出，彩色、会淡出 */
  function glaze() {
    const pick = Math.random();
    const c = pick < 0.4 ? GREEN : pick < 0.72 ? CARMINE : GOLD;
    return {
      x: rnd(W * 0.45, W * 0.95),
      y: rnd(H * 0.15, H * 0.85),
      r: rnd(2.2, 6.5),
      vx: rnd(-0.25, -0.05),
      vy: rnd(-0.35, -0.08),
      life: 0,
      max: rnd(90, 160),
      alpha: rnd(0.2, 0.48),
      c,
      grow: rnd(0.01, 0.03),
    };
  }

  /* 描金线：水平略斜的一道细金线，从左到右勾过去 */
  function wire() {
    const fromLeft = Math.random() < 0.7;
    return {
      x: fromLeft ? rnd(-W * 0.12, W * 0.2) : rnd(W * 0.7, W * 1.1),
      y: rnd(H * 0.08, H * 0.92),
      len: rnd(40, 110),
      ang: rnd(-0.12, 0.12),
      vx: (fromLeft ? 1 : -1) * rnd(2.8, 5.6),
      life: 0,
      max: rnd(40, 72),
      alpha: rnd(0.28, 0.55),
    };
  }

  /* 珠光泡：小圆环缓升，顶部高光——釉料里的气泡 */
  function bubble() {
    return {
      x: rnd(W * 0.1, W * 0.9),
      y: rnd(H * 0.7, H + 12),
      r: rnd(2.5, 7),
      vy: rnd(-0.45, -0.18),
      vx: rnd(-0.08, 0.08),
      life: 0,
      max: rnd(100, 180),
      alpha: rnd(0.16, 0.4),
      c: Math.random() < 0.55 ? IVORY : GOLD,
    };
  }

  function reset() {
    const size = getSize();
    W = size.W;
    H = size.H;
    budget = getParticleBudget(W, H, { reducedMotion: reduced });
    chips = Array.from({ length: budget.count(W < 640 ? 28 : 48, 10) }, () => chip(true));
    glazes = [];
    wires = [];
    bubbles = [];
    glazeClock = budget.interval(160, 360)[0];
    wireClock = budget.interval(220, 460)[0];
    bubbleClock = budget.interval(180, 400)[0];
  }

  function drawChip(m) {
    const a = m.alpha * (0.55 + 0.45 * Math.sin(m.tw));
    ctx.fillStyle = `rgba(${GOLD[0]},${GOLD[1]},${GOLD[2]},${a})`;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.r, 0, TAU);
    ctx.fill();
    if (m.r > 1.2) {
      ctx.fillStyle = `rgba(255,240,200,${a * 0.55})`;
      ctx.beginPath();
      ctx.arc(m.x - m.r * 0.3, m.y - m.r * 0.3, m.r * 0.35, 0, TAU);
      ctx.fill();
    }
  }

  function drawGlaze(g) {
    const t = g.life / g.max;
    const fadeIn = Math.min(1, t * 4);
    const fadeOut = Math.min(1, (1 - t) * 3.2);
    const a = g.alpha * fadeIn * fadeOut;
    if (a <= 0.01) return;
    const rr = g.r * (1 + g.grow * g.life);
    const [cr, cg, cb] = g.c;
    const grd = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, rr);
    grd.addColorStop(0, `rgba(${cr},${cg},${cb},${a})`);
    grd.addColorStop(0.55, `rgba(${cr},${cg},${cb},${a * 0.45})`);
    grd.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.arc(g.x, g.y, rr, 0, TAU);
    ctx.fill();
    /* 金丝描边：釉色格必须有边界 */
    ctx.strokeStyle = `rgba(${GOLD[0]},${GOLD[1]},${GOLD[2]},${a * 0.7})`;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(g.x, g.y, rr * 0.72, 0, TAU);
    ctx.stroke();
  }

  function drawWire(w) {
    const t = w.life / w.max;
    const a = w.alpha * Math.sin(Math.PI * t) ** 0.75;
    const dx = Math.cos(w.ang) * w.len;
    const dy = Math.sin(w.ang) * w.len;
    ctx.strokeStyle = `rgba(${GOLD[0]},${GOLD[1]},${GOLD[2]},${a})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(w.x - dx, w.y - dy);
    ctx.lineTo(w.x + dx, w.y + dy);
    ctx.stroke();
    /* 头部一点高光：正在被掐的丝尖 */
    ctx.fillStyle = `rgba(255,236,180,${a * 0.85})`;
    ctx.beginPath();
    ctx.arc(w.x + dx * (t > 0.5 ? 0.7 : -0.7), w.y + dy * (t > 0.5 ? 0.7 : -0.7), 1.7, 0, TAU);
    ctx.fill();
  }

  function drawBubble(b) {
    const t = b.life / b.max;
    const a = b.alpha * Math.sin(Math.PI * Math.min(1, t * 1.15)) * (1 - t * 0.35);
    if (a <= 0.01) return;
    const [cr, cg, cb] = b.c;
    ctx.strokeStyle = `rgba(${cr},${cg},${cb},${a})`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = `rgba(255,255,255,${a * 0.55})`;
    ctx.beginPath();
    ctx.arc(b.x - b.r * 0.3, b.y - b.r * 0.35, b.r * 0.28, 0, TAU);
    ctx.fill();
  }

  function frame() {
    for (const m of chips) {
      m.y += m.vy;
      m.x += m.vx + Math.sin(m.swayPh) * m.swayAmp * 0.02;
      m.swayPh += m.sway;
      m.tw += 0.03;
      if (m.y > H + 16 || m.x < -20 || m.x > W + 20) Object.assign(m, chip(false));
      drawChip(m);
    }

    if (!reduced) {
      glazeClock--;
      if (glazeClock <= 0) {
        const [min, max] = budget.interval(160, 360);
        glazeClock = rnd(min, max);
        if (glazes.length < budget.max(4, 2)) glazes.push(glaze());
      }
      for (let i = glazes.length - 1; i >= 0; i--) {
        const g = glazes[i];
        g.life++;
        g.x += g.vx;
        g.y += g.vy;
        drawGlaze(g);
        if (g.life >= g.max) glazes.splice(i, 1);
      }

      wireClock--;
      if (wireClock <= 0) {
        const [min, max] = budget.interval(220, 460);
        wireClock = rnd(min, max);
        if (wires.length < budget.max(2, 1)) wires.push(wire());
      }
      for (let i = wires.length - 1; i >= 0; i--) {
        const w = wires[i];
        w.life++;
        w.x += w.vx;
        w.y += w.vx * Math.sin(w.ang) * 0.35;
        drawWire(w);
        if (w.life >= w.max) wires.splice(i, 1);
      }

      bubbleClock--;
      if (bubbleClock <= 0) {
        const [min, max] = budget.interval(180, 400);
        bubbleClock = rnd(min, max);
        if (bubbles.length < budget.max(3, 1)) bubbles.push(bubble());
      }
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        b.life++;
        b.y += b.vy;
        b.x += b.vx;
        drawBubble(b);
        if (b.life >= b.max || b.y < -20) bubbles.splice(i, 1);
      }
    }
    ctx.globalAlpha = 1;
  }

  reset();
  return { frame, reset };
}
