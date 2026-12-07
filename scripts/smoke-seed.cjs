/* scripts/smoke-seed.cjs
   种子开局冒烟测试（固定种子 → 推进 3 天 → 断言状态健康）

   运行：node scripts/smoke-seed.cjs
   依赖：playwright（与 scripts/verify-super-skins.cjs 相同，本机 Edge 路径）
   端口：8098（避免与 verify 脚本的 8097 冲突）

   流程：
     1. 起静态服务器（复用 verify-super-skins.cjs 的 startServer 结构）
     2. Playwright + Edge 打开首页
     3. 注入固定种子：往 #seedInput 写入 'SMKTEST1' 后点首张模式卡，
        走真实 startGame(days, coins, mode, seedArg()) 路径
        （src/js/ui/home.js seedArg → textToSeed；main.js 未把 startGame 挂到
         window，所以用 UI 触发，与玩家操作一致）
     4. 快速推进 3 天：
        - window.quickRest()  填满当日全部档期（真实入口）
        - window.executeDay() + play.skipDay() 同一 tick 内执行，
          跳过结算动画（skipDay 未挂 window，动态 import 真实模块）
        - 若日终弹出突发事件（settleDayEnd 60% 概率走 openChoiceEvent），
          自动点 #evX / #evDone 关闭 → closeResult/closeEventDirect → finalizeDay
     5. 断言：无 pageerror；state.day 由 1 → 4；coins/fans 均为有限数
     6. 截图 artifacts/smoke/
*/

'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 8098;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const SEED_TEXT = 'SMKTEST1';          // 固定种子文本（maxlength=8 以内）
const DAYS_TO_ADVANCE = 3;             // day 1 → 4（不足一周，不触发周榜对战）

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function startServer() {
  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent(req.url.split('?')[0]);
    const filePath = path.join(ROOT, urlPath === '/' ? 'index.html' : urlPath);
    if (!filePath.startsWith(ROOT)) {
      res.writeHead(403).end('Forbidden');
      return;
    }
    fs.readFile(filePath, (error, body) => {
      if (error) {
        res.writeHead(404).end('Not found');
        return;
      }
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      res.end(body);
    });
  });
  return new Promise(resolve => server.listen(PORT, '127.0.0.1', () => resolve(server)));
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

/* 页面内读取运行时 state（与应用共用同一模块实例：同一 URL 的动态 import 命中缓存） */
async function readState(page) {
  return page.evaluate(async () => {
    const { state, MEMBERS } = await import('/src/js/core/store.js');
    const totalFans = MEMBERS.reduce((s, m) => s + (Number.isFinite(m.fans) ? m.fans : NaN), 0);
    return {
      day: state.day,
      coins: state.coins,
      debt: state.debt,
      seed: state.seed,
      over: state.over,
      executing: state.executing,
      eventOpen: state.eventOpen,
      totalFans,
      /* startGame 会把 #game 的 inline display 设为 'block'（初始为空字符串） */
      gameVisible: document.getElementById('game')?.style.display === 'block',
    };
  });
}

/* 推进一天：填档 → 执行 → 跳过动画 → 等 day 递增（期间自动关事件弹窗） */
async function advanceOneDay(page, expectDay) {
  await page.evaluate(() => {
    window.quickRest();          // 一键把空档填成休息（真实入口，费用 0）
    window.executeDay();         // 构建当日结算时间轴
    /* 同一 tick 内同步跑完剩余步骤，等价 skipDay（未挂 window，动态 import） */
    return import('/src/js/game/play.js').then(play => play.skipDay());
  });

  const deadline = Date.now() + 10000;
  let last = null;
  while (Date.now() < deadline) {
    last = await readState(page);
    if (last.day >= expectDay) return last;
    if (last.over) break;
    /* 日终 60% 概率改走突发事件：点掉弹窗 → closeResult/closeEventDirect → finalizeDay */
    if (last.eventOpen) {
      await page.evaluate(() => {
        const done = document.getElementById('evDone');
        if (done) { done.click(); return; }
        const x = document.getElementById('evX');
        if (x) x.click();
      });
    }
    await page.waitForTimeout(80);
  }
  throw new Error(`等待第 ${expectDay} 天结算超时，最后状态: ${JSON.stringify(last)}`);
}

