/* ui/audio.js
   音频管理器：皮肤主题 BGM + 系统/对战 SFX
   —— 自动播放策略：首次用户手势后解锁
   —— 切肤：交叉淡入淡出到对应曲目
   —— 对战：BGM 闪避（duck），按指令/胜负播 SFX
   —— 音量与开关写入 saveData.audio（局外持久化）

   契约：
   - 不改共享 DOM 结构；音量控件由本模块注入 #audioDock
   - 粒子/皮肤系统零耦合；仅通过 onSkinApplied 与战斗调用点接入
*/
import { mut } from '../core/store.js';
import { saveGame } from '../persist/save.js';
import { bgmSources, sfxSources, BGM_TRACKS, STANCE_SFX } from '../data/audio.js';

/* ── 状态 ── */
const audio = {
  unlocked: false,
  enabled: true,       // 总开关
  bgmVol: 0.7,         // 0..1
  sfxVol: 0.8,
  ducked: false,
  duckFactor: 0.28,
  tempo: 1,
  currentSkin: null,   // requested track, also used by the dock label
  activeTrack: null,
  loading: null,
  requestId: 0,
  bgmA: null,          // 当前 BGM 元素
  bgmB: null,          // 交叉淡出用
  fadeTimer: null,
  sfxCache: new Map(),
  pendingUnlock: null,
};

function ensureSaveAudio(){
  if(!mut.saveData) return;
  if(!mut.saveData.audio) mut.saveData.audio = {};
  const a = mut.saveData.audio;
  if(typeof a.enabled !== 'boolean') a.enabled = true;
  if(typeof a.bgmVol !== 'number') a.bgmVol = 0.7;
  if(typeof a.sfxVol !== 'number') a.sfxVol = 0.8;
  audio.enabled = a.enabled;
  audio.bgmVol = a.bgmVol;
  audio.sfxVol = a.sfxVol;
}

function persist(){
  if(!mut.saveData) return;
  mut.saveData.audio = {
    enabled: audio.enabled,
    bgmVol: audio.bgmVol,
    sfxVol: audio.sfxVol,
  };
  try{ saveGame(); }catch(e){ /* 音量不必阻塞 */ }
}

/* 滑杆拖动时防抖落盘，避免每次 input 都写 localStorage 卡顿 */
let persistTimer = null;
function persistDebounced(){
  if(persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => { persistTimer = null; persist(); }, 250);
}

function pickSource(src){
  /* 优先 ogg；若浏览器不支持再靠 audio 元素 error 回退 mp3 —— 简化：同时建 source 链 */
  return src;
}

function makeAudio(srcObj, { loop = false, volume = 1 } = {}){
  const el = new Audio();
  el.loop = loop;
  el.preload = 'auto';
  el.volume = volume;
  el.crossOrigin = 'anonymous';
  /* ogg 为主，mp3 兜底 */
  if(srcObj.ogg){
    const s1 = document.createElement('source');
    s1.src = srcObj.ogg; s1.type = 'audio/ogg';
    el.appendChild(s1);
  }
  if(srcObj.mp3){
    const s2 = document.createElement('source');
    s2.src = srcObj.mp3; s2.type = 'audio/mpeg';
    el.appendChild(s2);
  }
  return el;
}

function effectiveBgmVolume(track = audio.activeTrack || audio.currentSkin){
  const base = audio.bgmVol * (BGM_TRACKS[track]?.vol ?? 0.55);
  return audio.ducked ? base * (audio.duckFactor || 0.28) : base;
}

function applyBgmVolume(){
  if(audio.bgmA && !audio.fadeTimer){
    audio.bgmA.volume = Math.min(1, effectiveBgmVolume());
    try{
      audio.bgmA.preservesPitch = true;
      audio.bgmA.playbackRate = audio.tempo || 1;
    }catch(e){}
  }
}

/* ── 解锁（自动播放策略） ── */
export function unlockAudio(){
  if(audio.unlocked) return true;
  audio.unlocked = true;
  /* 用静音短播触发手势后播放权限 */
  try{
    const g = new Audio();
    g.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
    g.volume = 0;
    const p = g.play();
    if(p && p.catch) p.catch(()=>{});
  }catch(e){}
  if(audio.pendingUnlock){
    const fn = audio.pendingUnlock;
    audio.pendingUnlock = null;
    fn();
  } else if(audio.currentSkin){
    playBgm(audio.currentSkin, { immediate:true });
  }
  return true;
}

