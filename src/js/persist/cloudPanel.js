/* persist/cloudPanel.js
   ☁️ 云存档面板（v1.17.0 重做）

   位置：「存档与战绩」面板内的云存档区块，包含
     1. 新账号注册 / 已注册账号登录（Tab 切换）
     2. 立即同步（手动上传当前本地存档）
     3. 每次游玩后自动同步（结算后自动上传，可开关）
     4. 云端与本地不一致时的并排对比 + 由用户选择保留哪一份

   设计要点：
     · 本地优先：localStorage 永远是权威运行态，云端只是镜像；
       断网不影响游玩，同步失败只提示、不阻断。
     · 乐观锁：沿用 cloudSave.js 的 lockRev/expectRev 双字段，
       上传前先比对版本，版本被别的设备改过 → 不上传，转为冲突对比。
     · 冲突判定只在「云端版本变了」或「本地与云端内容不同且版本对不上」
       时触发；单纯「本地有新改动但云端没变」走正常同步，不打扰用户。

   依赖方向：core / data / ./cloudSave.js（单向，不 import save.js）。
   写 localStorage、跑迁移、刷新首页卡片、弹 toast 这些能力由 save.js
   通过 setCloudHooks() 注入，避免 persist 模块内部出现循环依赖。
*/
import { mut } from '../core/store.js';
import { $, esc } from '../core/util.js';
import { careerLevelInfo } from '../data/career-growth.js';
import { CHOICE_EVENTS } from '../data/events.js';
import { ACHIEVEMENTS, ENDINGS } from '../data/progress.js';
import { nextRankLabel } from '../data/rank.js';
import {
  isLoggedIn, loadCloudSave, login, logout, register, saveCloudSave,
} from './cloudSave.js';

const SLOT = 'main';
const LAST_SYNC_KEY = 'tst_cloud_last_sync';
const EMAIL_KEY = 'tst_cloud_email';

/* ────────────────────────── 注入的外部能力 ────────────────────────── */

const hooks = {
  toast() {},
  saveGame() {},
  applyCloudData() { return false; },
  normalizeSave(d) { return d; },
  refreshSaveBox() {},
};
export function setCloudHooks(h) { Object.assign(hooks, h); }

/* ────────────────────────── 同步状态 ────────────────────────── */

let cloudLockRev = null;  // 上次读到的云端版本号；null = 本地还没记录过云端版本
let cloudTimer = null;    // 60 秒节流定时器（普通 saveGame 的兜底同步）
let cloudDirty = false;   // 本地有尚未上传的改动
let pending = null;       // 冲突待处理：{ cloud:{data,lockRev,updated} }
let busy = false;         // 同步请求进行中（防双击/并发）
let checking = false;     // 云端版本检查进行中
let lastError = '';       // 最近一次失败原因（面板内展示）

function getLastSync() {
  const v = parseInt(localStorage.getItem(LAST_SYNC_KEY) || '0', 10);
  return v > 0 ? v : 0;
}
function setLastSync(ts) {
  try { localStorage.setItem(LAST_SYNC_KEY, String(ts)); } catch (_) { /* 隐私模式忽略 */ }
}

/* 登录邮箱只作展示用，存在本机（不进存档、不上云） */
function savedEmail() {
  try { return localStorage.getItem(EMAIL_KEY) || ''; } catch (_) { return ''; }
}
function rememberEmail(v) {
  try { v ? localStorage.setItem(EMAIL_KEY, v) : localStorage.removeItem(EMAIL_KEY); } catch (_) { /* ignore */ }
}

/* 自动同步开关：默认开；存在旧存档 settings 里没有该字段 → 视为开 */
export function autoSyncOn() {
  return mut.saveData?.settings?.autoSyncCloud !== false;
}

/* ────────────────────────── 比较工具 ────────────────────────── */

function deepEq(a, b) {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every(k => deepEq(a[k], b[k]));
}

/* 空白存档：全新账号 / 全新浏览器，没有可比较的进度 */
function isEmptySave(d) {
  if (!d || typeof d !== 'object') return true;
  return !d.count
    && !(d.history || []).length
    && !(d.gems > 0)
    && !(d.rank && d.rank.games > 0)
    && !(d.careerGrowth && d.careerGrowth.pointsEarned > 0)
    && !Object.keys(d.eventSeen || {}).length
    && !Object.keys(d.achievements || {}).length
    && !Object.keys(d.endings || {}).length
    && !(d.skins || []).some(s => s !== 'neon' && s !== 'cream');
}

