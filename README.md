# 元素魔法學院：九九乘法大作戰 — 雲端存檔修復包

## 檔案內容
- `cloud-save-fix.js`：前端雲端存檔修復模組（事件委派、逾時保護、本機快取、自動帶入工作階段、掛載 `applyCloudSave` 與 `cloud-save-loaded` 事件）。
- `gas_backend.gs`：Google Apps Script 後端（修正 `ping` 驗證順序、工作表表頭防呆、Payload 正規化、安全釋放 Lock）。
- `index.html`：若你原本的 `index.html` 沒有引入 `./cloud-save-fix.js` 或缺少雲端存檔彈窗，可參考本檔尾部整合方式（若你已有完整主畫面背景圖的 `index.html`，建議保留原檔並只確認底部引入了 `./cloud-save-fix.js`）。

## 接下來怎麼處理（4 步驟）

### 1. 更新 Google Apps Script 後端
1. 開啟綁定的 Google 試算表 → **擴充功能** → **Apps Script**。
2. 將 `gas_backend.gs` 內容貼入程式碼編輯器並儲存。
3. 點擊 **部署** → **管理部署作業**（或 **新增部署作業**，類型選 **網頁應用程式**）：
   - 執行身分：**我**
   - 誰可以存取：**所有人**
4. 複製產生的 `/exec` 網址。

### 2. 確認前端網址與引入
1. 打開 `cloud-save-fix.js`，確認 `GAS_WEB_APP_URL` 為最新的 `/exec` 網址。
2. 在你的 `index.html` `</body>` 前確保有：
   ```html
   <script src="./cloud-save-fix.js"></script>
   ```
3. 若你的遊戲主程式有存檔物件，建議在遊戲中同步更新 `window.gameSavePayload`，並監聽 `cloud-save-loaded` 事件來套用載入的進度。

### 3. 本地測試與部署
- 勿直接用 `file://` 開啟測試（部分瀏覽器/快取行為受限），請用本機伺服器或靜態託管（例如 GitHub Pages / Vercel / `npx serve`）。
- 測試流程：
  1. 輸入新代號（如 `5A01`）與 4～8 位 PIN → 點擊 **建立新代號**，確認試算表 `saves` 分頁新增一筆資料。
  2. 重新整理頁面 → 點擊 **載入進度**，確認可取回存檔並觸發 `cloud-save-loaded`。
  3. 修改進度後點擊 **立即同步**，確認 `updated_at` 與 `save_json` 更新。
  4. 測試錯誤 PIN 或重複建立相同代號，確認會顯示明確錯誤訊息且按鈕不會卡死。

### 4. 常見問題排查
- **回傳非 JSON**：代表 GAS 權限不是「所有人」，或網址不是 `/exec`（重新部署新版本即可）。
- **建立新代號失敗且提示已存在**：改用 **載入進度** 或換一組代號。
- **離線／逾時**：若曾成功同步過，載入時會自動回退使用本機快取並提示。
