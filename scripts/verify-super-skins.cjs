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
  'zhulin', 'weilu', 'skyland', 'chunsheng', 'paperstage', 'shengxia', 'qiufen',
  'poster', 'mirror', 'enamel', 'onair',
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
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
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
        shengxiaIsSuper: budget.isSuperSkin('shengxia'),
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
    assert(portraitParticles.superSkinIds.length === 10,
      `超级皮肤标记数量应为 10，实际 ${JSON.stringify(portraitParticles.superSkinIds)}`);
    assert(portraitParticles.shengxiaIsSuper === true, 'shengxia 未标记为超级皮肤');

    const portraitRatios = {};
    for (const id of ['zhulin', 'weilu', 'skyland', 'chunsheng', 'paperstage', 'shengxia', 'qiufen', 'poster', 'enamel']) {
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
    assert(pool.tabCount === 10, `卡池数量应为 10，实际 ${pool.tabCount}`);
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
    assert(paperPool.tabCount === 10, `卡池数量应为 10，实际 ${paperPool.tabCount}`);
    assert(paperPool.activeTab === 'paperstage', `纸境卡池未选中，实际 ${paperPool.activeTab}`);
    assert(paperPool.banner.replace(/\s+/g, '').includes('纸上剧场'),
      `纸上剧场卡池横幅缺失，实际“${paperPool.banner}”`);
    assert(paperPool.bannerImage.includes('/paperstage/'), '纸境卡池未使用专属素材');
    await page.screenshot({
      path: path.join(artifactDir, 'paperstage-gacha-desktop.png'),
      fullPage: true,
    });
    await page.evaluate(() => document.getElementById('zlGachaOverlay')?.classList.remove('show'));

    /* ══════ v1.10.0 盛夏环游 ══════ */
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => {
      document.getElementById('home').style.display = 'block';
      window.__TNT.applySkin('shengxia');
    });
    await page.waitForTimeout(2800);
    /* 前面段落可能把指针留在模式卡上，导致巡游路线已经是点亮态。
       先把指针移出卡片区，再读初始状态。 */
    await page.mouse.move(6, 6);
    await page.waitForTimeout(260);
    const summerBefore = await page.evaluate(() => {
      const hero = document.getElementById('shengxiaHero');
      const wheel = document.querySelector('#shengxiaHero .sx-wheel-disc');
      const sky = document.getElementById('sxSky');
      const flags = document.getElementById('sxFlags');
      return {
        skin: document.documentElement.dataset.skin,
        tone: document.documentElement.dataset.tone,
        heroDisplay: getComputedStyle(hero).display,
        heroOn: hero.classList.contains('sx-on'),
        heroStageImage: sky?.style.backgroundImage || '',
        figureImage: document.getElementById('sxFigure')?.style.backgroundImage || '',
        wheelImage: wheel?.style.backgroundImage || '',
        flagsImage: flags?.style.backgroundImage || '',
        sunImage: document.getElementById('sxSun')?.style.backgroundImage || '',
        wheelSpin: getComputedStyle(wheel).animationName,
        wheelDuration: getComputedStyle(wheel).animationDuration,
        sunDuration: getComputedStyle(document.getElementById('sxSun')).animationDuration,
        routeValue: getComputedStyle(document.documentElement).getPropertyValue('--sx-route').trim(),
        cardNames: [...document.querySelectorAll('#modeGrid > .mode-card > .mode-name')]
          .map(node => node.textContent.trim()),
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    assert(summerBefore.skin === 'shengxia', `未切换到 shengxia，实际 ${summerBefore.skin}`);
    assert(summerBefore.tone === 'solar', `夏季应使用独立 solar 色调，实际 ${summerBefore.tone}`);
    assert(summerBefore.heroDisplay !== 'none' && summerBefore.heroOn, '盛夏环游首页舞台未显示');
    assert(summerBefore.heroStageImage.includes('hero_hall.webp'), '夏季首页误用了游戏内背景素材');
    assert(summerBefore.figureImage.includes('fig_char.webp'), '夏季首页缺少人物立绘');
    assert(summerBefore.wheelImage.includes('fig_hero.webp'), '夏季首页摩天轮未挂素材');
    assert(summerBefore.flagsImage.includes('deco.webp'), '夏季首页彩旗未挂素材');
    assert(summerBefore.sunImage.includes('fx_moon.webp'), '夏季首页缺少日光晕');
    /* 场景自身必须一直在动：摩天轮 36s 匀速转、日光晕持续呼吸 */
    assert(summerBefore.wheelSpin === 'sxWheelTurn', `摩天轮未旋转，实际 ${summerBefore.wheelSpin}`);
    assert(summerBefore.wheelDuration === '36s', `摩天轮周期应为 36s，实际 ${summerBefore.wheelDuration}`);
    assert(summerBefore.sunDuration.split(',')[0].trim() === '9s',
      `日光晕呼吸周期应为 9s，实际 ${summerBefore.sunDuration}`);
    assert(summerBefore.cardNames.length === 3, '夏季首页模式卡结构被破坏');
    assert(summerBefore.overflow <= 2, `夏季首页出现横向溢出 ${summerBefore.overflow}px`);
    assert(summerBefore.routeValue === '0.12',
      `巡游路线初始状态应为待巡游，实际 ${summerBefore.routeValue}`);

    /* 悬停第 1 / 第 3 张卡：路线应逐段点亮 */
    await page.locator('#modeGrid > .mode-card').first().hover();
    await page.waitForTimeout(320);
    const routeFirst = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--sx-route').trim());
    await page.locator('#modeGrid > .mode-card').nth(2).hover();
    await page.waitForTimeout(320);
    const routeThird = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--sx-route').trim());
    assert(Number(routeFirst) > 0.12, `悬停第一站路线未点亮，实际 ${routeFirst}`);
    assert(Number(routeThird) > Number(routeFirst),
      `悬停第三站应点亮得更远: ${routeFirst} -> ${routeThird}`);

    /* 指针移动：风向变量与三层视差都要响应 */
    await page.mouse.move(200, 700);
    await page.mouse.move(1300, 180, { steps: 6 });
    await page.waitForTimeout(420);
    const summerWind = await page.evaluate(() => {
      const cs = getComputedStyle(document.documentElement);
      const fig = document.querySelector('#shengxiaHero .sx-figure');
      return {
        wind: cs.getPropertyValue('--sx-wind').trim(),
        frontX: cs.getPropertyValue('--sx-front-x').trim(),
        figureTransform: getComputedStyle(fig).transform,
      };
    });
    assert(summerWind.wind !== '' && Number(summerWind.wind) > 0.1,
      `风向未随指针改变，实际 ${summerWind.wind}`);
    assert(summerWind.figureTransform !== 'none', '夏季视差变量未驱动人物层');

    await page.screenshot({
      path: path.join(artifactDir, 'shengxia-home-desktop.png'),
      fullPage: true,
    });

    /* 游戏内舞台：首页舞台必须让位 */
    await page.evaluate(() => document.querySelector('#modeGrid > .mode-card').click());
    await page.waitForTimeout(400);
    const summerGame = await page.evaluate(() => ({
      heroDisplay: getComputedStyle(document.getElementById('shengxiaHero')).display,
      bgDisplay: getComputedStyle(document.getElementById('shengxiaBg')).display,
      bgPark: document.getElementById('sxBgPark')?.style.backgroundImage || '',
      bgWheel: document.getElementById('sxBgWheel')?.style.backgroundImage || '',
    }));
    assert(summerGame.heroDisplay === 'none', '进入游戏后夏季首页舞台未收起');
    assert(summerGame.bgDisplay !== 'none', '夏季游戏内舞台未显示');
    assert(summerGame.bgPark.includes('/shengxia/'), '夏季游戏内未使用专属全景');
    assert(summerGame.bgWheel.includes('fig_hero.webp'), '夏季游戏内摩天轮未挂素材');
    await page.screenshot({
      path: path.join(artifactDir, 'shengxia-game-desktop.png'),
      fullPage: true,
    });
    await page.evaluate(() => {
      document.getElementById('game').style.display = 'none';
      document.getElementById('home').style.display = 'block';
      document.getElementById('shengxiaHero')?.classList.add('sx-on');
    });

    /* 晴日卡池 */
    await page.evaluate(() => window.openGacha('shengxia'));
    await page.waitForTimeout(300);
    const summerPool = await page.evaluate(() => ({
      tabCount: document.querySelectorAll('#zlGachaSheet [data-pool]').length,
      banner: document.querySelector('#zlGachaSheet .zl-banner-name')?.textContent.trim() || '',
      activeTab: document.querySelector('#zlGachaSheet .gp-tab.on')?.dataset.pool || '',
      bannerImage: document.getElementById('zlBannerImg')?.style.backgroundImage || '',
    }));
    assert(summerPool.tabCount === 10, `卡池数量应为 10，实际 ${summerPool.tabCount}`);
    assert(summerPool.activeTab === 'shengxia', `晴日卡池未选中，实际 ${summerPool.activeTab}`);
    assert(summerPool.banner.replace(/\s+/g, '').includes('盛夏环游'),
      `夏季卡池横幅缺失，实际“${summerPool.banner}”`);
    assert(summerPool.bannerImage.includes('/shengxia/'), '晴日卡池未使用专属素材');
    await page.screenshot({
      path: path.join(artifactDir, 'shengxia-gacha-desktop.png'),
      fullPage: true,
    });
    await page.evaluate(() => {
      document.getElementById('zlGachaOverlay')?.classList.remove('show');
      window.openSkinShop();
    });
    await page.waitForTimeout(150);
    const shopHasSummer = await page.locator('[data-skin-card="shengxia"]').count();
    assert(shopHasSummer === 1, '皮肤商店未出现盛夏环游');
    await page.evaluate(() => document.getElementById('skinOverlay')?.classList.remove('show'));

    /* 手机竖屏 */
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => window.__TNT.applySkin('shengxia'));
    await page.waitForTimeout(1300);
    const summerMobile = await page.evaluate(() => ({
      cardHeights: [...document.querySelectorAll('#modeGrid > .mode-card')]
        .map(node => node.getBoundingClientRect().height),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      wheelVisible: getComputedStyle(document.querySelector('#shengxiaHero .sx-wheel')).display,
      farHidden: getComputedStyle(document.querySelector('#shengxiaHero .sx-far')).display,
      timecodeHidden: getComputedStyle(document.querySelector('#shengxiaHero .sx-timecode')).display,
    }));
    assert(summerMobile.cardHeights.every(h => h >= 60),
      `夏季移动端模式卡被压扁: ${JSON.stringify(summerMobile.cardHeights)}`);
    assert(summerMobile.overflow <= 2, `夏季移动端横向溢出 ${summerMobile.overflow}px`);
    assert(summerMobile.farHidden === 'none', '移动端应关闭多层视差远景');
    await page.screenshot({
      path: path.join(artifactDir, 'shengxia-home-mobile.png'),
      fullPage: true,
    });
    await page.setViewportSize({ width: 1440, height: 900 });

    /* ══════ v1.11.0 钟鸣秋分 ══════ */
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => {
      document.getElementById('home').style.display = 'block';
      document.getElementById('game').style.display = 'none';
      document.getElementById('zlGachaOverlay')?.classList.remove('show');
      window.__TNT.applySkin('qiufen');
    });
    await page.waitForTimeout(3000);   // 等入场（2.45s）播完并撤层
    await page.mouse.move(6, 6);
    await page.waitForTimeout(220);
    const autumn = await page.evaluate(() => {
      const hero = document.getElementById('qiufenHero');
      const second = document.querySelector('#qiufenHero .qf-hand-s');
      const pend = document.querySelector('#qiufenHero .qf-pendulum');
      return {
        skin: document.documentElement.dataset.skin,
        tone: document.documentElement.dataset.tone,
        heroDisplay: getComputedStyle(hero).display,
        heroOn: hero.classList.contains('qf-on'),
        heroStageImage: document.getElementById('qfHall')?.style.backgroundImage || '',
        figureImage: document.getElementById('qfFigure')?.style.backgroundImage || '',
        dialwallImage: document.getElementById('qfDialWall')?.style.backgroundImage || '',
        chainImage: document.getElementById('qfChain')?.style.backgroundImage || '',
        lampImage: document.getElementById('qfLamp')?.style.backgroundImage || '',
        secondAnim: getComputedStyle(second).animationName,
        secondDuration: getComputedStyle(second).animationDuration,
        pendDuration: getComputedStyle(pend).animationDuration,
        gateDisplay: getComputedStyle(document.getElementById('qiufenGate')).display,
        cardNames: [...document.querySelectorAll('#modeGrid > .mode-card > .mode-name')]
          .map(el => el.textContent.trim()),
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    assert(autumn.skin === 'qiufen', `未切换到 qiufen，实际 ${autumn.skin}`);
    assert(autumn.tone === 'chrono', `秋季皮肤应使用独立 chrono 色调，实际 ${autumn.tone}`);
    assert(autumn.heroDisplay !== 'none' && autumn.heroOn, '钟鸣秋分首页舞台未显示');
    assert(autumn.heroStageImage.includes('hero_hall.webp'), '秋分首页误用了游戏内背景素材');
    assert(autumn.figureImage.includes('fig_char.webp'), '秋分首页缺少人物立绘');
    assert(autumn.dialwallImage.includes('bg_forest.webp'), '秋分首页挂钟墙未挂素材');
    assert(autumn.chainImage.includes('deco.webp'), '秋分首页怀表链未挂素材');
    assert(autumn.lampImage.includes('fx_moon.webp'), '秋分首页缺少夜光晕');
    /* 场景自身必须一直在动：秒针 1Hz 跳（60s steps(60)）、摆锤 9s 往复 */
    assert(autumn.secondAnim === 'qfSecond', `秒针未跳动，实际 ${autumn.secondAnim}`);
    assert(autumn.secondDuration === '60s', `秒针周期应为 60s，实际 ${autumn.secondDuration}`);
    assert(autumn.pendDuration === '9s', `摆锤周期应为 9s，实际 ${autumn.pendDuration}`);
    assert(autumn.gateDisplay === 'none', `秋分入场层播完未撤层，实际 ${autumn.gateDisplay}`);
    assert(autumn.cardNames.length === 3, '秋分首页模式卡结构被破坏');
    assert(autumn.overflow <= 2, `秋分首页出现横向溢出 ${autumn.overflow}px`);

    /* 悬停第 1 张卡：搪瓷表盘的夜光指针应从 12 点扫到该站角度 */
    const handBefore = await page.evaluate(() =>
      getComputedStyle(document.querySelector('#modeGrid > .mode-card .mode-ico'), '::after').transform);
    await page.locator('#modeGrid > .mode-card').first().hover();
    await page.waitForTimeout(700);
    const handAfter = await page.evaluate(() =>
      getComputedStyle(document.querySelector('#modeGrid > .mode-card .mode-ico'), '::after').transform);
    assert(handAfter !== handBefore,
      `搪瓷表盘指针未随悬停扫角: ${handBefore} -> ${handAfter}`);
    await page.mouse.move(6, 6);
    await page.waitForTimeout(200);
    await page.screenshot({
      path: path.join(artifactDir, 'qiufen-home-desktop.png'),
      fullPage: true,
    });

    /* 游戏内舞台：首页舞台必须让位 */
    await page.evaluate(() => document.querySelector('#modeGrid > .mode-card').click());
    await page.waitForTimeout(420);
    const autumnGame = await page.evaluate(() => ({
      heroDisplay: getComputedStyle(document.getElementById('qiufenHero')).display,
      bgDisplay: getComputedStyle(document.getElementById('qiufenBg')).display,
      bgRoom: document.getElementById('qfBgRoom')?.style.backgroundImage || '',
      bgMtn: document.getElementById('qfBgMtn')?.style.backgroundImage || '',
      bgGlow: document.getElementById('qfBgGlow')?.style.backgroundImage || '',
    }));
    assert(autumnGame.heroDisplay === 'none', '进入游戏后秋分首页舞台未收起');
    assert(autumnGame.bgDisplay !== 'none', '秋分游戏内舞台未显示');
    assert(autumnGame.bgRoom.includes('/qiufen/'), '秋分游戏内未使用专属全景');
    assert(autumnGame.bgMtn.includes('bg_mtn.webp'), '秋分游戏内窗外远景未挂素材');
    assert(autumnGame.bgGlow.includes('fx_moon.webp'), '秋分游戏内夜光晕未挂素材');
    await page.screenshot({
      path: path.join(artifactDir, 'qiufen-game-desktop.png'),
      fullPage: true,
    });
    await page.evaluate(() => {
      document.getElementById('game').style.display = 'none';
      document.getElementById('home').style.display = 'block';
      document.getElementById('qiufenHero')?.classList.add('qf-on');
    });

    /* 更点卡池 */
    await page.evaluate(() => window.openGacha('qiufen'));
    await page.waitForTimeout(300);
    const autumnPool = await page.evaluate(() => ({
      tabCount: document.querySelectorAll('#zlGachaSheet [data-pool]').length,
      banner: document.querySelector('#zlGachaSheet .zl-banner-name')?.textContent.trim() || '',
      activeTab: document.querySelector('#zlGachaSheet .gp-tab.on')?.dataset.pool || '',
      bannerImage: document.getElementById('zlBannerImg')?.style.backgroundImage || '',
      /* v1.11.0 用户拍板：竹林池改 badge「水墨限定」，不再占「秋限定」名分 */
      zhulinSub: document.querySelector('#zlGachaSheet .gp-tab[data-pool="zhulin"] .gp-tab-sub')?.textContent.trim() || '',
      autumnSub: document.querySelector('#zlGachaSheet .gp-tab[data-pool="qiufen"] .gp-tab-sub')?.textContent.trim() || '',
    }));
    assert(autumnPool.tabCount === 10, `卡池数量应为 10，实际 ${autumnPool.tabCount}`);
    assert(autumnPool.activeTab === 'qiufen', `更点卡池未选中，实际 ${autumnPool.activeTab}`);
    assert(autumnPool.banner.replace(/\s+/g, '').includes('钟鸣秋分'),
      `秋分卡池横幅缺失，实际“${autumnPool.banner}”`);
    assert(autumnPool.bannerImage.includes('/qiufen/'), '更点卡池未使用秋分专属素材');
    assert(autumnPool.zhulinSub === '水墨限定',
      `竹林角标应改为「水墨限定」，实际“${autumnPool.zhulinSub}”`);
    assert(autumnPool.autumnSub === '秋限定',
      `更点池角标应为「秋限定」，实际“${autumnPool.autumnSub}”`);
    await page.screenshot({
      path: path.join(artifactDir, 'qiufen-gacha-desktop.png'),
      fullPage: true,
    });
    await page.evaluate(() => {
      document.getElementById('zlGachaOverlay')?.classList.remove('show');
      window.openSkinShop();
    });
    await page.waitForTimeout(150);
    const shopHasAutumn = await page.locator('[data-skin-card="qiufen"]').count();
    assert(shopHasAutumn === 1, '皮肤商店未出现钟鸣秋分');
    await page.evaluate(() => document.getElementById('skinOverlay')?.classList.remove('show'));

    /* 手机竖屏 */
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => window.__TNT.applySkin('qiufen'));
    await page.waitForTimeout(1400);
    const autumnMobile = await page.evaluate(() => ({
      cardHeights: [...document.querySelectorAll('#modeGrid > .mode-card')]
        .map(node => node.getBoundingClientRect().height),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      clockVisible: getComputedStyle(document.querySelector('#qiufenHero .qf-clock')).display,
      gearsHidden: getComputedStyle(document.querySelector('#qiufenHero .qf-gears')).display,
    }));
    assert(autumnMobile.cardHeights.every(h => h >= 60),
      `秋分移动端模式卡被压扁: ${JSON.stringify(autumnMobile.cardHeights)}`);
    assert(autumnMobile.overflow <= 2, `秋分移动端横向溢出 ${autumnMobile.overflow}px`);
    assert(autumnMobile.gearsHidden === 'none', '移动端应关闭齿轮虚影层');
    await page.screenshot({
      path: path.join(artifactDir, 'qiufen-home-mobile.png'),
      fullPage: true,
    });
    await page.setViewportSize({ width: 1440, height: 900 });

    /* ══════ v1.12.0 构成宣言 ══════ */
    await page.evaluate(() => {
      document.getElementById('home').style.display = 'block';
      document.getElementById('game').style.display = 'none';
      document.getElementById('zlGachaOverlay')?.classList.remove('show');
      window.__TNT.applySkin('poster');
    });
    await page.waitForTimeout(3200);   // 等入场（2.55s）播完并撤层
    await page.mouse.move(6, 6);
    await page.waitForTimeout(220);
    const manifest = await page.evaluate(() => {
      const hero = document.getElementById('posterHero');
      const sheet = document.getElementById('poSheet');
      const styles = getComputedStyle(document.querySelector('#modeGrid > .mode-card'));
      return {
        skin: document.documentElement.dataset.skin,
        tone: document.documentElement.dataset.tone,
        heroDisplay: getComputedStyle(hero).display,
        heroOn: hero.classList.contains('po-on'),
        heroStageImage: sheet?.style.backgroundImage || '',
        sloganImage: document.getElementById('poSlogan')?.style.backgroundImage || '',
        shapesImage: document.getElementById('poShapes')?.style.backgroundImage || '',
        matrixImage: document.getElementById('poMatrix')?.style.backgroundImage || '',
        diagonalsImage: document.getElementById('poDiagonals')?.style.backgroundImage || '',
        figureRemoved: !document.getElementById('poFigure'),
        /* 全库第一套全直角：圆角必须为 0 */
        cardRadius: styles.borderRadius,
        cardClip: styles.clipPath,
        gateDisplay: getComputedStyle(document.getElementById('posterGate')).display,
        cardNames: [...document.querySelectorAll('#modeGrid > .mode-card > .mode-name')]
          .map(el => el.textContent.trim()),
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    assert(manifest.skin === 'poster', `未切换到 poster，实际 ${manifest.skin}`);
    assert(manifest.tone === 'print',
      `构成皮肤应使用独立 print 色调，实际 ${manifest.tone}`);
    assert(manifest.heroDisplay !== 'none' && manifest.heroOn, '构成宣言首页舞台未显示');
    assert(manifest.heroStageImage.includes('hero_hall.webp'), '构成首页误用素材');
    assert(manifest.sloganImage.includes('bg_mtn.webp'), '构成首页标语水印未挂素材');
    assert(manifest.shapesImage.includes('fig_hero.webp'), '构成首页几何组未挂素材');
    assert(manifest.matrixImage.includes('bg_forest.webp'), '构成首页色块矩阵未挂素材');
    assert(manifest.diagonalsImage.includes('deco.webp'), '构成首页斜线束未挂素材');
    assert(manifest.figureRemoved, '构成首页的人物层应已移除');
    assert(manifest.cardRadius === '0px', `构成模式卡应为全直角，实际 ${manifest.cardRadius}`);
    assert(/polygon/.test(manifest.cardClip), `构成模式卡应有斜切角，实际 ${manifest.cardClip}`);
    assert(manifest.gateDisplay === 'none', `构成入场层播完未撤层，实际 ${manifest.gateDisplay}`);
    assert(manifest.cardNames.length === 3, '构成首页模式卡结构被破坏');
    assert(manifest.overflow <= 2, `构成首页出现横向溢出 ${manifest.overflow}px`);
    await page.screenshot({
      path: path.join(artifactDir, 'poster-home-desktop.png'),
      fullPage: true,
    });

    /* 游戏内舞台：首页舞台必须让位 */
    await page.evaluate(() => document.querySelector('#modeGrid > .mode-card').click());
    await page.waitForTimeout(420);
    const manifestGame = await page.evaluate(() => ({
      heroDisplay: getComputedStyle(document.getElementById('posterHero')).display,
      bgDisplay: getComputedStyle(document.getElementById('posterBg')).display,
      bgSheet: document.getElementById('poBgSheet')?.style.backgroundImage || '',
      bgBlocks: document.getElementById('poBgBlocks')?.style.backgroundImage || '',
    }));
    assert(manifestGame.heroDisplay === 'none', '进入游戏后构成首页舞台未收起');
    assert(manifestGame.bgDisplay !== 'none', '构成游戏内舞台未显示');
    assert(manifestGame.bgSheet.includes('/poster/'), '构成游戏内未使用专属全景');
    assert(manifestGame.bgBlocks.includes('bg_forest.webp'), '构成游戏内色块矩阵未挂素材');
    await page.screenshot({
      path: path.join(artifactDir, 'poster-game-desktop.png'),
      fullPage: true,
    });
    await page.evaluate(() => {
      document.getElementById('game').style.display = 'none';
      document.getElementById('home').style.display = 'block';
      document.getElementById('posterHero')?.classList.add('po-on');
    });

    /* 拼版卡池 */
    await page.evaluate(() => window.openGacha('poster'));
    await page.waitForTimeout(300);
    const posterPool = await page.evaluate(() => ({
      tabCount: document.querySelectorAll('#zlGachaSheet [data-pool]').length,
      banner: document.querySelector('#zlGachaSheet .zl-banner-name')?.textContent.trim() || '',
      activeTab: document.querySelector('#zlGachaSheet .gp-tab.on')?.dataset.pool || '',
      bannerImage: document.getElementById('zlBannerImg')?.style.backgroundImage || '',
      sub: document.querySelector('#zlGachaSheet .gp-tab[data-pool="poster"] .gp-tab-sub')?.textContent.trim() || '',
    }));
    assert(posterPool.tabCount === 10, `卡池数量应为 10，实际 ${posterPool.tabCount}`);
    assert(posterPool.activeTab === 'poster', `拼版卡池未选中，实际 ${posterPool.activeTab}`);
    assert(posterPool.banner.replace(/\s+/g, '').includes('构成宣言'),
      `构成卡池横幅缺失，实际“${posterPool.banner}”`);
    assert(posterPool.bannerImage.includes('/poster/'), '拼版卡池未使用构成专属素材');
    assert(posterPool.sub === '构成限定', `拼版池角标应为「构成限定」，实际“${posterPool.sub}”`);
    await page.screenshot({
      path: path.join(artifactDir, 'poster-gacha-desktop.png'),
      fullPage: true,
    });
    await page.evaluate(() => {
      document.getElementById('zlGachaOverlay')?.classList.remove('show');
      window.openSkinShop();
    });
    await page.waitForTimeout(150);
    const shopHasPoster = await page.locator('[data-skin-card="poster"]').count();
    assert(shopHasPoster === 1, '皮肤商店未出现构成宣言');
    await page.evaluate(() => document.getElementById('skinOverlay')?.classList.remove('show'));

    /* 手机竖屏 */
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => window.__TNT.applySkin('poster'));
    await page.waitForTimeout(1400);
    const posterMobile = await page.evaluate(() => ({
      cardHeights: [...document.querySelectorAll('#modeGrid > .mode-card')]
        .map(node => node.getBoundingClientRect().height),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }));
    assert(posterMobile.cardHeights.every(h => h >= 60),
      `构成移动端模式卡被压扁: ${JSON.stringify(posterMobile.cardHeights)}`);
    assert(posterMobile.overflow <= 2, `构成移动端横向溢出 ${posterMobile.overflow}px`);
    await page.screenshot({
      path: path.join(artifactDir, 'poster-home-mobile.png'),
      fullPage: true,
    });
    await page.setViewportSize({ width: 1440, height: 900 });

    /* ══════ v1.13.0 镜中残局 ══════ */
    await page.evaluate(() => {
      document.getElementById('home').style.display = 'block';
      document.getElementById('game').style.display = 'none';
      document.getElementById('zlGachaOverlay')?.classList.remove('show');
      window.__TNT.applySkin('mirror');
    });
    await page.waitForTimeout(3000);   // 等入场（2.6s）播完并撤层
    await page.mouse.move(6, 6);
    await page.waitForTimeout(220);
    const mirrorHome = await page.evaluate(() => {
      const hero = document.getElementById('mirrorHero');
      const board = document.querySelector('#mirrorHero .mi-h-board');
      return {
        skin: document.documentElement.dataset.skin,
        tone: document.documentElement.dataset.tone,
        heroDisplay: getComputedStyle(hero).display,
        heroOn: hero.classList.contains('mi-on'),
        hallImage: document.getElementById('miHall')?.style.backgroundImage || '',
        boardImage: document.getElementById('miHBoard')?.style.backgroundImage || '',
        mirrorImage: document.getElementById('miHMirror')?.style.backgroundImage || '',
        decoImage: document.getElementById('miHDeco')?.style.backgroundImage || '',
        crestImage: document.getElementById('miHCrest')?.style.backgroundImage || '',
        boardAnim: getComputedStyle(board).animationName,
        boardDuration: getComputedStyle(board).animationDuration,
        hallDuration: getComputedStyle(document.querySelector('#mirrorHero .mi-hall')).animationDuration,
        gateDisplay: getComputedStyle(document.getElementById('mirrorGate')).display,
        cardNames: [...document.querySelectorAll('#modeGrid > .mode-card > .mode-name')]
          .map(el => el.textContent.trim()),
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    assert(mirrorHome.skin === 'mirror', `未切换到 mirror，实际 ${mirrorHome.skin}`);
    assert(mirrorHome.tone === 'glass', `镜中残局应使用独立 glass 色调，实际 ${mirrorHome.tone}`);
    assert(mirrorHome.heroDisplay !== 'none' && mirrorHome.heroOn, '镜中残局首页舞台未显示');
    assert(mirrorHome.hallImage.includes('hero_hall.webp'), '镜中残局首页误用了非整屏棋厅素材');
    assert(mirrorHome.boardImage.includes('fig_hero.webp'), '镜中残局首页悬浮盘未挂素材');
    assert(mirrorHome.mirrorImage.includes('bg_forest.webp'), '镜中残局首页倒影层未挂素材');
    assert(mirrorHome.decoImage.includes('deco.webp'), '镜中残局首页棋罐前景未挂素材');
    assert(mirrorHome.crestImage.includes('fx_seal.webp'), '镜中残局首页缺少镜面徽章');
    /* 场景自身必须一直在动：悬浮盘 9s 缓浮、棋厅 24s 呼吸 */
    assert(mirrorHome.boardAnim === 'miBoardFloat', `悬浮盘未缓浮，实际 ${mirrorHome.boardAnim}`);
    assert(mirrorHome.boardDuration === '9s', `悬浮盘周期应为 9s，实际 ${mirrorHome.boardDuration}`);
    assert(mirrorHome.hallDuration === '24s', `棋厅呼吸周期应为 24s，实际 ${mirrorHome.hallDuration}`);
    assert(mirrorHome.gateDisplay === 'none', `镜中残局入场层播完未撤层，实际 ${mirrorHome.gateDisplay}`);
    assert(mirrorHome.cardNames.length === 3, '镜中残局模式卡结构被破坏');
    assert(mirrorHome.overflow <= 2, `镜中残局首页出现横向溢出 ${mirrorHome.overflow}px`);
    await page.screenshot({
      path: path.join(artifactDir, 'mirror-home-desktop.png'),
      fullPage: true,
    });

    /* 游戏内舞台：首页舞台必须让位 */
    await page.evaluate(() => document.querySelector('#modeGrid > .mode-card').click());
    await page.waitForTimeout(400);
    const mirrorGame = await page.evaluate(() => ({
      heroDisplay: getComputedStyle(document.getElementById('mirrorHero')).display,
      bgDisplay: getComputedStyle(document.getElementById('mirrorBg')).display,
      bgBoard: document.getElementById('miBgBoard')?.style.backgroundImage || '',
      bgHero: document.getElementById('miBgHero')?.style.backgroundImage || '',
      bgMirror: document.getElementById('miBgMirror')?.style.backgroundImage || '',
    }));
    assert(mirrorGame.heroDisplay === 'none', '进入游戏后镜中残局首页舞台未收起');
    assert(mirrorGame.bgDisplay !== 'none', '镜中残局游戏内舞台未显示');
    assert(mirrorGame.bgBoard.includes('/mirror/'), '镜中残局游戏内未使用专属全景');
    assert(mirrorGame.bgHero.includes('fig_hero.webp'), '镜中残局游戏内悬浮盘未挂素材');
    assert(mirrorGame.bgMirror.includes('bg_forest.webp'), '镜中残局游戏内倒影未挂素材');
    await page.screenshot({
      path: path.join(artifactDir, 'mirror-game-desktop.png'),
      fullPage: true,
    });
    await page.evaluate(() => {
      document.getElementById('game').style.display = 'none';
      document.getElementById('home').style.display = 'block';
      document.getElementById('mirrorHero')?.classList.add('mi-on');
    });

    /* v1.14.0：镜面卡池已移除（镜中残局改为 200💎 直购），此处改验珐琅卡池 */
    await page.evaluate(() => window.openGacha('enamel'));
    await page.waitForTimeout(300);
    const enamelPool = await page.evaluate(() => ({
      tabCount: document.querySelectorAll('#zlGachaSheet [data-pool]').length,
      banner: document.querySelector('#zlGachaSheet .zl-banner-name')?.textContent.trim() || '',
      activeTab: document.querySelector('#zlGachaSheet .gp-tab.on')?.dataset.pool || '',
      bannerImage: document.getElementById('zlBannerImg')?.style.backgroundImage || '',
      sub: document.querySelector('#zlGachaSheet .gp-tab.on .gp-tab-sub')?.textContent.trim() || '',
      hasMirrorTab: !!document.querySelector('#zlGachaSheet .gp-tab[data-pool="mirror"]'),
    }));
    assert(enamelPool.tabCount === 10, `卡池数量应为 10，实际 ${enamelPool.tabCount}`);
    assert(enamelPool.activeTab === 'enamel', `珐琅卡池未选中，实际 ${enamelPool.activeTab}`);
    assert(enamelPool.banner.replace(/\s+/g, '').includes('珐琅万象'),
      `珐琅万象卡池横幅缺失，实际“${enamelPool.banner}”`);
    assert(enamelPool.bannerImage.includes('/enamel/'), '珐琅卡池未使用珐琅万象专属素材');
    assert(enamelPool.sub === '珐琅限定', `珐琅池角标应为「珐琅限定」，实际“${enamelPool.sub}”`);
    assert(enamelPool.hasMirrorTab === false, '镜面卡池应已移除');
    await page.screenshot({
      path: path.join(artifactDir, 'enamel-gacha-desktop.png'),
    });
    await page.evaluate(() => {
      document.getElementById('zlGachaOverlay')?.classList.remove('show');
      window.openSkinShop();
    });
    await page.waitForTimeout(150);
    const shopHasMirror = await page.locator('[data-skin-card="mirror"]').count();
    assert(shopHasMirror === 1, '皮肤商店未出现镜中残局');
    /* v1.14.0：镜中残局应为 200💎 直购，不再是「仅抽取」 */
    const mirrorShopAction = await page.evaluate(() => {
      const card = document.querySelector('[data-skin-card="mirror"]');
      return card?.querySelector('.sk-act')?.textContent.trim() || '';
    });
    assert(mirrorShopAction.includes('200') || mirrorShopAction.includes('购买') || mirrorShopAction.includes('差'),
      `镜中残局商店按钮应为直购文案，实际“${mirrorShopAction}”`);
    assert(!mirrorShopAction.includes('仅抽取'), '镜中残局不应再是卡池限定');
    const shopHasEnamel = await page.locator('[data-skin-card="enamel"]').count();
    assert(shopHasEnamel === 1, '皮肤商店未出现珐琅万象');
    await page.evaluate(() => document.getElementById('skinOverlay')?.classList.remove('show'));

    /* 珐琅万象：桌面首页 + 游戏内 + 移动端 */
    await page.evaluate(() => {
      document.getElementById('home').style.display = 'block';
      window.__TNT.applySkin('enamel');
    });
    await page.waitForTimeout(2800);
    const enamelHome = await page.evaluate(() => {
      const hero = document.getElementById('enamelHero');
      const medal = document.querySelector('#enamelHero .en-h-medal');
      return {
        skin: document.documentElement.dataset.skin,
        tone: document.documentElement.dataset.tone,
        heroDisplay: getComputedStyle(document.getElementById('enamelHero')).display,
        heroOn: hero?.classList.contains('en-on') || false,
        hallImage: document.getElementById('enHall')?.style.backgroundImage || '',
        medalImage: medal?.style.backgroundImage || '',
        decoImage: document.getElementById('enHDeco')?.style.backgroundImage || '',
        crestImage: document.getElementById('enHCrest')?.style.backgroundImage || '',
        medalAnim: getComputedStyle(medal).animationName,
        hallDuration: getComputedStyle(document.querySelector('#enamelHero .en-hall')).animationDuration,
        gateDisplay: getComputedStyle(document.getElementById('enamelGate')).display,
        cardNames: [...document.querySelectorAll('#modeGrid > .mode-card > .mode-name')]
          .map(el => el.textContent.trim()),
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    assert(enamelHome.skin === 'enamel', `未切换到 enamel，实际 ${enamelHome.skin}`);
    assert(enamelHome.tone === 'enamel', `珐琅万象应使用独立 enamel 色调，实际 ${enamelHome.tone}`);
    assert(enamelHome.heroDisplay !== 'none' && enamelHome.heroOn, '珐琅万象首页舞台未显示');
    assert(enamelHome.hallImage.includes('hero_hall.webp'), '珐琅万象首页误用了非整屏釉板素材');
    assert(enamelHome.medalImage.includes('fig_hero.webp'), '珐琅万象首页开光主体未挂素材');
    assert(enamelHome.decoImage.includes('deco.webp'), '珐琅万象首页金丝前景未挂素材');
    assert(enamelHome.crestImage.includes('fx_seal.webp'), '珐琅万象首页缺少掐丝徽章');
    assert(enamelHome.medalAnim === 'enMedalFloat', `开光未缓浮，实际 ${enamelHome.medalAnim}`);
    assert(enamelHome.hallDuration === '26s', `釉板呼吸周期应为 26s，实际 ${enamelHome.hallDuration}`);
    assert(enamelHome.gateDisplay === 'none', `珐琅万象入场层播完未撤层，实际 ${enamelHome.gateDisplay}`);
    assert(enamelHome.cardNames.length === 3, '珐琅万象模式卡结构被破坏');
    assert(enamelHome.overflow <= 2, `珐琅万象首页出现横向溢出 ${enamelHome.overflow}px`);
    await page.screenshot({
      path: path.join(artifactDir, 'enamel-home-desktop.png'),
      fullPage: true,
    });

    await page.evaluate(() => {
      document.querySelector('#modeGrid > .mode-card')?.click();
    });
    await page.waitForTimeout(350);
    const enamelGame = await page.evaluate(() => ({
      heroDisplay: getComputedStyle(document.getElementById('enamelHero')).display,
      bgDisplay: getComputedStyle(document.getElementById('enamelBg')).display,
      bgPlate: document.getElementById('enBgPlate')?.style.backgroundImage || '',
      bgMedal: document.getElementById('enBgHero')?.style.backgroundImage || '',
    }));
    assert(enamelGame.heroDisplay === 'none', '进入游戏后珐琅万象首页舞台未收起');
    assert(enamelGame.bgDisplay !== 'none', '珐琅万象游戏内舞台未显示');
    assert(enamelGame.bgPlate.includes('/enamel/'), '珐琅万象游戏内未使用专属全景');
    assert(enamelGame.bgMedal.includes('fig_hero.webp'), '珐琅万象游戏内开光主体未挂素材');
    await page.screenshot({
      path: path.join(artifactDir, 'enamel-game-desktop.png'),
      fullPage: true,
    });

    /* 珐琅移动端 */
    await page.evaluate(() => {
      document.getElementById('game').style.display = 'none';
      document.getElementById('home').style.display = 'block';
      document.getElementById('enamelHero')?.classList.add('en-on');
      window.__TNT.applySkin('enamel');
    });
    await page.waitForTimeout(400);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(1400);
    const enamelMobile = await page.evaluate(() => ({
      cardHeights: [...document.querySelectorAll('#modeGrid > .mode-card')]
        .map(node => node.getBoundingClientRect().height),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }));
    assert(enamelMobile.cardHeights.every(h => h >= 60),
      `珐琅万象移动端模式卡被压扁: ${JSON.stringify(enamelMobile.cardHeights)}`);
    assert(enamelMobile.overflow <= 2, `珐琅万象移动端横向溢出 ${enamelMobile.overflow}px`);
    await page.screenshot({
      path: path.join(artifactDir, 'enamel-home-mobile.png'),
      fullPage: true,
    });
    await page.setViewportSize({ width: 1440, height: 900 });

    /* 手机竖屏（镜中残局仍为可直购皮肤，保留结构回归） */
    await page.evaluate(() => window.__TNT.applySkin('mirror'));
    await page.waitForTimeout(1400);
    const mirrorMobile = await page.evaluate(() => ({
      cardHeights: [...document.querySelectorAll('#modeGrid > .mode-card')]
        .map(node => node.getBoundingClientRect().height),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }));
    assert(mirrorMobile.cardHeights.every(h => h >= 60),
      `镜中残局移动端模式卡被压扁: ${JSON.stringify(mirrorMobile.cardHeights)}`);
    assert(mirrorMobile.overflow <= 2, `镜中残局移动端横向溢出 ${mirrorMobile.overflow}px`);
    await page.screenshot({
      path: path.join(artifactDir, 'mirror-home-mobile.png'),
      fullPage: true,
    });
    await page.setViewportSize({ width: 1440, height: 900 });

    /* ══════ v1.10.1 四套旧皮肤的入场层 ══════
       只验证「遮罩层按皮肤正确出现、层级高于首页、播完让开」，
       具体视觉差异由截图与抽帧确认。 */
    /* v1.10.2：天穹的「御风下沉」入场已按用户要求整体移除，不再列入断言。 */
    const introCases = [
      { skin: 'zhulin',    gate: 'zhulinGate', hero: 'zlinHero', cls: 'zh-on' },
      { skin: 'weilu',     gate: 'weiluGate',  hero: null,       cls: '' },
      { skin: 'chunsheng', gate: 'chunGate',   hero: 'chunHero', cls: 'chun-on' },
      { skin: 'qiufen',    gate: 'qiufenGate', hero: 'qiufenHero', cls: 'qf-on' },
      { skin: 'poster',    gate: 'posterGate', hero: 'posterHero', cls: 'po-on' },
      { skin: 'mirror',    gate: 'mirrorGate', hero: 'mirrorHero', cls: 'mi-on' },
      { skin: 'enamel',    gate: 'enamelGate', hero: 'enamelHero', cls: 'en-on' },
    ];
    const introReport = [];
    for (const item of introCases) {
      await page.evaluate(({ skin, hero, cls }) => {
        document.getElementById('home').style.display = 'block';
        ['zlinHero', 'skyHero', 'chunHero', 'paperHero', 'shengxiaHero', 'qiufenHero', 'posterHero', 'mirrorHero', 'enamelHero'].forEach(id => {
          const el = document.getElementById(id);
          if (el) el.classList.remove('zh-on', 'hero-on', 'chun-on', 'paper-on', 'sx-on', 'qf-on', 'po-on', 'mi-on', 'en-on');
        });
        window.__TNT.applySkin(skin);
        if (hero) document.getElementById(hero)?.classList.add(cls);
      }, item);
      await page.waitForTimeout(120);

      const during = await page.evaluate(({ gate }) => {
        const el = document.getElementById(gate);
        if (!el) return { missing: true };
        const cs = getComputedStyle(el);
        return {
          missing: false,
          display: cs.display,
          zIndex: Number(cs.zIndex) || 0,
          pointerEvents: cs.pointerEvents,
        };
      }, item);
      assert(!during.missing, `缺少入场层 #${item.gate}`);
      assert(during.display !== 'none', `${item.skin} 入场层未出现`);
      assert(during.zIndex > 5, `${item.skin} 入场层层级低于首页: ${during.zIndex}`);
      assert(during.pointerEvents === 'none', `${item.skin} 入场层拦截了指针事件`);

      /* 播完之后必须整层不可见。
         ⚠️ 只判断「背景是否透明」不够 —— 春声的电平条用 fill-mode:both
         停在亮态，背景一透明那排竖条就留在首页上了。所以这里同时检查
         visibility / opacity / display 与子元素是否真的被隐藏。 */
      await page.waitForTimeout(2600);
      const after = await page.evaluate(({ gate }) => {
        const el = document.getElementById(gate);
        const cs = getComputedStyle(el);
        return {
          visibility: cs.visibility,
          opacity: Number(cs.opacity),
          display: cs.display,
          hidden: el.checkVisibility ? el.checkVisibility({ checkVisibilityCSS: true }) : null,
        };
      }, item);
      const invisible = after.display === 'none'
        || after.visibility === 'hidden'
        || after.opacity === 0
        || after.hidden === false;
      assert(invisible,
        `${item.skin} 入场层播完仍残留在首页: ${JSON.stringify(after)}`);
      introReport.push({ skin: item.skin, zIndex: during.zIndex, after });
    }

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

    /* 竹林与围炉是 v1.6.x 时期的产物：它们的舞台层用的是「专属类前缀」
       （.zh-* / .zl-* / .wl-*）而不是 [data-skin] 作用域。
       这些前缀在整个项目里只被这两套皮肤使用（全库唯一），
       因此审计时把它们与 #id 白名单同等对待 —— 记录在案，而不是假装不存在。 */
    const scopeChecks = [
      { file: '12-zhulin.css', skin: 'zhulin', ids: ['#zlinBg', '#zlinHero', '#zhulinGate'],
        prefixes: ['.zh-', '.zl-'] },
      { file: '14-weilu.css', skin: 'weilu', ids: ['#weiluBg', '#weiluGate'],
        prefixes: ['.wl-'] },
      { file: '15-skyland.css', skin: 'skyland', ids: ['#skyBg', '#skyHero'],
        prefixes: [] },
      { file: '16-chunsheng.css', skin: 'chunsheng', ids: ['#chunBg', '#chunHero', '#chunGate'],
        prefixes: [] },
      { file: '17-paperstage.css', skin: 'paperstage', ids: ['#paperBg', '#paperHero'],
        prefixes: [] },
      { file: '18-shengxia.css', skin: 'shengxia', ids: ['#shengxiaBg', '#shengxiaHero', '#shengxiaGate'],
        prefixes: [] },
      { file: '19-qiufen.css', skin: 'qiufen', ids: ['#qiufenBg', '#qiufenHero', '#qiufenGate'],
        prefixes: [] },
      { file: '20-poster.css', skin: 'poster', ids: ['#posterBg', '#posterHero', '#posterGate'],
        prefixes: [] },
      { file: '21-mirror.css', skin: 'mirror', ids: ['#mirrorBg', '#mirrorHero', '#mirrorGate'],
        prefixes: [] },
      { file: '22-enamel.css', skin: 'enamel', ids: ['#enamelBg', '#enamelHero', '#enamelGate'],
        prefixes: [] },
    ];
    for (const check of scopeChecks) {
      const cssPath = path.join(ROOT, 'src', 'css', check.file);
      assert(fs.existsSync(cssPath), `缺少 src/css/${check.file}`);
      const css = fs.readFileSync(cssPath, 'utf8');
      /* 先剥掉注释再审计：注释里会出现「#zlinHero{display:none;} 是对照」这类句子，
         不剥掉会被误判成一条越界规则（15-skyland.css 里就有一处）。 */
      const cssBody = css.replace(/\/\*[\s\S]*?\*\//g, '');
      const outsideScope = [...cssBody.matchAll(/^\s*([^\n{}@/][^\n{}]*)\{/gm)]
        .flatMap(match => match[1].split(',').map(selector => selector.trim()))
        .filter(Boolean)
        /* 关键帧的百分比也可能带小数（99.9%），所以用 \d+(\.\d+)?% 而不是 \d+% */
        .filter(selector => !selector.startsWith('from') && !selector.startsWith('to') && !/^\d+(\.\d+)?%/.test(selector))
        .filter(selector => !selector.includes(`[data-skin="${check.skin}"]`)
          && !check.ids.some(id => selector.startsWith(id))
          && !check.prefixes.some(prefix => selector.startsWith(prefix))
          /* 皮肤商店里的卡片角标：选择器本身已用 data-skin-card 指明是哪套皮肤 */
          && !selector.startsWith(`.sk-card[data-skin-card="${check.skin}"]`)
          && !selector.startsWith(`#zlPullStage[data-pool="${check.skin}"]`)
          && !selector.startsWith(`#zlGachaSheet:has(.gp-tab[data-pool="${check.skin}"].on)`));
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
    for (const asset of requiredAssets) {
      assert(fs.existsSync(path.join(ROOT, 'src', 'assets', 'skins', 'shengxia', asset)),
        `缺少盛夏环游素材 ${asset}`);
    }
    for (const asset of requiredAssets) {
      assert(fs.existsSync(path.join(ROOT, 'src', 'assets', 'skins', 'qiufen', asset)),
        `缺少钟鸣秋分素材 ${asset}`);
    }
    /* 拼版：人物层已按用户决定移除（不做立绘），素材清单不含 fig_char */
    const posterAssets = requiredAssets.filter(asset => asset !== 'fig_char.webp');
    for (const asset of posterAssets) {
      assert(fs.existsSync(path.join(ROOT, 'src', 'assets', 'skins', 'poster', asset)),
        `缺少构成宣言素材 ${asset}`);
    }
    assert(!fs.existsSync(path.join(ROOT, 'src', 'assets', 'skins', 'poster', 'fig_char.webp')),
      '构成宣言的人物层已移除，fig_char.webp 不应存在');
    /* 镜中残局：全程序化 9 张，无立绘（同 poster 处理） */
    const mirrorAssets = requiredAssets.filter(asset => asset !== 'fig_char.webp');
    for (const asset of mirrorAssets) {
      assert(fs.existsSync(path.join(ROOT, 'src', 'assets', 'skins', 'mirror', asset)),
        `缺少镜中残局素材 ${asset}`);
    }
    assert(!fs.existsSync(path.join(ROOT, 'src', 'assets', 'skins', 'mirror', 'fig_char.webp')),
      '镜中残局无立绘，fig_char.webp 不应存在');
    /* 珐琅万象：SD 场景 + 程序化 fx，9 张、无立绘 */
    const enamelAssets = requiredAssets.filter(asset => asset !== 'fig_char.webp');
    for (const asset of enamelAssets) {
      assert(fs.existsSync(path.join(ROOT, 'src', 'assets', 'skins', 'enamel', asset)),
        `缺少珐琅万象素材 ${asset}`);
    }
    assert(!fs.existsSync(path.join(ROOT, 'src', 'assets', 'skins', 'enamel', 'fig_char.webp')),
      '珐琅万象无立绘，fig_char.webp 不应存在');

    console.log(JSON.stringify({
      ok: true,
      spring,
      pool,
      mobileLayout,
      portraitParticles,
      paper: paperBeforeMove,
      paperAfterMove,
      stageGlow: [stageGlowBefore, stageGlowAfter],
      intro: introReport,
      paperPool,
      enamelHome,
      enamelPool,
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
        path.join(artifactDir, 'enamel-home-desktop.png'),
        path.join(artifactDir, 'enamel-game-desktop.png'),
        path.join(artifactDir, 'enamel-home-mobile.png'),
        path.join(artifactDir, 'enamel-gacha-desktop.png'),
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
