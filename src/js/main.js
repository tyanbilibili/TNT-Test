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

import { mut, state } from './core/store.js';
import { makeRng } from './core/util.js';
import { loadGame, saveGame, claimDailyGems } from './persist/save.js';
import { saveActiveRun } from './persist/runSave.js';
import { initCloudSync } from './persist/cloudPanel.js';
import { initTheme, applySkin, onSkinApplied, openSkinShop } from './ui/skin.js';
import { initOnAir } from './ui/onair.js';
import { initZhulin } from './ui/zhulin.js';
import { setDifficulty, renderHome, bindShell, backHome, backToHome } from './ui/home.js';
import { initSparks, toast } from './ui/fx.js';
import { initPaperStage } from './ui/paperstage.js';
import { initSummerStage } from './ui/shengxia.js';
import { markIntroDone, resetAllGates } from './ui/skin-gates.js';
import { showTutorial, closeTutorial, tutNext, tutPrev } from './ui/tutorial.js';
import { openGacha, openZlGacha, paintSkinAssets } from './game/gacha.js';
import { HERO_IMG, HERO_BG, SKIN_IMG } from './data/assets.js';
import { clearSlots, executeDay, quickRest } from './game/play.js';
import { openAssets } from './game/asset.js';
import { switchEncycTab, toggleEncyc } from './game/event.js';
import { settleFinal } from './game/settle.js';
import {
  closeCodeModal, confirmCodeImport, copyCode, saveHistoryImg, openSaveMgr,
} from './persist/save.js';
import { initAudio, openSettings, closeSettings, onSkinForAudio, unlockAudio } from './ui/audio.js';

/* ══════════ 1. 引导循环依赖的可变状态 ══════════ */
mut.gameRng = makeRng((Math.random() * 0xFFFFFFFF) >>> 0);   // 默认真随机开局
mut.saveData = loadGame();
/* v1.17.0 云存档：启动时拉取云端版本号，为后续同步与冲突检测做准备（异步，不阻塞首屏） */
initCloudSync().catch(()=>{});

/* ══════════ 2. 内联事件需要的全局函数 ══════════
   HTML 里 onclick="backHome()" 这类写法要求函数在全局作用域可见，
   ES Module 的顶层层级不暴露给 window，必须显式挂载。 */
Object.assign(window, {
  backHome, backToHome,
  clearSlots, executeDay, quickRest,
  openAssets, openSkinShop, openSettings, closeSettings,
  switchEncycTab, toggleEncyc,
  settleFinal,
  closeCodeModal, confirmCodeImport, copyCode, saveHistoryImg, openSaveMgr,
  closeTutorial, tutNext, tutPrev,
  openZlGacha, openGacha,
});

/* ══════════ 3. 限定皮肤素材（按需懒加载） ══════════
   首屏只挂载当前装备皮肤的舞台与首页图，切肤/进店时再按需补画，
   显著减少首屏 WebP 解码与内存占用；已挂载皮肤记入缓存，不重复写入 DOM。 */
const paintedSkins = new Set();
const HERO_ASSETS_BY_SKIN = {
  skyland:   [['shHall', 'bg'], ['shChar', 'img'], ['skHall', 'main']],
  chunsheng: [['csHall', 'bg'], ['csFigure', 'img']],
  paperstage:[['psBackdrop', 'bg'], ['psFigure', 'img']],
  shengxia:  [['sxSky', 'bg'], ['sxFigure', 'img']],
  qiufen:    [['qfHall', 'bg'], ['qfFigure', 'img']],
  poster:    [['poSheet', 'bg']],
  mirror:    [['miHall', 'bg']],
  enamel:    [['enHall', 'bg']],
};

function paintHeroScene(skinId){
  const list = HERO_ASSETS_BY_SKIN[skinId];
  if(!list) return;
  for(const [elId, kind] of list){
    const el = document.getElementById(elId);
    if(!el) continue;
    const src = kind === 'bg' ? HERO_BG[skinId]
      : kind === 'img' ? HERO_IMG[skinId]
      : (SKIN_IMG[skinId] && SKIN_IMG[skinId].bg_main);
    if(src) el.style.backgroundImage = `url("${src}")`;
  }
}

function ensureSkinVisuals(skinId){
  if(!skinId || paintedSkins.has(skinId)) return;
  paintedSkins.add(skinId);
  paintSkinAssets(skinId);
  paintHeroScene(skinId);
}

