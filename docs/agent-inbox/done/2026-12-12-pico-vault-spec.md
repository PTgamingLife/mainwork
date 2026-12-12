---
status: received
received: 2026-12-12
from: 秘書串接 / 資訊安全規劃討論(session 2026-12-12)
date: 2026-12-12
type: data
---
# 皮可保險箱(L3 機密資料,端對端加密)— 規格,待建置

## 一句話用途
皮可 OA 的擁有者在 LINE 選單按「🔒 保險箱」,在 LIFF 頁輸入卡號、證件、醫療、財務、帳號密碼等機密資料;
內容在**擁有者手機上加密**後才上傳,資料庫只存亂碼,**Aprico(營運者)、Supabase、LINE、AI 都看不到內容**。
**這是規格,不是程式;請 LINE OA 建置中心照此在 `oaw-template` 建置。**

> **更新(同日)**:**即用版**搬到新專案 `pcqdwmxlsvfsaofmzcrx`,保險箱用 `pico_vault`、`pico_vault_keys`、`pico_vault_log`,
> 隔離規則見 `2026-12-12-pico-migration-spec.md` 第 4、5 節。**客戶自建版**維持本單原設計(`{px}_vault*`,在客戶自己的 Supabase)。
> 保險箱永遠不經 pico-mcp 對外部 app 開放。其餘內容不變。

## 檔案位置
- `docs/agent-inbox/2026-12-12-pico-vault-spec.md` — 本交付單(含完整規格)
- 尚無程式碼、尚無資料表

## 已定案(使用者 2026-12-12 確認)
| 項目 | 決定 |
|---|---|
| 放在哪 | `PTgamingLife/oaw-template`(皮可模板),不是 LadyS |
| 使用者 | **只給 OA 擁有者**,會員不能用 |
| 輸入方式 | 只能用 LIFF 表單輸入,**不從聊天輸入**(聊天會經過 LINE / AI) |
| 解鎖 | 保險箱密碼 + 救援碼(Face ID 待實測 LINE 內建瀏覽器可行再加) |
| 名稱 | **預設加密**;擁有者可逐筆勾「讓皮可看得到名稱」 |
| 配色 | 沿用皮可 LIFF 現有配色(`liff/style.css`:`--bg #edeffb`、`--accent #7c8cf0`、`--text #2b2a4a`、`--muted #6b6a8c`、`--line #c9cef2`) |
| 命名 | 照模板慣例 `{px}_` 前綴(資料表、前端參數同樣加程式代號前綴) |

## 規格

### 1. 金鑰設計(核心)
- 首次設定時手機隨機產生**主金鑰(256-bit)**,用來加密所有項目。
- 主金鑰被包兩份(AES-256-GCM wrap),存雲端:
  - 盒子①:保險箱密碼 → PBKDF2-SHA256 600,000 次 → 包裝金鑰
  - 盒子②:救援碼 → 同上 → 包裝金鑰
- 主金鑰只在解鎖期間存在 JS 記憶體;**不存 localStorage / IndexedDB / 伺服器**。
- 上鎖時機:按上鎖、關頁、5 分鐘無操作 → 清除記憶體中的金鑰。
- 改密碼 = 只重包盒子①,不重新加密資料。
- 救援碼:128-bit 隨機,顯示成 8 組 4 字元(如 `K7QM-…`),伺服器不留存。
- 保險箱密碼 ≥ 8 碼,不可與擁有者 6 位數 PIN 相同。
- 用 WebCrypto 原生,**不從 CDN 載入加密函式庫**(避免供應鏈竄改)。可參考既有 `template/supabase/functions/_shared/link-crypto.ts` 的寫法。
- 兩個都忘 = 資料救不回,營運者也不能重設(這是「營運者看不到」的代價,UI 要講清楚)。

### 2. 資料表(加進 `template/supabase/schema.sql`)
| 表 | 欄位(建議) | 營運者看得到 |
|---|---|---|
| `{px}_vault` | id、line_user_id、enc_blob(名稱+類別+內容+備註打包加密)、iv、share_name(開放給皮可的名稱,未開放為 null)、created_at、updated_at、deleted_at | 只有亂碼 + 擁有者自己開放的名稱 |
| `{px}_vault_keys` | line_user_id(PK)、kdf、iterations、salt_pw、wrap_pw、salt_rc、wrap_rc、updated_at | 只有亂碼 |
| `{px}_vault_log` | id、line_user_id、action(open/create/update/delete/unlock_fail)、item_id、at | 時間與動作,不含內容 |

- 照模板慣例:三表開 RLS、`revoke all`,只 grant 給 `service_role`。
- 刪除為軟刪除,30 天後由每晚排程(`oaw-nightly`)清除。

