/* data/assets.js
   限定皮肤素材路径
   —— v1.6.1：从内联 base64 剥离为独立 WebP 文件
   —— v1.6.2：按皮肤分包，一套皮肤一个目录、同一组键名，引擎可通用
   —— v1.7.0：新增 STAGE_MAP / HERO_IMG / SKIN_FX，取消引擎里的二元判断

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

   引擎（gacha.js 的 paintSkinAssets / burst）原先用
     skinId === 'weilu' ? {...} : {...}
   这种二元判断来区分两套皮肤。加第三套会变成嵌套三元，
   所以 v1.7.0 把「舞台元素 → 素材键」的映射提到这里，成为数据。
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
  skyland: packOf('skyland'),
  chunsheng: packOf('chunsheng'),
  paperstage: packOf('paperstage'),
};

export const ASSET_KEYS = KEYS;

/* ══════ 舞台元素 → 素材键 映射 ══════
   每个皮肤一张表：页面里某个 DOM id 该填哪张素材。
   gacha.js 的 paintSkinAssets() 直接查这张表，不再 if/else。

   注意：表里的键是「页面 DOM id」，值是 SKIN_IMG 里的素材键。
   新增皮肤 = 加一项，引擎零改动。 */
export const STAGE_MAP = {
  zhulin: {
    zlMtn:    'bg_mtn',
    zlForest: 'bg_forest',
    zlMoon:   'fx_moon',
    zlBlot1:  'fx_ink',
    zlBlot2:  'fx_ink',
    zlBam1:   'deco',
    zlBam2:   'deco',
    zlBam3:   'deco',
  },
  weilu: {
    wlMtn:    'bg_mtn',
    wlForest: 'bg_forest',
    wlHouse:  'fig_hero',
    wlLamp:   'fx_moon',
    wlInk1:   'fx_ink',
    wlDeco1:  'deco',
    wlDeco2:  'deco',
    wlDeco3:  'deco',
  },
  skyland: {
    /* 游戏内舞台 */
    skMtn:    'bg_mtn',
    skCloudMid: 'bg_forest',
    /* 游戏内整屏背景用 bg_main（抽卡横幅那张全景），由 main.js 单独铺 */
    skHalo:   'fx_moon',
    skSpark:  'fx_ink',
    skRibbon1:'deco',
    skRibbon2:'deco',
    skCrest:  'fx_seal',
    /* 首页 hero（共用同一批 URL，浏览器直接命中缓存，不增加请求） */
    shMtn:    'bg_mtn',
    shCloud:  'bg_forest',
    shHalo:   'fx_moon',
    shCrest:  'fx_seal',
    shSpark:  'fx_ink',
  },
  chunsheng: {
    /* 游戏内舞台：从控制室回望晨光中的试音厅 */
    csBgRoom:   'bg_main',
    csBgPanel:  'bg_forest',
    csBgGlow:   'fx_moon',
    csBgWave:   'fx_ink',
    csBgCrest:  'fx_seal',
    csBgBranch: 'deco',
    /* 首页 hero 的整屏空场由 HERO_BG 单独注入；
       csHall 不放进 STAGE_MAP，避免切肤时被通用映射覆盖为游戏内全景。 */
    csBranch:   'deco',
    csCrest:    'fx_seal',
  },
  paperstage: {
    /* 游戏内纸雕舞台 */
    psBgRoom:   'bg_main',
    psBgPanel:  'bg_forest',
    psBgGlow:   'fx_moon',
    psBgScraps: 'fx_ink',
    psBgCrest:  'fx_seal',
    /* 首页折页舞台 */
    psLayerMtn: 'bg_mtn',
    psLayerMid: 'bg_forest',
    psArch:     'deco',
    psCrest:    'fx_seal',
  },
};

/* ══════ 首页 hero 立绘 ══════
   人物立绘不进 KEYS：它只有部分皮肤有，若并进 packOf()，
   没有立绘的皮肤目录会 404。单独一张表，按需取。 */
export const HERO_IMG = {
  skyland: new URL('fig_char.webp', new URL('skyland/', BASE)).href,
  chunsheng: new URL('fig_char.webp', new URL('chunsheng/', BASE)).href,
  paperstage: new URL('fig_char.webp', new URL('paperstage/', BASE)).href,
};

/** 整屏大厅背景（v1.7.1：一点透视的白玉拱廊，替换掉旧的浮空岛贴片）
    首页与游戏内舞台共用同一张，只是压暗/裁切方式不同。 */
export const HERO_BG = {
  skyland: new URL('hero_hall.webp', new URL('skyland/', BASE)).href,
  chunsheng: new URL('hero_hall.webp', new URL('chunsheng/', BASE)).href,
  paperstage: new URL('hero_hall.webp', new URL('paperstage/', BASE)).href,
};


/* ══════ 卡池演出配色 ══════
   burst() 原先用 pool.id === 'weilu' 判断暖冷两色。同样提成数据。 */
export const SKIN_FX = {
  zhulin:  { warm:'rgba(196,74,54,1)',  cold:'rgba(12,14,14,1)',  warmRate:0.22 },
  weilu:   { warm:'rgba(217,118,47,1)', cold:'rgba(86,126,151,1)', warmRate:0.30 },
  skyland: { warm:'rgba(232,180,74,1)', cold:'rgba(120,186,246,1)', warmRate:0.34 },
  chunsheng:{ warm:'rgba(210,160,74,1)', cold:'rgba(54,184,170,1)', warmRate:0.38 },
  paperstage:{ warm:'rgba(190,105,65,1)', cold:'rgba(49,105,99,1)', warmRate:0.52 },
};

/* 向后兼容：v1.6.0 的调用点仍引用 ZLIN_IMG */
export const ZLIN_IMG = SKIN_IMG.zhulin;