/* ────────────────────────── 冲突判定 ────────────────────────── */

/**
 * 拿云端记录与本地存档比对，决定状态。
 * @returns {'none'|'same'|'local-new'|'conflict'}
 *   none       云端没有记录（待首次上传）
 *   same       两边内容一致（记下版本号即可）
 *   local-new  云端版本没变、只是本地有新改动（可直接同步，不弹对比）
 *   conflict   云端被别的设备写过 / 首次登录就撞上已有云端存档 → 弹对比
 */
function evaluate(remote) {
  if (!remote) { cloudLockRev = null; pending = null; return 'none'; }

  /* 云端数据先补成与本地相同的存档形态（字段补齐 + 旧字段迁移），
     否则「云端还是旧版本」会被误判成两份不一致的存档 */
  const cloudData = hooks.normalizeSave(remote.data) || remote.data;

  if (deepEq(cloudData, mut.saveData)) {
    cloudLockRev = remote.lockRev;
    pending = null;
    cloudDirty = false;
    lastError = '';
    if (!getLastSync()) setLastSync(Date.now());   // 核对一致即视为一个同步点（如刚登录）
    return 'same';
  }

  /* 本地是全新存档而云端有进度（换新设备登录）→ 直接采纳云端，不打扰 */
  if (isEmptySave(mut.saveData) && !isEmptySave(cloudData)) {
    if (hooks.applyCloudData(remote.data)) {
      cloudLockRev = remote.lockRev;
      pending = null;
      cloudDirty = false;
      setLastSync(Date.now());
      hooks.refreshSaveBox();
      return 'same';
    }
  }

  /* 云端是空存档而本地有进度 → 本地为准，下次同步覆盖云端 */
  if (isEmptySave(cloudData) && !isEmptySave(mut.saveData)) {
    cloudLockRev = remote.lockRev;
    pending = null;
    return 'local-new';
  }

  /* 云端版本与本地记录的版本一致 → 只是本地改了没传，正常同步即可 */
  if (cloudLockRev !== null && remote.lockRev === cloudLockRev) {
    pending = null;
    return 'local-new';
  }

  /* 其余情况：两边都有实质内容且对不上 → 交给用户选择 */
  pending = { cloud: { data: cloudData, lockRev: remote.lockRev, updated: remote.updated } };
  return 'conflict';
}

/* ────────────────────────── 对外：检查云端 ────────────────────────── */

/** 启动 / 登录后 / 打开面板时调用：拉取云端记录并判定状态 */
export async function initCloudSync() {
  if (!isLoggedIn()) { cloudLockRev = null; pending = null; return null; }
  if (checking) return null;
  checking = true;
  try {
    const remote = await loadCloudSave(SLOT);
    evaluate(remote);
    lastError = '';
    return remote;
  } catch (e) {
    lastError = (e && (e.payload?.message || e.message)) || '无法连接服务器';
    return null;
  } finally {
    checking = false;
    refreshCloudSection();
  }
}

/* ────────────────────────── 对外：同步 ────────────────────────── */

/**
 * 立即同步（手动按钮 / 结算后自动 / 节流兜底共用）。
 * @param {{silent?:boolean}} opts silent=true 时不弹成功 toast（结算自动同步用）
 * @returns {Promise<{status:string}>}
 */
export async function syncCloudNow(opts = {}) {
  return syncAttempt(opts, 1);
}

