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
  shengxia: packOf('shengxia'),
  qiufen: packOf('qiufen'),
  poster: packOf('poster'),
  mirror: packOf('mirror'),
  enamel: packOf('enamel'),
  // The broadcast skin uses a single banner/live feed, not the ink-stage pack.
  onair: { bg_main: new URL('onair/stage.webp', BASE).href },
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
  shengxia: {
    /* 游戏内：日光游乐园全景，前景叠彩旗与摩天轮 */
    sxBgPark:  'bg_main',
    sxBgFar:   'bg_mtn',
    sxBgMid:   'bg_forest',
    sxBgSun:   'fx_moon',
    sxBgFlags: 'deco',
    sxBgWheel: 'fig_hero',
    sxBgCrest: 'fx_seal',
    /* 首页 hero：整屏游乐园由 HERO_BG 单独注入，这里只放可动的前景层。
       摩天轮用 fig_hero（透明线稿）由 CSS 匀速旋转，
       彩旗用 deco，日光用 fx_moon —— 三者都不进 HERO_BG。 */
    sxFlags:   'deco',
    sxWheel:   'fig_hero',
    sxSun:     'fx_moon',
    sxCrest:   'fx_seal',
  },
  qiufen: {
    /* 游戏内：斜阳钟表铺——整屏 bg_main，挂钟墙、夜光晕、齿轮虚影叠层 */
    qfBgRoom:  'bg_main',
    qfBgMtn:   'bg_mtn',
    qfBgWall:  'bg_forest',
    qfBgGlow:  'fx_moon',
    qfBgGears: 'fx_ink',
    qfBgCrest: 'fx_seal',
    /* 首页 hero：整屏斜阳铺面由 HERO_BG 单独注入（qfHall 不进 STAGE_MAP，
       避免切肤时被通用映射覆盖为游戏内全景——同春声 csHall 的处理）。
       这里只放可动的前景层：挂钟墙、齿轮虚影、夜光晕、怀表链、印记。 */
    qfDialWall:'bg_forest',
    qfGears:   'fx_ink',
    qfLamp:    'fx_moon',
    qfChain:   'deco',
    qfCrest:   'fx_seal',
  },
  poster: {
    /* 游戏内：招贴底纹 + 标语水印 + 色块矩阵 + 几何形 + 套色错位层 */
    poBgSheet:  'bg_main',
    poBgSlogan: 'bg_mtn',
    poBgBlocks: 'bg_forest',
    poBgShapes: 'fig_hero',
    poBgGlitch: 'fx_ink',
    poBgCrest:  'fx_seal',
    /* 首页 hero：整屏招贴底由 HERO_BG 单独注入（poSheet 不进 STAGE_MAP，
       同 chunsheng/qfHall 的处理）。前景只放可动层：
       标语水印、几何组、色块矩阵、斜线束、编号章（人物层已移除）。 */
    poSlogan:   'bg_mtn',
    poShapes:   'fig_hero',
    poMatrix:   'bg_forest',
    poDiagonals:'deco',
    poCrest:    'fx_seal',
  },
  mirror: {
    /* 游戏内：悬浮棋盘全景打底 + 远景雾网 + 倒影「另一局棋」+ 主体悬浮盘
       + 棋罐前景 + 冷光晕 + 镜面裂纹徽章 */
    miBgBoard:  'bg_main',
    miBgFar:    'bg_mtn',
    miBgMirror: 'bg_forest',
    miBgHero:   'fig_hero',
    miBgDeco:   'deco',
    miBgGlow:   'fx_moon',
    miBgCrest:  'fx_seal',
    /* 首页 hero：整屏棋厅由 HERO_BG 单独注入（miHall 不进 STAGE_MAP，
       同 chunsheng csHall / poster poSheet 的处理，避免切肤时被通用映射覆盖）。
       这里只放可动的前景层。 */
    miHMtn:     'bg_mtn',
    miHMirror:  'bg_forest',
    miHBoard:   'fig_hero',
    miHDeco:    'deco',
    miHLamp:    'fx_moon',
    miHCrest:   'fx_seal',
  },
  enamel: {
    /* 游戏内：珐琅釉板全景打底 + 缠枝远景 + 开光主体 + 金丝前景 + 光晕 + 徽章 */
    enBgPlate:  'bg_main',
    enBgMtn:    'bg_mtn',
    enBgForest: 'bg_forest',
    enBgHero:   'fig_hero',
    enBgDeco:   'deco',
    enBgGlow:   'fx_moon',
    enBgCrest:  'fx_seal',
    /* 首页 hero：整屏釉板由 HERO_BG 单独注入（enHall 不进 STAGE_MAP，
       同 chunsheng/qfHall/miHall 的处理）。这里只放可动前景层。 */
    enHMtn:     'bg_mtn',
    enHForest:  'bg_forest',
    enHHero:    'fig_hero',
    enHDeco:    'deco',
    enHGlow:    'fx_moon',
    enHCrest:   'fx_seal',
  },
};

