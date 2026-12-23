/**
 * 班級代號 + PIN 雲端存檔修復模組（防擋點擊 + 事件委派 + GAS 對接）
 * 使用方式：
 * 1. 將 GAS_WEB_APP_URL 換成你的 /exec 網址
 * 2. 在 index.html 尾端引入：<script src="./cloud-save-fix.js"></script>
 */
(function () {
  const GAS_WEB_APP_URL = 'https://script.google.com/macros/s/AKfycbyj4iPwMxx5xM9LfMFGD-NeQCLkHbYluZY6xQhXk-RBv7nNiPTcy3I9kIgzTl6ajZXhGA/exec';
  const LOCAL_STORAGE_KEY = 'elemental_9x9_cloud_session_v1';
  const SAVE_CACHE_PREFIX = 'elemental_9x9_save_cache_';

  const state = {
    busy: false,
    session: loadSession(),
  };

  function loadSession() {
    try {
      return JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY) || 'null');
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

  function getDefaultPayload() {
    const existing = window.gameSavePayload || window.currentSave || null;
    if (existing && typeof existing === 'object') return existing;
    return {
      v: 1,
      level: 1,
      kills: 0,
      updatedAt: new Date().toISOString(),
    };
  }

  function findModalAndInputs() {
    const buttons = Array.from(document.querySelectorAll('button'));
    const byText = (label) => buttons.find((b) => (b.textContent || '').trim().includes(label));

    const loadBtn = document.querySelector('[data-cloud-action="load"], #cloudLoadBtn') || byText('載入進度');
    const registerBtn = document.querySelector('[data-cloud-action="register"], #cloudRegisterBtn') || byText('建立新代號');
    const syncBtn = document.querySelector('[data-cloud-action="sync"], #cloudSyncBtn') || byText('立即同步');
    const logoutBtn = document.querySelector('[data-cloud-action="logout"], #cloudLogoutBtn') || byText('登出');

    const anchor = loadBtn || registerBtn || syncBtn || logoutBtn;
    const modal = anchor ? anchor.closest('.modal, .dialog, [role="dialog"], .panel, .card') || document : document;

    const inputs = Array.from(modal.querySelectorAll('input'));
    const slotInput =
      modal.querySelector('[name="slotKey"], #slotKey, #classCode, input[type="text"]') || inputs[0] || null;
    const pinInput =
      modal.querySelector('[name="pin"], #pin, input[type="password"], input[type="number"]') || inputs[1] || null;

    let statusEl = modal.querySelector('[data-cloud-status], .cloud-status, #cloudStatus');
    if (!statusEl && anchor && anchor.parentElement) {
      statusEl = document.createElement('div');
      statusEl.className = 'cloud-status';
      statusEl.style.cssText = 'margin-top:8px;font-size:12px;line-height:1.4;color:#ffd166;';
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

  async function callGas(action, slotKey, pin, payload) {
    if (!GAS_WEB_APP_URL || GAS_WEB_APP_URL.includes('REPLACE_WITH_YOUR_GAS_EXEC_URL')) {
      throw new Error('尚未設定 GAS_WEB_APP_URL（請先部署 Apps Script 並填入 /exec 網址）');
    }

    // 使用 text/plain 避免觸發 GAS Web App 的 CORS 預檢問題
    const res = await fetch(GAS_WEB_APP_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, slotKey, pin, payload }),
    });

    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch (_) {
      throw new Error('後端回傳非 JSON（請確認 Apps Script 部署權限已設為「所有人」）');
    }

    if (!res.ok || !data.ok) {
      throw new Error(data.error || `請求失敗 (${res.status})`);
    }
    return data;
  }

  function cacheLocalSave(slotKey, payload) {
    try {
      localStorage.setItem(SAVE_CACHE_PREFIX + slotKey, JSON.stringify(payload));
    } catch (_) {}
  }

  async function handleAction(action) {
    if (state.busy) return;
    const { slotInput, pinInput } = findModalAndInputs();

    if (action === 'logout') {
      saveSession(null);
      if (pinInput) pinInput.value = '';
      setStatus('已登出本機雲端工作階段', false);
      return;
    }

    const slotKey = normalizeKey(slotInput ? slotInput.value : state.session && state.session.slotKey);
    const pin = String(pinInput ? pinInput.value : state.session && state.session.pin || '').trim();
    const err = validateCredentials(slotKey, pin);
    if (err) {
      setStatus(err, true);
      return;
    }

    setButtonsBusy(true);
    setStatus('連線中，請稍候...', false);

    try {
      if (action === 'register') {
        const payload = getDefaultPayload();
        const data = await callGas('register', slotKey, pin, payload);
        saveSession({ slotKey, pin });
        cacheLocalSave(slotKey, data.payload || payload);
        setStatus(`已建立代號 ${slotKey} 並同步初始存檔`, false);
      } else if (action === 'load') {
        const data = await callGas('load', slotKey, pin);
        saveSession({ slotKey, pin });
        if (data.payload) {
          window.gameSavePayload = data.payload;
          cacheLocalSave(slotKey, data.payload);
          window.dispatchEvent(new CustomEvent('cloud-save-loaded', { detail: data }));
        }
        setStatus(`已載入 ${slotKey} 的雲端進度`, false);
      } else if (action === 'sync') {
        const payload = getDefaultPayload();
        payload.updatedAt = new Date().toISOString();
        const data = await callGas('save', slotKey, pin, payload);
        saveSession({ slotKey, pin });
        cacheLocalSave(slotKey, payload);
        setStatus(`已同步至雲端（${data.updatedAt || payload.updatedAt}）`, false);
      }
    } catch (e) {
      setStatus(e && e.message ? e.message : '操作失敗', true);
    } finally {
      setButtonsBusy(false);
    }
  }

  // 事件委派：即使彈窗動態開關或重新渲染，也能穩定攔截四顆按鈕
  document.addEventListener(
    'click',
    (event) => {
      const btn = event.target && event.target.closest ? event.target.closest('button') : null;
      if (!btn) return;

      const label = (btn.textContent || '').trim();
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

  // 確保按鈕初始狀態不會被卡死在 disabled 或 pointer-events: none
  window.addEventListener('DOMContentLoaded', () => setButtonsBusy(false));
  window.elementalCloudSaveFix = { getSession: () => state.session, clearSession: () => saveSession(null), handleAction };
  setButtonsBusy(false);
})();
