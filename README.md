# 雲端存檔修復打包（GitHub Pages 版）

本壓縮包已整理好可直接上傳至 GitHub Pages 的檔案：

- `index.html`：主遊戲頁面，已於 `</body>` 前引入 `./cloud-save-fix.js`。
- `cloud-save-fix.js`：前端雲端存檔修復模組，已修正 URL 防呆檢查邏輯，並保留事件委派與本機快取。
- `Code.gs`：Google Apps Script 後端參考檔，已修正條件括號與 `save` 回傳 `payload`。
- `README.md`：部署與驗證說明。

## 部署步驟

1. **Google Apps Script 後端**
   - 開啟綁定存檔的 Google 試算表 →「擴充功能」→「Apps Script」。
   - 將 `Code.gs` 貼入並儲存。
   - 點「部署」→「管理部署作業」或「新增部署作業」（類型：網頁應用程式）。
   - 執行身分選「我」，誰可以存取選「所有人」，建立**新版本**並確認 `/exec` 網址。
2. **GitHub Pages 前端**
   - 將本 zip 解壓縮後，把 `index.html`、`cloud-save-fix.js`、`README.md` 上傳至儲存庫根目錄（或設定的 Pages 來源資料夾）。
   - 啟用 GitHub Pages 後開啟頁面，測試「建立新代號 / 載入進度 / 立即同步 / 登出」。
