/* ui/spark-skyland.js
   v1.7.0 晴空巡礼 · 粒子层
   ══════════════════════════════════════════════════════════════════
   为什么不直接写进 fx.js
     fx.js 的 initSparks() 已经是 if(isWL) → else if(isZL) → else 的三分支，
     第四套再塞进去，这个函数会奔着 900 行去，而且每加一套都要改它一次。
     这里做成独立模块 + 最小接口（init / frame），fx.js 只在 frame 里
     多一个分支判断，日后再加皮肤只需再挂一个模块。

   与前两套超级皮肤的关系
     围炉是「雪下落」，竹林是「叶与鸟」，这套是「光上升」——
     方向反过来，是有意为之：明亮的皮肤如果也让粒子往下掉，
     第一眼就会被误认成围炉的白天版。

   分工（缺一不可，否则画面会变成静态壁纸）
     ① 光羽：细长、带旋转，常驻底噪，保证画面任何时刻都在动
     ② 金色微尘：上浮 + 闪烁，是「生命感」的最低频率保底
     ③ 光蝶：低频事件（9~16s 一只）横掠，制造节奏
     ④ 光簇：中频事件（5~8s 一簇）螺旋上升，是最明显的高潮点
   ══════════════════════════════════════════════════════════════════ */
import { getParticleBudget } from './particle-budget.js';

const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);

