/* ui/spark-qiufen.js
   钟鸣秋分粒子：光柱浮尘、秒点嘀嗒、铜屑、对时脉冲、摆锤弧光。

   运动语法与前五套刻意不同：
     竹林 = 风把墨点横推；
     围炉 = 雪向下落；
     春声 = 从人物向外扩散的声波；
     纸上 = 纸纤维沿气流横移；
     盛夏 = 全部沿环线与弧线运动；
     秋分 = **跳变与往复的节拍** —— 浮尘是斜光里的底噪，秒点每秒一跳
            （嘀嗒底拍），铜屑旋转下落，对时脉冲全场齐闪，
            摆锤弧光跟着 9s 摆动周期出现。

   所有数量、事件间隔与画布分辨率都走 getParticleBudget()，与其余超级皮肤一致。
*/
import { getParticleBudget } from './particle-budget.js';

export function createQfSparks(ctx, getSize) {
  const TAU = Math.PI * 2;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let budget = getParticleBudget(1, 1, { reducedMotion: reduced });
  let W = 0;
  let H = 0;
  let motes = [];       // 光柱浮尘：常驻底噪
  let ticks = [];       // 秒点：每秒一跳的扩散环（嘀嗒底拍）
  let chips = [];       // 铜屑：中频，旋转下落 + 金属闪光
  let rings = [];       // 对时脉冲 / 摆锤弧光：低频事件环
  let tickClock = 0;    // 60 帧 ≈ 1s（与挂钟秒针同拍）
  let chipClock = 0;
  let syncClock = 0;    // 对时脉冲 12~15s
  let swingClock = 0;   // 摆锤弧光 9s（与 CSS 摆动周期同步）
  let flash = 0;        // 对时瞬间浮尘提亮的余辉

  const rnd = (a, b) => a + Math.random() * (b - a);

  /* 秒点源：优先读首页线稿挂钟的表盘包围盒（同围炉 emberAnchor 的做法），
     布局一变、进游戏后不可见时退回右上角，行为保持可预期。 */
  function dialAnchor() {
    const el = document.querySelector('#qiufenHero .qf-clock-face');
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.width > 4 && r.height > 4 && r.top < window.innerHeight && r.bottom > 0) {
        return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.5, r: r.width * 0.46 };
      }
    }
    return { x: W * 0.82, y: H * 0.26, r: Math.min(W, H) * 0.05 };
  }

  function swingAnchor() {
    const el = document.querySelector('#qiufenHero .qf-pend-bob');
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.width > 4 && r.height > 4 && r.top < window.innerHeight && r.bottom > 0) {
        return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.5, r: r.width };
      }
    }
    return { x: W * 0.86, y: H * 0.62, r: 18 };
  }

  /* 浮尘：斜光里的微粒，缓慢沉降 + 呼吸；对时后短暂提亮 */
  function mote(initial) {
    return {
      x: rnd(0, W),
      y: initial ? rnd(0, H) : rnd(-24, H * 0.2),
      r: rnd(0.5, 1.9),
      vy: rnd(0.05, 0.24),
      vx: rnd(-0.06, 0.10),
      ph: rnd(0, TAU),
      vph: rnd(0.010, 0.026),
      alpha: rnd(0.10, 0.38),
      warm: Math.random() < 0.70,
    };
  }

  /* 铜屑：一小片黄铜，旋转下落，中段闪一下金属高光 */
  function chip() {
    return {
      x: rnd(W * 0.18, W * 0.96),
      y: rnd(-40, -10),
      size: rnd(1.8, 4.4),
      vx: rnd(-0.16, 0.24),
      vy: rnd(0.34, 0.78),
      rot: rnd(0, TAU),
      vr: rnd(-0.045, 0.045),
      flip: rnd(0, TAU),
      vflip: rnd(0.03, 0.07),
      alpha: rnd(0.24, 0.55),
      life: 0,
      max: rnd(200, 380),
    };
  }

  function reset() {
    const size = getSize();
    W = size.W;
    H = size.H;
    budget = getParticleBudget(W, H, { reducedMotion: reduced });
    motes = Array.from({ length: budget.count(W < 640 ? 26 : 46, 8) }, () => mote(true));
    ticks = [];
    chips = [];
    rings = [];
    tickClock = 0;
    chipClock = budget.interval(110, 260)[0];
    syncClock = budget.interval(360, 480)[0];
    swingClock = budget.interval(240, 320)[0];
    flash = 0;
  }

  function drawMote(m) {
    const boost = 1 + flash * 1.6;
    const a = Math.min(1, m.alpha * (0.40 + 0.60 * (0.5 + 0.5 * Math.sin(m.ph))) * boost);
    ctx.fillStyle = m.warm
      ? `rgba(255,232,180,${a})`
      : `rgba(190,240,160,${a * 0.8})`;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.r, 0, TAU);
    ctx.fill();
  }

  /* 秒点：一圈从表盘扩散出去的夜光细环 —— 「嘀」的可视化 */
  function drawTick(t) {
    const p = t.life / t.max;
    const a = (1 - p) * 0.75;
    ctx.strokeStyle = `rgba(159,232,112,${a})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r + p * 26, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = `rgba(216,255,190,${Math.max(0, a * 1.2)})`;
    ctx.beginPath();
    ctx.arc(t.x, t.y, 1.6, 0, TAU);
    ctx.fill();
  }

  function drawChip(c) {
    const a = c.alpha * Math.sin(Math.PI * Math.min(1, c.life / c.max));
    const squash = 0.25 + 0.75 * Math.abs(Math.cos(c.flip));
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.scale(squash, 1);
    ctx.fillStyle = `rgba(201,150,60,${a})`;
    ctx.fillRect(-c.size, -c.size * 0.5, c.size * 2, c.size);
    /* 中段高光：读起来是「金属屑」而不是纸片 */
    ctx.fillStyle = `rgba(255,242,206,${a * 0.85})`;
    ctx.fillRect(-c.size * 0.5, -c.size * 0.5, c.size * 0.7, c.size);
    ctx.restore();
  }

  /* 事件环：对时脉冲（大、慢）与摆锤弧光（小、快）共用一种画法 */
  function drawRing(r) {
    const p = r.life / r.max;
    const a = r.alpha * (1 - p);
    ctx.strokeStyle = r.kind === 'arc'
      ? `rgba(255,226,164,${a})`
      : `rgba(159,232,112,${a})`;
    ctx.lineWidth = r.kind === 'arc' ? 2 : 2.6;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * p, r.ang0, r.ang1);
    ctx.stroke();
  }

  function frame() {
    /* 对时余辉：1 内衰减，让全场浮尘在脉冲瞬间一起亮一下 */
    if (flash > 0) flash = Math.max(0, flash - 0.016);

    for (const m of motes) {
      m.ph += m.vph;
      m.x += m.vx + Math.sin(m.ph) * 0.10;
      m.y += m.vy;
      if (m.y > H + 16 || m.x < -30 || m.x > W + 30) {
        Object.assign(m, mote(false), { x: rnd(0, W), y: -12 });
      }
      drawMote(m);
    }

    /* 秒点：60 帧一跳，与线稿挂钟的 1Hz 秒针同拍（多源错拍感由随机相位给出） */
    if (!reduced) {
      tickClock++;
      if (tickClock >= 60) {
        tickClock = 0;
        const a = dialAnchor();
        if (ticks.length < budget.max(6, 2)) {
          ticks.push({
            x: a.x + rnd(-a.r, a.r) * 0.4,
            y: a.y + rnd(-a.r, a.r) * 0.4,
            r: rnd(4, 9),
            life: 0,
            max: rnd(34, 54),
          });
        }
      }
      for (let i = ticks.length - 1; i >= 0; i--) {
        const t = ticks[i];
        t.life++;
        drawTick(t);
        if (t.life >= t.max) ticks.splice(i, 1);
      }

      /* 铜屑：中频事件，4~7s 一粒 */
      chipClock--;
      if (chipClock <= 0) {
        const [min, max] = budget.interval(110, 260);
        chipClock = rnd(min, max);
        if (chips.length < budget.max(10, 3)) chips.push(chip());
      }
      for (let i = chips.length - 1; i >= 0; i--) {
        const c = chips[i];
        c.life++;
        c.x += c.vx;
        c.y += c.vy;
        c.rot += c.vr;
        c.flip += c.vflip;
        drawChip(c);
        if (c.life >= c.max || c.y > H + 30) chips.splice(i, 1);
      }

      /* 对时脉冲：12~15s 一次，全场浮尘随环一起亮 —— 高潮事件 */
      syncClock--;
      if (syncClock <= 0) {
        const [min, max] = budget.interval(360, 480);
        syncClock = rnd(min, max);
        flash = 1;
        const cx = W * rnd(0.42, 0.58);
        const cy = H * rnd(0.36, 0.52);
        if (rings.length < budget.max(4, 2)) {
          rings.push({
            kind: 'sync', x: cx, y: cy,
            r0: 8, r1: Math.max(W, H) * 0.46,
            ang0: 0, ang1: TAU,
            life: 0, max: rnd(90, 130), alpha: 0.5,
          });
        }
      }

      /* 摆锤弧光：跟着 9s 摆动周期，在摆锤经过时划一道黄铜反光 */
      swingClock--;
      if (swingClock <= 0) {
        const [min, max] = budget.interval(240, 320);
        swingClock = rnd(min, max);
        const a = swingAnchor();
        if (rings.length < budget.max(4, 2)) {
          const dir = Math.random() < 0.5 ? -1 : 1;
          rings.push({
            kind: 'arc', x: a.x, y: a.y - a.r * 1.6,
            r0: a.r * 1.7, r1: a.r * 2.1,
            ang0: dir > 0 ? -0.5 : Math.PI - 0.7,
            ang1: dir > 0 ? 0.7 : Math.PI + 0.5,
            life: 0, max: rnd(46, 74), alpha: 0.55,
          });
        }
      }

      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        r.life++;
        drawRing(r);
        if (r.life >= r.max) rings.splice(i, 1);
      }
    }
    ctx.globalAlpha = 1;
  }

  reset();
  return { frame, reset };
}