/* retry>0 表示允许在「云端无记录 / 内容一致」等可继续状态下重试一次 */
async function syncAttempt(opts, retry) {
  const silent = !!opts.silent;
  if (!isLoggedIn()) {
    if (!silent) hooks.toast('请先登录云存档', 'bad');
    return { status: 'need-login' };
  }
  if (pending) {
    if (!silent) hooks.toast('⚠️ 云端与本地不一致，请先选择保留哪一份', 'bad');
    return { status: 'conflict' };
  }
  if (busy) return { status: 'busy' };
  busy = true;
  try {
    const res = await saveCloudSave(SLOT, mut.saveData, 1, cloudLockRev);
    if (res.status === 'saved') {
      cloudLockRev = res.lockRev;
      cloudDirty = false;
      lastError = '';
      setLastSync(Date.now());
      if (!silent) hooks.toast('✅ 已同步到云端');
      refreshCloudSection();
      hooks.refreshSaveBox();
      return res;
    }
    if (res.status === 'conflict') {
      /* 服务端拒绝：可能是别的设备刚写过，也可能是首次创建撞了唯一索引。
         拉最新记录重新判定，需要用户选择时就展示对比。 */
      const remote = await loadCloudSave(SLOT);
      const ev = evaluate(remote);
      refreshCloudSection();
      if (ev === 'conflict') {
        lastError = '云端存档已被其他设备更新';
        if (!silent) hooks.toast('⚠️ 云端与本地不一致，请选择保留哪一份', 'bad');
        return { status: 'conflict' };
      }
      if (ev === 'same') {
        if (!silent) hooks.toast('☁️ 两边内容一致，已是最新');
        return { status: 'saved' };
      }
      /* none / local-new：重试一次 */
      if (retry > 0) return syncAttempt(opts, retry - 1);
      return { status: 'conflict' };
    }
    return res;
  } catch (e) {
    lastError = (e && (e.payload?.message || e.message)) || '网络不可用';
    if (!silent) hooks.toast('☁️ 同步失败：' + lastError, 'bad');
    refreshCloudSection();
    return { status: 'error', message: lastError };
  } finally {
    busy = false;
  }
}

/* 节流：普通 saveGame 只标记待同步，60 秒内最多发一次请求 */
export function scheduleCloudSync() {
  if (!isLoggedIn() || pending) return;
  cloudDirty = true;
  if (cloudTimer) return;
  cloudTimer = setTimeout(async () => {
    cloudTimer = null;
    if (!cloudDirty || pending) return;
    await syncCloudNow({ silent: true });
  }, 60000);
}

/** 每次游玩（结算）后调用：自动同步当前进度 */
export async function afterPlaySync() {
  if (!isLoggedIn() || !autoSyncOn()) return;
  const res = await syncCloudNow({ silent: true });
  if (res.status === 'saved') hooks.toast('☁️ 本局进度已同步到云端');
  else if (res.status === 'error') hooks.toast('⚠️ 自动同步失败，可在「存档与战绩」里手动同步', 'bad');
  else if (res.status === 'conflict') hooks.toast('⚠️ 云端与本地不一致，请到「存档与战绩」选择保留哪份', 'bad');
}

/* ────────────────────────── 展示辅助 ────────────────────────── */

function fmtTs(ts) {
  if (!ts) return '';
  const d = new Date(ts), now = new Date();
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return d.toDateString() === now.toDateString() ? hm : `${d.getMonth() + 1}-${d.getDate()} ${hm}`;
}

function avgOf(s) { return (s && s.n) ? (s.sum / s.n).toFixed(1) : '—'; }

function recentLabel(d) {
  const h = (d.history || [])[0];
  if (!h) return '暂无';
  const dt = String(h.date || '').replace(/^\d{4}[/-]/, '');
  return `${h.score} 分 · ${dt.slice(0, 16)}`;
}

/* 一份存档的关键指标（用于首页状态与冲突对比） */
function statsRows(d) {
  const rk = d.rank || {};
  const rankTxt = rk.games ? `${nextRankLabel(rk.tierIndex || 0, rk.divisionIndex || 0)}（${rk.points ?? 500}分）` : '未定级';
  const cg = careerLevelInfo(d.careerGrowth?.pointsEarned || 0);
  const compTxt = `Lv.${cg.level} · ${cg.name}`;
  return [
    ['💎 钻石', String(d.gems || 0)],
    ['🎮 游戏次数', String(d.count || 0)],
    ['🎖️ 单机段位', rankTxt],
    ['🏢 公司等级', compTxt],
    ['📊 标准均分', avgOf((d.modeStats || {})['标准'])],
    ['📊 困难均分', avgOf((d.modeStats || {})['困难默认'])],
    ['📖 事件图鉴', `${Object.keys(d.eventSeen || {}).length}/${CHOICE_EVENTS.length}`],
    ['🏅 成就', `${Object.keys(d.achievements || {}).length}/${ACHIEVEMENTS.length}`],
    ['🏁 结局', `${Object.keys(d.endings || {}).length}/${ENDINGS.length}`],
    ['🕘 最近结算', recentLabel(d)],
  ];
}

