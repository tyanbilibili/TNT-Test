/* 挑战排行榜：本机成绩始终可用，云端集合存在时再异步合并。
   该模块通过 game/event.js 的引导挂载，不改共享首页 DOM。 */
import { cloudConfig, getToken, getUserId, isLoggedIn } from './cloudSave.js';

const LOCAL_KEY = 'tst_challenge_leaderboard_v1';
const MAX_LOCAL = 50;
const COLLECTION = (typeof window !== 'undefined' && window.__GAME_LEADERBOARD_COLLECTION__) || 'challenge_scores';
const API_BASE = (typeof window !== 'undefined' && window.__GAME_LEADERBOARD_API__) || cloudConfig.API_BASE;
const GAME_ID = cloudConfig.GAME_ID;
let gameState = null;
const MUTATION_NAMES = {
  lean:'精打细算',
  storm:'舆情风暴',
  training:'高压训练',
  restless:'无法安睡',
};
const MUTATION_DESCS = {
  lean:'演出收入与涨粉 ×0.85',
  storm:'每日事件触发率 +20%',
  training:'训练收益 ×1.25，演出收入 ×0.9',
  restless:'休息与心情恢复 ×0.8',
};

function localDateKey(d = new Date()){
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function readLocal(){
  try{
    const raw = localStorage.getItem(LOCAL_KEY);
    const data = raw ? JSON.parse(raw) : {};
    return data && typeof data === 'object' ? data : {};
  }catch(e){ return {}; }
}

function writeLocal(data){
  try{ localStorage.setItem(LOCAL_KEY, JSON.stringify(data)); }catch(e){}
}

function normalizeEntry(entry){
  if(!entry || typeof entry !== 'object') return null;
  const score = Number(entry.score);
  if(!Number.isFinite(score) || score < 0) return null;
  const date = String(entry.date || entry.challengeDate || '');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const code = String(entry.code || entry.entryId || '');
  if(!code) return null;
  return {
    id: String(entry.entryId || entry.id || `${date}|${code}`),
    date,
    code,
    seed: Number(entry.seed) || 0,
    score: Math.round(score * 10) / 10,
    mode: String(entry.mode || '标准'),
    days: Number(entry.days) || 0,
    commission: String(entry.commission || ''),
    mutation: String(entry.mutation || ''),
    createdAt: Number(entry.createdAt) || Date.now(),
    source: entry.source === 'remote' ? 'remote' : 'local',
  };
}

function sortEntries(list){
  return list.slice().sort((a, b) =>
    (b.score - a.score) ||
    (a.createdAt - b.createdAt)
  );
}

export function recordChallengeLeaderboard(input){
  const entry = normalizeEntry({
    ...input,
    source:'local',
    createdAt: input.createdAt || Date.now(),
  });
  if(!entry || input.objectiveMet === false) return null;

  const all = readLocal();
  const bucket = Array.isArray(all[entry.date]) ? all[entry.date] : [];
  const key = `${entry.date}|${entry.code}`;
  const oldIndex = bucket.findIndex(item => item && (item.id === key || `${item.date}|${item.code}` === key));
  if(oldIndex >= 0 && Number(bucket[oldIndex].score) >= entry.score){
    const old = normalizeEntry(bucket[oldIndex]);
    return { entry:old, rank:sortEntries(bucket).findIndex(item => item.id === old.id) + 1, improved:false };
  }
  if(oldIndex >= 0) bucket.splice(oldIndex, 1);
  bucket.push(entry);
  all[entry.date] = sortEntries(bucket).slice(0, MAX_LOCAL);
  writeLocal(all);
  return {
    entry,
    rank:all[entry.date].findIndex(item => item.id === entry.id) + 1,
    improved:true,
  };
}

function authHeaders(){
  const token = getToken();
  return token ? { Authorization:token } : {};
}

async function api(path, options = {}){
  const res = await fetch(API_BASE + path, {
    method: options.method || 'GET',
    headers: {
      'Content-Type':'application/json',
      ...authHeaders(),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  let payload = null;
  try{
    const text = await res.text();
    payload = text ? JSON.parse(text) : null;
  }catch(e){ payload = null; }
  if(!res.ok){
    const err = new Error((payload && payload.message) || `HTTP ${res.status}`);
    err.status = res.status;
    err.payload = payload;
    throw err;
  }
  return payload;
}

function remoteEntry(item){
  return normalizeEntry({
    ...item,
    id:item.entryId || item.id,
    date:item.challengeDate || item.date,
    source:'remote',
  });
}

export async function submitChallengeLeaderboard(entry){
  if(!entry || !isLoggedIn()) return { remote:false, reason:'not-logged-in' };
  const body = {
    gameId:GAME_ID,
    entryId:entry.id,
    challengeDate:entry.date,
    code:entry.code,
    seed:entry.seed,
    score:entry.score,
    mode:entry.mode,
    days:entry.days,
    commission:entry.commission,
    mutation:entry.mutation,
    user:getUserId() || undefined,
    createdAt:new Date(entry.createdAt).toISOString(),
  };
  try{
    const filter = encodeURIComponent(`gameId = "${GAME_ID}" && entryId = "${entry.id}"`);
    const existing = await api(`/api/collections/${COLLECTION}/records?filter=${filter}&perPage=1`);
    const item = existing && existing.items && existing.items[0];
    if(item){
      await api(`/api/collections/${COLLECTION}/records/${item.id}`, {
        method:'PATCH',
        body,
      });
    }else{
      await api(`/api/collections/${COLLECTION}/records`, {
        method:'POST',
        body,
      });
    }
    return { remote:true };
  }catch(e){
    return { remote:false, error:e.message || '云端排行榜不可用' };
  }
}

export async function fetchChallengeLeaderboard(date){
  const localAll = readLocal();
  const local = Array.isArray(localAll[date]) ? localAll[date].map(normalizeEntry).filter(Boolean) : [];
  let remote = [];
  let remoteError = '';
  if(isLoggedIn()){
    try{
      const filter = encodeURIComponent(`gameId = "${GAME_ID}" && challengeDate = "${date}"`);
      const payload = await api(`/api/collections/${COLLECTION}/records?filter=${filter}&sort=-score&perPage=50`);
      remote = (payload && Array.isArray(payload.items) ? payload.items : []).map(remoteEntry).filter(Boolean);
    }catch(e){
      remoteError = e.message || '云端排行榜不可用';
    }
  }
  const merged = new Map();
  [...local, ...remote].forEach(entry => {
    if(!entry) return;
    const old = merged.get(entry.id);
    if(!old || entry.score > old.score || (entry.score === old.score && entry.source === 'remote')) {
      merged.set(entry.id, entry);
    }
  });
  return {
    entries:sortEntries([...merged.values()]),
    remote:remote.length > 0,
    remoteError,
    loggedIn:isLoggedIn(),
  };
}

function escapeHtml(value){
  return String(value).replace(/[&<>"']/g, c => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;',
  }[c]));
}

function formatNumber(value){
  const n = Math.round(Number(value) || 0);
  return Math.abs(n) >= 10000 ? `${Math.round(n / 10000)}万` : n.toLocaleString('zh-CN');
}

function renderLeaderboardBody(result, date){
  const entries = result.entries || [];
  const rows = entries.map((entry, index) => {
    const mutationName = MUTATION_NAMES[entry.mutation] || entry.mutation;
    const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `#${index + 1}`;
    return `<button class="hist-row" type="button">
      <span class="hr-score">${medal}</span>
      <span class="hr-meta"><b>${formatNumber(entry.score)} 分</b> · ${escapeHtml(entry.mode)}${entry.mutation ? ` · ${escapeHtml(mutationName)}` : ''}<br><small>${escapeHtml(entry.code)} · ${entry.days || '—'} 天</small></span>
      <span class="hr-go">${entry.source === 'remote' ? '☁️' : '💾'}</span>
    </button>`;
  }).join('');
  const status = result.remote
    ? '☁️ 已合并云端成绩'
    : result.loggedIn
      ? (result.remoteError ? `⚠️ 云端暂不可用：${escapeHtml(result.remoteError)}` : '💾 当前显示本机成绩')
      : '💾 登录云存档后可同步到云端排行榜';
  return `
    <div class="save-hint">${escapeHtml(date)} · ${status}</div>
    <div class="hist-list">${rows || '<div class="save-hint">还没有完成挑战委托的成绩</div>'}</div>`;
}

export async function openChallengeLeaderboard(date, title = '每日挑战排行榜'){
  if(typeof document === 'undefined') return;
  const home = document.getElementById('home');
  if(home) home.style.display = 'none';
  const root = document.getElementById('modalRoot');
  if(!root) return;
  root.innerHTML = `
    <div class="overlay show">
      <div class="modal">
        <button class="cancel" type="button" data-lb-close>✕</button>
        <h2>🏆 ${escapeHtml(title)}</h2>
        <div class="sub">完成当日委托后自动记录本机成绩；登录云存档后会尝试同步到云端。</div>
        <div id="lbBody"><div class="save-hint">正在读取排行榜…</div></div>
        <div class="btnrow">
          <button class="restart" type="button" data-lb-refresh>🔄 刷新</button>
          <button class="restart" type="button" data-lb-close>返回首页</button>
        </div>
      </div>
    </div>`;
  root.querySelectorAll('[data-lb-close]').forEach(btn => {
    btn.onclick = () => {
      root.innerHTML = '';
      const h = document.getElementById('home');
      if(h){
        const skin = document.documentElement.getAttribute('data-skin');
        h.style.display = (skin === 'chunsheng' || skin === 'paperstage' || skin === 'shengxia') ? 'block' : 'flex';
      }
    };
  });
  const refresh = async () => {
    const body = document.getElementById('lbBody');
    if(body) body.innerHTML = '<div class="save-hint">正在读取排行榜…</div>';
    const result = await fetchChallengeLeaderboard(date);
    const next = document.getElementById('lbBody');
    if(next) next.innerHTML = renderLeaderboardBody(result, date);
  };
  root.querySelector('[data-lb-refresh]')?.addEventListener('click', refresh);
  await refresh();
}

let bridgeInstalled = false;
let settleTimer = null;
let settleRecordedKey = '';
let mutationRunKey = null;

function syncMutation(){
  const game = document.getElementById('game');
  if(!gameState || !game || game.style.display !== 'block') return;
  const runKey = `${gameState.seed}|${gameState.mode}|${gameState.challenge?.code || ''}|${gameState.fixedStart ? 1 : 0}`;
  if(mutationRunKey === runKey) return;
  mutationRunKey = runKey;
  const challenge = gameState.challenge;
  const mutationId = (challenge && challenge.mutation)
    || globalThis.__TNT_PENDING_MUTATION
    || null;
  if(mutationId){
    gameState.mutation = {
      id:mutationId,
      name:MUTATION_NAMES[mutationId] || mutationId,
      icon:'🧬',
      desc:MUTATION_DESCS[mutationId] || '每日挑战规则已生效',
    };
  }else{
    gameState.mutation = null;
  }
  globalThis.__TNT_PENDING_MUTATION = null;
}

function recordCurrentSettle(){
  if(!gameState || !gameState.over || !gameState.challenge || !gameState.commission || gameState.commission.result !== 'success') return;
  const scoreText = document.getElementById('scNum')?.textContent || '';
  const score = Number(scoreText);
  if(!Number.isFinite(score) || score <= 0) return;
  const key = `${gameState.challenge.date}|${gameState.seed}|${gameState.day}|${score}`;
  if(settleRecordedKey === key) return;
  const result = recordChallengeLeaderboard({
    date:gameState.challenge.date,
    code:gameState.challenge.code || `DAILY-${gameState.challenge.date}`,
    seed:gameState.seed,
    score,
    mode:gameState.difficulty,
    days:gameState.totalDays,
    commission:gameState.commission.id,
    mutation:gameState.mutation?.id || gameState.challenge.mutation || '',
    objectiveMet:true,
  });
  settleRecordedKey = key;
  if(result) submitChallengeLeaderboard(result.entry).catch(()=>{});
}

function scheduleSettleRecord(){
  if(settleTimer) clearTimeout(settleTimer);
  settleTimer = setTimeout(() => {
    settleTimer = null;
    recordCurrentSettle();
  }, 1800);
}

export function installLeaderboardBridge(){
  if(bridgeInstalled || typeof document === 'undefined') return;
  bridgeInstalled = true;
  import('../core/store.js').then(mod => {
    gameState = mod.state;
    syncMutation();
  }).catch(()=>{});

  const ensureButton = () => {
    const box = document.getElementById('dailyChallenge');
    const inner = box && box.querySelector('.dc-inner');
    if(!inner || inner.querySelector('#dcLeaderboard')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'dcLeaderboard';
    btn.className = 'dc-copy';
    btn.title = '查看挑战排行榜';
    btn.textContent = '🏆 排行榜';
    btn.onclick = () => {
      const date = localDateKey();
      openChallengeLeaderboard(date, '每日挑战排行榜');
    };
    inner.appendChild(btn);
    const copy = box.querySelector('#dcCopy');
    if(copy && !copy.dataset.lbCopyHook){
      copy.dataset.lbCopyHook = '1';
      copy.onclick = () => {
        const ch = globalThis.__TNT_DAILY_CHALLENGE;
        if(!ch) return;
        const code = `TNT3-${ch.mode === '困难' ? 'H' : ch.mode === '随心所欲' ? 'F' : 'S'}${ch.days}-${String(ch.commission).toUpperCase()}-${String(ch.mutation).toUpperCase()}-${String(ch.seed >>> 0).toString(36).toUpperCase()}`;
        try{
          if(navigator.clipboard && navigator.clipboard.writeText){
            navigator.clipboard.writeText(code).then(
              ()=>{},
              ()=>{},
            );
          }
        }catch(e){}
      };
    }
    const codeInput = box.querySelector('#commissionCode');
    if(codeInput) codeInput.placeholder = 'TNT2/TNT3-…';
    const go = box.querySelector('#dcGo');
    if(go && !go.dataset.lbMutationHook){
      go.dataset.lbMutationHook = '1';
      go.addEventListener('click', () => {
        globalThis.__TNT_PENDING_MUTATION = globalThis.__TNT_DAILY_MUTATION || null;
      }, true);
    }
  };

  const observer = new MutationObserver(() => {
    ensureButton();
    syncMutation();
    const settle = document.getElementById('settle');
    if(settle && settle.classList.contains('show')) scheduleSettleRecord();
  });
  observer.observe(document.body, { subtree:true, childList:true, attributes:true, attributeFilter:['style','class'] });
  ensureButton();
  syncMutation();
}

installLeaderboardBridge();