onSkinApplied((id) => ensureSkinVisuals(id));
/* v1.10.2：入场遮罩层的生命周期。
   皮肤切换时重新计时，播完即由 CSS 依据 data-intro-done 彻底 display:none。
   不依赖动画终态 —— 春声的电平条曾因 fill-mode:both 停在亮态而残留在首页。 */
onSkinApplied((id) => markIntroDone(id));
/* v1.16.0：皮肤主题 BGM —— 切肤即换曲（首次手势后才真正出声） */
onSkinApplied((id) => onSkinForAudio(id));
/* 超级皮肤首页舞台：换肤到某套且正停在首页时挂上，换走或进游戏时摘掉。
   v1.8.0：竹林 / 晴空 / 春季共用同一套判定。 */
const HERO_BY_SKIN = {
  skyland:  { id:'skyHero', cls:'hero-on' },
  chunsheng:{ id:'chunHero', cls:'chun-on' },
  paperstage:{ id:'paperHero', cls:'paper-on' },
  shengxia:{ id:'shengxiaHero', cls:'sx-on' },
  qiufen:   { id:'qiufenHero', cls:'qf-on' },
  poster:   { id:'posterHero', cls:'po-on' },
  mirror:   { id:'mirrorHero', cls:'mi-on' },
  enamel:   { id:'enamelHero', cls:'en-on' },
};
function syncZlinStage(){
  const onHome = document.getElementById('home')?.style.display !== 'none';
  const skin = document.documentElement.dataset.skin;
  for(const [sid, hero] of Object.entries(HERO_BY_SKIN)){
    const el = document.getElementById(hero.id);
    if(!el) continue;
    el.classList.toggle(hero.cls, onHome && skin === sid);
  }
}
onSkinApplied(syncZlinStage);
window.addEventListener('load', syncZlinStage);
const gachaBtn = document.getElementById('btnZlGacha');
if (gachaBtn) gachaBtn.onclick = openZlGacha;

/* ══════════ 4. 启动（顺序与 v1.6.0 一致） ══════════ */
initOnAir();
initZhulin();
initTheme();
initPaperStage();
initSummerStage();
resetAllGates();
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

/* v1.16.0+：音频初始化（音量控制位于设置界面）+ 首帧挂当前皮肤 BGM */
initAudio();
onSkinForAudio(mut.saveData?.skin || document.documentElement.dataset.skin || 'neon');
window.addEventListener('pointerdown', () => unlockAudio(), { once:true });

/* 切后台 / 关闭页签前自动保存局内断点（避免手机端杀后台丢失 30 天长局） */
const autoPersistActiveRun = () => {
  const gameEl = document.getElementById('game');
  if(gameEl && gameEl.style.display === 'block' && !state.over && !state.executing && state.day >= 1){
    saveActiveRun();
  }
};
window.addEventListener('pagehide', autoPersistActiveRun);
document.addEventListener('visibilitychange', () => {
  if(document.visibilityState === 'hidden') autoPersistActiveRun();
});

/* 存档游戏次数为 0（从未完成过一局）时，自动弹出新手教程 */
if (mut.saveData.count === 0) showTutorial();

/* ══════════ 5. 调试入口（仅开发用，不影响逻辑） ══════════ */
window.__TNT = { mut, applySkin, renderHome, audio: { unlockAudio, onSkinForAudio } };

/* ══════════ 6. 游戏内邮箱（管理后台发的邮件/通知） ══════════
   邮箱界面与网络请求都在 persist/gmMail.js，这里只接三件事：
     - 用哪个游戏的 id（服务端按 gameId 过滤，空 gameId 是全服邮件）
     - 从哪读登录 token（复用云存档的那一把）
     - 领取附件后怎么入账（本作只有钻石是跨局货币）
*/
if (window.GMMail) {
  window.GMMail.init({
    gameId: 'tnt-manager',
    getToken: () => { try { return localStorage.getItem('cloud_save_token'); } catch (e) { return null; } },
    onClaim: (items) => {
      let gems = 0;
      (items || []).forEach((it) => {
        const qty = Number(it && it.qty) || 0;
        const name = String((it && it.name) || '');
        if (/钻石|宝石|gem|diamond/i.test(name)) gems += qty;
      });
      if (gems > 0) {
        mut.saveData.gems = (mut.saveData.gems || 0) + gems;
        saveGame();
        toast('💎 邮箱领取 +' + gems + ' 钻石', 'good');
        try { renderHome(); } catch (e) {}
      }
      // 本作只有钻石可入账；其他道具名会保留在邮箱里显示「已领取」
      return true;
    },
  });
}