/** 首页小卡片用的一句话状态 */
export function cloudStatusText() {
  if (!isLoggedIn()) return '未开启';
  if (pending) return '⚠️ 有冲突';
  if (cloudDirty) return '待同步';
  if (getLastSync()) return '已同步';
  return '已登录';
}

/* ────────────────────────── 面板渲染 ────────────────────────── */

function badgeOf() {
  if (pending) return '<span class="cl-badge warn">⚠️ 存档冲突</span>';
  if (cloudDirty) return '<span class="cl-badge idle">⏳ 有待同步改动</span>';
  const ts = getLastSync();
  if (ts) return `<span class="cl-badge ok">✅ 已同步 · ${fmtTs(ts)}</span>`;
  return '<span class="cl-badge idle">⏳ 尚未同步</span>';
}

function guestHtml() {
  return `
    <div class="save-title">☁️ 云存档</div>
    <div class="save-hint">注册或登录后，进度会保存到云端，换手机、换电脑都能接着玩。本地存档始终保留，断网时照常游玩，联网后再同步。</div>
    <div class="cl-tabs">
      <button class="cl-tab on" data-clmode="login">登录</button>
      <button class="cl-tab" data-clmode="reg">注册新账号</button>
    </div>
    <div class="cl-form">
      <input class="cl-input" id="clEmail" type="email" placeholder="邮箱" autocomplete="email" spellcheck="false">
      <input class="cl-input" id="clPass" type="password" placeholder="密码（至少 10 位）" autocomplete="current-password">
      <input class="cl-input" id="clPass2" type="password" placeholder="确认密码" autocomplete="new-password" hidden>
      <div class="cl-err" id="clErr"></div>
      <div class="save-btns">
        <button class="btn tiny primary" id="clSubmit">登录</button>
        <span class="cl-tip" id="clTip">还没有账号？点上方「注册新账号」</span>
      </div>
    </div>`;
}

function conflictHtml() {
  const rows = statsRows(pending.cloud.data);
  const localRows = statsRows(mut.saveData);
  const li = (r, other, i) => `<li class="${r[1] !== other[i][1] ? 'diff' : ''}"><span>${r[0]}</span><b>${esc(r[1])}</b></li>`;
  const cloudItems = rows.map((r, i) => li(r, localRows, i)).join('');
  const localItems = localRows.map((r, i) => li(r, rows, i)).join('');
  const updated = pending.cloud.updated ? fmtTs(Date.parse(pending.cloud.updated)) : '';
  return `
    <div class="cl-conflict" id="clConflict">
      <div class="cl-cf-title">⚠️ 云端与本地存档不一致</div>
      <div class="cl-cf-sub">两份进度不同，请选择要保留的一份。被覆盖的一方将无法找回，若想都留住，可先用下方「📤 导出文件」备份当前本地存档。</div>
      <div class="cl-cf-cols">
        <div class="cl-cf-col">
          <div class="cl-cf-head">☁️ 云端存档<small>${updated ? esc(updated) + ' 更新' : '其他设备'}</small></div>
          <ul class="cl-cf-stats">${cloudItems}</ul>
          <button class="btn tiny" id="clUseCloud">使用云端存档</button>
        </div>
        <div class="cl-cf-col mine">
          <div class="cl-cf-head">💾 本地存档<small>本机浏览器</small></div>
          <ul class="cl-cf-stats">${localItems}</ul>
          <button class="btn tiny" id="clKeepLocal">保留本地存档</button>
        </div>
      </div>
      <div class="cl-cf-note">选择后另一份会被覆盖；<b>本地</b>指这台设备上的进度，<b>云端</b>指账号里已保存的进度。</div>
    </div>`;
}

