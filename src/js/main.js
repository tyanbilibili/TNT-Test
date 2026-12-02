/* main.js
   应用入口
   —— v1.6.1 架构重构

   职责：
     1. 初始化两个存在循环依赖的可变状态（gameRng / saveData）
     2. 按 v1.6.0 的原始顺序启动
     3. 把内联 onclick 需要的函数挂到 window
        （HTML 里 onclick="xxx()" 走的是全局作用域，ES Module 不提供）

   为什么 gameRng / saveData 要在这里引导：
     原单文件里它们是顶层 let，初始化表达式分别是
       let gameRng = makeRng(...)
       let saveData = loadGame()
     loadGame 会读 SAVE_KEY、调 migrateEventSeen，而 migrateEventSeen 依赖
     CHOICE_EVENTS / evKey；如果把它们定义在 store.js 里求值，会形成
     store → save → data → store 的初始化环，触发 TDZ 报错。
     改到入口按序赋值，彻底断开。
*/

import { mut } from './core/store.js';
import { makeRng } from './core/util.js';
import { loadGame, claimDailyGems } from './persist/save.js';
import { initTheme, applySkin, onSkinApplied, openSkinShop } from './ui/skin.js';
import { setDifficulty, renderHome, bindShell, backHome, backToHome } from './ui/home.js';
import { initSparks, toast } from './ui/fx.js';
import { showTutorial, closeTutorial, tutNext, tutPrev } from './ui/tutorial.js';
import { openGacha, openZlGacha, paintSkinAssets } from './game/gacha.js';
import { clearSlots, executeDay, quickRest } from './game/play.js';
import { openAssets } from './game/asset.js';
import { switchEncycTab, toggleEncyc } from './game/event.js';
import { settleFinal } from './game/settle.js';
import {
  closeCodeModal, confirmCodeImport, copyCode, saveHistoryImg, openSaveMgr,
} from './persist/save.js';

/* ══════════ 1. 引导循环依赖的可变状态 ══════════ */
mut.gameRng = makeRng((Math.random() * 0xFFFFFFFF) >>> 0);   // 默认真随机开局
mut.saveData = loadGame();

/* ══════════ 2. 内联事件需要的全局函数 ══════════
   HTML 里 onclick="backHome()" 这类写法要求函数在全局作用域可见，
   ES Module 的顶层层级不暴露给 window，必须显式挂载。 */
Object.assign(window, {
  backHome, backToHome,
  clearSlots, executeDay, quickRest,
  openAssets, openSkinShop,
  switchEncycTab, toggleEncyc,
  settleFinal,
  closeCodeModal, confirmCodeImport, copyCode, saveHistoryImg, openSaveMgr,
  closeTutorial, tutNext, tutPrev,
  openZlGacha, openGacha,
});

/* ══════════ 3. 限定皮肤素材 ══════════
   v1.6.2：素材按皮肤分包，切到哪套就补画哪套 */
paintSkinAssets('zhulin');
paintSkinAssets('weilu');
onSkinApplied((id) => paintSkinAssets(id));
/* 竹林首页舞台：换肤到竹林且正停在首页时挂上，换走或进游戏时摘掉 */
function syncZlinStage(){
  const el = document.getElementById('zlinHero');
  if(!el) return;
  const onHome = document.getElementById('home')?.style.display !== 'none';
  const isZL = document.documentElement.dataset.skin === 'zhulin';
  el.classList.toggle('zh-on', onHome && isZL);
}
onSkinApplied(syncZlinStage);
window.addEventListener('load', syncZlinStage);
const gachaBtn = document.getElementById('btnZlGacha');
if (gachaBtn) gachaBtn.onclick = openZlGacha;

/* ══════════ 4. 启动（顺序与 v1.6.0 一致） ══════════ */
initTheme();
setDifficulty('标准');
renderHome();
syncZlinStage();
initSparks();
bindShell();

/* v1.4.0：每日登录奖励（首次进入页面判定一次） */
(function dailyGems() {
  const got = claimDailyGems();
  if (got > 0) setTimeout(() => toast(`💎 每日登录 +${got} 钻石`, 'good'), 1200);
})();

/* 存档游戏次数为 0（从未完成过一局）时，自动弹出新手教程 */
if (mut.saveData.count === 0) showTutorial();

/* ══════════ 5. 调试入口（仅开发用，不影响逻辑） ══════════ */
window.__TNT = { mut, applySkin, renderHome };
