/* ui/particle-budget.js
   超级皮肤在竖屏下的统一粒子预算。

   手机竖屏的主要瓶颈不是粒子计算本身，而是大画布填充率、径向渐变、
   多层发光和低频事件叠加。因此这里同时降低：
     · 画布 backing-store 分辨率
     · 常驻粒子数量
     · 事件粒子频率与同时存活上限

   新增超级皮肤时，在 data/skins.js 标记 super:true，并让粒子模块使用
   getParticleBudget()。fx.js 的通用兜底粒子也会自动按同一预算降档。
*/
import { SKIN_BY_ID, SKINS } from '../data/skins.js';

export const SUPER_SKIN_IDS = Object.freeze(
  SKINS.filter(skin => skin.super === true).map(skin => skin.id)
);

export function isSuperSkin(skinId){
  return SKIN_BY_ID[skinId]?.super === true;
}

export function getParticleBudget(width, height, options = {}){
  const W = Math.max(1, Number(width) || 1);
  const H = Math.max(1, Number(height) || 1);
  const portrait = H > W;
  const narrow = W < 640;
  const reducedMotion = options.reducedMotion === true;

  /* 竖屏比普通窄屏再减一档；横屏窄屏只做温和收缩。 */
  const density = reducedMotion ? 0.20 : portrait ? 0.44 : narrow ? 0.78 : 1;
  const eventScale = reducedMotion ? 2.4 : portrait ? 1.65 : 1;
  const dprLimit = reducedMotion ? 1 : portrait ? 1.25 : 2;

  return {
    portrait,
    narrow,
    reducedMotion,
    density,
    eventScale,
    dprLimit,
    count(base, minimum = 2){
      return Math.max(minimum, Math.round(base * density));
    },
    max(base, minimum = 1){
      const factor = reducedMotion ? 0.25 : portrait ? 0.55 : 1;
      return Math.max(minimum, Math.round(base * factor));
    },
    interval(min, max){
      return [min * eventScale, max * eventScale];
    },
  };
}