export function createSkySparks(ctx, getSize){
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let budget = getParticleBudget(1, 1, { reducedMotion: reduced });
  let feathers = [], motes = [], butterflies = [], clusters = [];
  let seeded = false;
  let bfTimer = 0, clTimer = 0;
  let gustPh = 0;

  function seed(){
    const { W, H } = getSize();
    const dense = W < 640;
    budget = getParticleBudget(W, H, { reducedMotion: reduced });
    feathers = Array.from({
      length: budget.count(dense ? 18 : 34, 6),
    }, () => feather(true, W, H));
    motes = Array.from({
      length: budget.count(dense ? 30 : 58, 10),
    }, () => mote(true, W, H));
    butterflies = [];
    clusters = [];
    const [bfMin, bfMax] = budget.interval(240, 520);
    const [clMin, clMax] = budget.interval(90, 200);
    bfTimer = rnd(bfMin, bfMax);
    clTimer = rnd(clMin, clMax);
    seeded = true;
  }

  function feather(init, W, H){
    return {
      x: rnd(0, W), y: init ? rnd(0, H) : rnd(H + 20, H + 120),
      /* 光羽上升但很慢，像被热气托着 */
      vy: rnd(-0.30, -0.09), vx: rnd(-0.10, 0.10),
      len: rnd(12, 30), wid: rnd(0.9, 2.4),
      rot: rnd(0, TAU), vr: rnd(-0.010, 0.010),
      sway: rnd(0.004, 0.013), swayPh: rnd(0, TAU), swayAmp: rnd(8, 26),
      alpha: rnd(0.18, 0.50),
      /* 冷白 / 暖金两种，冷多暖少，避免整屏发黄 */
      warm: Math.random() < 0.34,
    };
  }

  function mote(init, W, H){
    return {
      x: rnd(0, W), y: init ? rnd(0, H) : rnd(H + 10, H + 60),
      r: rnd(0.7, 2.3), vy: rnd(-0.52, -0.14), vx: rnd(-0.20, 0.20),
      ph: rnd(0, TAU), vph: rnd(0.014, 0.038),
      alpha: rnd(0.20, 0.62),
      warm: Math.random() < 0.42,
    };
  }

  function butterfly(W, H){
    const left = Math.random() < 0.5;
    return {
      x: left ? -60 : W + 60, y: rnd(H * 0.12, H * 0.58),
      vx: (left ? 1 : -1) * rnd(0.45, 0.92),
      amp: rnd(10, 26), ph: rnd(0, TAU), vph: rnd(0.045, 0.080),
      size: rnd(5, 9.5), flap: rnd(0, TAU), vflap: rnd(0.18, 0.30),
      alpha: rnd(0.34, 0.66),
    };
  }

  /* 一簇螺旋上升的光点 */
  function cluster(W, H){
    const cx = rnd(W * 0.10, W * 0.90);
    const cy = rnd(H * 0.52, H * 0.86);
    const n = budget.portrait
      ? 3 + Math.floor(Math.random() * 3)
      : 4 + Math.floor(Math.random() * 5);
    const dir = Math.random() < 0.5 ? 1 : -1;
    const out = [];
    for(let i = 0; i < n; i++){
      out.push({
        x: cx + rnd(-14, 14), y: cy + rnd(-10, 10),
        vy: rnd(-0.85, -0.40), vx: rnd(-0.10, 0.10),
        ang: rnd(0, TAU), vr: dir * rnd(0.010, 0.024), rad: rnd(6, 22),
        r: rnd(1.0, 2.6), life: -i * 4, max: rnd(70, 140),
        alpha: rnd(0.40, 0.85),
      });
    }
    return out;
  }

  function drawFeather(F){
    const cw = Math.abs(Math.cos(F.rot)) * F.wid + 0.4;
    ctx.save();
    ctx.translate(F.x, F.y);
    ctx.rotate(F.rot);
    ctx.globalAlpha = F.alpha * (0.55 + 0.45 * Math.abs(Math.cos(F.rot)));
    ctx.fillStyle = F.warm ? 'rgba(255,236,186,1)' : 'rgba(255,255,255,1)';
    /* 柳叶形：两个 quadratic 拼成，比椭圆更像光羽 */
    ctx.beginPath();
    ctx.moveTo(0, -F.len * 0.5);
    ctx.quadraticCurveTo(cw * 1.6, 0, 0, F.len * 0.5);
    ctx.quadraticCurveTo(-cw * 1.6, 0, 0, -F.len * 0.5);
    ctx.fill();
    ctx.restore();
  }

  function drawMote(M){
    const tw = 0.55 + 0.45 * Math.sin(M.ph);
    ctx.beginPath();
    ctx.globalAlpha = M.alpha * tw;
    ctx.fillStyle = M.warm ? 'rgba(255,232,176,1)' : 'rgba(226,242,255,1)';
    ctx.arc(M.x, M.y, M.r, 0, TAU);
    ctx.fill();
  }

  function drawButterfly(B){
    ctx.save();
    ctx.translate(B.x, B.y);
    const flap = Math.abs(Math.sin(B.flap));
    ctx.globalAlpha = B.alpha;
    ctx.fillStyle = 'rgba(255,246,214,1)';
    /* 两片翼：用扁椭圆，flap 控制横向压缩，形成扇动 */
    for(const s of [-1, 1]){
      ctx.beginPath();
      ctx.ellipse(s * B.size * 0.55, 0, B.size * (0.30 + 0.44 * flap), B.size * 0.52, s * 0.35, 0, TAU);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.ellipse(0, 0, B.size * 0.14, B.size * 0.44, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function frame(){
    const { W, H } = getSize();
    if(!W || !H) return;
    if(!seeded) seed();

    /* 全局风感：一条很慢的横向正弦，让所有粒子共享同一股气流。
       没有它，各粒子各飘各的，画面会显得「散」而不是「有风」。 */
    gustPh += 0.0016;
    const gust = Math.sin(gustPh) * 0.55;

    for(let i = 0; i < feathers.length; i++){
      const F = feathers[i];
      F.y += F.vy;
      F.swayPh += F.sway;
      F.x += F.vx + Math.sin(F.swayPh) * F.swayAmp * 0.018 + gust * 0.30;
      F.rot += F.vr;
      drawFeather(F);
      if(F.y < -70 || F.x < -70 || F.x > W + 70) feathers[i] = feather(false, W, H);
    }

    for(let i = 0; i < motes.length; i++){
      const M = motes[i];
      M.y += M.vy;
      M.x += M.vx + gust * 0.42;
      M.ph += M.vph;
      drawMote(M);
      if(M.y < -16 || M.x < -20 || M.x > W + 20) motes[i] = mote(false, W, H);
    }

    /* 光蝶：低频事件 */
    if(!budget.reducedMotion && --bfTimer <= 0){
      const [min, max] = budget.interval(540, 960);
      bfTimer = rnd(min, max);       // 横屏约 9~16s @60fps
      if(butterflies.length < budget.max(2, 1)) butterflies.push(butterfly(W, H));
    }
    for(let i = butterflies.length - 1; i >= 0; i--){
      const B = butterflies[i];
      B.ph += B.vph;
      B.flap += B.vflap;
      B.x += B.vx;
      B.y += Math.sin(B.ph) * 0.34;
      drawButterfly(B);
      if(B.x < -110 || B.x > W + 110) butterflies.splice(i, 1);
    }

    /* 光簇：中频事件，画面最亮的高潮点 */
    if(!budget.reducedMotion && --clTimer <= 0){
      const [min, max] = budget.interval(300, 480);
      clTimer = rnd(min, max);       // 横屏约 5~8s @60fps
      clusters.push(cluster(W, H));
    }
    for(let i = clusters.length - 1; i >= 0; i--){
      const cl = clusters[i];
      let alive = 0;
      for(const P of cl){
        P.life++;
        if(P.life < 0) { alive++; continue; }
        if(P.life > P.max) continue;
        alive++;
        P.ang += P.vr;
        P.y += P.vy;
        P.x += P.vx + Math.cos(P.ang) * P.rad * 0.02 + gust * 0.5;
        const t = P.life / P.max;
        ctx.beginPath();
        ctx.globalAlpha = P.alpha * (1 - t) * (0.5 + 0.5 * Math.sin(P.ang * 3));
        ctx.fillStyle = 'rgba(255,238,190,1)';
        ctx.arc(P.x, P.y, P.r * (1 - t * 0.4), 0, TAU);
        ctx.fill();
      }
      if(!alive) clusters.splice(i, 1);
    }

    ctx.globalAlpha = 1;
  }

  return {
    frame,
    reset(){ seeded = false; },
  };
}