function loggedHtml() {
  const email = savedEmail();
  const meta = [];
  meta.push(cloudLockRev !== null ? `云端版本 r${cloudLockRev}` : '云端暂无存档记录');
  const ts = getLastSync();
  meta.push(ts ? `上次同步 ${fmtTs(ts)}` : '尚未同步过');
  if (lastError) meta.push(`最近错误：${lastError}`);
  return `
    <div class="save-title">☁️ 云存档</div>
    <div class="cl-head">
      <div class="cl-user">
        <span class="cl-ava">👤</span>
        <div class="cl-ubody">
          <b>${esc(email || '已登录账号')}</b>
          <small>云存档已开启 · 换设备登录同一账号即可续玩</small>
        </div>
      </div>
      ${badgeOf()}
    </div>
    <div class="cl-meta">${esc(meta.join(' · '))}</div>
    <div class="save-btns">
      <button class="btn tiny" id="clSync" ${pending || busy ? 'disabled' : ''}>☁️ 立即同步</button>
      <button class="btn tiny ghost" id="clCheck">🔄 检查云端</button>
      <button class="btn tiny ghost" id="clLogout">退出登录</button>
    </div>
    <label class="cl-auto" title="完成一局结算后自动把进度上传到云端">
      <input type="checkbox" id="clAuto" ${autoSyncOn() ? 'checked' : ''}>
      每次游玩后自动同步
    </label>
    ${pending ? conflictHtml() : ''}`;
}

/** 渲染「存档与战绩」面板里的云存档区块（容器不存在时静默跳过） */
export function renderCloudSection() {
  const el = $('cloudSection');
  if (!el) return;
  el.innerHTML = isLoggedIn() ? loggedHtml() : guestHtml();
  bindCloudSection(el);
}

function refreshCloudSection() {
  const el = $('cloudSection');
  if (el) renderCloudSection();
}

/* ────────────────────────── 事件绑定 ────────────────────────── */

function bindCloudSection(root) {
  const el = id => root.querySelector('#' + id);

  if (!isLoggedIn()) {
    /* 登录 / 注册 Tab */
    let mode = 'login';
    root.querySelectorAll('.cl-tab').forEach(tab => {
      tab.onclick = () => {
        mode = tab.dataset.clmode;
        root.querySelectorAll('.cl-tab').forEach(t => t.classList.toggle('on', t === tab));
        const isReg = mode === 'reg';
        el('clPass2').hidden = !isReg;
        el('clPass').placeholder = isReg ? '设置密码（至少 10 位）' : '密码（至少 10 位）';
        el('clPass').autocomplete = isReg ? 'new-password' : 'current-password';
        el('clSubmit').textContent = isReg ? '创建账号' : '登录';
        el('clTip').textContent = isReg
          ? '注册即自动登录，无需验证邮箱'
          : '还没有账号？点上方「注册新账号」';
        el('clErr').textContent = '';
      };
    });

    el('clSubmit').onclick = () => doAuth(mode, root);
    root.querySelector('#clPass2')?.addEventListener('keydown', e => {
      if (e.key === 'Enter') doAuth(mode, root);
    });
    ['clEmail', 'clPass'].forEach(id => el(id)?.addEventListener('keydown', e => {
      if (e.key === 'Enter') doAuth(mode, root);
    }));
    return;
  }

  /* ── 已登录 ── */
  el('clSync').onclick = async () => {
    const btn = el('clSync');
    if (btn) { btn.disabled = true; btn.textContent = '同步中…'; }
    await syncCloudNow();
    const b = el('clSync');
    if (b && !pending) { b.disabled = false; b.textContent = '☁️ 立即同步'; }
  };

  el('clCheck').onclick = async () => {
    const btn = el('clCheck');
    if (btn) { btn.disabled = true; btn.textContent = '检查中…'; }
    await initCloudSync();
    const r = el('clCheck');
    if (r) { r.disabled = false; r.textContent = '🔄 检查云端'; }
    if (!pending) hooks.toast(cloudDirty ? '☁️ 云端无更新，本地有未同步改动' : '☁️ 已检查：云端与本地一致');
  };

  el('clLogout').onclick = () => {
    logout();
    cloudLockRev = null;
    pending = null;
    cloudDirty = false;
    lastError = '';
    try { localStorage.removeItem(LAST_SYNC_KEY); } catch (_) { /* ignore */ }
    rememberEmail('');
    hooks.toast('已退出云存档（本地存档不受影响）');
    renderCloudSection();
    hooks.refreshSaveBox();
  };

  el('clAuto').onchange = e => {
    if (!mut.saveData.settings) mut.saveData.settings = {};
    mut.saveData.settings.autoSyncCloud = !!e.target.checked;
    hooks.saveGame();
    hooks.toast(e.target.checked ? '✅ 结算后将自动同步到云端' : '已关闭游玩后自动同步');
  };

  el('clUseCloud')?.addEventListener('click', () => resolveConflict('cloud', root));
  el('clKeepLocal')?.addEventListener('click', () => resolveConflict('local', root));
}

