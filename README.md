# 元素魔法學院：九九乘法大作戰 — 雲端存檔修復包 (a8)

## 本版修正重點
- `cloud-save-fix.js` 新增 `syncHudAuthState()`，在登入、建立代號、載入進度、立即同步、登出與初始化時同步更新 `window.__CLOUD_SAVE_AUTH__`、`cloud-auth-changed` 事件與 HUD 節點，解決左下角不會變成「已登入」的問題。
- 保留 `Code.gs` 與 `index.html`，方便直接部署與測試。

## 使用方式
1. 確認 `index.html` 尾端有引入 `<script src="./cloud-save-fix.js"></script>`。
2. 如需更新後端，將 `Code.gs` 部署為 Google Apps Script Web App（存取權限設為「所有人」），並確認 `GAS_WEB_APP_URL` 指向 `/exec`。