function whenUnlocked(fn){
  if(audio.unlocked){ fn(); return; }
  audio.pendingUnlock = fn;
}

/* ── BGM ── */
function disposeBgm(el){
  if(!el) return;
  el.pause();
  el.replaceChildren();
  el.removeAttribute('src');
  el.load();
}

function clearFade(){
  if(audio.fadeTimer) clearInterval(audio.fadeTimer);
  audio.fadeTimer = null;
  disposeBgm(audio.bgmB);
  audio.bgmB = null;
}

export function playBgm(skinId, { immediate = false, fadeMs = 700 } = {}){
  const id = BGM_TRACKS[skinId] ? skinId : 'neon';
  audio.currentSkin = id;
  refreshDock();
  if(!audio.enabled){ stopBgm(); return; }
  const request = ++audio.requestId;
  const replaced = audio.loading;
  audio.loading = null;
  disposeBgm(replaced);
  if(audio.activeTrack === id && audio.bgmA && !audio.bgmA.paused && !immediate) return;

  whenUnlocked(() => {
    if(request !== audio.requestId || !audio.enabled) return;
    const next = makeAudio(bgmSources(id), { loop:true, volume:immediate ? effectiveBgmVolume(id) : 0 });
    audio.loading = next;
    // Call play within the user's gesture when present. Awaiting it also waits
    // for a decoded source, so the previous theme stays audible until then.
    next.play().then(() => {
      if(request !== audio.requestId || !audio.enabled){ disposeBgm(next); return; }
      audio.loading = null;
      const prev = audio.bgmA;
      clearFade();
      audio.bgmA = next;
      audio.activeTrack = id;
      if(!prev || immediate){ disposeBgm(prev); applyBgmVolume(); return; }
      const t0 = performance.now();
      const from = prev.volume;
      audio.bgmB = prev;
      audio.fadeTimer = setInterval(() => {
        const fraction = Math.min(1, (performance.now() - t0) / Math.max(1, fadeMs));
        prev.volume = from * (1 - fraction);
        next.volume = effectiveBgmVolume(id) * fraction;
        if(fraction >= 1) clearFade();
      }, 30);
    }).catch(error => {
      if(request !== audio.requestId) return;
      audio.loading = null;
      disposeBgm(next);
      if(error.name === 'NotAllowedError'){
        audio.unlocked = false;
        audio.pendingUnlock = () => playBgm(id, { immediate:true });
      }
    });
  });
}

export function stopBgm(){
  audio.requestId++;
  audio.pendingUnlock = null;
  clearFade();
  disposeBgm(audio.loading);
  disposeBgm(audio.bgmA);
  audio.loading = null;
  audio.bgmA = null;
  audio.activeTrack = null;
}

export function setBgmEnabled(on){
  audio.enabled = !!on;
  persist();
  if(!on) stopBgm();
  else if(audio.currentSkin) playBgm(audio.currentSkin, { immediate:true });
  refreshDock();
}

export function setBgmVolume(v){
  audio.bgmVol = Math.max(0, Math.min(1, v));
  persistDebounced();
  applyBgmVolume();
  refreshDock();
}

export function setSfxVolume(v){
  audio.sfxVol = Math.max(0, Math.min(1, v));
  persistDebounced();
  refreshDock();
}

export function getAudioState(){
  return {
    enabled: audio.enabled,
    bgmVol: audio.bgmVol,
    sfxVol: audio.sfxVol,
    unlocked: audio.unlocked,
    skin: audio.currentSkin,
  };
}

/* ── SFX ── */
export function playSfx(clipId, { volumeScale = 1 } = {}){
  if(!audio.enabled || !audio.unlocked) return;
  if(audio.sfxVol <= 0) return;
  try{
    const src = sfxSources(clipId);
    const key = clipId;
    let pool = audio.sfxCache.get(key);
    if(!pool){
      pool = [];
      audio.sfxCache.set(key, pool);
    }
    /* 简单池：最多同时 3 个同名片段 */
    let el = pool.find(a => a.paused || a.ended);
    if(!el || pool.length >= 3){
      if(pool.length >= 3){
        el = pool.shift();
        try{ el.pause(); }catch(e){}
      } else {
        el = makeAudio(src, { loop:false });
        pool.push(el);
      }
    }
    /* 换源（池复用时） */
    const want = src.ogg || src.mp3;
    if(el.src !== want && !el.querySelector('source')){
      el.src = want;
    } else if(el.getAttribute('src') !== want){
      el.setAttribute('src', want);
    }
    el.volume = Math.min(1, audio.sfxVol * volumeScale);
    el.currentTime = 0;
    el.play().catch(()=>{});
  }catch(e){}
}

