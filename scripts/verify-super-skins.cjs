const fs = require('fs');
const http = require('http');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 8097;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const EXPECTED_SKINS = [
  'neon', 'cream', 'sakura', 'ocean', 'autumn', 'cyber', 'guofeng',
  'zhulin', 'weilu', 'skyland', 'chunsheng', 'paperstage',
];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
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

async function run() {
  const artifactDir = path.join(ROOT, 'artifacts', 'spring-skin');
  fs.mkdirSync(artifactDir, { recursive: true });
  const server = await startServer();
  let browser;

  try {
    browser = await chromium.launch({
      headless: true,
      executablePath: EDGE,
    });
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
    });
    const pageErrors = [];
  const failedResponses = [];
    page.on('pageerror', error => pageErrors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400) failedResponses.push(`${response.status()} ${response.url()}`);
  });
    await page.goto(ORIGIN, { waitUntil: 'networkidle' });
    await page.evaluate(() => {
      window.__TNT.mut.saveData.count = Math.max(1, window.__TNT.mut.saveData.count || 0);
      document.getElementById('tutRoot')?.remove();
      document.querySelectorAll('.gtoast').forEach(node => node.remove());
      document.getElementById('home').style.display = '';
    });

    const modeCount = await page.locator('#modeGrid > .mode-card').count();
    assert(modeCount === 3, `首页模式卡应为 3 个，实际 ${modeCount}`);

    await page.evaluate(() => window.__TNT.applySkin('chunsheng'));
    await page.waitForTimeout(900);
    await page.evaluate(() => {
      document.querySelectorAll('.gtoast').forEach(node => node.remove());
    });

    const spring = await page.evaluate(() => ({
      skin: document.documentElement.dataset.skin,
      tone: document.documentElement.dataset.tone,
      heroDisplay: getComputedStyle(document.getElementById('chunHero') || document.body).display,
      title: document.querySelector('#chunHero .cs-vertical-title')?.textContent.trim() || '',
      heroStageImage: document.getElementById('csHall')?.style.backgroundImage || '',
      cardNames: [...document.querySelectorAll('#modeGrid > .mode-card > .mode-name')].map(el => el.textContent.trim()),
    }));
    assert(spring.skin === 'chunsheng', `未切换到 chunsheng，实际 ${spring.skin}`);
    assert(spring.tone === 'dawn', `春季皮肤应使用独立 dawn 色调，实际 ${spring.tone}`);
    assert(spring.heroDisplay !== 'none', '春季首页专属舞台未显示');
    assert(spring.title.includes('春声先至'), '春季首页缺少“春声先至”标题标识');
    assert(spring.heroStageImage.includes('hero_hall.webp'), '春季首页误用了游戏内背景素材');
    assert(spring.cardNames.length === 3, '春季首页模式卡结构被破坏');

    await page.screenshot({
      path: path.join(artifactDir, 'home-desktop.png'),
      fullPage: true,
    });

    await page.setViewportSize({ width: 1366, height: 768 });
    await page.waitForTimeout(750);
    await page.screenshot({
      path: path.join(artifactDir, 'home-laptop.png'),
      fullPage: true,
    });

    await page.evaluate(() => {
      document.querySelector('#modeGrid > .mode-card')?.click();
    });
    await page.waitForTimeout(320);
    await page.screenshot({
      path: path.join(artifactDir, 'game-desktop.png'),
      fullPage: true,
    });
    await page.evaluate(() => {
      document.getElementById('game').style.display = 'none';
      document.getElementById('home').style.display = '';
      document.getElementById('chunHero')?.classList.add('chun-on');
      document.querySelectorAll('.gtoast').forEach(node => node.remove());
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(1200);
    const mobileLayout = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('#modeGrid > .mode-card')];
      const options = document.getElementById('diffRow');
      const gridStyle = getComputedStyle(document.getElementById('modeGrid'));
      return {
        cardHeights: cards.map(card => card.getBoundingClientRect().height),
        cardRects: cards.map(card => {
          const rect = card.getBoundingClientRect();
          const style = getComputedStyle(card);
          return {
            y: rect.y,
            height: rect.height,
            opacity: style.opacity,
            visibility: style.visibility,
            display: style.display,
          };
        }),
        gridHeight: document.getElementById('modeGrid').getBoundingClientRect().height,
        gridOpacity: gridStyle.opacity,
        gridAnimation: gridStyle.animationName,
        gridPlayState: gridStyle.animationPlayState,
        optionsHeight: options ? options.getBoundingClientRect().height : 0,
        homeHeight: document.getElementById('home').getBoundingClientRect().height,
        scrollHeight: document.documentElement.scrollHeight,
      };
    });
    assert(mobileLayout.cardHeights.every(height => height >= 60),
      `移动端模式卡被压扁: ${JSON.stringify(mobileLayout)}`);
    const portraitParticles = await page.evaluate(async () => {
      const spark = document.getElementById('sparkCanvas');
      const visibleRings = [...document.querySelectorAll('#chunHero .cs-sonar i')]
        .filter(node => getComputedStyle(node).display !== 'none').length;
      const budget = await import('/src/js/ui/particle-budget.js');
      return {
        canvasRatio: spark.width / spark.clientWidth,
        visibleRings,
        portraitCount: budget.getParticleBudget(390, 844).count(62, 8),
        landscapeCount: budget.getParticleBudget(844, 390).count(62, 8),
        portraitDpr: budget.getParticleBudget(390, 844).dprLimit,
        chunshengIsSuper: budget.isSuperSkin('chunsheng'),
        sakuraIsSuper: budget.isSuperSkin('sakura'),
        superSkinIds: budget.SUPER_SKIN_IDS,
      };
    });
    assert(portraitParticles.chunshengIsSuper === true, 'chunsheng 未标记为超级皮肤');
    assert(portraitParticles.sakuraIsSuper === false, '普通皮肤被误标为超级皮肤');
    assert(portraitParticles.portraitCount < portraitParticles.landscapeCount,
      `竖屏粒子预算未降低: ${JSON.stringify(portraitParticles)}`);
    assert(portraitParticles.canvasRatio <= portraitParticles.portraitDpr + 0.01,
      `竖屏粒子画布分辨率未降档: ${JSON.stringify(portraitParticles)}`);
    assert(portraitParticles.visibleRings === 1,
      `竖屏 CSS 声波应只保留 1 圈，实际 ${portraitParticles.visibleRings}`);
    assert(portraitParticles.superSkinIds.length === 5,
      `超级皮肤标记数量应为 5，实际 ${JSON.stringify(portraitParticles.superSkinIds)}`);

    const portraitRatios = {};
    for (const id of ['zhulin', 'weilu', 'skyland', 'chunsheng', 'paperstage']) {
      await page.evaluate(skinId => window.__TNT.applySkin(skinId), id);
      await page.waitForTimeout(120);
      portraitRatios[id] = await page.evaluate(() => {
        const canvas = document.getElementById('sparkCanvas');
        return canvas.width / canvas.clientWidth;
      });
    }
    assert(Object.values(portraitRatios).every(ratio => ratio <= 1.36),
      `超级皮肤竖屏画布分辨率未统一降档: ${JSON.stringify(portraitRatios)}`);
    await page.screenshot({
      path: path.join(artifactDir, 'home-mobile.png'),
      fullPage: true,
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => window.openGacha('chunsheng'));
    await page.waitForTimeout(250);
    const pool = await page.evaluate(() => ({
      tabCount: document.querySelectorAll('#zlGachaSheet [data-pool]').length,
      banner: document.querySelector('#zlGachaSheet .zl-banner-name')?.textContent.trim() || '',
      activeTab: document.querySelector('#zlGachaSheet .gp-tab.on')?.dataset.pool || '',
      bannerImage: document.getElementById('zlBannerImg')?.style.backgroundImage || '',
    }));
    assert(pool.tabCount === 5, `卡池数量应为 5，实际 ${pool.tabCount}`);
    assert(pool.activeTab === 'chunsheng', `初声卡池未选中，实际 ${pool.activeTab}`);
    assert(pool.banner.replace(/\s+/g, '').includes('春声先至'), `春季卡池横幅缺失，实际“${pool.banner}”`);
    assert(pool.bannerImage.includes('/chunsheng/'), '初声卡池未使用春季专属素材');
    await page.screenshot({
      path: path.join(artifactDir, 'gacha-desktop.png'),
      fullPage: true,
    });

    await page.evaluate(() => {
      document.getElementById('zlGachaOverlay')?.classList.remove('show');
      window.openSkinShop();
    });
    await page.waitForTimeout(150);
    const shopHasSpring = await page.locator('[data-skin-card="chunsheng"]').count();
    assert(shopHasSpring === 1, '皮肤商店未出现春声先至');
    await page.evaluate(() => document.getElementById('skinOverlay')?.classList.remove('show'));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => {
      document.getElementById('home').style.display = '';
      window.__TNT.applySkin('paperstage');
    });
    await page.waitForTimeout(2850);
    const paperBeforeMove = await page.evaluate(() => ({
      skin: document.documentElement.dataset.skin,
      tone: document.documentElement.dataset.tone,
      heroDisplay: getComputedStyle(document.getElementById('paperHero') || document.body).display,
      title: document.querySelector('#paperHero .ps-skin-title')?.textContent.trim() || '',
      heroStageImage: document.getElementById('psBackdrop')?.style.backgroundImage || '',
      layers: document.querySelectorAll('#paperHero .ps-layer').length,
      animatedLayers: [...document.querySelectorAll('#paperHero .ps-layer')]
        .filter(node => getComputedStyle(node).animationName !== 'none').length,
      coverDuration: getComputedStyle(document.querySelector('#paperHero .ps-cover')).animationDuration,
      backTransform: getComputedStyle(document.querySelector('#paperHero .ps-backdrop')).transform,
      px: getComputedStyle(document.documentElement).getPropertyValue('--ps-px').trim(),
      cardNames: [...document.querySelectorAll('#modeGrid > .mode-card > .mode-name')]
        .map(node => node.textContent.trim()),
    }));
    assert(paperBeforeMove.skin === 'paperstage', `未切换到 paperstage，实际 ${paperBeforeMove.skin}`);
    assert(paperBeforeMove.tone === 'craft', `纸上剧场应使用 craft 色调，实际 ${paperBeforeMove.tone}`);
    assert(paperBeforeMove.heroDisplay !== 'none', '纸上剧场首页舞台未显示');
    assert(paperBeforeMove.title.includes('纸上剧场'), '纸上剧场首页缺少标题标识');
    assert(paperBeforeMove.heroStageImage.includes('hero_hall.webp'), '纸上剧场首页误用了游戏内背景');
    assert(paperBeforeMove.layers >= 6, `纸上剧场折页层级不足，实际 ${paperBeforeMove.layers}`);
    assert(paperBeforeMove.animatedLayers >= 6, '纸上剧场折页入场动画未生效');
    assert(paperBeforeMove.coverDuration === '2.44s',
      `红色书封应放慢到 2.44s，实际 ${paperBeforeMove.coverDuration}`);
    assert(paperBeforeMove.cardNames.length === 3, '纸上剧场模式卡结构被破坏');

    await page.mouse.move(260, 680);
    await page.mouse.move(1190, 170, { steps: 5 });
    await page.waitForTimeout(180);
    const paperAfterMove = await page.evaluate(() => ({
      px: getComputedStyle(document.documentElement).getPropertyValue('--ps-px').trim(),
      py: getComputedStyle(document.documentElement).getPropertyValue('--ps-py').trim(),
      backTransform: getComputedStyle(document.querySelector('#paperHero .ps-backdrop')).transform,
    }));
    assert(paperAfterMove.px !== '' && paperAfterMove.px !== paperBeforeMove.px,
      `纸上剧场鼠标视差未响应: ${JSON.stringify({ paperBeforeMove, paperAfterMove })}`);
    assert(paperAfterMove.backTransform !== paperBeforeMove.backTransform,
      '纸上剧场视差变量未实际驱动舞台层');
    const stageGlowBefore = await page.evaluate(() => {
      const stage = document.querySelector('#paperHero .ps-stage');
      return Number(getComputedStyle(stage, '::after').opacity);
    });
    await page.locator('#modeGrid > .mode-card').first().hover();
    await page.waitForTimeout(620);
    const stageGlowAfter = await page.evaluate(() => {
      const stage = document.querySelector('#paperHero .ps-stage');
      return Number(getComputedStyle(stage, '::after').opacity);
    });
    assert(stageGlowAfter > stageGlowBefore,
      `纸上剧场模式悬停未点亮舞台: ${stageGlowBefore} -> ${stageGlowAfter}`);
    await page.screenshot({
      path: path.join(artifactDir, 'paperstage-home-desktop.png'),
      fullPage: true,
    });

    await page.evaluate(() => {
      document.querySelector('#modeGrid > .mode-card')?.click();
    });
    await page.waitForTimeout(320);
    await page.screenshot({
      path: path.join(artifactDir, 'paperstage-game-desktop.png'),
      fullPage: true,
    });
    await page.evaluate(() => {
      document.getElementById('game').style.display = 'none';
      document.getElementById('home').style.display = '';
      document.getElementById('paperHero')?.classList.add('paper-on');
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(1200);
    await page.screenshot({
      path: path.join(artifactDir, 'paperstage-home-mobile.png'),
      fullPage: true,
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => window.openGacha('paperstage'));
    await page.waitForTimeout(250);
    const paperPool = await page.evaluate(() => ({
      tabCount: document.querySelectorAll('#zlGachaSheet [data-pool]').length,
      banner: document.querySelector('#zlGachaSheet .zl-banner-name')?.textContent.trim() || '',
      activeTab: document.querySelector('#zlGachaSheet .gp-tab.on')?.dataset.pool || '',
      bannerImage: document.getElementById('zlBannerImg')?.style.backgroundImage || '',
    }));
    assert(paperPool.tabCount === 5, `卡池数量应为 5，实际 ${paperPool.tabCount}`);
    assert(paperPool.activeTab === 'paperstage', `纸境卡池未选中，实际 ${paperPool.activeTab}`);
    assert(paperPool.banner.replace(/\s+/g, '').includes('纸上剧场'),
      `纸上剧场卡池横幅缺失，实际“${paperPool.banner}”`);
    assert(paperPool.bannerImage.includes('/paperstage/'), '纸境卡池未使用专属素材');
    await page.screenshot({
      path: path.join(artifactDir, 'paperstage-gacha-desktop.png'),
      fullPage: true,
    });
    await page.evaluate(() => document.getElementById('zlGachaOverlay')?.classList.remove('show'));

    const regressionFailures = [];
    for (const skin of EXPECTED_SKINS) {
      await page.evaluate(id => {
        document.getElementById('zlGachaOverlay')?.classList.remove('show');
        document.getElementById('home').style.display = 'flex';
        window.__TNT.applySkin(id);
      }, skin);
      await page.waitForTimeout(60);
      const probe = await page.evaluate(() => ({
        count: document.querySelectorAll('#modeGrid > .mode-card').length,
        direct: [...document.querySelectorAll('#modeGrid > .mode-card')]
          .every(card => card.querySelector(':scope > .mode-name')),
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      }));
      if (probe.count !== 3 || !probe.direct || probe.overflow > 2) {
        regressionFailures.push({ skin, ...probe });
      }
    }
    assert(regressionFailures.length === 0,
      `皮肤回归失败: ${JSON.stringify(regressionFailures)}`);
    assert(pageErrors.length === 0, `页面脚本报错: ${pageErrors.join(' | ')}`);
    assert(failedResponses.length === 0, `资源加载失败: ${failedResponses.join(' | ')}`);

    const scopeChecks = [
      { file: '16-chunsheng.css', skin: 'chunsheng', ids: ['#chunBg', '#chunHero'] },
      { file: '17-paperstage.css', skin: 'paperstage', ids: ['#paperBg', '#paperHero'] },
    ];
    for (const check of scopeChecks) {
      const cssPath = path.join(ROOT, 'src', 'css', check.file);
      assert(fs.existsSync(cssPath), `缺少 src/css/${check.file}`);
      const css = fs.readFileSync(cssPath, 'utf8');
      const outsideScope = [...css.matchAll(/^\s*([^\n{}@/][^\n{}]*)\{/gm)]
        .flatMap(match => match[1].split(',').map(selector => selector.trim()))
        .filter(Boolean)
        .filter(selector => !selector.startsWith('from') && !selector.startsWith('to') && !/^\d+%/.test(selector))
        .filter(selector => !selector.includes(`[data-skin="${check.skin}"]`)
          && !check.ids.some(id => selector.startsWith(id))
          && !selector.startsWith(`#zlPullStage[data-pool="${check.skin}"]`));
      assert(outsideScope.length === 0,
        `${check.skin} CSS 越界规则: ${outsideScope.slice(0, 8).join(' | ')}`);
    }

    const requiredAssets = [
      'bg_main.webp', 'bg_mtn.webp', 'bg_forest.webp', 'deco.webp',
      'fig_hero.webp', 'fx_ink.webp', 'fx_moon.webp', 'fx_seal.webp',
      'hero_hall.webp', 'fig_char.webp',
    ];
    for (const asset of requiredAssets) {
      assert(fs.existsSync(path.join(ROOT, 'src', 'assets', 'skins', 'chunsheng', asset)),
        `缺少春季素材 ${asset}`);
    }
    for (const asset of requiredAssets) {
      assert(fs.existsSync(path.join(ROOT, 'src', 'assets', 'skins', 'paperstage', asset)),
        `缺少纸上剧场素材 ${asset}`);
    }

    console.log(JSON.stringify({
      ok: true,
      spring,
      pool,
      mobileLayout,
      portraitParticles,
      paper: paperBeforeMove,
      paperAfterMove,
      stageGlow: [stageGlowBefore, stageGlowAfter],
      paperPool,
      screenshots: [
        path.join(artifactDir, 'home-desktop.png'),
        path.join(artifactDir, 'home-laptop.png'),
        path.join(artifactDir, 'home-mobile.png'),
        path.join(artifactDir, 'game-desktop.png'),
        path.join(artifactDir, 'gacha-desktop.png'),
        path.join(artifactDir, 'paperstage-home-desktop.png'),
        path.join(artifactDir, 'paperstage-home-mobile.png'),
        path.join(artifactDir, 'paperstage-game-desktop.png'),
        path.join(artifactDir, 'paperstage-gacha-desktop.png'),
      ],
    }, null, 2));
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}

run().catch(error => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
