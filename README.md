# 时代少年团 · 经纪人模拟器（TNTmanagerSimulator）

偶像养成模拟游戏。扮演经纪人，为 7 名成员安排 30 天档期，兼顾赚钱、涨粉、训练与休息，按五维评分结算评级。

> **架构**：v1.6.1 起多文件（ES Modules + 独立 CSS/资源），不再产出单文件 HTML。  
> **当前版本 v1.21.0** · 全面深度优化（排位/传承/公司成长解耦、局内断点自动存档、实时预估与快捷排班、成员定位与宿敌舞台战 2.0、按需懒加载）。

[快速开始](#快速开始) · [v1.18.0 玩法指南](#v1180-玩法指南) · [版本摘要](#版本说明摘要) · [开发交接](#交接导读先读这些)

---

## 快速开始

```bash
npm run dev          # 或 node scripts/serve.js
# 打开 http://localhost:8080
```

- 零依赖、无构建；ES Modules **必须 http**，不能 `file://`。
- 外部依赖仅 CDN 的 `html2canvas`（截图战绩）。
- 存档：`localStorage` 键 `tst_save_v1`；清缓存会丢，请用「存档与战绩」导出备份，或开 **☁️ 云存档**（面板内注册/登录，进度上云、换设备续玩）。

---

## 玩法概要

- **核心循环**：每天 7 档（单人特训 3 档），排满结算 → 次日；30 天结算。
- **五维评分**：名气 30 · 实力 20 · 状态 10 · 粉丝 20 · 财富 20；再叠经纪人评分修正，封顶 100。  
  评级：S ≥ 90 · A ≥ 75 · B ≥ 60 · C ≥ 40 · D < 40。
- **系统**：档期连排消耗 / 特性保密 / 113 事件 / 12 天气 / 投资 / 基建 / 周目标 / 商业 / 贷款 / 医院 / **周榜对战（舞台指令战）**。
- **💎 钻石**：局外货币；结算 + 每日登录；皮肤商店与卡池。
- **🎨 皮肤**：18 套，纯外观；**🀄 卡池**：12 💎/抽，十池各自累计。竹林幽语、纸上剧场、钟鸣秋分、开播前七秒为 **1.2% / 第 150 抽保底**，其余六池仍为 **4% / 第 80 抽保底**。已累计未中抽数保留。

- **🎖️ 单机段位**：30 天团体模式、困难默认难度或更难且不带生涯传承时计入；每小段 `0~1000` 分，升降段后回到 `500`。难度参数只提高段位分收益，不改变本局数值。每日挑战每天只取最高分，同一分享码只计首次。

- **🏢 公司成长**：段位晋升获得经营许可点，投入运营、艺人发展、品牌风险三棵树；逐步解锁专职助理、成员心声事件链、高级委托、品牌合同事件链、挑战变异和下一季开局优势。首页每日挑战栏的「公司」入口可查看与升级。

---

## v1.18.0 玩法指南

### 玩法入口

- **首页 → 经纪人委托与分享码**。展开后可选短局、30 天赛季，或粘贴分享码开局。
- **游戏内 → 今日运势**。接下本周团综，查看委托进度，提前排练或指定周榜阵容。
- **右下角 📬**。登录云存档后可查阅通知，符合条件的钻石附件可领取入账。

### 团综制作与巡演轮换

接下团综后先选「固定搭档」或「轮换小队」，再到「演出」里排试拍。固定搭档让试拍推荐组合一起出演，可提高成片品质。轮换小队让更多成员参与正片，可提高播出时的涨粉收益。正片至少要分两天拍摄，播出前还要完成一次团综宣发。播出日按品质结算收入和涨粉。档期紧张时可以改期一次，最多两天，也可以用已拍素材播出报酬较低的特辑。

国际巡演每周以首场两人以上的演出为基准。后续在不同日期出发、派出至少两名首站未登台的成员时，这些成员各获 2,500 粉丝。每周最多触发一次。

### 周榜备战

周初公布本周场地和主题。可手动指定最多三位成员，空位按表现补齐。至少一位出战成员完成主题要求的声乐或舞蹈训练，队伍即可抵消一次全力失败造成的过劳。赛前可以切换是否参赛。

### 经纪人委托

委托目标均以第 7 天收工为期限，也可以带进 30 天赛季。

| 委托 | 短局 | 交付条件 |
|---|---:|---|
| 巡演救火 | 7 天 | 在不同日期完成两站国际巡演，每站至少两人 |
| 团综首季 | 9 天 | 完成一次正片播出，七人都参与正片，播出前完成宣发 |
| 专辑冲刺 | 10 天 | 发行品质至少 55 的专辑，余下几天可收取长尾收益 |

每日挑战固定种子并轮换委托。完成当日委托并结算本局，可领取该挑战日的钻石奖励。新版 `TNT2` 分享码记录种子、难度、局长和委托，输入框也支持旧版 `TNT1` 种子挑战码。

---

## 交接导读（先读这些）

| 顺序 | 读什么 | 为什么 |
|---|---|---|
| 1 | 下方「当前状态」 | 查看当前版本、历史稳定版和卡池清单 |
| 2 | **「⚠️ 事故复盘」** | 最贵的一课：改共享结构会崩全部皮肤 |
| 3 | **「工作流：加一套超级皮肤」** | 加皮肤/改首页前的硬性流程（含素材途径选择） |
| 4 | 「代码结构」 | 知道什么能依赖什么 |
| 5 | 「修改指南」 | 常见改动的文件路径 |

### 动代码前三条自检

1. **要改的文件是不是多套皮肤共用的？**  
   `index.html` 首页结构、`home.js` 卡片 DOM、`gacha.js` 渲染函数 —— **都是，不能改**。
2. **新 CSS 是否每条都带 `[data-skin="xxx"]` 前缀？**  
   跑作用域审计，结果必须是 `越界规则: 0`。
3. **验证能否抓到「其他皮肤被改坏」？**  
   至少跑：全部皮肤 `direct`（结构探针）+ 越界规则数；涉及位置重排再补方向断言。

---

## 当前状态（v1.21.0）

| 项 | 状态 |
|---|---|
| 历史稳定版 | **v1.6.2**（四季系列 · 冬） |
| 当前开发版 | **v1.21.0**（全面深度优化） |
| 皮肤总数 | **18 套** = 2 免费 + 6 直购付费 + 10 卡池限定 |
| 卡池 | 10 个并列常驻：竹林 · 围炉 · 天穹 · 初声 · 纸境 · 晴日 · 更点 · 拼版 · 珐琅 · **待播信号** |
| CSS / JS | 26 个 CSS · 59 个 ES Module |
| 音频 | 18 套独立 BGM + 13 个 SFX（`scripts/build-soundtrack.py` / `scripts/build-audio.py`） |

### 十套超级皮肤速览（卡池限定）

| 皮肤 | id | 文件 | 特点 |
|---|---|---|---|
| 竹林幽语 | `zhulin` | `12-zhulin.css` | 幽篁手卷、案头排班、朱印揭卷，`tone:'ink'` |
| 围炉听雪 | `weilu` | `14-weilu.css` | 水墨雪夜，暗色炉火 |
| 行于天穹之下 | `skyland` | `15-skyland.css` | 明亮幻想，`tone:'bright'` |
| 春声先至 | `chunsheng` | `16-chunsheng.css` | 晨雾试音，`tone:'dawn'` |
| 纸上剧场 | `paperstage` | `17-paperstage.css` | 立体纸雕，`tone:'craft'` |
| 盛夏环游 | `shengxia` | `18-shengxia.css` | 日光游乐园，`tone:'solar'` |
| 钟鸣秋分 | `qiufen` | `19-qiufen.css` | 斜阳钟表铺，`tone:'chrono'` |
| 构成宣言 | `poster` | `20-poster.css` | 构成招贴，`tone:'print'` |
| **珐琅万象** | `enamel` | **`22-enamel.css`** | **掐丝点釉，`tone:'enamel'`（v1.14.0）** |
| **开播前七秒** | `onair` | `25-onair.css` | 深夜导播台、双路预监、节目单和播出存档，`tone:'broadcast'` |

「开播前七秒」从「皮肤卡池 → 待播信号」获得。该皮肤的专属视图通过切肤钩子挂载，切走时移除；主视觉与局内监视墙用两张专属 WebP，不走水墨舞台素材包。`npm run verify:onair` 可验证抽取、装备、恢复、切换信号及排班状态。

「竹林幽语」重制沿用原皮肤 ID 与拥有状态。新画面由本地生成的竹林与竹径搭配原剑客插画；首页、运行手记、结算和抽卡的视觉相互衔接。两套新增视图（竹林、导播）均随切肤挂载和撤下。

**镜中残局 `mirror`（v1.13.0）已于 v1.14.0 降级为 200 💎 直购**（非卡池、非 `super`）；舞台/入场/粒子视觉层保留。

### 常见任务入口

| 任务 | 看哪里 |
|---|---|
| 加一套卡池限定皮肤 | 「工作流」六步 |
| 改首页布局（任何皮肤） | 「修改指南」→ 首页；用 CSS 重排，不改结构 |
| 查皮肤为什么坏 | 「事故复盘」→ 两条契约 |
| 部署 | GitHub Pages（见下） |

---

## 工作流：加一套超级皮肤（不影响其他皮肤）

> 核心原则：**能改的只有「你的」；共享结构一个字节都不动。**  
> 详细事故案例见文末「⚠️ 事故复盘」。

### 五层隔离

```
L5 素材   src/assets/skins/<id>/     ← 新目录，零影响
L4 样式   src/css/1X-<id>.css        ← 随便写，全程带前缀
L3 专属JS src/js/ui/spark-<id>.js    ← 新建文件，不改现有逻辑
── 以上是你的 ──
L2 数据表 data/{skins,gacha-pool,…}  ← 只「追加一项」
L1 共享结构 index.html / home.js DOM ← 绝对不动
```

### Step 0 · 摸清契约（30 分钟）

```bash
rg -n "htitle-wrap|idol-strip|mode-grid|home-opts|home-foot" src/css/
rg -n "mode-card > |mode-card>|> \.mode-" src/css/
rg -n "grid-column|grid-row|:first-child|nth-child" src/css/12-zhulin.css src/css/14-weilu.css
```

记下结果 = 本次不能碰的东西。

### Step 1 · 素材（L5）

```
src/assets/skins/<skinId>/
  bg_main / bg_mtn / bg_forest / deco / fig_hero / fx_ink / fx_moon / fx_seal   ← 8 键引擎约定
  hero_hall / fig_char   ← 专属可选，不进 KEYS
```

- 前 8 键名必须同名（`data/assets.js` 的 `KEYS`），否则 404。
- 专属素材单独进 `HERO_IMG` / `HERO_BG`，勿并进 `packOf()`。

#### 美术素材的生成途径选择

| 途径 | 质量 | 成本 / 速度 | 适用 | 注意 |
|---|---|---|---|---|
| **chickener**（外部 GPT 生图） | **最高** | 用户额外付费；按次计费 | 本地 SD 多次仍偏题/崩构图时的兜底 | 先问用户是否愿意付费再调用 |
| **本地 SD**（如 anything-v5） | 尚可 | 免费；较慢；**容易偏题** | 有具体物象的场景图（殿宇、铺面、全景） | 固定 seed + 负向词 + 多次重试；构图以「左字右画」留白 |
| **程序化**（Pillow/SVG/CSS） | 精确但偏「图解感」 | 快；可复现 | **纯光效、纹章、金丝几何、透明底 fx_*** | **超级皮肤应尽量避免全部程序化**；光晕用 `(1-d)^1.35`，勿过陡 |

**推荐顺序**：本地 SD 出场景 → 程序化补 `fx_*`/`deco` → 仍不理想再考虑 chickener（先确认付费）。  
fx 与纹章**不要**交给 SD：透明底不可靠，光晕/符号 SD 画不准。

### Step 2 · 数据表（L2）：只追加

```js
// data/skins.js —— tone 用全新值，禁止复用 light
{ id:'enamel', name:'珐琅万象', price:0, tone:'enamel', tag:'珐琅限定',
  gachaOnly:true, super:true, pv:{...} }

// data/gacha-pools.js —— 非季节用 badge，不填 season
{ id:'enamel', name:'珐琅卡池', skin:'enamel', cost:12, rate:0.04, pity:80,
  badge:'珐琅限定', banner:{...}, assets:'enamel', rewards:[...] }

// data/assets.js —— SKIN_IMG / STAGE_MAP / SKIN_FX / HERO_BG 各加一项
// index.html —— 只追加自己的 #enamelGate / #enamelHero / #enamelBg
```

### Step 3 · 专属 JS（L3）

新建 `spark-<id>.js`，导出 `createXxxSparks(ctx, getSize)`；`fx.js` **只加一个 else-if 转发**。

粒子必须走 `getParticleBudget()`；`skins.js` 标 `super:true`。

### Step 4 · 样式（L4）：唯一允许重排的地方

- 每条规则带 `[data-skin="xxx"]`；例外仅卡池演出 `#zlPullStage[data-pool="xxx"]`。
- 换布局用 `grid-column` / `grid-row` / 伪元素，**不改 DOM**。
- 覆盖共享 `display`/`grid-template` 时要连同盖（注意 `!important` 与层叠顺序）。
- 浅底必做可读性校准；清背景时同时清 `backdrop-filter`。
- 入场：独立顶层遮罩 + `skin-gates.js` 登记秒数；只动 opacity/mask/stroke，**不动**舞台层 `transform`。

### Step 5 · 验收：覆盖全部皮肤

```bash
node scripts/verify-super-skins.cjs
```

| 层 | 断言 |
|---|---|
| 结构 | 卡片数=3、`:scope > .mode-name` 存在、无 JS 报错 |
| 方向/溢出 | 桌面与 390px 手机横向溢出 ≤2px |
| 隔离 | CSS 越界规则=0 |
| 素材 | 8+ 专属键存在、无 404 |
| 动效 | 抽帧无 ≥1s 静止（可选） |

### Step 6 · 收尾

- [ ] 全部皮肤截图无回归  
- [ ] README「版本说明 / 代码结构 / 文件清单 / 修改指南」同步  
- [ ] 首页更新公告补版本条目  
- [ ] 游戏内版本号（`fx.js` 底栏 `vtag`）同步  

### 一页速查

```
能做：新 CSS/JS/素材目录；数据表追加；CSS 重排首页；追加自己的舞台 DOM
不能改：.home-inner 子结构顺序；.mode-card 内部层级；共享渲染函数；
        无前缀 CSS；复用 light tone；只验收自己的皮肤
```

---

## 游戏内邮箱

管理后台（运维方）可以向玩家发邮件/公告，玩家在游戏里点右下角 **📬** 查看。
有未读时会显示红色数字角标，刷新间隔 60 秒，切回前台立即刷新。

**涉及文件**

| 文件 | 作用 |
|---|---|
| `src/js/persist/gmMail.js` | 邮箱全部逻辑与样式（悬浮按钮、列表、详情、领取），零依赖，样式运行时注入，不污染现有 CSS |
| `index.html` | 在 `main.js` 之前以普通 `<script>` 引入 `gmMail.js` |
| `src/js/main.js` | 末尾第 6 节调用 `GMMail.init(...)`，接三件事 |

**接入方式（main.js 末尾）**

```js
if (window.GMMail) {
  window.GMMail.init({
    gameId: 'tnt-manager',   // 服务端按它过滤；空 gameId 的邮件是全服邮件
    getToken: () => localStorage.getItem('cloud_save_token'),  // 复用云存档登录态
    onClaim: (items) => {
      // 领取附件后把道具写进存档
      // 本作只有钻石是跨局货币，名称匹配「钻石/宝石/gem/diamond」即入账
      return true;
    },
  });
}
```

**注意事项**

- **必须先登录云存档**才能看邮箱（复用同一个 token），未登录时面板会提示去登录。
- `onClaim` 的返回值会体现到提示文案上；返回 `true` 表示已成功入账。
- 邮箱请求失败（断网 / token 过期）一律**静默**，不影响游戏本身。
- 调试时可覆盖接口地址，不必改代码：
  ```js
  window.__GAME_SAVE_API__ = 'http://127.0.0.1:18090';  // 走 SSH 隧道时
  ```

**服务端接口**（都在 `save-api.tyan-hnu.cn`，需要玩家 token）

| 接口 | 说明 |
|---|---|
| `GET /api/gm/inbox?gameId=xxx` | 收件箱列表，返回 `items` 与未读数 `unread` |
| `POST /api/gm/inbox/{id}/read` | 标记已读 |
| `POST /api/gm/inbox/{id}/claim` | 领取附件（每封只能领一次，重复领取返回 409） |


## 代码结构

```text
index.html                 静态页面、样式与脚本入口
src/css/                   基础样式、皮肤与玩法界面
src/js/
  main.js                  初始化顺序 + window 挂载
  core/                    store / util / infra
  data/                    游戏配置，包括活动、委托、挑战、皮肤与卡池
  game/                    排班、结算、团综制作、周榜备战、资产、事件与抽卡
  persist/                 save / cloudSave / cloudPanel（☁️ 云存档）/ gmMail（📬 游戏内邮箱）
  ui/                      首页、玩法界面、皮肤与特效
src/assets/skins/<id>/     每套限定皮肤同名 WebP
scripts/
  serve.js                 本地开发服务器
  verify-super-skins.cjs   全皮肤结构/资源/作用域/截图回归
  build-*-assets.py        各皮肤素材生成
```

**依赖方向**（单向）：

```
main.js → ui/ game/ persist/ → core/ data/
```

| 层 | 职责 | 约束 |
|---|---|---|
| `data/` | 纯数据 | 不导入业务模块 |
| `core/` | 基础设施与 mut | 不导入 game/ui |
| `game/` | 玩法 | 不改 DOM |
| `ui/` | 界面 | 可读写 mut、可调 game |
| `persist/` | 存档 | 只依赖 core/data |

### 关键约定（精简）

1. 预估与实战共用 `settleMemberSlot`（`stable` 跳过随机）。  
2. 随机走 `gameRng`，同种子可复现。  
3. 成员特性效果保密。  
4. **皮肤只碰 CSS 变量与自有舞台**，零数值影响。  
5. **共享 DOM 是合同**——换布局只用 CSS 重排。  
6. 新皮肤 CSS 全程前缀；卡池演出跟池走。  
7. `super:true` 必须接 `getParticleBudget()`。  
8. 可变状态集中在 `mut`。  
9. 新 tone 继承 0 条旧浅色补丁，可读性在本皮肤 CSS 显式补齐。

---

## 修改指南（常见路径）

| 想改什么 | 改哪里 |
|---|---|
| 成员初始属性 | `data/members.js` |
| 活动收益/消耗 | `data/activities.js` + `core/util.js` `drainMultOf` |
| 事件库 | `data/events.js` |
| 评分权重 | `game/settle.js` `computeScore` |
| 皮肤表/价格 | `data/skins.js` |
| 卡池配置 | `data/gacha-pools.js` |
| 素材路径/舞台映射/演出配色 | `data/assets.js` |
| 超级皮肤配色/舞台 | `src/css/1X-<id>.css` |
| 粒子 | `src/js/ui/spark-<id>.js` + `fx.js` 转发 |
| 入场秒数 | `ui/skin-gates.js` |
| 钻石产出 | `persist/save.js` `calcGems` |
| ☁️ 云存档（注册/登录/同步/冲突对比） | `persist/cloudPanel.js` + `persist/cloudSave.js`（UI 在「存档与战绩」面板 `#cloudSection`） |
| 对战难度 | `game/battle.js` `battleOppCards` / 指令与曝光 |
| 团综制作与巡演轮换 | `game/operations.js`、`data/activities.js`、`ui/operations.js` |
| 周榜预告、选人、排练 | `game/stage-plan.js`、`data/battle.js`、`ui/operations.js` |
| 委托配置与分享码 | `data/commissions.js`、`data/challenge.js` |
| 发版版本号 | `package.json`、`src/js/data/index.js` 的 `GAME_VERSION` |
| 首页更新公告 | `index.html` `#updFold` |
| 素材生成 | `python scripts/build-<skin>-assets.py` |

### 改模块注意

1. 新可变状态 → `core/store.js` 的 `mut`。  
2. 内联 onclick → `main.js` 挂 `window`。  
3. 改 UI → `[data-skin]` 覆盖或 `onSkinApplied()`。  
4. 新文件 → `index.html` 加 `<link>`（CSS 顺序影响层叠）。  
5. 新皮肤 → 严格五层隔离；改完跑 `verify-super-skins.cjs`。

---

## 版本说明（摘要）

| 版本 | 定位 | 说明 |
|---|---|---|
| v1.2.1 | **玩法/数值唯一权威** | 逻辑以此为准 |
| v1.6.0 | 竹林幽语 | 首套卡池限定超级皮肤 |
| v1.6.2 | 围炉听雪 | 四季启动；卡池数据驱动；历史稳定版 |
| v1.7–1.11 | 天穹/春/纸/夏/秋 | 引擎解耦 STAGE_MAP/SKIN_FX；入场动画体系 |
| v1.12.0 | 构成宣言 | 首个平面型；全 0 圆角 |
| v1.13.0 | 镜中残局 | 棋局意象；`tone:'glass'` |
| v1.14.0 | 珐琅万象 | 掐丝点釉；`tone:'enamel'`；镜中残局改 200💎 直购 |
| v1.15.0 | **舞台指令战** | **周榜对战重做：指令/曝光/气势取代拼点；微随机 0~2；六指令全上；识破亮牌+指令；曝光每场重置** |
| **v1.16.0** | **全面进化** | **12 套主题 BGM + 指令战 SFX；结算复盘/建议/生涯；成员羁绊；内容矩阵；每日挑战与分享码；对战赛季积分；玩法单测+冒烟** |
| v1.17.0 | 云存档重做 | 「存档与战绩」内注册登录、立即同步、结算后自动同步、冲突对比 |
| **v1.18.0** | **团综制作与经纪人委托** | 跨日团综、固定搭档与轮换、巡演轮换奖励、周榜备战、三种委托、每日挑战及新版分享码、游戏内邮箱 |
| **v1.19.0** | **开播前七秒** | 导播主题超级皮肤、待播信号池、可切换双路预监、档期提示灯、播出存档和专属 BGM |
| **v1.20.0** | **幽篁重开卷** | 竹林幽语重制、四个限定池调整为 1.2% 与第 150 抽保底、全 18 套专属 BGM 重写 |
| **v1.21.0** | **全面深度优化** | 排位纯净开关与精确同步结算、全量存档云同步、局内断点自动存档与无刷新切页、第 1 档起实时预估预警与快捷排班、成员定位/特性揭秘/双人连携/作品企划/宿敌舞台战 2.0、皮肤与截图按需懒加载 |

> v1.2.3 擅自改过大量玩法数值，**只可作视觉参考，不可作玩法参考**。

---

## ⚠️ 事故复盘：一次「重做首页」如何搞崩全部皮肤

> v1.7.1 开发中：为天穹改了 `index.html` 首页结构与 `home.js` 卡片 DOM，**10 套皮肤全部崩掉**。

**根因**：改的是**共享契约**，不是自己的资产。

- `.home-inner` 是纵向/grid，子元素按 DOM 顺序进栅格 → 多包一层 `.hy-stage` 后，其他皮肤的 `grid-column` **选择器仍匹配，但上下文没了**。
- `.mode-card > .mode-name` 直接子选择器 → 包进 `.mode-head` 后匹配不到。

**教训**：

1. **共享文件 = 合同**。改前 grep 所有皮肤依赖（含 `>` 与顺序）；必须向后兼容或**根本不改结构**。  
2. **新皮肤的排版权限只在自己的 CSS 里**。用 `grid-area`/`order`/伪元素重排，结构零改动。  
3. **回归必须覆盖全部皮肤**，断言要能抓到结构与方向（`direct`、卡片数、溢出、可解释的失败不算有效断言）。

---

## 验证

| 命令 | 检查内容 |
|---|---|
| `npm test` | 数据规则、种子与分享码、团综播出及改期、巡演轮换、委托验收、周榜备战 |
| `npm run smoke` | 固定种子开局，排班并推进三天 |
| `npm run verify` | 皮肤结构、资源、样式作用域、卡池、入场与移动端布局 |
| `npm run verify:onair` | 待播信号卡池、开播前七秒装备与恢复、切肤隔离、横向溢出和档期状态 |
| `npm run verify:zhulin` | 四池概率文案、竹林解锁与流程、桌面和手机布局、切肤换曲与静音持久化 |

逻辑测试需要 Node.js 22.15 或更新版本。浏览器检查需要 Playwright 和脚本配置路径下的 Microsoft Edge。

### 配乐重建

曲名、播放音量及音色说明见 `src/js/data/audio.js`。每套皮肤的旋律、节拍与配器在 `scripts/build-soundtrack.py` 中以独立乐谱配置；循环混音保留跨段尾音。`npm run soundtrack` 重建全部 Ogg / MP3，或 `npm run soundtrack -- zhulin qiufen` 只重建指定曲目。生成需要 Python、NumPy 和 FFmpeg；网页游玩不需要安装这些工具。

---

## 部署到 GitHub Pages

1. 推到仓库 `main`  
2. Settings → Pages → Deploy from a branch → `main` / `/`  
3. 或启用 `.github/workflows/deploy.yml`（Source 选 GitHub Actions）

`.nojekyll` 已就位；资源均为相对路径，子路径部署可用。

---

## 文件清单（核心）

```
时代少年团经纪人模拟器/
├── README.md
├── index.html
├── package.json
├── scripts/
│   ├── serve.js
│   ├── verify-super-skins.cjs
│   └── build-*-assets.py
├── src/
│   ├── css/          基础样式、皮肤与玩法界面
│   ├── js/           数据、逻辑、界面与存档
│   └── assets/skins/ zhulin … mirror / enamel
└── 单html旧架构版本+历史文件留档/
```

---

## 已知事项

- v1.2.3 不可作玩法参考。  
- 皮肤纯外观，不影响数值。  
- 单人特训下「专职助理」不可用。  
- 无限模式运营超过 5 天才出现「结算本局」。  
- 历史版本的详细长文（各皮肤逐版设计说明、平衡调参全文）保留在 git 历史与 `单html旧架构版本+历史文件留档/`。