export function playStanceSfx(stanceId){
  const clip = STANCE_SFX[stanceId] || 'battle_select';
  playSfx(clip);
}

/* ── 对战/情境闪避与节奏张力 ── */
export function duckBgm(on, factor = 0.28){
  audio.duckFactor = factor;
  if(audio.ducked === !!on && factor === 0.28) return;
  audio.ducked = !!on;
  applyBgmVolume();
}

export function setBgmTempo(rate = 1){
  audio.tempo = Math.max(0.85, Math.min(1.15, Number(rate) || 1));
  applyBgmVolume();
}

/* ── 皮肤钩子 ── */
export function onSkinForAudio(skinId){
  playBgm(skinId);
}

/* ── 音量浮层 ── */
let dockBound = false;

export function initAudioDock(){
  ensureSaveAudio();
  applyEnergySaver();
  if(dockBound) { refreshDock(); return; }
  let dock = document.getElementById('audioDock');
  if(!dock){
    dock = document.createElement('div');
    dock.id = 'audioDock';
    dock.setAttribute('role', 'group');
    dock.setAttribute('aria-label', '音频与显示设置');
    document.body.appendChild(dock);
  }
  dock.innerHTML = `
    <button type="button" class="ad-toggle" id="adToggle" aria-pressed="true" aria-expanded="false" title="音乐开关">🎵</button>
    <div class="ad-panel" id="adPanel" hidden>
      <label class="ad-row" for="adBgm"><span>BGM</span>
        <input type="range" id="adBgm" min="0" max="100" step="1" value="70" aria-label="背景音乐音量">
        <span class="ad-val" id="adBgmVal">70</span>
      </label>
      <label class="ad-row" for="adSfx"><span>SFX</span>
        <input type="range" id="adSfx" min="0" max="100" step="1" value="80" aria-label="音效音量">
        <span class="ad-val" id="adSfxVal">80</span>
      </label>
      <label class="ad-row ad-check" for="adEnergy"><span>节能</span>
        <input type="checkbox" id="adEnergy" aria-label="节能模式（降低背景动画）">
      </label>
      <div class="ad-now" id="adNow"></div>
    </div>`;
  dockBound = true;

  const toggle = dock.querySelector('#adToggle');
  const panel = dock.querySelector('#adPanel');
  const bgm = dock.querySelector('#adBgm');
  const sfx = dock.querySelector('#adSfx');
  const energy = dock.querySelector('#adEnergy');
  const now = dock.querySelector('#adNow');
  const bgmVal = dock.querySelector('#adBgmVal');
  const sfxVal = dock.querySelector('#adSfxVal');

  toggle.onclick = () => {
    unlockAudio();
    const open = panel.hasAttribute('hidden');
    if(open){ panel.removeAttribute('hidden'); toggle.setAttribute('aria-expanded', 'true'); }
    else { panel.setAttribute('hidden', ''); toggle.setAttribute('aria-expanded', 'false'); }
    refreshDock();
  };

  function bindRange(el, valEl, apply){
    if(!el) return;
    const sync = () => {
      const v = Math.max(0, Math.min(100, Number(el.value) || 0));
      if(valEl) valEl.textContent = String(v);
      apply(v / 100);
    };
    /* input 覆盖拖动/键盘；pointerdown 先解锁音频 */
    el.addEventListener('pointerdown', () => { unlockAudio(); }, { passive:true });
    el.addEventListener('input', sync, { passive:true });
    el.addEventListener('change', sync, { passive:true });
    el.addEventListener('keydown', (e) => {
      if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','PageUp','PageDown'].includes(e.key)){
        unlockAudio();
        /* 让原生先改 value，再同步 */
        setTimeout(sync, 0);
      }
    });
  }
  bindRange(bgm, bgmVal, setBgmVolume);
  bindRange(sfx, sfxVal, setSfxVolume);

  if(energy){
    energy.checked = !!(mut.saveData?.settings?.energySaver);
    energy.onchange = () => setEnergySaver(energy.checked);
  }
  toggle.oncontextmenu = (e) => {
    e.preventDefault();
    setBgmEnabled(!audio.enabled);
  };

  /* 首次手势解锁 */
  const unlockOnce = () => {
    unlockAudio();
    window.removeEventListener('pointerdown', unlockOnce);
    window.removeEventListener('keydown', unlockOnce);
  };
  window.addEventListener('pointerdown', unlockOnce, { once:false });
  window.addEventListener('keydown', unlockOnce, { once:false });

  refreshDock();
}