async function run() {
  const artifactDir = path.join(ROOT, 'artifacts', 'smoke');
  fs.mkdirSync(artifactDir, { recursive: true });

  const server = await startServer();
  let browser;

  try {
    browser = await chromium.launch({ headless: true, executablePath: EDGE });
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));

    await page.goto(ORIGIN, { waitUntil: 'networkidle' });

    /* ── 关新手教程 + 注入固定种子 ── */
    await page.evaluate((seedText) => {
      const mut = window.__TNT.mut;
      /* 存档次数 ≥1 → main.js 不再自动弹教程；同时关掉进行中的教程状态 */
      mut.saveData.count = Math.max(1, mut.saveData.count || 0);
      mut.tutActive = false;
      mut.tutPending = false;
      mut.tutStep = 0;
      document.getElementById('tutRoot')?.remove();
      document.querySelectorAll('.gtoast').forEach(node => node.remove());
      const seedInput = document.getElementById('seedInput');
      if (!seedInput) throw new Error('页面缺少 #seedInput，无法注入种子');
      seedInput.value = seedText;
    }, SEED_TEXT);

    /* ── 点首张模式卡开局（内部 seedArg() 读取 #seedInput） ── */
    await page.evaluate(() => {
      const card = document.querySelector('#modeGrid > .mode-card');
      if (!card) throw new Error('首页缺少模式卡 #modeGrid > .mode-card');
      card.click();
    });

    /* 等待进入游戏界面 */
    {
      const deadline = Date.now() + 10000;
      let started = null;
      while (Date.now() < deadline) {
        started = await readState(page);
        if (started.gameVisible) break;
        await page.waitForTimeout(100);
      }
      assert(started && started.gameVisible, `开局超时，最后状态: ${JSON.stringify(started)}`);
    }

    /* ── 断言种子注入生效（页面内 textToSeed 与应用同源同公式） ── */
    const boot = await page.evaluate(async (seedText) => {
      const { textToSeed, seedToText } = await import('/src/js/core/util.js');
      const { state } = await import('/src/js/core/store.js');
      return {
        expected: textToSeed(seedText),
        actual: state.seed,
        label: seedToText(state.seed),
        day: state.day,
        coins: state.coins,
        totalFans: (await import('/src/js/core/store.js')).MEMBERS.reduce((s, m) => s + m.fans, 0),
      };
    }, SEED_TEXT);
    assert(boot.actual === boot.expected,
      `种子未按预期注入: 期望 ${boot.expected}，实际 ${boot.actual}`);
    assert(boot.day === 1, `开局应为第 1 天，实际 ${boot.day}`);
    assert(Number.isFinite(boot.coins), `开局 coins 应为有限数，实际 ${boot.coins}`);
    assert(Number.isFinite(boot.totalFans) && boot.totalFans > 0,
      `开局 fans 应为正有限数，实际 ${boot.totalFans}`);
    console.log(`🎲 固定种子 ${SEED_TEXT} → ${boot.label}（${boot.actual}），开局第 1 天 ✓`);

    await page.screenshot({ path: path.join(artifactDir, 'seed-day01.png'), fullPage: true });

    /* ── 快速推进 3 天 ── */
    for (let i = 1; i <= DAYS_TO_ADVANCE; i++) {
      const expectDay = 1 + i;
      const st = await advanceOneDay(page, expectDay);
      console.log(`  ▶ 推进至第 ${st.day} 天 ✓（coins=${st.coins}，fans=${st.totalFans}）`);
      await page.waitForTimeout(120);
    }

    /* ── 终态断言 ── */
    const final = await readState(page);
    assert(final.day === 1 + DAYS_TO_ADVANCE,
      `结束时 day 应为 ${1 + DAYS_TO_ADVANCE}，实际 ${final.day}`);
    assert(Number.isFinite(final.coins), `coins 应为有限数，实际 ${final.coins}`);
    assert(Number.isFinite(final.totalFans) && final.totalFans > 0,
      `fans 应为正有限数，实际 ${final.totalFans}`);
    assert(Number.isFinite(final.debt), `debt 应为有限数，实际 ${final.debt}`);
    assert(final.over === false, '3 天内不应触发破产/终局');
    assert(pageErrors.length === 0,
      `出现 ${pageErrors.length} 个 pageerror:\n  ${pageErrors.join('\n  ')}`);

    await page.screenshot({ path: path.join(artifactDir, 'seed-day04.png'), fullPage: true });

    console.log(`\n✅ 种子冒烟通过：day ${boot.day}→${final.day}，` +
      `coins=${final.coins}，fans=${final.totalFans}，无 pageerror`);
    console.log(`📸 截图已保存到 ${artifactDir}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    server.close();
  }
}

run().catch(err => {
  console.error('\n❌ 种子冒烟失败：', err.message);
  process.exitCode = 1;
});
