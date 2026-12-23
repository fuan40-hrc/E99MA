/**
 * 班級代號 + PIN 雲端存檔修復模組（防擋點擊 + 事件委派 + GAS 對接 + 離線快取）
 * 使用方式：
 * 1. 將 GAS_WEB_APP_URL 換成你的 /exec 網址
 * 2. 在 index.html 尾端引入：<script src="./cloud-save-fix.js"></script>
 */
(function () {
  const GAS_WEB_APP_URL =
    window.GAS_WEB_APP_URL ||
    'https://script.google.com/macros/s/AKfycbyytSrv5dVJWHAfF97S8UDXShMysRTX7jI3SLBEs-W844Hhz2ZswHP1fCHH41OOXtP1lg/exec';
  const LOCAL_STORAGE_KEY = 'elemental_9x9_cloud_session_v1';
  const SAVE_CACHE_PREFIX = 'elemental_9x9_save_cache_';
  const REQUEST_TIMEOUT_MS = 15000;

  const state = {
    busy: false,
    session: loadSession(),
  };

  function loadSession() {
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.slotKey && /^\d{4,8}$/.test(String(parsed.pin || ''))) {
        return { slotKey: normalizeKey(parsed.slotKey), pin: String(parsed.pin).trim() };
      }
      return null;
    } catch (_) {
      return null;
    }
  }

  function saveSession(session) {
    state.session = session;
    try {
      if (session) localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(session));
      else localStorage.removeItem(LOCAL_STORAGE_KEY);
    } catch (_) {}
  }

  function collectGamePayload() {
    const candidates = [
      window.gameSavePayload,
      window.currentSave,
      typeof window.exportSavePayload === 'function' ? window.exportSavePayload() : null,
      typeof window.getSaveData === 'function' ? window.getSaveData() : null,
    ];

    for (const c of candidates) {
      if (c && typeof c === 'object') {
        return Object.assign({}, c, {
          v: Number(c.v) || 1,
          level: Number(c.level) || 1,
          kills: Number(c.kills) || 0,
          updatedAt: new Date().toISOString(),
        });
      }
    }

    // Fallback: try reading cached save for active session
    if (state.session && state.session.slotKey) {
      const cached = loadLocalSave(state.session.slotKey);
      if (cached && typeof cached === 'object') {
        return Object.assign({}, cached, { updatedAt: new Date().toISOString() });
      }
    }

    return {
      v: 1,
      level: 1,
      kills: 0,
      updatedAt: new Date().toISOString(),
    };
  }

  function findModalAndInputs() {
    const buttons = Array.from(document.querySelectorAll('button, [role="button"]'));
    const byText = (label) =>
      buttons.find((b) => (b.textContent || '').replace(/\s+/g, '').includes(label));

    const loadBtn =
      document.querySelector('[data-cloud-action="load"], #cloudLoadBtn') || byText('載入進度');
    const registerBtn =
      document.querySelector('[data-cloud-action="register"], #cloudRegisterBtn') || byText('建立新代號');
    const syncBtn =
      document.querySelector('[data-cloud-action="sync"], #cloudSyncBtn') || byText('立即同步');
    const logoutBtn =
      document.querySelector('[data-cloud-action="logout"], #cloudLogoutBtn') || byText('登出');

    const anchor = loadBtn || registerBtn || syncBtn || logoutBtn;
    const modal =
      (anchor && anchor.closest('.modal, .dialog, [role="dialog"], .panel, .card, .modal-bg')) ||
      document;

    const inputs = Array.from(modal.querySelectorAll('input'));
    const slotInput =
      modal.querySelector('[name="slotKey"], #slotKey, #classCode, [data-cloud-input="slot"]') ||
      inputs.find((i) => i.type === 'text' || !i.type) ||
      inputs[0] ||
      null;
    const pinInput =
      modal.querySelector('[name="pin"], #pin, [data-cloud-input="pin"]') ||
      inputs.find((i) => i !== slotInput && (i.type === 'password' || i.type === 'number' || i.inputMode === 'numeric')) ||
      inputs[1] ||
      null;

    let statusEl = modal.querySelector('[data-cloud-status], .cloud-status, #cloudStatus');
    if (!statusEl && anchor && anchor.parentElement) {
      statusEl = document.createElement('div');
      statusEl.className = 'cloud-status';
      statusEl.setAttribute('data-cloud-status', 'true');
      statusEl.style.cssText = 'margin-top:8px;font-size:12px;line-height:1.45;color:#ffd166;word-break:break-word;';
      anchor.parentElement.insertAdjacentElement('afterend', statusEl);
    }

    return { modal, slotInput, pinInput, loadBtn, registerBtn, syncBtn, logoutBtn, statusEl };
  }

  function setStatus(msg, isError) {
    const { statusEl } = findModalAndInputs();
    if (statusEl) {
      statusEl.textContent = msg;
      statusEl.style.color = isError ? '#ff6b6b' : '#7ae582';
    }
    console[isError ? 'warn' : 'log']('[CloudSave]', msg);
  }

  function setButtonsBusy(busy) {
    state.busy = busy;
    const { loadBtn, registerBtn, syncBtn, logoutBtn } = findModalAndInputs();
    [loadBtn, registerBtn, syncBtn, logoutBtn].forEach((btn) => {
      if (!btn) return;
      if (btn.tagName === 'BUTTON' && !btn.getAttribute('type')) {
        btn.setAttribute('type', 'button');
      }
      btn.disabled = busy;
      btn.style.pointerEvents = busy ? 'none' : 'auto';
      btn.style.opacity = busy ? '0.65' : '1';
    });
  }

  function normalizeKey(v) {
    return String(v || '').trim().toUpperCase().replace(/\s+/g, '');
  }

  function validateCredentials(slotKey, pin) {
    if (!slotKey) return '請輸入班級／學生代號';
    if (!/^\d{4,8}$/.test(pin)) return 'PIN 需為 4～8 位數字';
    return '';
  }

  async function fetchWithTimeout(url, options, timeoutMs) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      return await fetch(url, Object.assign({}, options, controller ? { signal: controller.signal } : {}));
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function callGas(action, slotKey, pin, payload) {
    if (!GAS_WEB_APP_URL || GAS_WEB_APP_URL.includes('REPLACE_WITH_YOUR_GAS_EXEC_URL')) {
      throw new Error('尚未設定 GAS_WEB_APP_URL（請先部署 Apps Script 並填入 /exec 網址）');
    }

    const res = await fetchWithTimeout(
      GAS_WEB_APP_URL,
      {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, slotKey, pin, payload }),
      },
      REQUEST_TIMEOUT_MS
    );

    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch (_) {
      throw new Error(
        '後端回傳非 JSON（請確認 Apps Script 部署權限已設為「所有人」，且網址為 /exec）'
      );
    }

    if (!res.ok || !data || !data.ok) {
      throw new Error((data && data.error) || `請求失敗 (${res.status})`);
    }
    return data;
  }

  function cacheLocalSave(slotKey, payload) {
    try {
      localStorage.setItem(SAVE_CACHE_PREFIX + slotKey, JSON.stringify(payload));
    } catch (_) {}
  }

  function loadLocalSave(slotKey) {
    try {
      const raw = localStorage.getItem(SAVE_CACHE_PREFIX + slotKey);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function applyLoadedPayload(slotKey, payload, meta) {
    if (!payload || typeof payload !== 'object') return;
    window.gameSavePayload = payload;
    window.currentSave = payload;
    cacheLocalSave(slotKey, payload);

    if (typeof window.applyCloudSave === 'function') {
      try {
        window.applyCloudSave(payload, meta);
      } catch (err) {
        console.warn('[CloudSave] applyCloudSave hook error:', err);
      }
    }
    window.dispatchEvent(new CustomEvent('cloud-save-loaded', { detail: Object.assign({ slotKey, payload }, meta || {}) }));
  }

  function prefillInputsFromSession() {
    if (!state.session) return;
    const { slotInput, pinInput } = findModalAndInputs();
    if (slotInput && !slotInput.value) slotInput.value = state.session.slotKey;
    if (pinInput && !pinInput.value) pinInput.value = state.session.pin;
  }

  async function handleAction(action) {
    if (state.busy) return;
    const { slotInput, pinInput } = findModalAndInputs();

    if (action === 'logout') {
      saveSession(null);
      if (pinInput) pinInput.value = '';
      syncHudAuthState(null, 'logged_out');
      setStatus('已登出本機雲端工作階段', false);
      return;
    }

    const rawSlot = slotInput && slotInput.value ? slotInput.value : state.session && state.session.slotKey;
    const rawPin = pinInput && pinInput.value ? pinInput.value : state.session && state.session.pin;
    const slotKey = normalizeKey(rawSlot);
    const pin = String(rawPin || '').trim();

    const err = validateCredentials(slotKey, pin);
    if (err) {
      setStatus(err, true);
      return;
    }

    setButtonsBusy(true);
    setStatus('連線中，請稍候...', false);

    try {
      if (action === 'register') {
        const payload = collectGamePayload();
        const data = await callGas('register', slotKey, pin, payload);
        saveSession({ slotKey, pin });
        const finalPayload = data.payload || payload;
        applyLoadedPayload(slotKey, finalPayload, { updatedAt: data.updatedAt, action: 'register' });
        syncHudAuthState({ slotKey, pin }, 'register');
        setStatus(`已建立代號 ${slotKey} 並同步初始存檔`, false);
      } else if (action === 'load') {
        const data = await callGas('load', slotKey, pin);
        saveSession({ slotKey, pin });
        syncHudAuthState({ slotKey, pin }, 'load');
        if (data.payload) {
          applyLoadedPayload(slotKey, data.payload, { updatedAt: data.updatedAt, action: 'load' });
          setStatus(`已載入 ${slotKey} 的雲端進度`, false);
        } else {
          const cached = loadLocalSave(slotKey);
          if (cached) {
            applyLoadedPayload(slotKey, cached, { action: 'cache-fallback' });
            setStatus(`雲端無存檔內容，已改用本機快取（${slotKey}）`, false);
          } else {
            setStatus(`已登入 ${slotKey}，但尚無雲端存檔內容`, false);
          }
        }
      } else if (action === 'sync') {
        const payload = collectGamePayload();
        const data = await callGas('save', slotKey, pin, payload);
        saveSession({ slotKey, pin });
        cacheLocalSave(slotKey, data.payload || payload);
        syncHudAuthState({ slotKey, pin }, 'synced');
        setStatus(`已同步至雲端（${data.updatedAt || payload.updatedAt}）`, false);
      }
    } catch (e) {
      const msg = e && e.name === 'AbortError' ? '連線逾時，請檢查網路或 GAS 部署狀態' : (e && e.message) || '操作失敗';
      // 如果是 load 失敗且有本機快取，提供友善提示
      if (action === 'load' && slotKey) {
        const cached = loadLocalSave(slotKey);
        if (cached) {
          applyLoadedPayload(slotKey, cached, { action: 'offline-cache' });
          setStatus(`${msg}（已載入本機快取）`, true);
          return;
        }
      }
      setStatus(msg, true);
    } finally {
      setButtonsBusy(false);
    }
  }

  document.addEventListener(
    'click',
    (event) => {
      const btn = event.target && event.target.closest ? event.target.closest('button, [role="button"]') : null;
      if (!btn) return;

      const label = (btn.textContent || '').replace(/\s+/g, '');
      const actionAttr = btn.getAttribute('data-cloud-action');
      let action = null;

      if (actionAttr === 'load' || label.includes('載入進度')) action = 'load';
      else if (actionAttr === 'register' || label.includes('建立新代號')) action = 'register';
      else if (actionAttr === 'sync' || label.includes('立即同步')) action = 'sync';
      else if (actionAttr === 'logout' || label.includes('登出')) action = 'logout';

      if (!action) return;

      event.preventDefault();
      event.stopPropagation();
      handleAction(action);
    },
    true
  );

  window.addEventListener('DOMContentLoaded', () => {
    setButtonsBusy(false);
    prefillInputsFromSession();
    syncHudAuthState(state.session, 'init');
  });


  function syncHudAuthState(session, statusText) {
    window.__CLOUD_SAVE_AUTH__ = session
      ? { loggedIn: true, slotKey: session.slotKey, updatedAt: Date.now() }
      : { loggedIn: false, slotKey: '', updatedAt: Date.now() };

    const hooks = [
      window.updateCloudHud,
      window.renderCloudStatus,
      window.setCloudAuthUI,
    ];
    for (const fn of hooks) {
      if (typeof fn === 'function') {
        try { fn(window.__CLOUD_SAVE_AUTH__, statusText || ''); } catch (_) {}
      }
    }

    const hudTargets = document.querySelectorAll(
      '[data-cloud-hud], #cloudHudStatus, #cloudBadge, .cloud-status-badge'
    );
    hudTargets.forEach((el) => {
      el.textContent = session
        ? `雲端：已登入 (${session.slotKey})`
        : '雲端：未登入';
    });

    window.dispatchEvent(
      new CustomEvent('cloud-auth-changed', {
        detail: Object.assign({}, window.__CLOUD_SAVE_AUTH__, { statusText: statusText || '' }),
      })
    );
  }

  window.elementalCloudSaveFix = {
    getSession: () => state.session,
    clearSession: () => saveSession(null),
    handleAction,
    collectGamePayload,
    loadLocalSave,
  };

  setButtonsBusy(false);
  prefillInputsFromSession();
})();
