---
name: web-test
description: 每次建立或修改網頁(HTML/JS/CSS)後必須執行。依改動規模分兩級:小改動跑 smoke test,功能/邏輯改動跑完整測試。使用 Playwright 實際開啟網頁操作驗證。
---

# 網頁自動測試流程

## 第零步:判斷測試等級

| 改動類型 | 測試等級 |
|---------|---------|
| 純樣式(顏色、字體、間距、文案) | Smoke test(約 30 秒) |
| 新增功能、修改邏輯、改 API 呼叫、改 Supabase 互動 | 完整測試 |
| 不確定 | 完整測試 |

## 共同前置:啟動本地 server

1. 檢查 port 是否被占用:
   ```powershell
   netstat -ano | findstr :8000
   ```
   被占用 → 換 port(8001、8002...)
2. **背景**啟動 server(禁止前景執行,會卡住流程):
   ```powershell
   Start-Process python -ArgumentList "-m","http.server","8000" -WorkingDirectory "<專案目錄>" -WindowStyle Hidden
   ```
3. 記下啟動的 port,測試結束後必須關閉:
   ```powershell
   # 找出 PID 後 kill
   netstat -ano | findstr :8000
   Stop-Process -Id <PID> -Force
   ```
   不關閉的話,下次 port 檢查會撞到自己殘留的 session。

## Smoke test(小改動)

1. Playwright 開啟 `http://localhost:<port>/index.html`
2. 確認頁面正常渲染(截圖一張)
3. 讀 console,確認無紅色錯誤
4. 結束,關閉 server,回報結果

## 完整測試(功能/邏輯改動)

1. Playwright 開啟頁面,讀 console 確認無錯誤
2. 逐一測試:每個按鈕、表單送出、頁籤切換、彈窗開關
3. 涉及 Supabase 的功能 → 實際觸發請求,確認回傳 200 且資料正確(注意:測試資料用完要清除,避免污染正式資料表)
4. 涉及登入 → 用測試帳號跑完整登入流程
5. 每個主要畫面截圖存證
6. 回報測試清單:每項標註 ✅ 通過 / ❌ 失敗
7. 有失敗 → 修復後從步驟 1 重測,直到全過
8. 全過 → 關閉 server

## 已知限制(不視為測試失敗)

- 相機/MediaPipe 真人動作:Playwright 只驗證相機啟動不報錯,rep-counting 準確度由使用者真人測試
- HTTPS 限定功能(相機權限):本地 http 測不到的部分,標註「需上 GitHub Pages 後驗證」

## iOS 相容性檢查(每次必跑)

```powershell
# 檢查全形標點(iOS Safari 不相容)
Select-String -Path "<檔案>.html" -Pattern "[，。：；！？（）]" -Encoding UTF8
```

JS 語法驗證:
```powershell
node --check <檔案>.js
```

## 雲端環境(Linux)做法

上面的 PowerShell 指令改用:

```bash
# 啟動 server(port 被占用就換 8001、8002...),記下 PID
python3 -m http.server 8000 --directory "<專案目錄>" >/dev/null 2>&1 &
SERVER_PID=$!

# 測完只關自己開的 server
kill "$SERVER_PID"

# 全形標點檢查
grep -nE '，|。|：|；|！|？|（|）' "<檔案>.html"
```

- 沒有 Playwright MCP 時,用 node 腳本 `require('playwright')` 開 chromium;雲端已預裝,不要再跑 `playwright install`
- 腳本放暫存資料夾,不要留在 repo
