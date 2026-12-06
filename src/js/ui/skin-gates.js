/* ui/skin-gates.js
   超级皮肤「入场遮罩层」的生命周期管理。

   契约：
     入场层在 index.html 里是 body 直属的固定元素，
     CSS 只负责「什么时候出现」与「怎么动」；
     什么时候彻底撤掉，由这里统一决定。

   为什么需要这层 JS：
     最初完全靠 CSS 动画终态退场（to{background:transparent}），
     结果春声的电平条用 animation-fill-mode:both 停在亮态，
     父层背景一透明，那排青色竖条就直接留在首页上（用户实测截图）。
     改成 opacity:0 后视觉上确实看不见了，但元素仍占着 fixed 层，
     checkVisibility() 依旧返回 true —— 属于「看起来没了、实际上还压着」。
     所以这里在动画播完后打上 data-intro-done，由 CSS 直接 display:none，
     不依赖任何浏览器的动画终态细节。

   用法：在 applySkin 之后调用 markIntroDone(skinId)。
   时序取各层最长的「delay + duration」再加 150ms 余量。
*/

const GATE_BY_SKIN = {
  zhulin:    { id: 'zhulinGate',   seconds: 2.15 },
  weilu:     { id: 'weiluGate',    seconds: 2.30 },
  chunsheng: { id: 'chunGate',     seconds: 2.15 },
  /* 夏季的开园闸门本来就以「两扇门拉开」自然退场，
     但接入同一机制后它也有一致的兜底，不必单开一条路径。 */
  shengxia:  { id: 'shengxiaGate', seconds: 2.45 },
  /* 秋分 · 钟鸣对时：整层 1.95s 起 0.5s 淡出，2.45s 全透。 */
  qiufen:    { id: 'qiufenGate',   seconds: 2.45 },
  /* 构成 · 拼版：1.95s 起 0.55s 淡出，2.55s 全透。 */
  poster:    { id: 'posterGate',   seconds: 2.55 },
  /* 镜中残局 · 开局：1.12s 起黑场径向揭开 0.84s，网格/子 2.2s 淡尽，2.6s 全透。 */
  mirror:    { id: 'mirrorGate',   seconds: 2.60 },
  /* 珐琅万象 · 掐丝点釉：金丝描边 0.2s → 釉色晕填 0.7s → 缠枝蔓延 1.3s →
     流光斜扫 1.8s → UI 升起 2.0s；2.45s 整层兜底 display:none。 */
  enamel:    { id: 'enamelGate',   seconds: 2.45 },
};

const armed = new WeakMap();

/**
 * 重新开始计时：清除「已结束」标记，让遮罩层能再播一遍，
 * 到点后打上标记交给 CSS 隐藏。
 */
export function markIntroDone(skinId){
  const cfg = GATE_BY_SKIN[skinId];
  if (!cfg) return;
  const gate = document.getElementById(cfg.id);
  if (!gate) return;

  gate.removeAttribute('data-intro-done');
  const prev = armed.get(gate);
  if (prev) window.clearTimeout(prev);

  armed.set(gate, window.setTimeout(() => {
    gate.setAttribute('data-intro-done', '1');
    armed.delete(gate);
  }, Math.round(cfg.seconds * 1000)));
}

/** 页面加载时给当前皮肤（通常是 neon）做一次初始化，保证切回来时状态是干净的 */
export function resetAllGates(){
  for (const cfg of Object.values(GATE_BY_SKIN)){
    const gate = document.getElementById(cfg.id);
    if (!gate) continue;
    const prev = armed.get(gate);
    if (prev) window.clearTimeout(prev);
    armed.delete(gate);
    gate.removeAttribute('data-intro-done');
  }
}
