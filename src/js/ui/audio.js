/* ui/audio.js
   音频管理器 + 设置界面：皮肤主题 BGM + 系统/对战 SFX + 显示偏好
   —— 自动播放策略：首次用户手势后解锁
   —— 切肤：不同曲目间交叉淡入淡出，共用同一首曲目时无缝续播
   —— 对战：BGM 闪避（duck），按指令/胜负播 SFX
   —— 音量、开关与节能模式写入 saveData（局外持久化）
*/
import { mut } from '../core/store.js';
import { $, esc } from '../core/util.js';
import { saveGame } from '../persist/save.js';
import { bgmSources, bgmTrackKey, sfxSources, BGM_TRACKS, STANCE_SFX } from '../data/audio.js';

const DEFAULT_AUDIO = { enabled: true, bgmVol: 0.7, sfxVol: 0.8 };

/* ── 状态 ── */
const audio = {
  unlocked: false,
  enabled: true,       // 总开关
  bgmVol: 0.7,         // 0..1
  sfxVol: 0.8,
  ducked: false,
  duckFactor: 0.28,
  tempo: 1,
  currentSkin: null,   // 当前皮肤 id（用于曲名与分轨音量）
  activeTrack: null,   // 正在播放的底层曲目键（如 'default' / 'zhulin'）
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
  if(typeof a.enabled !== 'boolean') a.enabled = DEFAULT_AUDIO.enabled;
  if(typeof a.bgmVol !== 'number') a.bgmVol = DEFAULT_AUDIO.bgmVol;
  if(typeof a.sfxVol !== 'number') a.sfxVol = DEFAULT_AUDIO.sfxVol;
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

function effectiveBgmVolume(skinId = audio.currentSkin){
  const base = audio.bgmVol * (BGM_TRACKS[skinId]?.vol ?? 0.55);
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
  refreshSettingsUI();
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
  const trackKey = bgmTrackKey(id);
  audio.currentSkin = id;
  refreshSettingsUI();
  if(!audio.enabled){ stopBgm(); return; }
  const request = ++audio.requestId;
  const replaced = audio.loading;
  audio.loading = null;
  disposeBgm(replaced);
  /* 切换共用同一首默认曲目的皮肤时，无缝继续播放，不从头打断 */
  if(audio.activeTrack === trackKey && audio.bgmA && !audio.bgmA.paused && !immediate){
    applyBgmVolume();
    return;
  }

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
      audio.activeTrack = trackKey;
      refreshSettingsUI();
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
        refreshSettingsUI();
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
  refreshSettingsUI();
}

export function setBgmEnabled(on){
  audio.enabled = !!on;
  persist();
  if(!on) stopBgm();
  else if(audio.currentSkin) playBgm(audio.currentSkin, { immediate:true });
  refreshSettingsUI();
}

export function setBgmVolume(v){
  audio.bgmVol = Math.max(0, Math.min(1, v));
  persistDebounced();
  applyBgmVolume();
  refreshSettingsUI();
}

export function setSfxVolume(v){
  audio.sfxVol = Math.max(0, Math.min(1, v));
  persistDebounced();
  refreshSettingsUI();
}

export function getAudioState(){
  return {
    enabled: audio.enabled,
    bgmVol: audio.bgmVol,
    sfxVol: audio.sfxVol,
    unlocked: audio.unlocked,
    skin: audio.currentSkin,
    trackKey: audio.activeTrack,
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

/* ── 初始化（无右下角浮窗，音量控制统一放入设置界面） ── */
let audioInitialized = false;

export function initAudio(){
  ensureSaveAudio();
  applyEnergySaver();
  const legacyDock = document.getElementById('audioDock');
  if(legacyDock) legacyDock.remove();
  if(audioInitialized) return;
  audioInitialized = true;

  const unlockOnce = () => {
    unlockAudio();
    window.removeEventListener('pointerdown', unlockOnce);
    window.removeEventListener('keydown', unlockOnce);
  };
  window.addEventListener('pointerdown', unlockOnce);
  window.addEventListener('keydown', unlockOnce);
}

/* 兼容旧导出名 */
export const initAudioDock = initAudio;

export function setEnergySaver(on){
  ensureSaveAudio();
  if(!mut.saveData.settings) mut.saveData.settings = {};
  mut.saveData.settings.energySaver = !!on;
  try{ saveGame(); }catch(e){}
  applyEnergySaver();
  refreshSettingsUI();
}

function applyEnergySaver(){
  const on = !!(mut.saveData?.settings?.energySaver)
    || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  document.body.classList.toggle('energy-saver', on);
}

/* ── 设置界面（#settingsOverlay / #settingsSheet） ── */
function setRangeFill(el, pct){
  if(el) el.style.setProperty('--set-pct', `${Math.max(0, Math.min(100, pct))}%`);
}

export function openSettings(){
  const ov = $('settingsOverlay');
  if(!ov) return;
  ensureSaveAudio();
  renderSettings();
  ov.classList.add('show');
}

export function closeSettings(){
  const ov = $('settingsOverlay');
  if(ov) ov.classList.remove('show');
  const sheet = $('settingsSheet');
  if(sheet) sheet.innerHTML = '';
}

export function renderSettings(){
  const sheet = $('settingsSheet');
  if(!sheet) return;
  const bgmN = Math.round(audio.bgmVol * 100);
  const sfxN = Math.round(audio.sfxVol * 100);
  const energyOn = !!(mut.saveData?.settings?.energySaver);
  const track = BGM_TRACKS[audio.currentSkin || mut.saveData?.skin || 'neon'] || BGM_TRACKS.neon;
  const statusText = !audio.enabled ? '已静音' : (audio.bgmA && !audio.bgmA.paused ? '播放中' : '就绪');

  sheet.innerHTML = `
    <div class="sheet-head">
      <div class="sheet-emoji" style="--ac:var(--accent)">⚙️</div>
      <div>
        <div class="sheet-title">游戏设置</div>
        <div class="sheet-sub">音量、音效与显示偏好实时生效，并自动保存在本地</div>
      </div>
      <button type="button" class="sheet-x" id="settingsX" aria-label="关闭设置">✕</button>
    </div>

    <div class="set-group">
      <div class="set-group-title">🎵 声音与配乐</div>

      <label class="set-toggle-row" for="setAudioEnabled">
        <div class="set-copy">
          <b>声音总开关</b>
          <small id="setAudioStateDesc">${audio.enabled ? '已开启背景音乐与交互音效' : '当前已静音，开启后恢复播放'}</small>
        </div>
        <span class="set-switch">
          <input type="checkbox" id="setAudioEnabled" ${audio.enabled ? 'checked' : ''} aria-label="声音总开关">
          <span class="set-switch-track"><i></i></span>
        </span>
      </label>

      <div class="set-sliders ${audio.enabled ? '' : 'is-muted'}" id="setSlidersWrap">
        <div class="set-slider-block">
          <div class="set-slider-head">
            <label for="setBgmRange">背景音乐（BGM）</label>
            <span class="set-val num" id="setBgmVal">${bgmN}%</span>
          </div>
          <div class="set-slider-ctrl">
            <button type="button" class="set-step" id="setBgmDown" aria-label="降低背景音乐音量">−</button>
            <input type="range" class="set-range" id="setBgmRange" min="0" max="100" step="1" value="${bgmN}" style="--set-pct:${bgmN}%" aria-label="背景音乐音量">
            <button type="button" class="set-step" id="setBgmUp" aria-label="提高背景音乐音量">＋</button>
          </div>
        </div>

        <div class="set-slider-block">
          <div class="set-slider-head">
            <label for="setSfxRange">交互与对战音效（SFX）</label>
            <div class="set-slider-meta">
              <button type="button" class="set-test-btn" id="setSfxTest">🔔 试听</button>
              <span class="set-val num" id="setSfxVal">${sfxN}%</span>
            </div>
          </div>
          <div class="set-slider-ctrl">
            <button type="button" class="set-step" id="setSfxDown" aria-label="降低音效音量">−</button>
            <input type="range" class="set-range" id="setSfxRange" min="0" max="100" step="1" value="${sfxN}" style="--set-pct:${sfxN}%" aria-label="音效音量">
            <button type="button" class="set-step" id="setSfxUp" aria-label="提高音效音量">＋</button>
          </div>
        </div>
      </div>

      <div class="set-now-card">
        <span class="set-now-ico">${audio.enabled ? '♪' : '🔇'}</span>
        <div class="set-now-copy">
          <b id="setNowTitle">${esc(track.title)}</b>
          <small id="setNowMood">${esc(track.mood)}</small>
        </div>
        <span class="set-now-badge ${audio.enabled ? 'on' : ''}" id="setNowBadge">${statusText}</span>
      </div>
    </div>

    <div class="set-group">
      <div class="set-group-title">🖥️ 显示与性能</div>
      <label class="set-toggle-row" for="setEnergySaver">
        <div class="set-copy">
          <b>节能模式</b>
          <small>降低背景粒子与动态特效，适合移动设备或省电游玩</small>
        </div>
        <span class="set-switch">
          <input type="checkbox" id="setEnergySaver" ${energyOn ? 'checked' : ''} aria-label="节能模式">
          <span class="set-switch-track"><i></i></span>
        </span>
      </label>
    </div>

    <div class="sheet-foot">
      <button type="button" class="btn ghost tiny" id="setResetAudio">重置默认音量</button>
      <button type="button" class="btn primary" id="settingsDone">完成</button>
    </div>`;

  const xBtn = $('settingsX');
  if(xBtn) xBtn.onclick = closeSettings;
  const doneBtn = $('settingsDone');
  if(doneBtn) doneBtn.onclick = closeSettings;

  const enabledEl = $('setAudioEnabled');
  if(enabledEl){
    enabledEl.onchange = () => {
      unlockAudio();
      setBgmEnabled(enabledEl.checked);
    };
  }

  function bindVolumeSlider(rangeId, downId, upId, getVal, applyFn){
    const range = $(rangeId);
    const down = $(downId);
    const up = $(upId);
    const commit = (pct) => {
      const clamped = Math.max(0, Math.min(100, Math.round(pct)));
      unlockAudio();
      if(range) range.value = String(clamped);
      setRangeFill(range, clamped);
      applyFn(clamped / 100);
    };
    if(range){
      range.addEventListener('pointerdown', () => unlockAudio(), { passive:true });
      range.addEventListener('input', () => commit(Number(range.value) || 0));
      range.addEventListener('change', () => { commit(Number(range.value) || 0); persist(); });
    }
    if(down) down.onclick = () => { commit(Math.round(getVal() * 100) - 5); persist(); };
    if(up) up.onclick = () => { commit(Math.round(getVal() * 100) + 5); persist(); };
  }

  bindVolumeSlider('setBgmRange', 'setBgmDown', 'setBgmUp', () => audio.bgmVol, setBgmVolume);
  bindVolumeSlider('setSfxRange', 'setSfxDown', 'setSfxUp', () => audio.sfxVol, setSfxVolume);

  const testBtn = $('setSfxTest');
  if(testBtn){
    testBtn.onclick = () => {
      unlockAudio();
      if(!audio.enabled) setBgmEnabled(true);
      if(audio.sfxVol <= 0) setSfxVolume(0.5);
      playSfx('ui_confirm');
    };
  }

  const energyEl = $('setEnergySaver');
  if(energyEl){
    energyEl.onchange = () => setEnergySaver(energyEl.checked);
  }

  const resetBtn = $('setResetAudio');
  if(resetBtn){
    resetBtn.onclick = () => {
      unlockAudio();
      audio.bgmVol = DEFAULT_AUDIO.bgmVol;
      audio.sfxVol = DEFAULT_AUDIO.sfxVol;
      setBgmEnabled(DEFAULT_AUDIO.enabled);
      applyBgmVolume();
      persist();
      refreshSettingsUI();
    };
  }

  refreshSettingsUI();
}

export function refreshSettingsUI(){
  const sheet = $('settingsSheet');
  if(!sheet || !sheet.childElementCount) return;
  const bgmN = Math.round(audio.bgmVol * 100);
  const sfxN = Math.round(audio.sfxVol * 100);
  const enabledEl = $('setAudioEnabled');
  const descEl = $('setAudioStateDesc');
  const wrapEl = $('setSlidersWrap');
  const bgmEl = $('setBgmRange');
  const sfxEl = $('setSfxRange');
  const bgmVal = $('setBgmVal');
  const sfxVal = $('setSfxVal');
  const energyEl = $('setEnergySaver');
  const nowTitle = $('setNowTitle');
  const nowMood = $('setNowMood');
  const nowBadge = $('setNowBadge');
  const nowIco = sheet.querySelector('.set-now-ico');

  if(enabledEl) enabledEl.checked = audio.enabled;
  if(descEl) descEl.textContent = audio.enabled ? '已开启背景音乐与交互音效' : '当前已静音，开启后恢复播放';
  if(wrapEl) wrapEl.classList.toggle('is-muted', !audio.enabled);
  if(bgmEl){
    if(document.activeElement !== bgmEl) bgmEl.value = String(bgmN);
    setRangeFill(bgmEl, bgmN);
  }
  if(sfxEl){
    if(document.activeElement !== sfxEl) sfxEl.value = String(sfxN);
    setRangeFill(sfxEl, sfxN);
  }
  if(bgmVal) bgmVal.textContent = `${bgmN}%`;
  if(sfxVal) sfxVal.textContent = `${sfxN}%`;
  if(energyEl) energyEl.checked = !!(mut.saveData?.settings?.energySaver);

  const track = BGM_TRACKS[audio.currentSkin || mut.saveData?.skin || 'neon'] || BGM_TRACKS.neon;
  if(nowTitle) nowTitle.textContent = track.title;
  if(nowMood) nowMood.textContent = track.mood;
  if(nowIco) nowIco.textContent = audio.enabled ? '♪' : '🔇';
  if(nowBadge){
    nowBadge.textContent = !audio.enabled ? '已静音' : (audio.bgmA && !audio.bgmA.paused ? '播放中' : '就绪');
    nowBadge.classList.toggle('on', audio.enabled);
  }
}

export const refreshDock = refreshSettingsUI;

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