/* 登录 / 注册 */
async function doAuth(mode, root) {
  const email = (root.querySelector('#clEmail')?.value || '').trim();
  const pass = root.querySelector('#clPass')?.value || '';
  const pass2 = root.querySelector('#clPass2')?.value || '';
  const errEl = root.querySelector('#clErr');
  const btn = root.querySelector('#clSubmit');
  const fail = msg => { if (errEl) errEl.textContent = msg; };

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail('请输入有效邮箱');
  if (pass.length < 10) return fail('密码至少 10 位');
  if (mode === 'reg' && pass !== pass2) return fail('两次输入的密码不一致');

  if (btn) { btn.disabled = true; btn.textContent = mode === 'reg' ? '注册中…' : '登录中…'; }
  if (errEl) errEl.textContent = '';
  try {
    if (mode === 'reg') await register(email, pass);
    else await login(email, pass);
    rememberEmail(email);
    cloudLockRev = null;
    pending = null;
    cloudDirty = false;
    hooks.toast(mode === 'reg' ? '✅ 注册成功，云存档已开启' : '✅ 登录成功');
    await initCloudSync();
    renderCloudSection();
    hooks.refreshSaveBox();
  } catch (e) {
    if (btn) { btn.disabled = false; btn.textContent = mode === 'reg' ? '创建账号' : '登录'; }
    const data = e && e.payload && e.payload.data;
    const msg = (e && (e.payload?.message || e.message)) || '';
    if (data && data.email) fail('该邮箱已被注册，直接用它登录即可');
    else if (data && data.password) fail('密码至少 10 位');
    else if (/email|password/i.test(msg)) fail(msg);
    else if (e && (e.message === 'Failed to fetch' || e.message === 'NetworkError'))
      fail('无法连接服务器，请检查网络后重试');
    else fail(msg || '操作失败，请稍后再试');
  }
}

/* 冲突取舍：cloud = 用云端覆盖本地；local = 用本地覆盖云端 */
async function resolveConflict(which, root) {
  if (!pending) return;
  const cloud = pending.cloud;
  const btnCloud = root.querySelector('#clUseCloud');
  const btnLocal = root.querySelector('#clKeepLocal');
  const act = which === 'cloud' ? btnCloud : btnLocal;
  if (act) { act.disabled = true; act.textContent = '处理中…'; }

  if (which === 'cloud') {
    if (!hooks.applyCloudData(cloud.data)) {
      hooks.toast('❌ 应用云端存档失败，请重试', 'bad');
      if (act) { act.disabled = false; act.textContent = '使用云端存档'; }
      return;
    }
    cloudLockRev = cloud.lockRev;
    pending = null;
    cloudDirty = false;
    lastError = '';
    setLastSync(Date.now());
    hooks.toast('✅ 已切换到云端存档');
  } else {
    const res = await syncCloudKeepLocal(cloud);
    if (res.status !== 'saved') {
      hooks.toast(res.status === 'conflict'
        ? '⚠️ 云端刚刚又被更新了，请重新选择'
        : '❌ 上传失败：' + (res.message || '网络不可用'), 'bad');
      await initCloudSync();
      return;
    }
    hooks.toast('✅ 已用本地存档覆盖云端');
  }
  renderCloudSection();
  hooks.refreshSaveBox();
}

/* 「保留本地」：用云端当前版本号做 expectRev，强制覆盖 */
async function syncCloudKeepLocal(cloud) {
  if (busy) return { status: 'busy' };
  busy = true;
  try {
    const res = await saveCloudSave(SLOT, mut.saveData, 1, cloud.lockRev);
    if (res.status === 'saved') {
      cloudLockRev = res.lockRev;
      pending = null;
      cloudDirty = false;
      lastError = '';
      setLastSync(Date.now());
      return res;
    }
    return { status: 'conflict' };
  } catch (e) {
    lastError = (e && (e.payload?.message || e.message)) || '网络不可用';
    return { status: 'error', message: lastError };
  } finally {
    busy = false;
  }
}
