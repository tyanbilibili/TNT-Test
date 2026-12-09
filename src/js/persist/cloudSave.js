/**
 * 统一云存档客户端 · 时代少年团经纪人模拟器
 *
 * 设计要点：
 *  - 零依赖：直接用 fetch 调 PocketBase REST API，不引入 SDK，
 *    这样 commonjs / ESM / Vite / 单文件 HTML 各类游戏都能复用同一份逻辑。
 *  - 本地优先：游戏先写 localStorage（离线可玩），再异步同步云端；
 *    断网不影响游玩，只会在下次联网时补传。
 *  - 乐观锁：存档带 lockRev 版本号，更新时提交 expectRev=上次读到的版本，
 *    服务端比对不一致即拒绝，防止旧设备静默覆盖新存档。
 */

// API 地址：默认走正式域名；本地开发可用 window.__GAME_SAVE_API__ 覆盖
// （本机 MTU 问题导致开发时需走 SSH 隧道，见会话记录）
// typeof 守卫：单测在 node 环境加载本模块时没有 window
const API_BASE = (typeof window !== 'undefined' && window.__GAME_SAVE_API__) || "https://save-api.tyan-hnu.cn";
const GAME_ID = (typeof window !== 'undefined' && window.__GAME_ID__) || "tnt-manager";
const TOKEN_KEY = "cloud_save_token";

/* ---------------- 基础请求 ---------------- */

function authHeaders() {
  const t = getToken();
  return t ? { Authorization: t } : {};
}

async function api(path, { method = "GET", body } = {}) {
  const res = await fetch(API_BASE + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  let payload = null;
  try {
    const text = await res.text();
    payload = text ? JSON.parse(text) : null;
  } catch (_) {
    payload = null;
  }

  if (!res.ok) {
    const err = new Error(
      (payload && payload.message) || `HTTP ${res.status}`,
    );
    err.status = res.status;
    err.payload = payload;
    throw err;
  }
  return payload;
}

/* ---------------- 令牌管理 ---------------- */

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || null;
  } catch (_) {
    return null;
  }
}

export function getUserId() {
  try {
    const raw = localStorage.getItem(TOKEN_KEY + "_uid");
    return raw || null;
  } catch (_) {
    return null;
  }
}

function saveSession(token, userId) {
  try {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(TOKEN_KEY + "_uid", userId);
  } catch (_) { /* 隐私模式下忽略 */ }
}

export function clearSession() {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(TOKEN_KEY + "_uid");
  } catch (_) { /* ignore */ }
}

export function isLoggedIn() {
  return Boolean(getToken() && getUserId());
}

/* ---------------- 账号 ---------------- */

export async function register(email, password, name) {
  const data = await api("/api/collections/users/records", {
    method: "POST",
    body: {
      email,
      password,
      passwordConfirm: password,
      name: name || email.split("@")[0],
    },
  });
  await login(email, password);
  return data;
}

export async function login(email, password) {
  const data = await api("/api/collections/users/auth-with-password", {
    method: "POST",
    body: { identity: email, password },
  });
  saveSession(data.token, data.record.id);
  return data.record;
}

export function logout() {
  clearSession();
}

/* ---------------- 云存档 ---------------- */

/**
 * 读取云端存档。
 * @returns {Promise<{id:string, data:any, schemaVersion:number, lockRev:number}|null>}
 */
export async function loadCloudSave(slot = "main") {
  if (!isLoggedIn()) return null;
  const filter = encodeURIComponent(
    `user = "${getUserId()}" && gameId = "${GAME_ID}" && slot = "${slot}"`,
  );
  try {
    const res = await api(
      `/api/collections/saves/records?filter=${filter}&perPage=1`,
    );
    const item = res.items && res.items[0];
    if (!item) return null;
    return {
      id: item.id,
      data: item.data,
      schemaVersion: item.schemaVersion || 1,
      lockRev: item.lockRev || 1,
      updated: item.updated || null,   // 云端最近更新时间（冲突对比里展示）
    };
  } catch (err) {
    // 未登录 / 网络断开时静默降级为"无云端存档"，不影响本地游玩
    if (err.status === 401 || err.status === 403) return null;
    throw err;
  }
}

/**
 * 写入云端存档（乐观锁）。
 *
 * @param {string} slot 槽位
 * @param {any} data    存档数据
 * @param {number} schemaVersion 数据结构版本
 * @param {number|null} expectRev 上次读到的 lockRev；null 表示本地还没云端记录
 * @returns {Promise<{status:"saved"|"conflict", lockRev:number}>}
 */
export async function saveCloudSave(slot, data, schemaVersion, expectRev) {
  if (!isLoggedIn()) return { status: "skipped" };
  const userId = getUserId();

  if (expectRev === null || expectRev === undefined) {
    // 云端还没有记录 → 创建
    try {
      const rec = await api("/api/collections/saves/records", {
        method: "POST",
        body: {
          user: userId,
          gameId: GAME_ID,
          slot,
          data,
          schemaVersion,
          lockRev: 1,
        },
      });
      return { status: "saved", lockRev: rec.lockRev || 1 };
    } catch (err) {
      if (err.status === 400 && err.payload && err.payload.data) {
        // 可能是并发创建（唯一索引冲突）→ 读回最新版本交由上层判定
        return { status: "conflict", lockRev: null };
      }
      throw err;
    }
  }

  // 已有记录 → 读回最新 id（用版本号定位）
  const current = await loadCloudSave(slot);
  if (!current) {
    return { status: "conflict", lockRev: null };
  }
  if (current.lockRev !== expectRev) {
    // 别的设备已经写过了
    return { status: "conflict", lockRev: current.lockRev };
  }

  try {
    const rec = await api(`/api/collections/saves/records/${current.id}`, {
      method: "PATCH",
      body: {
        user: userId,
        gameId: GAME_ID,
        slot,
        data,
        schemaVersion,
        lockRev: expectRev + 1,
        expectRev,
      },
    });
    return { status: "saved", lockRev: rec.lockRev || expectRev + 1 };
  } catch (err) {
    if (err.status === 403 || err.status === 404) {
      // 规则拒绝 → 说明 expectRev 已过期
      const latest = await loadCloudSave(slot);
      return { status: "conflict", lockRev: latest ? latest.lockRev : null };
    }
    throw err;
  }
}

export const cloudConfig = { API_BASE, GAME_ID };
