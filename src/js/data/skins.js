/* data/skins.js
   皮肤表
   —— v1.6.1 架构重构从单文件拆出，逻辑与 v1.6.0 一致
*/
/* ===== 主题 / 难度控制（v1.0.1） ===== */
/* ═══════ v1.4.0 皮肤系统 ═══════
   每套皮肤声明固定的明暗（tone），选中皮肤即同时切换配色与明暗。
   data-skin 承载该皮肤的变量覆盖，data-tone 供所有「浅色微调」规则复用。 */
export const SKIN_GROUPS = [
  { id:'all',       label:'全部' },
  { id:'editorial', label:'架构重制' },
  { id:'season',    label:'四季系列' },
  { id:'craft',     label:'媒介工艺' },
  { id:'classic',   label:'经典基础' },
];

export const SKINS = [
  { id:'neon',    name:'舞台霓虹', emoji:'🌙', price:0,   tone:'dark',  group:'classic', desc:'粉紫青霓虹 · 暗底',  tag:'免费',
    pv:{ bg:'#0A0712', bg2:'#120C1F', ink:'#F3EEFB', accent:'#FF4D9D', accent2:'#38E8E0', sub:'#7C7194' } },
  { id:'cream',   name:'温柔奶油', emoji:'🍰', price:0,   tone:'light', group:'classic', desc:'米白暖调 · 浅底',    tag:'免费',
    pv:{ bg:'#FCF6EF', bg2:'#F6EDE4', ink:'#3E2F35', accent:'#F2786A', accent2:'#5EBFB6', sub:'#A9969E' } },
  { id:'sakura',  name:'樱花季',   emoji:'🌸', price:150, tone:'light', group:'classic', desc:'樱粉豆沙 · 柔光',    tag:'',
    pv:{ bg:'#FDF5F3', bg2:'#F8EAE6', ink:'#4A3038', accent:'#E86B8C', accent2:'#8BBFB2', sub:'#B08E97' } },
  { id:'ocean',   name:'深海电台', emoji:'🌊', price:150, tone:'dark',  group:'classic', desc:'靛蓝青绿 · 冷调',    tag:'',
    pv:{ bg:'#060D1A', bg2:'#0C1828', ink:'#E6F1FB', accent:'#3EC9D6', accent2:'#6E8FDC', sub:'#6B7F99' } },
  { id:'autumn',  name:'秋日丝绒', emoji:'🍂', price:150, tone:'dark',  group:'classic', desc:'焦糖酒红 · 暖调',    tag:'',
    pv:{ bg:'#150C0B', bg2:'#221311', ink:'#F7EBDD', accent:'#D9713C', accent2:'#C4596E', sub:'#8E7566' } },
  { id:'cyber',   name:'赛博舞台', emoji:'⚡', price:150, tone:'dark',  group:'classic', desc:'酸性绿电紫 · 高对比', tag:'',
    pv:{ bg:'#05070E', bg2:'#0B1020', ink:'#EAFBFF', accent:'#5CFFB0', accent2:'#A56BFF', sub:'#67738F' } },
  { id:'guofeng', name:'赛博国风', emoji:'🏮', price:150, tone:'dark',  group:'classic', desc:'朱红描金 · 暗底',    tag:'',
    pv:{ bg:'#120A0A', bg2:'#1E1010', ink:'#FBF2E2', accent:'#D9452F', accent2:'#E0B44A', sub:'#9C8375' } },
  /* v1.6.0 竹林幽语：限定超级皮肤，只能从卡池获得（price 设为 0 表示不可直接购买）
     ⚠️ tone 必须是 'ink'，不能是 'light'。
     历史上它写的是 'light'，于是继承了奶油皮肤那批硬编码的粉/青/紫/橙规则
     （约 60 条 [data-tone="light"] 覆盖），把「竹绿」整条色路盖死，
     四色体系里只剩黑白朱三色。给它一个独立的 tone 值，与奶油皮肤解耦。 */
  { id:'zhulin',  name:'竹林幽语', emoji:'🎋', price:0,   tone:'ink', group:'editorial', desc:'幽篁小筑 · 宣纸手卷与朱印', tag:'限定 · 卡池', gachaOnly:true, super:true,
    pv:{ bg:'#F4EFE2', bg2:'#E2DAC8', ink:'#171B1D', accent:'#B23A2A', accent2:'#5E8058', sub:'#4C565A' } },
  /* v1.6.2 围炉听雪：四季系列 · 冬。同样走卡池限定 */
  { id:'weilu',   name:'围炉听雪', emoji:'🏮', price:0,   tone:'dark',  group:'season', desc:'水墨雪夜 · 雪白墨夜炉火', tag:'四季 · 冬', gachaOnly:true, super:true,
    pv:{ bg:'#0B131B', bg2:'#111C26', ink:'#EDF5FB', accent:'#D9762F', accent2:'#7FA8C0', sub:'#7B91A3' } },
  /* v1.7.0 行于天穹之下：首套「非系列」超级皮肤。
     四季系列是「一浅一深」的节奏，它不属于任何季节——
     用 badge 字段给出独立角标，不复用 season（否则会给它安一个假季节）。 */
  { id:'skyland', name:'行于天穹之下', emoji:'🕊️', price:0,   tone:'bright', group:'craft', desc:'蔚蓝金辉 · 白玉拱廊', tag:'天空限定', gachaOnly:true, super:true,
    pv:{ bg:'#EAF4FF', bg2:'#DCEBFA', ink:'#20364F', accent:'#2E7CF6', accent2:'#E8B44A', sub:'#8FA6BE' } },
  /* v1.8.0 春声先至：四季系列 · 春。
     春被设计为「看见之前先听见」的清晨试音，不复用 light / bright。
     dawn 继承 0 条旧浅色补丁，可避免奶油皮肤的硬编码颜色污染。 */
  { id:'chunsheng', name:'春声先至', emoji:'🎚️', price:0, tone:'dawn', group:'season', desc:'晨雾试音 · 未暖先声', tag:'四季 · 春', gachaOnly:true, super:true,
    pv:{ bg:'#DDE6E2', bg2:'#C7D4D0', ink:'#172728', accent:'#D2A04A', accent2:'#36B8AA', sub:'#607471' } },
  /* v1.9.0 纸上剧场：首套非季节、非自然景观的「媒介世界」超级皮肤。
     纸既是空间、也是界面与动效载体；craft 色调继承 0 条旧规则。 */
  { id:'paperstage', name:'纸上剧场', emoji:'🎭', price:0, tone:'craft', group:'craft', desc:'立体纸雕 · 折页成台', tag:'剧场限定', gachaOnly:true, super:true,
    pv:{ bg:'#E6D4B6', bg2:'#C7A77E', ink:'#2D2321', accent:'#9F3A32', accent2:'#255953', sub:'#77645A' } },
  /* v1.10.0 盛夏环游：四季系列 · 夏。
     不做「蓝天大海沙滩」的风景明信片，而是一座从午后运转到黄昏的日光游乐园。
     视觉语法是「环线、弧线、放射线」，与水墨的风、雪夜的静、天穹的上升光区分开。
     solar 为全新 tone，继承 0 条旧浅色规则。 */
  { id:'shengxia', name:'盛夏环游', emoji:'🎡', price:0, tone:'solar', group:'season', desc:'日光游园 · 环形动线', tag:'四季 · 夏', gachaOnly:true, super:true,
    pv:{ bg:'#FFF4D6', bg2:'#F6E3B8', ink:'#15372F', accent:'#FF6A3D', accent2:'#16B8C4', sub:'#7C8A78' } },
  /* v1.11.0 钟鸣秋分：四季系列 · 秋。
     秋不做「落叶红黄」，而是秋分对时的钟表铺——把游戏本体的「时间管理」
     （7 档位 / 7 天考核 / 30 天赛程）升华成机制母题。
     明暗走亮调（斜阳室内），夜光绿双态：浅底用可读态 --accent，
     暗区（珐琅钟面 / 卡池演出）用发光态 --qf-glow，黄铜金做结构色。
     chrono 为全新 tone，继承 0 条旧浅色补丁，浅底可读性在 19-qiufen.css 显式补齐。 */
  { id:'qiufen', name:'钟鸣秋分', emoji:'🕰️', price:0, tone:'chrono', group:'season', desc:'斜阳钟表铺 · 夜光刻度', tag:'四季 · 秋', gachaOnly:true, super:true,
    pv:{ bg:'#F5EBD9', bg2:'#EBDCBE', ink:'#2A211A', accent:'#3E7A2B', accent2:'#B08038', sub:'#8A7660' } },
  /* v1.12.0 构成宣言：非季节「构成限定」，首个「平面型」超级皮肤。
     不是空间而是一张会动的构成主义招贴：浅纸底 + 炭黑粗框 + 三原色纪律，
     全 0 圆角 + 28° 斜切，动势是滑移 / 旋转对位 / 斜切 / 换版，与七套空间型全拉开。
     五角色分工：红=点睛 --accent，蓝=结构 --accent-2，黄=高亮 --gold，
     黑=文字 --ink，纸=底 --bg。tone 使用全新的 print，继承 0 条旧浅色补丁。 */
  { id:'poster', name:'构成宣言', emoji:'🧩', price:0, tone:'print', group:'craft', desc:'三原色纪律 · 斜切栅格', tag:'构成限定', gachaOnly:true, super:true,
    pv:{ bg:'#F4F1EA', bg2:'#E9E4D8', ink:'#17171A', accent:'#E23127', accent2:'#1F4FD8', sub:'#6B675E' } },
  /* v1.13.0 镜中残局：原「镜面限定」超级皮肤，v1.14.0 降级为钻石直购（200 💎）。
     舞台/入场/粒子等视觉层全部保留；仅摘掉 gachaOnly/super、改价并移出卡池。
     四色：曜黑 --bg / 玻璃青灰 --surface / 霜白 --ink / 残金 --accent（唯一暖色）。
     tone 使用全新的 glass，继承 0 条旧补丁，浅底可读性在 21-mirror.css 显式补齐。 */
  { id:'mirror', name:'镜中残局', emoji:'🪞', price:200, tone:'glass', group:'craft', desc:'玻璃棋局 · 倒影残局', tag:'直购',
    pv:{ bg:'#0B0D10', bg2:'#151A20', ink:'#E8EDF2', accent:'#C9A45C', accent2:'#8FA6BE', sub:'#5E6873' } },
  /* v1.14.0 珐琅万象：非季节「珐琅限定」，首个「工艺介质」中的宝石釉色皮肤。
     景泰蓝的每一个金丝格子里都掐着一小片天地；动势 = 工序（掐丝 → 点釉 → 流光）。
     纯视觉：颜色永不越出金丝，光泽只沿釉面流动——隐喻只做气质，零机制改动。
     四色：景泰蓝地 --bg / 鎏金 --accent / 松绿釉 --accent-2 / 胭脂釉 --pink / 素胎白 --ink。
     tone 使用全新的 enamel，继承 0 条旧补丁。 */
  { id:'enamel', name:'珐琅万象', emoji:'🪡', price:0, tone:'enamel', group:'craft', desc:'掐丝点釉 · 金丝格里的天地', tag:'珐琅限定', gachaOnly:true, super:true,
    pv:{ bg:'#0E1F33', bg2:'#152A42', ink:'#F2EDE3', accent:'#C9A227', accent2:'#2F7A6E', sub:'#7A8899' } },
  { id:'onair', name:'开播前七秒', emoji:'📡', price:0, tone:'broadcast', group:'editorial', desc:'深夜导播台 · 七路灯光等你下令', tag:'导播限定', gachaOnly:true, super:true,
    pv:{ bg:'#10141d', bg2:'#20293b', ink:'#f1f0e9', accent:'#7da1ff', accent2:'#ff655e', sub:'#a8b3c8' } },
];

export const SKIN_BY_ID = SKINS.reduce((o,k)=>{ o[k.id]=k; return o; }, {});
