/* ui/spark-mirror.js
   镜中残局粒子：玻璃碎光尘、棋子轻震、反光扫线、倒影涟漪。

   运动语法与前八套刻意不同——镜中残局是「静中之动」，棋局的克制：
     竹林 = 风把墨点横推；
     围炉 = 雪向下落；
     春声 = 从人物向外扩散的声波；
     纸上 = 纸纤维沿气流横移；
     盛夏 = 全部沿环线与弧线运动；
     秋分 = 跳变与往复的节拍；
     构成 = 一切沿 45°/28° 直线运动；
     镜中 = **缓慢上升的碎光 + 随机一点棋子落定轻震 + 斜掠的反光
            + 偶起的倒影涟漪** —— 没有大开大合，只有玻璃深处的细响。

   所有数量、事件间隔与画布分辨率都走 getParticleBudget()，与其余超级皮肤一致。
*/
import { getParticleBudget } from './particle-budget.js';

export function createMirrorSparks(ctx, getSize) {
  const TAU = Math.PI * 2;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let budget = getParticleBudget(1, 1, { reducedMotion: reduced });
  let W = 0;
  let H = 0;
  let motes = [];    // 碎光尘：玻璃微光，缓慢上升（底噪常驻）
  let stones = [];   // 棋子轻震：随机点一枚黑白子落定、轻震、淡出
  let gleams = [];   // 反光扫线：斜向细光线掠过
  let ripples = [];  // 倒影涟漪：环自随机点扩散
  let stoneClock = 0;
  let gleamClock = 0;
  let rippleClock = 0;

  const rnd = (a, b) => a + Math.random() * (b - a);
  const FROST = [232, 237, 242];
  const COOL = [143, 166, 190];
  const GOLD = [201, 164, 92];

  /* 碎光尘：不发亮成星（这是玻璃屑不是灯），缓慢上升 + 微摆 */
  function mote(initial) {
    return {
      x: rnd(0, W),
      y: initial ? rnd(0, H) : rnd(H * 0.7, H + 20),
      r: rnd(0.6, 2.0),
      vy: rnd(-0.30, -0.10),
      vx: rnd(-0.06, 0.06),
      swayPh: rnd(0, TAU),
      sway: rnd(0.006, 0.018),
      swayAmp: rnd(4, 14),
      alpha: rnd(0.12, 0.40),
      cool: Math.random() < 0.72,
    };
  }

  /* 棋子轻震：低频事件——落子的余波，不是新局 */
  function stone() {
    return {
      x: rnd(W * 0.08, W * 0.92),
      y: rnd(H * 0.12, H * 0.88),
      r: rnd(6, 13),
      white: Math.random() < 0.5,
      life: 0,
      max: rnd(64, 118),
      shake: rnd(0, TAU),
      alpha: rnd(0.5, 0.9),
      gold: Math.random() < 0.10,   // 十中有一枚残金子（点睛）
    };
  }

  /* 反光扫线：玻璃棱上掠过的一道冷光 */
  function gleam() {
    const fromLeft = Math.random() < 0.5;
    return {
      x: fromLeft ? rnd(-W * 0.1, W * 0.5) : rnd(W * 0.5, W * 1.1),
      y: rnd(H * 0.06, H * 0.9),
      len: rnd(26, 74),
      ang: rnd(-0.44, -0.18),          // 斜率带（-25°~-10°）
      vx: (fromLeft ? 1 : -1) * rnd(2.4, 5.2),
      vy: rnd(0.2, 0.7),
      life: 0,
      max: rnd(44, 76),
      alpha: rnd(0.24, 0.5),
    };
  }

  /* 倒影涟漪：一圈安静扩散的环 */
  function ripple() {
    return {
      x: rnd(W * 0.12, W * 0.88),
      y: rnd(H * 0.2, H * 0.9),
      r0: rnd(4, 10),
      rMax: rnd(46, 110),
      life: 0,
      max: rnd(70, 130),
      alpha: rnd(0.22, 0.44),
      gold: Math.random() < 0.14,
    };
  }

  function reset() {
    const size = getSize();
    W = size.W;
    H = size.H;
    budget = getParticleBudget(W, H, { reducedMotion: reduced });
    motes = Array.from({ length: budget.count(W < 640 ? 24 : 44, 10) }, () => mote(true));
    stones = [];
    gleams = [];
    ripples = [];
    stoneClock = budget.interval(150, 340)[0];
    gleamClock = budget.interval(200, 420)[0];
    rippleClock = budget.interval(280, 560)[0];
  }

  function drawMote(m) {
    const a = m.alpha * (0.55 + 0.45 * Math.sin(m.swayPh * 2));
    const c = m.cool ? COOL : FROST;
    ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${a})`;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.r, 0, TAU);
    ctx.fill();
  }

  function drawStone(s) {
    const t = s.life / s.max;
    // 淡入 → 驻留（轻震）→ 淡出
    const fadeIn = Math.min(1, t * 5);
    const fadeOut = Math.min(1, (1 - t) * 4);
    const a = s.alpha * fadeIn * fadeOut;
    if (a <= 0.01) return;
    // 轻震：落定后的高频微颤（半径 ±6%，两拍衰减）
    const shakeAmp = 0.06 * Math.max(0, 1 - t * 2.2);
    const rr = s.r * (1 + shakeAmp * Math.sin(s.life * 1.9 + s.shake));
    const dx = shakeAmp * s.r * 0.7 * Math.sin(s.life * 2.3 + s.shake);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(s.x + dx, s.y);
    // 阴影
    ctx.fillStyle = 'rgba(0,0,0,.4)';
    ctx.beginPath();
    ctx.ellipse(1.5, 2.5, rr, rr * 0.92, 0, 0, TAU);
    ctx.fill();
    if (s.gold) {
      ctx.fillStyle = `rgba(${GOLD[0]},${GOLD[1]},${GOLD[2]},1)`;
      ctx.beginPath();
      ctx.arc(0, 0, rr, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,246,224,.6)';
    } else if (s.white) {
      ctx.fillStyle = 'rgba(226,231,237,1)';
      ctx.beginPath();
      ctx.arc(0, 0, rr, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.75)';
    } else {
      ctx.fillStyle = 'rgba(14,16,20,1)';
      ctx.beginPath();
      ctx.arc(0, 0, rr, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(110,122,136,.55)';
    }
    // 顶部高光点
    ctx.beginPath();
    ctx.arc(-rr * 0.32, -rr * 0.36, rr * 0.3, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawGleam(g) {
    const t = g.life / g.max;
    const a = g.alpha * Math.sin(Math.PI * t) ** 0.8;
    const dx = Math.cos(g.ang) * g.len;
    const dy = Math.sin(g.ang) * g.len;
    ctx.strokeStyle = `rgba(${FROST[0]},${FROST[1]},${FROST[2]},${a})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(g.x - dx, g.y - dy);
    ctx.lineTo(g.x + dx, g.y + dy);
    ctx.stroke();
    // 头部一点残金（反光里折出的暖色）
    if (a > 0.2) {
      ctx.fillStyle = `rgba(${GOLD[0]},${GOLD[1]},${GOLD[2]},${a * 0.7})`;
      ctx.beginPath();
      ctx.arc(g.x + dx * 0.6, g.y + dy * 0.6, 1.6, 0, TAU);
      ctx.fill();
    }
  }

  function drawRipple(r) {
    const t = r.life / r.max;
    const rr = r.r0 + (r.rMax - r.r0) * (1 - (1 - t) ** 2);   // 缓出扩散
    const a = r.alpha * Math.sin(Math.PI * Math.min(1, t * 1.1)) * (1 - t * 0.4);
    const c = r.gold ? GOLD : FROST;
    ctx.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, a)})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, rr, rr * 0.42, 0, 0, TAU);   // 透视压扁：贴着棋面的环
    ctx.stroke();
  }

  function frame() {
    /* 碎光尘：底噪常驻 */
    for (const m of motes) {
      m.y += m.vy;
      m.x += m.vx + Math.sin(m.swayPh) * m.swayAmp * 0.02;
      m.swayPh += m.sway;
      if (m.y < -16 || m.x < -20 || m.x > W + 20) Object.assign(m, mote(false));
      drawMote(m);
    }

    if (!reduced) {
      /* 棋子轻震：3~6s 一枚（竖屏按预算拉长），全皮肤最安静的事件 */
      stoneClock--;
      if (stoneClock <= 0) {
        const [min, max] = budget.interval(150, 340);
        stoneClock = rnd(min, max);
        if (stones.length < budget.max(3, 1)) stones.push(stone());
      }
      for (let i = stones.length - 1; i >= 0; i--) {
        const s = stones[i];
        s.life++;
        drawStone(s);
        if (s.life >= s.max) stones.splice(i, 1);
      }

      /* 反光扫线：中频 */
      gleamClock--;
      if (gleamClock <= 0) {
        const [min, max] = budget.interval(200, 420);
        gleamClock = rnd(min, max);
        if (gleams.length < budget.max(2, 1)) gleams.push(gleam());
      }
      for (let i = gleams.length - 1; i >= 0; i--) {
        const g = gleams[i];
        g.life++;
        g.x += g.vx;
        g.y += g.vy;
        drawGleam(g);
        if (g.life >= g.max) gleams.splice(i, 1);
      }

      /* 倒影涟漪：低频大事件 */
      rippleClock--;
      if (rippleClock <= 0) {
        const [min, max] = budget.interval(280, 560);
        rippleClock = rnd(min, max);
        if (ripples.length < budget.max(2, 1)) ripples.push(ripple());
      }
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        r.life++;
        drawRipple(r);
        if (r.life >= r.max) ripples.splice(i, 1);
      }
    }
    ctx.globalAlpha = 1;
  }

  reset();
  return { frame, reset };
}
