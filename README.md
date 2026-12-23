# 元素魔法學院：九九乘法大作戰 — v11 修復版

## 本版修正重點（依 2026-12-23 試玩修復清單 P0／P1／P2）
- **存檔**：修正初始化時 `syncHUD()` 在讀檔前用全新狀態覆蓋舊存檔，導致重新整理進度消失的問題；讀檔完成前禁止寫入，重置時防止 `beforeunload` 把進度寫回。初始技能點／素質點統一為 0。
- **直向版面**：地點橫幅獨立一列不再蓋住 HP/MP；底部技能與功能按鈕在手機直向完整顯示；裝備面板左右欄不再裁切；怪物名牌夾擠在畫面內。
- **主畫面**：新增遊戲標題與玩法說明（點地面移動、火／冰／雷施放、答對乘法題）。
- **縮放**：以初始視角為 100%，＋／－ 改乘法步進，來回按回到原值。
- **答題**：答錯顯示正確答案並標示正確選項（不扣 MP）；新增「取消施放」按鈕與 Esc 取消；作答鎖定防連點。
- **重置存檔**：改為頁面內確認對話框，取消不清除、確認後回到 Lv.1。
- **技能樹**：未解鎖顯示鎖頭與解鎖條件、按鈕灰色；MP 消耗統一計算，技能樹／施放按鈕／題目視窗顯示一致。
- **題目品質**：干擾選項改由鄰近乘積產生，不再出現離譜選項。
- **雲端存檔橋接**：`index.html` 新增 `window.exportSavePayload`／`window.applyCloudSave`，讓 `cloud-save-fix.js` 取得真實進度並能把雲端進度套用到遊戲。

## 部署方式（GitHub Pages）
1. 將本包的 `index.html`、`cloud-save-fix.js`、`Code.gs`、`README.md` 上傳覆蓋到 repo（`fuan40-hrc/E99MA`）根目錄。
2. 確認 `index.html` 尾端有引入 `<script src="./cloud-save-fix.js"></script>`（本包已包含）。
3. 等 GitHub Pages 更新後，重新整理網站確認標題為 v11。
4. 如需更新後端，將 `Code.gs` 部署為 Google Apps Script Web App（存取權限設為「所有人」），並確認雲端網址指向 `/exec`。`index.html` 內的 `CLOUD_SAVE_URL` 與 `cloud-save-fix.js` 內的 `GAS_WEB_APP_URL` 已統一為同一個現行部署網址（2026-12-24 使用者確認）。

## 存檔相容性
存檔格式（localStorage key `elemental_9x9_math_rpg_save_v1`、欄位 `v: 1`）未變更，舊存檔可直接讀取；雲端／匯出／匯入格式不變。