### 3. 後端(`oaw-api` 新增 `vault_*` 動作)
- 沿用現有 LINE 登入驗證取得 `user.sub`;**非擁有者一律拒絕**。
- 動作:`vault_keys_get`、`vault_keys_set`(首次設定/改密碼)、`vault_list`、`vault_get`、`vault_put`、`vault_delete`、`vault_restore`、`vault_log`。
- 伺服器只存取亂碼,**沒有任何解密程式碼**。
- 寫入驗證:enc_blob 必須是合法 base64 且長度上限;`share_name` 長度 ≤ 40,
  若看起來像卡號/身分證/帳號(數字 ≥ 8 碼、身分證格式)→ 拒絕並提示改放內容欄。
- 解鎖失敗不在伺服器驗證(伺服器不知道密碼),但前端失敗要回報 `unlock_fail` 進 log。

### 4. LIFF 頁(新增 `liff/vault.js`、`liff/vault.css`,檔案各 < 500 行)
入口:「更多設定」與擁有者選單的「🔒 保險箱」。
1. **首次設定**:設密碼(兩次)→ 顯示救援碼 → 勾「我已抄寫」→ 隨機抽一組輸入確認。
2. **解鎖**:輸入保險箱密碼;旁邊「忘記密碼 → 用救援碼」。
3. **清單**:搜尋欄、類別標籤(全部/帳號密碼/卡片/證件/醫療/財務/其他)、
   每筆「圖示+名稱+更新日期+🐾(有開放給皮可才顯示)」、右下「+新增」。搜尋/篩選在手機上解密後做。
4. **新增/查看**:類別、名稱(必填)、內容(多行)、備註;帳號密碼類多「帳號」「密碼」欄各附複製鈕;
   查看時內容預設遮住,按「顯示」30 秒自動遮回;勾選「讓皮可看得到名稱」;
   按鈕:儲存、編輯、刪除(二次確認)。
- 頁面顯示保險箱程式版本指紋(沿用 `liff/version.json`)。
- 加 CSP:`connect-src` 只允許該 OA 自己的 Supabase 網址。

### 5. 皮可如何使用(`oaw-webhook`)
- 擁有者一對一問「我的中信卡號?」→ webhook 在**自己的資料庫**比對 `share_name` → 回 Flex 卡「在保險箱的『中信信用卡』,點這裡打開」→ 連到 `?view=vault&id=…`。
- **保險箱任何欄位都不送進 AI、不經過 Aprico runtime**,只做關鍵字比對。
- 群組、會員一律不回保險箱相關內容。
- 更新 `liff/memory.js` 的說明文字:「密碼、身分證、帳號卡號不會記 → 請放保險箱」。

### 6. 測試(新增 `tests/vault.test.ts`)
- 加密→解密一致;錯密碼、錯救援碼一定失敗。
- 改密碼後舊密碼失效、資料仍可用新密碼解開;救援碼重設密碼可用。
- 送往伺服器的 payload 中**搜不到任何明文**(名稱、內容、備註)。
- 非擁有者呼叫 `vault_*` 被拒;不同 `{px}` 的 OA 互相讀不到。
- `share_name` 為 null 時 webhook 比對不到;像卡號的 share_name 被拒。

### 7. 上線順序
1. 改模板(schema、API、LIFF、webhook、測試)。
2. 在使用者自己的皮可 OA 實測,**含 LINE 內建瀏覽器跑一輪加解密與 PBKDF2 速度**(600k 次若在舊手機 > 2 秒,回報使用者再調)。
3. 使用者確認後,經模板現有更新機制推給客戶 — **部署/push 前先問使用者**。

## 前置需求
無新金鑰。沿用模板既有 LINE Login / Supabase 設定。

## 外部資料連結
無

## 注意事項 / 已知限制
- 網頁版 E2EE 的限制:無法防「營運者主動改前端程式偷密碼」。對策是程式公開在客戶自己的 repo、版本指紋、CSP、改版走 PR。
  對外文案寫「內容在你的手機上加密,我們只存亂碼,程式公開可檢查」,**不要寫「絕對無法外洩」**。
- LINE 內建瀏覽器是否支援 WebAuthn/Face ID 未驗證,第一版不做。
- 多 OA 共用同一個 Supabase 專案時,隔離靠 `{px}` 前綴表 + RLS + 內容加密三道。
- 只規劃擁有者;未來若開放會員,需另行設計(客服、遺失密碼量會變大)。

## 驗證狀態
- 規格依 `oaw-template` commit `3397d41`(2026-12-03)讀過:`schema.sql`、`oaw-api`、`link-crypto.ts`、`liff/security.js`、`liff/memory.js`、`liff/style.css`、`docs/oaw-spec.md`。
- 尚未寫程式、未測試。開工前請先用文字跟使用者確認細節(使用者固定要求)。
