/* ui/spark-poster.js
   构成宣言粒子：印刷飞尘、色屑、网点闪、换版色块。

   运动语法与前六套刻意不同：
     竹林 = 风把墨点横推；
     围炉 = 雪向下落；
     春声 = 从人物向外扩散的声波；
     纸上 = 纸纤维沿气流横移；
     盛夏 = 全部沿环线与弧线运动；
     秋分 = 跳变与往复的节拍；
     构成 = **一切沿 45°/28° 直线运动** —— 飞尘斜向漂、色屑翻面斜落、
            网点闪沿栅格逐格亮、换版色块从画外整块滑入（配上 CSS 层的
            旋转对位与对角光刀，构成"平面在重排"的观感）。

   所有数量、事件间隔与画布分辨率都走 getParticleBudget()，与其余超级皮肤一致。
*/
import { getParticleBudget } from './particle-budget.js';

export function createPosterSparks(ctx, getSize) {
  const TAU = Math.PI * 2;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let budget = getParticleBudget(1, 1, { reducedMotion: reduced });
  let W = 0;
  let H = 0;
  let motes = [];    // 印刷飞尘：黑/红细点，沿 -28° 斜向漂
  let chips = [];    // 色屑：小方/三角翻面斜落
  let glints = [];   // 网点闪：半调点阵小方块逐格亮起
  let plates = [];   // 换版色块：大矩形从画外滑入淡出
  let chipClock = 0;
  let glintClock = 0;
  let plateClock = 0;

  const rnd = (a, b) => a + Math.random() * (b - a);
  const RED = [226, 49, 39];
  const BLUE = [31, 79, 216];
  const YELLOW = [245, 197, 24];
  const BLACK = [23, 23, 26];

  /* 飞尘：不发亮（这是"墨粉"不是"光"），走 -28° 斜线 */
  function mote(initial) {
    return {
      x: rnd(0, W),
      y: initial ? rnd(0, H) : rnd(H * 0.4, H + 20),
      r: rnd(0.6, 1.8),
      vx: rnd(0.10, 0.30),
      vy: rnd(-0.30, -0.12),
      alpha: rnd(0.14, 0.42),
      color: Math.random() < 0.42 ? BLACK : RED,
    };
  }

  /* 色屑：小矩形/三角翻面斜落，三原色随机 */
  function chip() {
    const shapes = ['rect', 'tri'];
    return {
      x: rnd(-30, W * 0.9),
      y: rnd(-50, -10),
      size: rnd(3, 7),
      vx: rnd(0.14, 0.44),
      vy: rnd(0.36, 0.86),
      rot: rnd(0, TAU),
      vr: rnd(-0.05, 0.05),
      flip: rnd(0, TAU),
      vflip: rnd(0.04, 0.09),
      alpha: rnd(0.30, 0.62),
      life: 0,
      max: rnd(180, 340),
      color: [RED, BLUE, YELLOW, BLACK][Math.floor(Math.random() * 4)],
      shape: shapes[Math.floor(Math.random() * 2)],
    };
  }

  /* 网点闪：4×3 小方块组成的半调点阵，从左往右逐格亮起 */
  function glint() {
    const x = rnd(W * 0.08, W * 0.9);
    const y = rnd(H * 0.08, H * 0.9);
    return {
      x, y,
      cell: rnd(4, 7),
      cols: 3 + Math.floor(Math.random() * 3),
      rows: 2 + Math.floor(Math.random() * 2),
      life: 0,
      max: rnd(46, 78),
      alpha: rnd(0.3, 0.6),
      color: Math.random() < 0.6 ? BLUE : YELLOW,
    };
  }

  /* 换版色块：大矩形从画外一侧滑入、短暂驻留、再滑出（低频大事件） */
  function plate() {
    const fromLeft = Math.random() < 0.5;
    return {
      x: fromLeft ? -W * 0.42 : W * 1.02,
      y: rnd(H * 0.1, H * 0.6),
      w: rnd(W * 0.22, W * 0.4),
      h: rnd(H * 0.14, H * 0.3),
      vx: (fromLeft ? 1 : -1) * rnd(W * 0.010, W * 0.018),
      life: 0,
      max: rnd(130, 200),
      alpha: rnd(0.14, 0.30),
      color: Math.random() < 0.5 ? RED : BLUE,
      tri: Math.random() < 0.34,
    };
  }

  function reset() {
    const size = getSize();
    W = size.W;
    H = size.H;
    budget = getParticleBudget(W, H, { reducedMotion: reduced });
    motes = Array.from({ length: budget.count(W < 640 ? 22 : 38, 8) }, () => mote(true));
    chips = [];
    glints = [];
    plates = [];
    chipClock = budget.interval(90, 220)[0];
    glintClock = budget.interval(100, 190)[0];
    plateClock = budget.interval(200, 300)[0];
  }

  function drawMote(m) {
    ctx.fillStyle = `rgba(${m.color[0]},${m.color[1]},${m.color[2]},${m.alpha})`;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.r, 0, TAU);
    ctx.fill();
  }

  function drawChip(c) {
    const a = c.alpha * Math.sin(Math.PI * Math.min(1, c.life / c.max));
    const squash = 0.3 + 0.7 * Math.abs(Math.cos(c.flip));
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.scale(squash, 1);
    ctx.fillStyle = `rgba(${c.color[0]},${c.color[1]},${c.color[2]},${a})`;
    if (c.shape === 'tri') {
      ctx.beginPath();
      ctx.moveTo(0, -c.size);
      ctx.lineTo(c.size, c.size * 0.8);
      ctx.lineTo(-c.size, c.size * 0.8);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillRect(-c.size * 0.7, -c.size * 0.5, c.size * 1.4, c.size);
    }
    ctx.restore();
  }

  function drawGlint(g) {
    const t = g.life / g.max;
    const sweep = Math.min(1, t * 2.2);          // 逐列点亮的扫描进度
    const colsVisible = Math.ceil(g.cols * sweep);
    const fade = Math.sin(Math.PI * Math.min(1, t));
    ctx.fillStyle = `rgba(${g.color[0]},${g.color[1]},${g.color[2]},${g.alpha * fade})`;
    for (let r = 0; r < g.rows; r++) {
      for (let c = 0; c < Math.min(colsVisible, g.cols); c++) {
        // 点阵圆点大小随列渐变，读起来是半调过渡
        const rr = (g.cell * 0.5) * (0.5 + 0.5 * (c / g.cols));
        const cx = g.x + c * g.cell * 1.6;
        const cy = g.y + r * g.cell * 1.6;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(1, rr), 0, TAU);
        ctx.fill();
      }
    }
  }

  function drawPlate(p) {
    const t = p.life / p.max;
    // 淡入驻留淡出：中段最实
    const a = p.alpha * Math.sin(Math.PI * Math.min(1, t)) ** 0.7;
    ctx.fillStyle = `rgba(${p.color[0]},${p.color[1]},${p.color[2]},${a})`;
    if (p.tri) {
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + p.w, p.y + p.h * 0.5);
      ctx.lineTo(p.x, p.y + p.h);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillRect(p.x, p.y, p.w, p.h);
    }
    // 套色错位：2px 蓝色错版影
    ctx.fillStyle = `rgba(${BLUE[0]},${BLUE[1]},${BLUE[2]},${a * 0.5})`;
    ctx.fillRect(p.x + 3, p.y + 2, p.w, p.h * 0.34);
  }

  function frame() {
    for (const m of motes) {
      m.x += m.vx;
      m.y += m.vy;
      if (m.y < -16 || m.x > W + 20) Object.assign(m, mote(false), { x: rnd(-30, 0), y: rnd(0, H) });
      drawMote(m);
    }

    if (!reduced) {
      /* 色屑：中频，4~7s 一批 */
      chipClock--;
      if (chipClock <= 0) {
        const [min, max] = budget.interval(90, 220);
        chipClock = rnd(min, max);
        const burst = budget.portrait ? 1 : 2;
        for (let k = 0; k < burst; k++) {
          if (chips.length < budget.max(14, 4)) chips.push(chip());
        }
      }
      for (let i = chips.length - 1; i >= 0; i--) {
        const c = chips[i];
        c.life++;
        c.x += c.vx;
        c.y += c.vy;
        c.rot += c.vr;
        c.flip += c.vflip;
        drawChip(c);
        if (c.life >= c.max || c.y > H + 30 || c.x > W + 40) chips.splice(i, 1);
      }

      /* 网点闪：3~4s 一次的中频事件 */
      glintClock--;
      if (glintClock <= 0) {
        const [min, max] = budget.interval(100, 190);
        glintClock = rnd(min, max);
        if (glints.length < budget.max(3, 1)) glints.push(glint());
      }
      for (let i = glints.length - 1; i >= 0; i--) {
        const g = glints[i];
        g.life++;
        drawGlint(g);
        if (g.life >= g.max) glints.splice(i, 1);
      }

      /* 换版色块：6~8s 一次的低频大事件（与 CSS 层的色块跳位不同拍） */
      plateClock--;
      if (plateClock <= 0) {
        const [min, max] = budget.interval(200, 300);
        plateClock = rnd(min, max);
        if (plates.length < budget.max(2, 1)) plates.push(plate());
      }
      for (let i = plates.length - 1; i >= 0; i--) {
        const p = plates[i];
        p.life++;
        p.x += p.vx;
        drawPlate(p);
        if (p.life >= p.max) plates.splice(i, 1);
      }
    }
    ctx.globalAlpha = 1;
  }

  reset();
  return { frame, reset };
}