/* ══════ 首页 hero 立绘 ══════
   人物立绘不进 KEYS：它只有部分皮肤有，若并进 packOf()，
   没有立绘的皮肤目录会 404。单独一张表，按需取。 */
export const HERO_IMG = {
  skyland: new URL('fig_char.webp', new URL('skyland/', BASE)).href,
  chunsheng: new URL('fig_char.webp', new URL('chunsheng/', BASE)).href,
  paperstage: new URL('fig_char.webp', new URL('paperstage/', BASE)).href,
  shengxia: new URL('fig_char.webp', new URL('shengxia/', BASE)).href,
  qiufen: new URL('fig_char.webp', new URL('qiufen/', BASE)).href,
};

/** 整屏大厅背景（v1.7.1：一点透视的白玉拱廊，替换掉旧的浮空岛贴片）
    首页与游戏内舞台共用同一张，只是压暗/裁切方式不同。 */
export const HERO_BG = {
  skyland: new URL('hero_hall.webp', new URL('skyland/', BASE)).href,
  chunsheng: new URL('hero_hall.webp', new URL('chunsheng/', BASE)).href,
  paperstage: new URL('hero_hall.webp', new URL('paperstage/', BASE)).href,
  shengxia: new URL('hero_hall.webp', new URL('shengxia/', BASE)).href,
  qiufen: new URL('hero_hall.webp', new URL('qiufen/', BASE)).href,
  poster: new URL('hero_hall.webp', new URL('poster/', BASE)).href,
  mirror: new URL('hero_hall.webp', new URL('mirror/', BASE)).href,
  enamel: new URL('hero_hall.webp', new URL('enamel/', BASE)).href,
};


/* ══════ 卡池演出配色 ══════
   burst() 原先用 pool.id === 'weilu' 判断暖冷两色。同样提成数据。 */
export const SKIN_FX = {
  zhulin:  { warm:'rgba(196,74,54,1)',  cold:'rgba(12,14,14,1)',  warmRate:0.22 },
  weilu:   { warm:'rgba(217,118,47,1)', cold:'rgba(86,126,151,1)', warmRate:0.30 },
  skyland: { warm:'rgba(232,180,74,1)', cold:'rgba(120,186,246,1)', warmRate:0.34 },
  chunsheng:{ warm:'rgba(210,160,74,1)', cold:'rgba(54,184,170,1)', warmRate:0.38 },
  paperstage:{ warm:'rgba(190,105,65,1)', cold:'rgba(49,105,99,1)', warmRate:0.52 },
  /* 夏日：落日橙为暖、汽水青为冷；暖色占比高，抽卡演出更像彩纸喷发 */
  shengxia:  { warm:'rgba(255,106,61,1)', cold:'rgba(22,184,196,1)', warmRate:0.58 },
  /* 秋分：黄铜金为暖（齿轮与斜阳）、夜光绿为冷（暗底刻度发光）；
     暖色略占优，抽卡演出像金属屑与夜光同时迸发 */
  qiufen:    { warm:'rgba(176,128,56,1)', cold:'rgba(159,232,112,1)', warmRate:0.42 },
  /* 拼版：正红为暖、钴蓝为冷，1:1 各半——抽卡演出就是三原色色块飞溅 */
  poster:    { warm:'rgba(226,49,39,1)',  cold:'rgba(31,79,216,1)',  warmRate:0.5 },
  /* 镜中残局：残金为暖（命中与强调才见金）、霜白青为冷（玻璃反光）；
     暖色占比很低——抽卡演出像黑白棋子迸溅中偶见一点残金 */
  mirror:    { warm:'rgba(201,164,92,1)', cold:'rgba(214,230,246,1)', warmRate:0.18 },
  /* 珐琅万象：鎏金为暖（金丝与流光）、松绿/胭脂为冷釉色；
     暖色略占优——抽卡演出像金屑与釉点同时迸发 */
  enamel:    { warm:'rgba(201,162,39,1)', cold:'rgba(47,122,110,1)', warmRate:0.46 },
};

/* 向后兼容：v1.6.0 的调用点仍引用 ZLIN_IMG */
export const ZLIN_IMG = SKIN_IMG.zhulin;
