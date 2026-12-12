/* End-to-end contract for TX–07. npm run verify covers other skins separately. */
'use strict';
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const { mkdir } = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const out = path.join(root, 'artifacts', 'onair');
const port = 8099;
const origin = `http://localhost:${port}`;
const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const server = spawn(process.execPath, ['scripts/serve.js'], { cwd:root, env:{ ...process.env, PORT:String(port) }, windowsHide:true });
let browser;

async function run() {
  const ready = new Promise((resolve, reject) => {
    server.stdout.once('data', resolve);
    server.once('error', reject);
    server.once('exit', code => reject(new Error(`server exited (${code})`)));
  });
  const timer = setTimeout(() => server.kill(), 5000);
  try { await ready; } finally { clearTimeout(timer); }
  await mkdir(out, { recursive:true });
  browser = await chromium.launch({ executablePath:process.env.EDGE_PATH || edge, headless:true });
  const page = await browser.newPage({ viewport:{ width:1440, height:950 }, reducedMotion:'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', res => { if (res.url().startsWith(origin) && res.status() >= 400) errors.push(`${res.status()} ${res.url()}`); });
  await page.goto(origin);
  await page.waitForFunction(() => Boolean(window.__TNT));
  await page.evaluate(async () => {
    // Seed a fresh test save one draw before the guaranteed unlock; never use a player save.
    const app = window.__TNT;
    app.mut.saveData.count = 1;
    app.mut.saveData.gems = 120;
    app.mut.saveData.pools.onair = { pity:149, pulls:149 };
    const { saveGame } = await import('/src/js/persist/save.js');
    saveGame();
  });
  await page.reload();
  await page.waitForFunction(() => Boolean(window.__TNT));
  await page.locator('#btnZlGacha').click();
  await page.locator('.gp-tab[data-pool="onair"]').click();
  assert.equal(await page.locator('.gp-tab').count(), 10);
  assert.match(await page.locator('#zlGachaSheet .zl-banner-name').innerText(), /开播前七秒/);
  assert.match(await page.locator('#zlBannerImg').evaluate(e => e.style.backgroundImage), /onair\/stage\.webp/);
  await page.screenshot({ path:path.join(out, 'pool.png') });
  await page.setViewportSize({ width:390, height:844 });
  assert.ok(await page.locator('#zlGachaSheet').evaluate(el => el.scrollWidth - el.clientWidth <= 2), 'pool 390 horizontal overflow');
  await page.screenshot({ path:path.join(out, 'pool-mobile.png') });
  await page.setViewportSize({ width:1440, height:950 });
  assert.match(await page.locator('.zl-rate-num').innerText(), /1\.2%/);
  assert.match(await page.locator('.zl-note').innerText(), /第 150 抽必定获得/);
  await page.locator('#zlPull1').click();
  await page.locator('#zlPullStage.reveal .zl-pri-card.hit').waitFor();
  assert.match(await page.locator('#zlPullStage').evaluate(e => getComputedStyle(e,'::before').content), /ON AIR/);
  assert.deepEqual(await page.evaluate(() => ({ ...window.__TNT.mut.saveData.pools.onair })), { pity:0, pulls:150 });
  assert.equal(await page.evaluate(() => window.__TNT.mut.saveData.gems), 108);
  await page.screenshot({ path:path.join(out, 'unlock.png') });
  await page.locator('#zlPullDone').click();
  await page.locator('#zlUseNow').click();
  await page.locator('button[data-use="onair"]').click();
  await page.locator('#skinDone').click();
  await page.reload();
  await page.locator('.oa-monitor').waitFor();
  assert.equal(await page.locator('html').getAttribute('data-skin'), 'onair');
  assert.equal(await page.locator('.oa-slate').count(), 0, 'reduced motion should omit the slate');
  await page.locator('[data-oa-source="2"]').click();
  assert.equal(await page.locator('.oa-monitor').getAttribute('data-feed'), '2');
  assert.equal(await page.locator('[data-oa-source="2"]').getAttribute('aria-pressed'), 'true');
  await page.locator('[data-oa-source="1"]').click();
  await page.evaluate(() => { window.scrollTo(0, 0); document.querySelectorAll('.gtoast').forEach(el => el.remove()); });
  await page.screenshot({ path:path.join(out, 'home-desktop.png') });
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height:844 });
    await assertNoOverflow(`home ${width}`);
    if (width === 390) await page.screenshot({ path:path.join(out, 'home-mobile.png'), fullPage:true });
  }
  await page.setViewportSize({ width:1440, height:950 });
  await page.locator('#seedInput').fill('SMKTEST1');
  await page.locator('#modeGrid > .featured').press('Enter');
  await page.locator('#game').waitFor();
  await waitLive('standby');
  assert.equal(await page.locator('.oa-cue i').count(), 7);
  await page.evaluate(() => window.quickRest());
  await waitLive('ready');
  assert.equal(await page.locator('.oa-cue [data-oa-track="rest"]').count(), 7);
  await page.locator('#slots [data-del="6"]').click();
  await waitLive('standby');
  await page.evaluate(() => window.quickRest());
  await waitLive('ready');
  await page.screenshot({ path:path.join(out, 'game-desktop.png') });
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height:844 });
    await assertNoOverflow(`game ${width}`);
    if (width === 390) await page.screenshot({ path:path.join(out, 'game-mobile.png') });
  }
  await page.setViewportSize({ width:1440, height:950 });
  await page.locator('#execBtn').click();
  await waitLive('live');
  await page.locator('#curtain.show').waitFor();
  await page.screenshot({ path:path.join(out, 'live.png') });
  await page.locator('#curSkip').click();
  for (let i = 0; i < 40 && await page.locator('.oa-day').innerText() !== 'DAY 02'; i++) {
    const close = page.locator('#evOverlay.show :is(#evDone, #evX)').first();
    if (await close.isVisible()) await close.click();
    await page.waitForTimeout(100);
  }
  assert.equal(await page.locator('.oa-day').innerText(), 'DAY 02');
  await waitLive('standby');

  // Switching mid-game leaves neither nodes/observers nor foreign panel arrangement behind.
  await page.locator('#btnTheme').click();
  await page.locator('button[data-use="cream"]').click();
  assert.equal(await page.locator('.oa-rundown,.oa-monitor,[data-oa-key],[data-oa-track]').count(), 0);
  assert.notEqual(await page.locator('#game .col-main').evaluate(el => getComputedStyle(el).display), 'contents');
  await page.emulateMedia({ reducedMotion:'no-preference' });
  await page.locator('button[data-use="onair"]').click();
  await page.locator('.oa-slate').waitFor();
  assert.equal(await page.locator('.oa-slate').evaluate(el => getComputedStyle(el).pointerEvents), 'none');
  await page.locator('.oa-slate').waitFor({ state:'detached' });
  await page.emulateMedia({ reducedMotion:'reduce' });
  assert.equal(await page.locator('.oa-rundown').count(), 1);
  await waitLive('standby');
  await page.locator('#skinDone').click();

  // Solo mode has three distinct cue keys and goes ready after three slots, not seven.
  await page.evaluate(async () => {
    const { backToHome } = await import('/src/js/ui/home.js');
    backToHome();
  });
  await page.locator('#modeGrid .qdbtn[data-m="2"][data-q="1"]').click();
  assert.equal(await page.locator('.oa-cue i').count(), 3);
  await page.evaluate(() => window.quickRest());
  await waitLive('ready');
  await page.evaluate(async () => {
    const { settleFinal } = await import('/src/js/game/settle.js');
    settleFinal();
  });
  await page.locator('#settle.show .settle-hero').waitFor();
  await page.waitForTimeout(600);
  await page.screenshot({ path:path.join(out, 'archive.png') });
  await page.setViewportSize({ width:390, height:844 });
  await assertNoOverflow('archive 390');
  assert.ok(await page.locator('#settle').evaluate(el => el.scrollWidth - el.clientWidth <= 2));
  await page.locator('#stHome').click();
  await page.locator('.oa-monitor').waitFor();
  const badScopes = await page.evaluate(() => {
    const sheet = Array.from(document.styleSheets).find(s => s.href.endsWith('/25-onair.css'));
    const prefixes = ['[data-skin="onair"]', '[data-skin-card="onair"]', '#zlGachaSheet:has(.gp-tab.on[data-pool="onair"])', '#zlPullStage[data-pool="onair"]'];
    // Track paren/bracket nesting: commas inside :is() are not selector separators.
    const split = selector => {
      let depth = 0, start = 0, parts = [];
      for (let i = 0; i < selector.length; i++) {
        if (selector[i] === '(' || selector[i] === '[') depth++;
        if (selector[i] === ')' || selector[i] === ']') depth--;
        if (!depth && selector[i] === ',') { parts.push(selector.slice(start, i).trim()); start = i + 1; }
      }
      return [...parts, selector.slice(start).trim()];
    };
    const collect = rules => [...rules].flatMap(rule => {
      if (rule instanceof CSSMediaRule) return collect(rule.cssRules);
      if (rule instanceof CSSKeyframesRule) return rule.name.startsWith('oa-') ? [] : [rule.name];
      return split(rule.selectorText || '').filter(sel => !prefixes.some(prefix => sel.startsWith(prefix)));
    });
    return collect(sheet.cssRules);
  });
  assert.deepEqual(badScopes, [], 'unscoped skin CSS');
  assert.deepEqual(errors, [], 'page or resource errors');
  console.log(`✅ TX–07: pool → unlock → equip → reload → cue/execute → switch → solo → archive. Screenshots: ${out}`);

  async function waitLive(value) { await page.locator(`.oa-rundown[data-live="${value}"]`).waitFor(); }
  async function assertNoOverflow(label) {
    const spill = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (spill > 2) console.error(await page.evaluate(() => [...document.querySelectorAll('body *')]
      .map(el => [el, el.getBoundingClientRect()]).filter(([el,r]) => r.width > 0 && r.right > innerWidth+2)
      .sort((a,b) => b[1].right-a[1].right).slice(0,15).map(([el,r]) => [el.id,el.className,r.left,r.right,getComputedStyle(el).visibility])));
    assert.ok(spill <= 2, `${label}: ${spill}px horizontal overflow`);
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; })
  .finally(async () => { server.kill(); await browser?.close(); });
