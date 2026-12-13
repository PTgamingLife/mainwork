---
status: received
received: 2026-12-13
from: 秘書串接 / 資訊安全規劃討論(session 2026-12-13)
date: 2026-12-13
type: data
---
# 皮可大腦:關聯網 + 全文 + gte-small、自帶 Supabase(BYO)、自我說明 — 規格,待建置

## 一句話用途
讓每位付費即用版使用者的皮可資料成為「了解使用者的大腦」:用**關聯網 + 中文全文 + gte-small 向量**三路檢索、
**每次由皮可現有 AI 判斷並整合**;付費使用者可選擇把資料放在**自己的 Supabase**(短期 OAuth 授權完成串接後丟棄 token);
資料庫**自我說明**,客戶接上任何 AI 都能馬上懂整理規則。
**這是規格,不是程式;請 LINE OA 建置中心照此規劃,開工前先用文字跟使用者確認。**
本單與已收取的 `done/2026-12-12-pico-migration-spec.md`、`done/2026-12-12-pico-vault-spec.md` 一起看;**衝突處以本單為準**。

### ⚠️ 本單覆蓋前兩張的地方
| 前單位置 | 原內容 | 改為 |
|---|---|---|
| migration「已定案」向量化 | OpenAI `text-embedding-3-small` 1536 維 | **gte-small 384 維**(Edge Function 內建),不再用 OpenAI 向量 |
| migration 第 3 節 `pico_memories` | `embedding vector(1536)` | `vector(384)`;events、messages 也加 |
| migration 第 6 節 檢索 | 全文 + OpenAI 向量 | **關聯網 + 全文 + gte-small,每次 AI 判斷**(本單第 3 節) |
| migration 第 7 節 呼叫上限理由 | 防 OpenAI 向量費用 | 防 AI 判斷費用(每次讀取都會呼叫 AI) |
| migration 前置需求 | 需 `OPENAI_API_KEY` | 向量不再需要 |
| migration「不搬」/ vault 交付單 | 客戶自建版維持 `{px}` 原樣、`{px}_vault*` | 自建版(秘書、領航者)**封存**,之後移到新 OA 另案;`{px}_vault*` 暫停 |

## 檔案位置
- `docs/agent-inbox/2026-12-13-pico-brain-byo-spec.md` — 本交付單
- 尚無程式碼、尚無資料表

## 已定案(使用者 2026-12-12〜13 確認)
| 項目 | 決定 |
|---|---|
| 產品範圍 | 只保留**即用版**;自建版(秘書、領航者)**封存**,之後移到新 OA、分開功能(另案) |
| 檢索 | **所有付費使用者一律:關聯網 + 全文(pgroonga)+ gte-small 向量**;不再使用 OpenAI 向量 |
| 合併判斷 | **每次讀取都交給皮可現有 AI 判斷並整合**(先求準,之後再看費用調整) |
| 實體抽取 | 沿用皮可現有回覆用的 AI,在同一次處理中順便抽取,不另外呼叫向量 API |
| 自帶 Supabase | 只給**付費會員**;串接用 Supabase OAuth 短期 token,設定完立即丟棄 |
| Aprico 副本 | 使用者接上自己的資料庫後,Aprico **不留副本**;暫存佇列處理完 **24 小時內刪除** |
| 舊資料搬移 | 接上時把 Aprico 端資料搬到使用者資料庫,Aprico 端保留 24 小時後刪除 |
| 喚醒 | 每天喚醒一次使用者資料庫(防免費版一週無活動暫停) |
| 規則監看 | 每天檢查 Supabase 暫停政策是否變動;**有變動或有資料庫被暫停,只用 LINE 通知 OA 擁有者(使用者本人)** |

## 1. 大腦結構(兩種存放位置結構完全相同)
| 表 | 內容 |
|---|---|
| `pico_rules` | 規則全文 + 版本號(分層、只能提議、L3 不碰、來源標記、限時寫入) |
| `pico_entities` | 實體:人物、地點、專案、主題、情緒、時間;含**同義詞/別名**欄 |
| `pico_relations` | 實體 ↔ 實體 / 實體 ↔ 事件或記憶;次數、首次與最近出現時間、權重 |
| `pico_events`、`pico_memories`、`pico_messages` | 沿用搬家規格;`embedding vector(384)`(gte-small) |
| `pico_profile` | 使用者畫像:常見人物、習慣時段、反覆主題、近期關注(每晚整理) |
| 其餘 | 沿用搬家規格(inbox、vault、connections、access_log…) |

- 所有表與欄位寫**中文 COMMENT**,說明用途與讀寫規則。
- 函式 `pico_guide()`:一次回傳「這個大腦怎麼用」(各表用途、怎麼查、怎麼寫、目前規則版本)。
- 寫入外部唯一入口 `pico_propose()`;外部角色對表沒有 insert/update/delete 權限。

## 2. 存檔流程
1. 皮可現有 AI 處理訊息時,同時輸出:回覆、要存的事件/記憶、抽出的實體與關係(結構化 JSON)。
2. 寫入事件/記憶 → upsert 實體(比對名稱與別名)→ 寫關係(次數 +1、更新最近時間)。
3. 同一個 Edge Function 內用 `Supabase.ai` 的 **gte-small** 算 384 維向量,存進 `embedding`。
4. 每晚排程(純 SQL):合併重複實體、衰減久未出現的關係權重、更新 `pico_profile`。

## 3. 讀取流程(每次都由 AI 判斷)
1. 三路同時查:
   - 關聯網:從問題中的實體(含別名)順著 `pico_relations` 取相關事件/記憶
   - 全文:pgroonga 中文全文
   - 向量:gte-small 相似度(HNSW)
