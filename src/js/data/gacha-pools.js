/* data/gacha-pools.js
   限定卡池配置表（v1.6.2）
   —— 纯数据表：不导入任何业务模块

   背景：v1.6.0 的「幽篁卡池」把池参数（12 💎 / 4% / 80 保底 / 奖励池）
   全部写死在 game/gacha.js 里。四季系列要开四个池，若继续照抄，
   一份卡池逻辑会变成四份复制粘贴。这里把「一个池是什么」抽成一行数据，
   game/gacha.js 只负责「怎么抽」。

   新增一个池 = 往这张表里加一项 + 一份素材 + 一套 CSS，不动引擎。
*/

/* 每个池的非命中补偿。id 仅用于展示，目前不参与库存计算。 */
const COMMON_REWARDS = [
  { id:'gems',  name:'钻石 ×2', ico:'💎', addGems:2, tag:'补偿' },
];

export const GACHA_POOLS = [
  {
    id:'zhulin',
    name:'竹林卡池',
    emoji:'🎋',
    skin:'zhulin',            // 命中时解锁的皮肤 id（见 data/skins.js）
    cost:12, rate:0.012, pity:150,
    /* v1.11.0：竹林幽语是水墨武侠、四季系列之前的老池，不占季节名分。
       「秋」让给四季系列 · 钟鸣秋分，竹林改用独立角标 badge（用户拍板），
       切池条渲染 badge 优先于 season，两个「秋限定」并列的冲突由此消除。 */
    badge:'水墨限定',
    banner:{
      tag:'幽篁小筑 / 水墨限定',
      name:'竹林幽语',
      desc:'一纸开卷，满山风声。',
      accent:'#B23A2A',
    },
    /* 素材键（见 data/assets.js 的 SKIN_IMG） */
    assets:'zhulin',
    rewards:[
      ...COMMON_REWARDS,
      { id:'seal',  name:'朱印 ×1', ico:'印', tag:'素材' },
      { id:'paper', name:'宣纸 ×1', ico:'📜', tag:'素材' },
    ],
  },
  {
    id:'weilu',
    name:'围炉卡池',
    emoji:'🏮',
    skin:'weilu',
    cost:12, rate:0.04, pity:80,
    season:'冬',
    banner:{
      tag:'四 季 限 定 · 冬',
      name:'围 炉 听 雪',
      desc:'水墨雪夜 · 雪白墨夜 · 炉火为唯一暖源',
      accent:'#D9762F',
    },
    assets:'weilu',
    rewards:[
      ...COMMON_REWARDS,
      { id:'pine',  name:'松枝 ×1', ico:'🌲', tag:'素材' },
      { id:'letter',name:'雪笺 ×1', ico:'✉️', tag:'素材' },
    ],
  },
  {
    id:'skyland',
    name:'天穹卡池',
    emoji:'🕊️',
    skin:'skyland',
    cost:12, rate:0.04, pity:80,
    /* 不是四季系列：用 badge 给独立角标，不填 season。
       切池条渲染时 badge 优先于 «season + 限定»。 */
    badge:'天空限定',
    banner:{
      tag:'天 空 限 定',
      name:'行于天穹之下',
      desc:'蔚蓝金辉 · 白玉拱廊 · 逆光而行',
      accent:'#2E7CF6',
    },
    assets:'skyland',
    rewards:[
      ...COMMON_REWARDS,
      { id:'feather', name:'白羽 ×1', ico:'🕊️', tag:'素材' },
      { id:'crest',   name:'徽记 ×1', ico:'✦',  tag:'素材' },
    ],
  },
  {
    id:'chunsheng',
    name:'初声卡池',
    emoji:'🎚️',
    skin:'chunsheng',
    cost:12, rate:0.04, pity:80,
    season:'春',
    banner:{
      tag:'四 季 限 定 · 春',
      name:'春 声 先 至',
      desc:'晨雾试音 · 未暖先声 · 第一版春天',
      accent:'#D2A04A',
    },
    assets:'chunsheng',
    rewards:[
      ...COMMON_REWARDS,
      { id:'wave', name:'声纹 ×1', ico:'∿', tag:'素材' },
      { id:'take', name:'场记拍 ×1', ico:'▣', tag:'素材' },
    ],
  },
  {
    id:'paperstage',
    name:'纸境卡池',
    emoji:'🎭',
    skin:'paperstage',
    cost:12, rate:0.012, pity:150,
    badge:'剧场限定',
    banner:{
      tag:'剧 场 限 定',
      name:'纸 上 剧 场',
      desc:'立体纸雕 · 折页成台 · 一页一世界',
      accent:'#9F3A32',
    },
    assets:'paperstage',
    rewards:[
      ...COMMON_REWARDS,
      { id:'cardstock', name:'卡纸 ×1', ico:'▤', tag:'素材' },
      { id:'ticket', name:'戏票 ×1', ico:'🎟️', tag:'素材' },
    ],
  },
  {
    id:'shengxia',
    name:'晴日卡池',
    emoji:'🎡',
    skin:'shengxia',
    cost:12, rate:0.04, pity:80,
    season:'夏',
    banner:{
      tag:'四 季 限 定 · 夏',
      name:'盛 夏 环 游',
      desc:'日光游园 · 环形动线 · 一路走亮',
      accent:'#FF6A3D',
    },
    assets:'shengxia',
    rewards:[
      ...COMMON_REWARDS,
      { id:'soda',  name:'汽水 ×1', ico:'🥤', tag:'素材' },
      { id:'voucher',name:'彩券 ×1', ico:'🎫', tag:'素材' },
    ],
  },
  {
    /* v1.11.0 四季系列 · 秋：钟鸣秋分。
       「更点」= 时刻，报时主题与钟表铺媒介呼应；池参数与其余六池并列常驻。 */
    id:'qiufen',
    name:'更点卡池',
    emoji:'⏱️',
    skin:'qiufen',
    cost:12, rate:0.012, pity:150,
    season:'秋',
    banner:{
      tag:'四 季 限 定 · 秋',
      name:'钟 鸣 秋 分',
      desc:'斜阳钟表铺 · 昼夜平分 · 每一刻都被校准',
      accent:'#B08038',
    },
    assets:'qiufen',
    rewards:[
      ...COMMON_REWARDS,
      { id:'gear', name:'齿轮 ×1', ico:'⚙️', tag:'素材' },
      { id:'mainspring', name:'发条 ×1', ico:'🌀', tag:'素材' },
    ],
  },
  {
    /* v1.12.0 拼版卡池：构成宣言（非季节限定，用 badge 不填 season）。 */
    id:'poster',
    name:'拼版卡池',
    emoji:'🧩',
    skin:'poster',
    cost:12, rate:0.04, pity:80,
    badge:'构成限定',
    banner:{
      tag:'构 成 限 定',
      name:'构 成 宣 言',
      desc:'三原色纪律 · 斜切栅格 · 拒绝纵深',
      accent:'#E23127',
    },
    assets:'poster',
    rewards:[
      ...COMMON_REWARDS,
      { id:'plate', name:'印版 ×1', ico:'▦', tag:'素材' },
      { id:'ink',   name:'油墨 ×1', ico:'🎨', tag:'素材' },
    ],
  },
  {
    /* v1.14.0 珐琅卡池：珐琅万象（非季节限定，badge 不填 season）。
       镜中残局同版本移出卡池、改为 200 💎 直购（见 data/skins.js）。 */
    id:'enamel',
    name:'珐琅卡池',
    emoji:'🪡',
    skin:'enamel',
    cost:12, rate:0.04, pity:80,
    badge:'珐琅限定',
    banner:{
      tag:'珐 琅 限 定',
      name:'珐 琅 万 象',
      desc:'掐丝点釉 · 金丝格里的天地 · 流光只在釉面',
      accent:'#C9A227',
    },
    assets:'enamel',
    rewards:[
      ...COMMON_REWARDS,
      { id:'goldwire', name:'金丝 ×1', ico:'〰', tag:'素材' },
      { id:'enamelglaze', name:'釉料 ×1', ico:'釉', tag:'素材' },
    ],
  },
  {
    id:'onair', name:'待播信号卡池', emoji:'📡', skin:'onair',
    cost:12, rate:0.012, pity:150, badge:'导播限定',
    banner:{ tag:'TX–07  /  导播限定', name:'开播前七秒', desc:'观众看到舞台。你看到舞台亮起之前。', accent:'#7da1ff' },
    assets:'onair',
    rewards:[...COMMON_REWARDS,
      { id:'tapereel', name:'母带 ×1', ico:'◉', tag:'素材' },
      { id:'cuesheet', name:'提示单 ×1', ico:'▤', tag:'素材' },
    ],
  },
];

export const POOL_BY_ID = GACHA_POOLS.reduce((o,p)=>{ o[p.id] = p; return o; }, {});

/* 池 id → 存档键。存档里 pools 用池 id 做键，便于将来增减池。 */
export const poolState = (sd, poolId) => {
  if(!sd.pools) sd.pools = {};
  if(!sd.pools[poolId]) sd.pools[poolId] = { pulls:0, pity:0 };
  const s = sd.pools[poolId];
  if(typeof s.pulls !== 'number' || !isFinite(s.pulls) || s.pulls < 0) s.pulls = 0;
  if(typeof s.pity  !== 'number' || !isFinite(s.pity)  || s.pity  < 0) s.pity  = 0;
  return s;
};
