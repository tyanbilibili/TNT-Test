/* Browser check for the rebuilt Bamboo Folio and soundtrack playback. */
'use strict';
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { mkdir } = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const out = path.join(root,'artifacts','zhulin');
const port = 8100;
const origin = `http://localhost:${port}`;
const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const server = spawn(process.execPath,['scripts/serve.js'],{cwd:root,env:{...process.env,PORT:String(port)},windowsHide:true});
let browser;
async function run(){
  await new Promise((resolve,reject)=>{
    const deadline = setTimeout(()=>reject(Error('server startup timed out')),5000);
    server.once('error',e=>{clearTimeout(deadline);reject(e);});
    server.stdout.once('data',()=>{clearTimeout(deadline);resolve();});
  });
  await mkdir(out,{recursive:true});
  browser = await chromium.launch({headless:true,executablePath:process.env.EDGE_PATH||edge});
  const page = await browser.newPage({viewport:{width:1440,height:950},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.url().startsWith(origin)&&r.status()>=400) errors.push(`${r.status()} ${r.url()}`);});
  // Observe real media elements: browser still loads/decodes and plays the tracks.
  await page.addInitScript(()=>{
    const NativeAudio = window.Audio;
    window.__tracks = [];
    window.Audio = function(...args){ const el=new NativeAudio(...args); window.__tracks.push(el); return el; };
    window.Audio.prototype=NativeAudio.prototype;
  });
  await page.goto(origin);
  await page.waitForFunction(()=>Boolean(window.__TNT));
  await page.evaluate(async()=>{
    const { saveGame } = await import('/src/js/persist/save.js');
    const sd=window.__TNT.mut.saveData;
    sd.count=1; sd.gems=160; sd.pools.zhulin={pulls:149,pity:149};
    for(const id of ['zhulin','qiufen','paperstage','onair']) if(id!=='zhulin') sd.pools[id]={pulls:79,pity:79};
    saveGame();
  });
  await page.reload();
  await page.locator('#btnZlGacha').click();
  for(const [id,rate,pity] of [['qiufen','1.2%',150],['onair','1.2%',150],['paperstage','1.2%',150],['weilu','4%',80],['zhulin','1.2%',150]]){
    await page.locator(`.gp-tab[data-pool="${id}"]`).click();
    assert.equal((await page.locator('.zl-rate-num').innerText()).replace(/\s/g,''),rate);
    assert.ok((await page.locator('.zl-note').innerText()).includes(`第 ${pity} 抽必定获得`),id);
    if(['onair','paperstage','qiufen'].includes(id)) assert.equal(await page.locator('.zl-stat-val').last().innerText(),'71');
  }
  await page.screenshot({path:path.join(out,'pool.png')});
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.locator('#zlGachaSheet').evaluate(el=>el.scrollWidth-el.clientWidth<=2));
  await page.locator('#zlPull1').click();
  await page.locator('#zlPullStage.reveal .zl-pri-card.hit').waitFor();
  await page.screenshot({path:path.join(out,'ink-reveal-mobile.png')});
  assert.deepEqual(await page.evaluate(()=>window.__TNT.mut.saveData.pools.zhulin),{pulls:150,pity:0});
  await page.locator('#zlPullDone').click();
  await page.locator('#zlUseNow').click();
  await page.locator('button[data-use="zhulin"]').click();
  await playing('zhulin');
  await page.locator('#skinDone').click();
  await page.locator('.zg-cover').waitFor();
  assert.equal(await page.locator('#zhulinGate').isVisible(),false);
  for(const width of [320,390,1440]){
    await page.setViewportSize({width,height:width===1440?950:844});
    await noOverflow(`home ${width}`);
    if(width!==320) await snapshot(`home-${width===1440?'desktop':'mobile'}.png`);
  }
  await page.locator('#seedInput').fill('SMKTEST1');
  await page.locator('#modeGrid > .featured').press('Enter');
  await page.locator('.zg-ledger[data-folio="draft"]').waitFor();
  await page.evaluate(()=>window.quickRest());
  await page.locator('.zg-ledger[data-folio="ready"]').waitFor();
  assert.equal(await page.locator('.zg-ticks [data-written]').count(),7);
  await snapshot('game-desktop.png');
  for (const width of [320,390]){
    await page.setViewportSize({width,height:844});
    await noOverflow(`game ${width}`);
    if(width===390) await snapshot('game-mobile.png');
  }
  await page.setViewportSize({width:1440,height:950});
  await page.locator('#execBtn').click();
  await page.locator('.zg-ledger[data-folio="live"]').waitFor();
  await page.locator('#curSkip').click();
  for(let i=0;i<40 && !(await page.locator('.zg-day').innerText()).includes('二');i++){
    const close=page.locator('#evOverlay.show :is(#evDone,#evX)').first();
    if(await close.isVisible()) await close.click();
    await page.waitForTimeout(100);
  }
  assert.match(await page.locator('.zg-day').innerText(),/二/);
  assert.equal(await page.locator('#audioDock').count(), 0);
  await page.locator('#btnSettingsGame').click();
  await page.locator('#settingsOverlay.show #setBgmRange').waitFor();
  await page.locator('#settingsDone').click();
  await page.locator('#btnTheme').click();
  await page.locator('button[data-use="cream"]').click();
  assert.equal(await page.locator('.zg-cover,.zg-ledger,[data-zg-key]').count(),0);
  await playing('default');
  await page.locator('button[data-use="zhulin"]').click();
  await playing('zhulin');
  await page.locator('#skinDone').click();

  const peek = await page.evaluate(async()=>{
    const { setBgmEnabled,setBgmVolume,playBgm }=await import('/src/js/ui/audio.js');
    playBgm('ocean'); playBgm('sakura'); setBgmVolume(.41); setBgmEnabled(false);
    return {...window.__TNT.mut.saveData.audio};
  });
  assert.equal(peek.enabled,false); assert.equal(peek.bgmVol,.41);
  await page.waitForFunction(()=>!window.__tracks.some(a=>a.loop&&!a.paused));
  await page.reload();
  await page.waitForFunction(()=>Boolean(window.__TNT));
  assert.equal(await page.evaluate(()=>window.__TNT.mut.saveData.audio.enabled),false);
  assert.equal(await page.evaluate(()=>window.__TNT.mut.saveData.audio.bgmVol),.41);
  assert.equal(await page.locator('html').getAttribute('data-skin'),'zhulin');
  // Finish an existing run to verify the newly styled scorebook.
  await page.locator('#modeGrid > .featured').press('Enter');
  await page.evaluate(async()=>{const {settleFinal}=await import('/src/js/game/settle.js');settleFinal();});
  await page.locator('#settle.show .settle-hero').waitFor();
  await page.waitForTimeout(600);
  await snapshot('archive.png');
  assert.deepEqual(errors,[]);
  console.log(`✅ 四池文案、竹林第 150 抽解锁、换肤、排班及播报、桌面 / 手机、曲目切换与设置持久化通过。${out}`);
  async function playing(id){
    await page.waitForFunction(key=>window.__tracks.some(a=>a.loop&&!a.paused&&a.readyState>=2&&a.currentSrc.includes(`/bgm/${key}.`)),id);
    await page.waitForFunction(()=>window.__tracks.filter(a=>a.loop&&!a.paused).length===1);
  }
  async function noOverflow(label){
    const dims=await page.evaluate(()=>({w:innerWidth,scroll:document.documentElement.scrollWidth}));
    assert.ok(dims.scroll-dims.w<=2,`${label}: ${JSON.stringify(dims)}`);
  }
  async function snapshot(filename){
    await page.evaluate(()=>{window.scrollTo(0,0);document.querySelectorAll('.gtoast').forEach(e=>e.remove());});
    await page.screenshot({path:path.join(out,filename),animations:'disabled'});
  }
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{server.kill();await browser?.close();});
