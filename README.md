# 雲端存檔修復打包（班級代號 + PIN）

這個資料夾包含兩份可直接複製或上傳的檔案：

1. `Code.gs`：貼到 Google Apps Script（從你的 Google 試算表點「擴充功能 > Apps Script」開啟），補上 `doGet` 健康檢查與更穩的錯誤回傳。
2. `cloud-save-fix.js`：前端修復腳本。使用事件委派綁定「載入進度 / 建立新代號 / 立即同步 / 登出」四顆按鈕，避免彈窗重開後失效、表單誤送出或 `disabled` 卡死，並以 `text/plain` 呼叫 GAS Web App。

## 3 分鐘套用步驟

1. **部署 GAS**：
   - 在試算表打開 Apps Script，貼上 `Code.gs` 並儲存。
   - 點「部署」>「新增部署作業」> 類型選「網頁應用程式」。
   - 執行身分選「我」，誰可以存取選「所有人」，複製 `/exec` 網址。
2. **填入網址並引入前端**：
   - 打開 `cloud-save-fix.js`，把 `REPLACE_WITH_YOUR_GAS_EXEC_URL` 換成你的 `/exec` 網址。
   - 將 `cloud-save-fix.js` 放到與 `index.html` 同層，並在 `</body>` 前加上：
     ```html
     <script src="./cloud-save-fix.js"></script>
     ```
3. **驗證**：
   - 重新整理頁面，打開「班級代號 + PIN 雲端存檔」，輸入代號與 4～8 位數字 PIN。
   - 點「建立新代號」或「立即同步」，確認彈窗下方出現狀態訊息，且 DevTools `Network`（Fetch/XHR）有看到 `exec` 請求。