export function setEnergySaver(on){
  ensureSaveAudio();
  if(!mut.saveData.settings) mut.saveData.settings = {};
  mut.saveData.settings.energySaver = !!on;
  try{ saveGame(); }catch(e){}
  applyEnergySaver();
}

function applyEnergySaver(){
  const on = !!(mut.saveData?.settings?.energySaver)
    || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  document.body.classList.toggle('energy-saver', on);
}

export function refreshDock(){
  const toggle = document.getElementById('adToggle');
  const bgm = document.getElementById('adBgm');
  const sfx = document.getElementById('adSfx');
  const energy = document.getElementById('adEnergy');
  const now = document.getElementById('adNow');
  const bgmVal = document.getElementById('adBgmVal');
  const sfxVal = document.getElementById('adSfxVal');
  const bgmN = Math.round(audio.bgmVol * 100);
  const sfxN = Math.round(audio.sfxVol * 100);
  if(toggle){
    toggle.textContent = audio.enabled ? '🎵' : '🔇';
    toggle.setAttribute('aria-pressed', String(audio.enabled));
    toggle.title = audio.enabled ? '音频开（右键静音）' : '音频关';
  }
  /* 只在用户未拖动时回写，避免和 input 事件打架 */
  if(bgm && document.activeElement !== bgm) bgm.value = String(bgmN);
  if(sfx && document.activeElement !== sfx) sfx.value = String(sfxN);
  if(bgmVal) bgmVal.textContent = String(bgmN);
  if(sfxVal) sfxVal.textContent = String(sfxN);
  if(energy) energy.checked = !!(mut.saveData?.settings?.energySaver);
  if(now){
    const t = BGM_TRACKS[audio.currentSkin];
    now.textContent = t ? `♪ ${t.title} — ${t.mood}` : '';
  }
}

/* ── 对战便捷封装 ── */
export const battleAudio = {
  open(){ duckBgm(true, 0.34); setBgmTempo(1.06); playSfx('battle_select'); },
  close(){ setBgmTempo(1.0); duckBgm(false); },
  pickCard(){ playSfx('battle_select', { volumeScale:0.7 }); },
  pickStance(id){ playStanceSfx(id); },
  scout(){ playSfx('battle_scout'); },
  round(stanceId, winner, adv){
    playStanceSfx(stanceId);
    setTimeout(() => {
      if(winner === 'me') playSfx((adv || 0) >= 3 ? 'battle_momentum' : 'battle_win', { volumeScale:0.85 });
      else if(winner === 'opp') playSfx('battle_lose', { volumeScale:0.7 });
      else playSfx('battle_draw', { volumeScale:0.7 });
    }, 220);
  },
  over(won){
    setBgmTempo(1.0);
    duckBgm(false);
    playSfx(won ? 'battle_win' : 'battle_lose');
  },
};

/* ── 情境音效（突发事件 / 终局结算） ── */
export const sceneAudio = {
  eventOpen(){ duckBgm(true, 0.56); playSfx('ui_select', { volumeScale:0.65 }); },
  eventOutcome(celebrate, shake){
    if(celebrate) playSfx('battle_momentum', { volumeScale:0.7 });
    else if(shake) playSfx('ui_error', { volumeScale:0.7 });
    else playSfx('ui_confirm', { volumeScale:0.6 });
  },
  eventClose(){ duckBgm(false); },
  settle(score){
    if(score >= 90) playSfx('battle_win', { volumeScale:0.95 });
    else if(score >= 75) playSfx('battle_momentum', { volumeScale:0.85 });
    else playSfx('ui_confirm', { volumeScale:0.7 });
  },
};
