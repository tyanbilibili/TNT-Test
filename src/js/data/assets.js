/* data/assets.js
   竹林幽语皮肤素材
   —— v1.6.1 架构重构：从内联 base64 剥离为独立 WebP 文件

   原先 8 张图以 base64 内联在 JS 里（942 KB），导致：
     · 首屏 HTML 体积过大，手机上解析慢
     · 图片无法被浏览器缓存、无法懒加载
   现在改为独立文件，用 import.meta.url 解析路径，
   无论页面部署在根目录还是 GitHub Pages 子路径下都能正确加载。
*/

const BASE = new URL('../../assets/skins/', import.meta.url);

/** 素材键 → 绝对 URL */
export const ZLIN_IMG = {
  bg_forest: new URL('bg_forest.webp', BASE).href,
  bg_main:   new URL('bg_main.webp',   BASE).href,
  bg_mtn:    new URL('bg_mtn.webp',    BASE).href,
  deco_bam:  new URL('deco_bam.webp',  BASE).href,
  fig_hero:  new URL('fig_hero.webp',  BASE).href,
  fx_ink:    new URL('fx_ink.webp',    BASE).href,
  fx_moon:   new URL('fx_moon.webp',   BASE).href,
  fx_seal:   new URL('fx_seal.webp',   BASE).href,
};
