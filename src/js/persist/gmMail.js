/* ============================================================
   游戏内邮箱 · 共用客户端
   ------------------------------------------------------------
   三个游戏（时代少年团 / 学科召唤 / 花样下棋）共用这一份代码。

   接入方式（每个游戏只需三行）：
     GMMail.init({
       gameId: 'tnt-manager',            // 本游戏的 id
       getToken: () => localStorage.getItem('...'),   // 读登录 token
       onClaim: (items) => { ... }       // 玩家领取附件后，把道具写进存档
     });

   特性：
     - 右下角悬浮 📬 按钮，有未读时显示红点与数字
     - 点开是收件箱：列表 → 详情 → 领取附件
     - 断网静默失败，不影响游戏
     - 样式内联注入，不污染游戏原有 CSS
   ============================================================ */
(function (root) {
  'use strict';

  var DEFAULT_API = 'https://save-api.tyan-hnu.cn';

  /* 每次请求时才读地址，这样：
     - 游戏可以用 window.__GAME_SAVE_API__ 覆盖（本地开发 / SSH 隧道调试）
     - 换域名不必重新打包 */
  function baseUrl() {
    try {
      if (typeof window !== 'undefined' && window.__GAME_SAVE_API__) return window.__GAME_SAVE_API__;
      if (cfg.apiBase) return cfg.apiBase;
    } catch (e) {}
    return DEFAULT_API;
  }
  var POLL_MS = 60000;        // 未读数轮询间隔

  var cfg = {
    gameId: '',
    apiBase: '',
    getToken: function () { return null; },
    onClaim: null,            // 领取成功后回调 (items) => void
  };

  var state = {
    unread: 0,
    open: false,
    items: [],
    loaded: false,
    loading: false,
    current: null,
    timer: null,
  };

  /* ---------------- 基础请求 ---------------- */
  function token() {
    try { return cfg.getToken() || ''; } catch (e) { return ''; }
  }

  function api(path, method, body) {
    var headers = { 'Content-Type': 'application/json' };
    var t = token();
    if (t) headers.Authorization = t;

    return fetch(baseUrl() + path, {
      method: method || 'GET',
      headers: headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    }).then(function (res) {
      return res.text().then(function (text) {
        var payload = null;
        try { payload = text ? JSON.parse(text) : null; } catch (e) { payload = null; }
        if (!res.ok) {
          var err = new Error((payload && payload.message) || ('HTTP ' + res.status));
          err.status = res.status;
          throw err;
        }
        return payload;
      });
    });
  }

  /* ---------------- 样式（只注入一次） ---------------- */
  var CSS = [
    '.gm-mail-fab{position:fixed;right:18px;bottom:88px;z-index:9000;width:52px;height:52px;border-radius:50%;',
    'border:0;cursor:pointer;background:linear-gradient(140deg,#3b82f6,#1d4ed8);color:#fff;font-size:23px;',
    'box-shadow:0 6px 22px rgba(29,78,216,.42);display:flex;align-items:center;justify-content:center;',
    'transition:transform .15s;}',
    '.gm-mail-fab:active{transform:scale(.94);}',
    '.gm-mail-fab .dot{position:absolute;top:-3px;right:-3px;min-width:20px;height:20px;border-radius:10px;',
    'background:#ef4444;color:#fff;font-size:11px;font-weight:700;line-height:20px;text-align:center;',
    'padding:0 5px;box-shadow:0 2px 6px rgba(0,0,0,.25);}',
    '.gm-mail-mask{position:fixed;inset:0;background:rgba(15,23,42,.45);z-index:9001;opacity:0;',
    'pointer-events:none;transition:opacity .2s;}',
    '.gm-mail-mask.on{opacity:1;pointer-events:auto;}',
    '.gm-mail-panel{position:fixed;right:0;top:0;bottom:0;width:min(430px,100%);background:#f6f8fc;z-index:9002;',
    'transform:translateX(102%);transition:transform .24s cubic-bezier(.22,1,.36,1);display:flex;flex-direction:column;',
    'font-family:"Microsoft YaHei","PingFang SC",system-ui,sans-serif;}',
    '.gm-mail-panel.on{transform:none;}',
    '.gm-mail-head{background:linear-gradient(135deg,#2563eb,#1e40af);color:#fff;padding:16px 18px;',
    'display:flex;align-items:center;gap:10px;flex:0 0 auto;}',
    '.gm-mail-head b{font-size:16px;flex:1;}',
    '.gm-mail-head button{background:rgba(255,255,255,.18);border:0;color:#fff;width:30px;height:30px;',
    'border-radius:8px;font-size:15px;cursor:pointer;}',
    '.gm-mail-body{flex:1;overflow-y:auto;padding:12px;}',
    '.gm-mail-item{background:#fff;border-radius:12px;padding:13px 14px;margin-bottom:10px;cursor:pointer;',
    'box-shadow:0 1px 3px rgba(16,24,40,.06);border:1px solid #eef1f6;position:relative;}',
    '.gm-mail-item:active{background:#f8faff;}',
    '.gm-mail-item .t{font-size:14px;font-weight:700;color:#1f2937;margin-bottom:4px;padding-right:38px;}',
    '.gm-mail-item .s{font-size:12px;color:#6b7280;}',
    '.gm-mail-item .badge{position:absolute;top:12px;right:12px;background:#ef4444;color:#fff;',
    'font-size:10.5px;font-weight:700;border-radius:9px;padding:1px 6px;}',
    '.gm-mail-item.unread{border-color:#bfdbfe;background:#f9fbff;}',
    '.gm-mail-item.unread .t::before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;',
    'background:#2563eb;margin-right:6px;vertical-align:2px;}',
    '.gm-mail-detail{background:#fff;border-radius:14px;overflow:hidden;box-shadow:0 2px 12px rgba(16,24,40,.08);}',
    '.gm-mail-detail .dh{background:linear-gradient(135deg,#2563eb,#1e40af);color:#fff;padding:14px 16px;}',
    '.gm-mail-detail .dh .k{font-size:11px;opacity:.85;}',
    '.gm-mail-detail .dh .n{font-size:15px;font-weight:700;margin-top:3px;line-height:1.4;}',
    '.gm-mail-detail .dc{padding:16px;font-size:13.5px;line-height:1.8;color:#1f2937;white-space:pre-wrap;',
    'word-break:break-word;}',
    '.gm-mail-detail .imgs{display:flex;flex-wrap:wrap;gap:8px;padding:0 16px 14px;}',
    '.gm-mail-detail .imgs img{width:86px;height:86px;object-fit:cover;border-radius:9px;border:1px solid #e5e7eb;cursor:pointer;}',
    '.gm-mail-att{margin:0 16px 16px;border:1px solid #e5e7eb;border-radius:11px;overflow:hidden;}',
    '.gm-mail-att .at{background:#f8faff;padding:9px 12px;font-size:11.5px;color:#6b7280;}',
    '.gm-mail-att .ar{display:flex;justify-content:space-between;padding:8px 12px;font-size:13px;border-top:1px solid #f0f2f5;}',
    '.gm-mail-att .ab{margin:10px 12px 12px;width:calc(100% - 24px);padding:10px;border:0;border-radius:9px;',
    'background:#2563eb;color:#fff;font-size:13.5px;font-weight:700;cursor:pointer;}',
    '.gm-mail-att .ab:disabled{background:#cbd5e1;cursor:default;}',
    '.gm-mail-att .done{padding:9px 12px;color:#15803d;font-size:12.5px;font-weight:600;}',
    '.gm-mail-empty{text-align:center;color:#9aa4b2;padding:50px 20px;font-size:13px;}',
    '.gm-mail-back{background:none;border:0;color:#2563eb;font-size:13px;font-weight:600;',
    'padding:0 0 10px;cursor:pointer;}',
    '.gm-mail-tip{background:#fef3c7;color:#92400e;border-radius:10px;padding:11px 13px;font-size:12.5px;',
    'line-height:1.7;margin:12px;}',
  ].join('');

  function injectCss() {
    if (document.getElementById('gm-mail-css')) return;
    var st = document.createElement('style');
    st.id = 'gm-mail-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  /* ---------------- DOM 构建 ---------------- */
  var els = {};

  function build() {
    injectCss();

    var fab = document.createElement('button');
    fab.className = 'gm-mail-fab';
    fab.title = '邮箱';
    fab.innerHTML = '📬<span class="dot" style="display:none"></span>';
    fab.addEventListener('click', openPanel);

    var mask = document.createElement('div');
    mask.className = 'gm-mail-mask';
    mask.addEventListener('click', closePanel);

    var panel = document.createElement('div');
    panel.className = 'gm-mail-panel';
    panel.innerHTML =
      '<div class="gm-mail-head"><b>📬 邮箱</b><button class="gm-mail-x">✕</button></div>' +
      '<div class="gm-mail-body"></div>';

    panel.querySelector('.gm-mail-x').addEventListener('click', closePanel);

    document.body.appendChild(fab);
    document.body.appendChild(mask);
    document.body.appendChild(panel);

    els.fab = fab;
    els.dot = fab.querySelector('.dot');
    els.mask = mask;
    els.panel = panel;
    els.body = panel.querySelector('.gm-mail-body');
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtTime(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    var now = new Date();
    var diff = (now - d) / 1000;
    if (diff < 60) return '刚刚';
    if (diff < 3600) return Math.floor(diff / 60) + ' 分钟前';
    if (diff < 86400) return Math.floor(diff / 3600) + ' 小时前';
    if (diff < 86400 * 3) return Math.floor(diff / 86400) + ' 天前';
    return (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }

  /* ---------------- 未读数 ---------------- */
  function refreshBadge() {
    if (!els.dot) return;
    if (state.unread > 0) {
      els.dot.style.display = '';
      els.dot.textContent = state.unread > 99 ? '99+' : String(state.unread);
    } else {
      els.dot.style.display = 'none';
    }
  }

  function pollUnread() {
    if (!token()) { state.unread = 0; refreshBadge(); return; }
    var q = cfg.gameId ? ('?gameId=' + encodeURIComponent(cfg.gameId) + '&perPage=1') : '?perPage=1';
    api('/api/gm/inbox' + q).then(function (res) {
      state.unread = (res && res.unread) || 0;
      refreshBadge();
    }).catch(function () {
      // 断网/未登录：静默
    });
  }

  /* ---------------- 面板 ---------------- */
  function openPanel() {
    if (!token()) {
      els.panel.classList.add('on');
      els.mask.classList.add('on');
      state.open = true;
      els.body.innerHTML =
        '<div class="gm-mail-tip">需要先登录云存档才能查看邮箱。<br>' +
        '在游戏的「设置 / 云存档」里登录后，这里就能看到收到的邮件了。</div>';
      return;
    }
    els.panel.classList.add('on');
    els.mask.classList.add('on');
    state.open = true;
    loadList();
  }

  function closePanel() {
    els.panel.classList.remove('on');
    els.mask.classList.remove('on');
    state.open = false;
    state.current = null;
  }

  function loadList() {
    if (state.loading) return;
    state.loading = true;
    els.body.innerHTML = '<div class="gm-mail-empty">加载中…</div>';

    var q = cfg.gameId ? ('?gameId=' + encodeURIComponent(cfg.gameId)) : '';
    api('/api/gm/inbox' + q).then(function (res) {
      state.loading = false;
      state.items = (res && res.items) || [];
      state.unread = (res && res.unread) || 0;
      refreshBadge();
      renderList();
    }).catch(function (err) {
      state.loading = false;
      var msg = (err && err.status === 401)
        ? '登录已过期，请到「设置 / 云存档」重新登录。'
        : '加载失败，请检查网络后重试。';
      els.body.innerHTML = '<div class="gm-mail-tip">' + esc(msg) + '</div>';
    });
  }

  function renderList() {
    if (!state.items.length) {
      els.body.innerHTML = '<div class="gm-mail-empty">信箱是空的<br><span style="font-size:12px">有活动或补偿时会发到这里</span></div>';
      return;
    }

    var html = '';
    for (var i = 0; i < state.items.length; i++) {
      var m = state.items[i];
      var hasAtt = (m.items && m.items.length) ? (' · 🎁' + m.items.length) : '';
      html += '<div class="gm-mail-item' + (m.read ? '' : ' unread') + '" data-id="' + esc(m.id) + '">' +
        (m.read ? '' : '<span class="badge">新</span>') +
        '<div class="t">' + esc(m.title) + '</div>' +
        '<div class="s">' + esc(fmtTime(m.createdAt)) +
        (m.kind === 'notice' ? ' · 公告' : '') + hasAtt + '</div>' +
        '</div>';
    }
    els.body.innerHTML = html;

    var nodes = els.body.querySelectorAll('.gm-mail-item');
    for (var j = 0; j < nodes.length; j++) {
      nodes[j].addEventListener('click', function () {
        var id = this.getAttribute('data-id');
        openDetail(id);
      });
    }
  }

  function openDetail(id) {
    var m = null;
    for (var i = 0; i < state.items.length; i++) {
      if (state.items[i].id === id) { m = state.items[i]; break; }
    }
    if (!m) return;
    state.current = m;

    var attHtml = '';
    if (m.items && m.items.length) {
      var rows = '';
      for (var k = 0; k < m.items.length; k++) {
        rows += '<div class="ar"><span>🎁 ' + esc(m.items[k].name) + '</span><b>×' + esc(m.items[k].qty) + '</b></div>';
      }
      attHtml = '<div class="gm-mail-att">' +
        '<div class="at">附件 · 领取后自动进入游戏</div>' + rows +
        (m.claimed
          ? '<div class="done">✓ 已领取</div>'
          : '<button class="ab" data-claim="1">一键领取</button>') +
        '</div>';
    }

    els.body.innerHTML =
      '<button class="gm-mail-back">‹ 返回列表</button>' +
      '<div class="gm-mail-detail">' +
        '<div class="dh"><div class="k">' + esc(m.kind === 'notice' ? '公告' : '邮件') + '</div>' +
        '<div class="n">' + esc(m.title) + '</div></div>' +
        '<div class="dc">' + esc(m.body) + '</div>' +
        imgHtml(m) +
      '</div>' + attHtml;

    els.body.querySelector('.gm-mail-back').addEventListener('click', function () {
      renderList();
    });

    bindZoom();

    var claimBtn = els.body.querySelector('[data-claim]');
    if (claimBtn) {
      claimBtn.addEventListener('click', function () {
        claim(m, claimBtn);
      });
    }

    // 标记已读
    if (!m.read) {
      api('/api/gm/inbox/' + encodeURIComponent(m.id) + '/read', 'POST', {}).then(function () {
        m.read = true;
        state.unread = Math.max(0, state.unread - 1);
        refreshBadge();
      }).catch(function () {});
    }
  }

  /* 邮件配图：data URL 直接渲染，点击放大 */
  function imgHtml(m) {
    var list = m && m.images;
    if (!list || !list.length) return '';
    var out = '<div class="imgs">';
    for (var i = 0; i < list.length; i++) {
      var u = list[i];
      if (typeof u === 'string' && u.indexOf('data:image/') === 0) {
        out += '<img src="' + u + '" alt="图片" data-zoom="1">';
      }
    }
    out += '</div>';
    return out;
  }

  /* 点图放大（用浏览器原生方式，避免引入弹层样式） */
  function bindZoom() {
    var imgs = els.body.querySelectorAll('.imgs img[data-zoom]');
    for (var i = 0; i < imgs.length; i++) {
      imgs[i].addEventListener('click', function () {
        var w = window.open('');
        if (w) w.document.write('<img src="' + this.getAttribute('src') + '" style="max-width:100%">');
      });
    }
  }

  function claim(m, btn) {
    btn.disabled = true;
    btn.textContent = '领取中…';

    api('/api/gm/inbox/' + encodeURIComponent(m.id) + '/claim', 'POST', {}).then(function (res) {
      var items = (res && res.items) || m.items || [];
      m.claimed = true;
      m.read = true;

      // 交给游戏写进自己的存档
      var result = null;
      if (typeof cfg.onClaim === 'function') {
        try { result = cfg.onClaim(items); } catch (e) { result = null; }
      }

      btn.outerHTML = '<div class="done">✓ 领取成功' +
        (result === false ? '（请确认游戏存档已同步）' : '，已放入你的背包') + '</div>';

      state.unread = Math.max(0, state.unread - 1);
      refreshBadge();
    }).catch(function (err) {
      btn.disabled = false;
      if (err && err.status === 409) {
        btn.outerHTML = '<div class="done">✓ 已经领取过了</div>';
      } else {
        btn.textContent = '领取失败，点此重试';
      }
    });
  }

  /* ---------------- 对外接口 ---------------- */
  var GMMail = {
    init: function (options) {
      options = options || {};
      cfg.gameId = options.gameId || '';
      cfg.getToken = options.getToken || cfg.getToken;
      cfg.onClaim = options.onClaim || null;
      if (options.apiBase) cfg.apiBase = options.apiBase;

      function boot() {
        if (document.getElementById('gm-mail-css')) return;   // 已初始化
        build();
        pollUnread();
        if (state.timer) clearInterval(state.timer);
        state.timer = setInterval(pollUnread, POLL_MS);

        // 从后台切回前台时刷新
        document.addEventListener('visibilitychange', function () {
          if (!document.hidden) pollUnread();
        });
      }

      if (document.body) boot();
      else document.addEventListener('DOMContentLoaded', boot);
    },

    refresh: function () {
      pollUnread();
      if (state.open) loadList();
    },
  };

  root.GMMail = GMMail;
})(typeof window !== 'undefined' ? window : this);
