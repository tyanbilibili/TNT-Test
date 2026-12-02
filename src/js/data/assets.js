/* data/assets.js
   限定皮肤素材路径
   —— v1.6.1：从内联 base64 剥离为独立 WebP 文件
   —— v1.6.2：按皮肤分包，一套皮肤一个目录、同一组键名，引擎可通用

   原先 8 张图以 base64 内联在 JS 里（942 KB），导致：
     · 首屏 HTML 体积过大，手机上解析慢
     · 图片无法被浏览器缓存、无法懒加载
   现在改为独立文件，用 import.meta.url 解析路径，
   无论页面部署在根目录还是 GitHub Pages 子路径下都能正确加载。

   目录约定（新增一套皮肤 = 新建一个同名目录 + 8 张同名文件）：
     src/assets/skins/<skinId>/bg_main.webp    卡池横幅主图
                              bg_mtn.webp     远景山脊 / 大景
                              bg_forest.webp  中景密林
                              deco.webp       前景装饰枝条
                              fig_hero.webp   主视觉（人物 / 屋舍）
                              fx_ink.webp     墨点 / 晕染
                              fx_moon.webp    光源晕（月 / 灯火）
                              fx_seal.webp    印章
*/

const BASE = new URL('../../assets/skins/', import.meta.url);

const KEYS = ['bg_main','bg_mtn','bg_forest','deco','fig_hero','fx_ink','fx_moon','fx_seal'];

/** 由皮肤 id 生成该皮肤整套素材的绝对 URL 表 */
function packOf(skinId){
  const dir = new URL(skinId + '/', BASE);
  const out = {};
  for(const k of KEYS) out[k] = new URL(k + '.webp', dir).href;
  return out;
}

/** 皮肤 id → { bg_main, bg_mtn, ... } 绝对 URL */
export const SKIN_IMG = {
  zhulin: packOf('zhulin'),
  weilu:  packOf('weilu'),
};

export const ASSET_KEYS = KEYS;

/* 向后兼容：v1.6.0 的调用点仍引用 ZLIN_IMG */
export const ZLIN_IMG = SKIN_IMG.zhulin;
