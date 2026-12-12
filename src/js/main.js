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
import { loadGame, saveGame, claimDailyGems } from './persist/save.js';
import { initCloudSync } from './persist/cloudPanel.js';
import { initTheme, applySkin, onSkinApplied, openSkinShop } from './ui/skin.js';
import { initOnAir } from './ui/onair.js';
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
import { initAudioDock, onSkinForAudio, unlockAudio } from './ui/audio.js';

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
  openAssets, openSkinShop,
  switchEncycTab, toggleEncyc,
  settleFinal,
  closeCodeModal, confirmCodeImport, copyCode, saveHistoryImg, openSaveMgr,
  closeTutorial, tutNext, tutPrev,
  openZlGacha, openGacha,
});

/* ══════════ 3. 限定皮肤素材 ══════════
   v1.6.2：素材按皮肤分包，切到哪套就补画哪套
   v1.7.0：晴空巡礼同样走 paintSkinAssets（映射表在 data/assets.js） */
paintSkinAssets('zhulin');
paintSkinAssets('weilu');
paintSkinAssets('skyland');
paintSkinAssets('chunsheng');
paintSkinAssets('paperstage');
paintSkinAssets('shengxia');
paintSkinAssets('qiufen');
paintSkinAssets('poster');
paintSkinAssets('mirror');
paintSkinAssets('enamel');
onSkinApplied((id) => paintSkinAssets(id));
/* v1.10.2：入场遮罩层的生命周期。
   皮肤切换时重新计时，播完即由 CSS 依据 data-intro-done 彻底 display:none。
   不依赖动画终态 —— 春声的电平条曾因 fill-mode:both 停在亮态而残留在首页。 */
onSkinApplied((id) => markIntroDone(id));
/* v1.16.0：皮肤主题 BGM —— 切肤即换曲（首次手势后才真正出声） */
onSkinApplied((id) => onSkinForAudio(id));
/* 超级皮肤首页舞台：换肤到某套且正停在首页时挂上，换走或进游戏时摘掉。
   v1.8.0：竹林 / 晴空 / 春季共用同一套判定。 */
const HERO_BY_SKIN = {
  zhulin:   { id:'zlinHero', cls:'zh-on' },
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
/* 晴空 hero 的两张图不进 KEYS（只有它有），单独挂：
   一张是整屏的拱廊背景，一张是站进去的人物立绘。 */
function paintHeroScene(){
  /* 首页：整屏拱廊 + 人物 */
  const hall = document.getElementById('shHall');
  if(hall && HERO_BG.skyland) hall.style.backgroundImage = `url("${HERO_BG.skyland}")`;
  const ch = document.getElementById('shChar');
  if(ch && HERO_IMG.skyland) ch.style.backgroundImage = `url("${HERO_IMG.skyland}")`;
  /* 春季首页：晨光空场、透明人物背影与一小枝早春白花 */
  const csHall = document.getElementById('csHall');
  if(csHall && HERO_BG.chunsheng) csHall.style.backgroundImage = `url("${HERO_BG.chunsheng}")`;
  const csFigure = document.getElementById('csFigure');
  if(csFigure && HERO_IMG.chunsheng) csFigure.style.backgroundImage = `url("${HERO_IMG.chunsheng}")`;
  const psBackdrop = document.getElementById('psBackdrop');
  if(psBackdrop && HERO_BG.paperstage) psBackdrop.style.backgroundImage = `url("${HERO_BG.paperstage}")`;
  const psFigure = document.getElementById('psFigure');
  if(psFigure && HERO_IMG.paperstage) psFigure.style.backgroundImage = `url("${HERO_IMG.paperstage}")`;
  /* 夏季首页：整屏日光游乐园 + 走入园区的人物。
     摩天轮、彩旗、日光晕走 STAGE_MAP（它们都是通用键），这里只补两张专属图。 */
  const sxSky = document.getElementById('sxSky');
  if(sxSky && HERO_BG.shengxia) sxSky.style.backgroundImage = `url("${HERO_BG.shengxia}")`;
  const sxFigure = document.getElementById('sxFigure');
  if(sxFigure && HERO_IMG.shengxia) sxFigure.style.backgroundImage = `url("${HERO_IMG.shengxia}")`;
  /* 秋分首页：整屏斜阳钟表铺 + 工作台前的背影。
     挂钟墙、齿轮、夜光晕、怀表链走 STAGE_MAP（都是通用键），
     这里只补两张专属图。 */
  const qfHall = document.getElementById('qfHall');
  if(qfHall && HERO_BG.qiufen) qfHall.style.backgroundImage = `url("${HERO_BG.qiufen}")`;
  const qfFigure = document.getElementById('qfFigure');
  if(qfFigure && HERO_IMG.qiufen) qfFigure.style.backgroundImage = `url("${HERO_IMG.qiufen}")`;
  /* 构成宣言首页：整屏招贴底（程序化纸纹）。
     人物层已按用户决定移除——几何组/色块矩阵/斜线束接管右下主视觉。 */
  const poSheet = document.getElementById('poSheet');
  if(poSheet && HERO_BG.poster) poSheet.style.backgroundImage = `url("${HERO_BG.poster}")`;
  /* 镜中残局首页：整屏玻璃棋厅（HERO_BG 注入 miHall）。
     远景雾网/倒影/悬浮盘/棋罐走 STAGE_MAP（都是通用键），这里只补整屏一张。 */
  const miHall = document.getElementById('miHall');
  if(miHall && HERO_BG.mirror) miHall.style.backgroundImage = `url("${HERO_BG.mirror}")`;
  /* 珐琅万象首页：整屏景泰蓝釉板（HERO_BG 注入 enHall）。
     缠枝远景/开光主体/金丝前景走 STAGE_MAP（都是通用键），这里只补整屏一张。 */
  const enHall = document.getElementById('enHall');
  if(enHall && HERO_BG.enamel) enHall.style.backgroundImage = `url("${HERO_BG.enamel}")`;
  /* 游戏内：用抽卡横幅那张全景（bg_main）当整屏背景。
     首页是拱廊（走进去的空镜），游戏内是全景（退后一步看整个世界），
     两张图各管一段，语义上正好衔接。 */
  const ghall = document.getElementById('skHall');
  const main = SKIN_IMG.skyland && SKIN_IMG.skyland.bg_main;
  if(ghall && main) ghall.style.backgroundImage = `url("${main}")`;
}
paintHeroScene();
onSkinApplied(syncZlinStage);
window.addEventListener('load', syncZlinStage);
const gachaBtn = document.getElementById('btnZlGacha');
if (gachaBtn) gachaBtn.onclick = openZlGacha;

/* ══════════ 4. 启动（顺序与 v1.6.0 一致） ══════════ */
initOnAir();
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

/* v1.16.0：音频坞（音量/开关）+ 首帧尝试挂当前皮肤 BGM */
initAudioDock();
onSkinForAudio(mut.saveData?.skin || document.documentElement.dataset.skin || 'neon');
window.addEventListener('pointerdown', () => unlockAudio(), { once:true });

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