2. 用 RRF 合併成候選名單(取前 N 筆,N 由建置中心定,建議 20)。
3. 候選 + `pico_profile` 交給皮可現有 AI:挑出真正相關的、整合成一段給回覆用的背景,並標註每段來源 id。
4. 包成 `pico_recall()`,兩種存放位置輸出格式相同;pico-mcp 的 `pico_search` 也走這條。
- ⚠️ 費用:每次讀取都多一次 AI 呼叫 → 記錄每次 token 用量,一個月後回報使用者評估是否改成「結果差很多才判斷」。
- ⚠️ gte-small 以英文為主,**中文效果需實測**;關聯網 + 全文是主力,向量是加分項。

## 4. 自帶 Supabase(BYO,付費會員)
### 串接流程
1. LIFF「🔗 連接我的 Supabase」(先 LINE 登入)。
2. 導向 Supabase OAuth 授權頁(Aprico 需先在自己的 Supabase 組織註冊 OAuth App);**客戶只勾選一個專案**(scoped access)。
3. Aprico 取得短期 token,**只存在記憶體,不寫資料庫、不寫 log**,立即:
   - 在客戶專案建 `pico` schema、啟用 `vector`、`pgroonga`,建好第 1 節所有表、COMMENT、函式
   - 建角色 `pico_aprico`(隨機密碼,只能存取 `pico` schema,有該 schema 的建表權限以便日後升版)
   - 用新角色實際連線測試
   - 連線資料加密存進 Aprico 端 `pico_byo_keys`(綁 LINE user id;主金鑰放 Supabase Vault)
   - 搬移該使用者既有資料 → Aprico 端資料保留 24 小時後刪除
   - **丟棄 access token 與 refresh token**
4. LINE 通知客戶完成,並附「到 Supabase 移除 Aprico 授權」教學(移除後雙重保險)。

### 執行期規則
- 每則訊息:驗 LINE 簽章取 user id → 只有該 user 的請求能解開並使用他的 `pico_byo_keys`。
- 暫存佇列(加密)處理完 24 小時內刪除;客戶資料庫連不上時訊息暫存,恢復後補寫,超過 24 小時丟棄並通知客戶。
- 升版:用 `pico_aprico` 在 `pico` schema 內做;需要新擴充等高權限時才請客戶重新授權。
- 客戶可隨時:在 LIFF 刪除金鑰、在自己的資料庫停用 `pico_aprico`、在 Supabase 移除授權。

### 對客戶的說明(授權頁)
- 資料存在你自己的資料庫;Aprico 只在處理訊息當下經手(訊息會經過皮可的 AI)。
- 你隨時可以撤銷,把 Aprico 斷開。
- 不可寫「Aprico 完全碰不到」— 伺服器處理訊息時必須能使用這把專用金鑰。

## 5. 客戶接其他 AI(自我說明)
- **建議**:接 Aprico 的 pico-mcp(背後讀客戶自己的資料庫),規則連線即送、限時寫入與稽核照搬家規格第 7 節。
- **也可以**:直接接 Supabase 官方 MCP — 授權頁/教學必須寫明「一定要開**唯讀**並限定這個專案」;AI 先讀 `pico_guide()` 再查。
- 規則來源只有 `pico_rules` 一處;pico-mcp 的 instructions 與 `pico_guide()` 都從它產生。

## 6. 每日排程
| 時間(建議) | 工作 | 通知 |
|---|---|---|
| 每天一次 | 喚醒所有 BYO 資料庫(一筆輕量查詢) | 連續連不上或已暫停 → **只通知 OA 擁有者**,列出哪些客戶 |
| 每天一次 | 抓 Supabase 官方暫停政策說明,和前一天比對 | 內容不同 → **只通知 OA 擁有者**,附變動段落 |
| 每晚 | 關聯網整理、畫像更新(第 2 節第 4 點) | — |
- 費用:Edge Function 呼叫次數極少(100 位客戶約每月 3,000 次),在免費額度內;需實測「查詢是否算活動」。

## 7. 隔離與測試(在搬家規格第 4 節之上追加)
- BYO 與 Aprico 端兩條路徑都要過同一套隔離測試。
- 新增測試:A 使用者的請求絕不能解開 B 的 `pico_byo_keys`;OAuth token 不出現在任何表或 log(掃描測試);
  `pico_aprico` 對 `pico` schema 以外的表一律無權限;外部角色只能呼叫 `pico_propose()` 與讀取函式。

## 前置需求
- Aprico 在自己的 Supabase 組織註冊 OAuth App(Management API 權限:專案讀取、資料庫寫入);scoped access 為公開測試,部分功能需開客服單
- `pico_byo_keys` 的主金鑰放 Supabase Vault
- 不再需要 `OPENAI_API_KEY`(若其他功能仍用則保留)

## 外部資料連結
- Supabase OAuth 整合:https://supabase.com/docs/guides/integrations/build-a-supabase-oauth-integration
- Scoped access:https://supabase.com/docs/guides/integrations/build-a-supabase-oauth-integration/scoped-access
- OAuth scopes:https://supabase.com/docs/guides/integrations/build-a-supabase-oauth-integration/oauth-scopes

## 注意事項 / 已知限制
- gte-small 中文能力、Edge Function 內執行速度與額度,需實測後回報。
- Supabase 暫停政策可能調整,以第 6 節監看為準。
- 每次讀取都用 AI 判斷會增加費用,先記錄用量一個月再評估。
- 自建版封存後,vault 交付單中「客戶自建版」的部分暫停。

## 驗證狀態
- 規格討論完成;未建表、未寫程式、未實測 OAuth 與 gte-small。
