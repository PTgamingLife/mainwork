---
status: received
received: 2026-12-12
from: 秘書串接 / 資訊安全規劃討論(session 2026-12-12)
date: 2026-12-12
type: data
---
# 皮可即用版搬家 + 使用者隔離 + 大腦串接(pico-mcp)— 規格,待建置

## 一句話用途
把**皮可即用版與 Aprico 平台資料**從 `heart-cards` 搬到新專案 **Agents Brain design**,秘書資料改成新的 `pico_*` 排版,
在資料庫層做到「使用者之間互相看不到」;並提供 **pico-mcp 連接器**,讓**付費的即用版使用者**把皮可大腦接到自己的
Claude Duet、Meta Muse、ChatGPT Dots 等 agent app。
**這是規格,不是程式;請 LINE OA 建置中心照此規劃,開工前先用文字跟使用者確認。**
保險箱細節見同日交付單 `2026-12-12-pico-vault-spec.md`(本單第 5 節覆蓋其中的表名與位置)。

## 檔案位置
- `docs/agent-inbox/2026-12-12-pico-migration-spec.md` — 本交付單
- 尚無程式碼;新專案 public schema 目前為空(2026-12-12 查過)

## 已定案(使用者 2026-12-12 確認)
| 項目 | 決定 |
|---|---|
| 新資料庫 | Supabase 專案 `pcqdwmxlsvfsaofmzcrx`(Agents Brain design,東京) |
| 搬什麼 | **即用版(`line_oa_kit_sec_*`)+ 平台(其他 `line_oa_kit_*`)全部** |
| 不搬 | LadyS(`ladys_*`)與其他作品;**客戶自建版**(客戶用自己的 Supabase,模板維持 `{px}` 原樣) |
| 兩個廢棄 OA | `oa5f40db`、`oa56d0bb` 是客戶開站時誤填使用者專案,已不再使用 → 不搬;舊表是否刪除之後再問使用者 |
| 向量化 | OpenAI `text-embedding-3-small`(1536 維);新專案需設 `OPENAI_API_KEY` secret |
| 大腦串接 | 只給**有付費的即用版使用者** |
| 外部 app 權限 | 預設**只能讀 + 提議**;使用者在 LINE 確認後可**限時開放寫入**(見第 7 節) |
| 預設開放範圍 | 行程、待辦、記憶 L0–L1;記憶 L2(生活)與健康資料預設關閉,使用者勾選才開 |

## 1. 現況(2026-12-12 從 heart-cards 唯讀實查)
| 類型 | 表 | 資料量 |
|---|---|---|
| 即用版 | `line_oa_kit_sec_*` 17 張 | users 10、events 217、messages 30、inbox 7、budget 11、groups 1、group_msgs 8、iching 1;memories 0 |
| 平台 | 其他 `line_oa_kit_*` 約 60 張 | 建置、付款、訂閱、額度、km_、links、runtime_keys… |

## 2. 新資料庫分區(同一專案、互不相通)
| 前綴 | 用途 | 誰能存取 |
|---|---|---|
| `mem_` | 使用者本人的個人大腦(另案) | 只有 mem-gateway;**皮可程式一律不得碰** |
| `pico_` | 即用版秘書資料 | 只有 `pico_app` 角色(第 4 節) |
| `line_oa_kit_` | 平台資料 | **照原表名搬**,降低本次風險;改名另案 |

## 3. `pico_` 表規劃(舊 → 新)
所有個人資料表都有 `line_user_id text not null`,索引以它開頭。

| 新表 | 來源 | 說明 |
|---|---|---|
| `pico_users` | `sec_users` | 方案/試用/推薦欄位;`settings` jsonb |
| `pico_events` | `sec_events` | 行程、記帳、待辦(kind 區分) |
| `pico_messages` | `sec_messages`、`sec_reports` | kind 區分 |
| `pico_inbox` | `sec_inbox` | 新增 kind:`memory`(記憶提議)、`app_write`(外部 app 提議) |
| `pico_memories` | `sec_memories` | 新記憶規則(第 6 節);`embedding vector(1536)` |
| `pico_groups` / `_group_members` / `_group_msgs` / `_group_notes` | `sec_group*` | 群組資料依 group 成員資格存取 |
| `pico_links`、`pico_invites` | `sec_links`、`sec_invites` | |
| `pico_iching`、`pico_gcal`、`pico_budget`、`pico_ticks` | 同名舊表 | `budget`、`ticks` 屬系統表,不給使用者層讀 |
| `pico_vault` / `_vault_keys` / `_vault_log` | 新 | 保險箱(第 5 節) |
| `pico_connections` | 新 | 外部 app 連線(第 7 節) |
| `pico_access_log` | 新 | 所有讀寫稽核 |

欄位細節請依舊表實際欄位定稿;上表是對應關係,不是最終 DDL。

## 4. 使用者隔離(使用者要求「確認好隔離風險」— 必做)
**原則:就算程式忘了加 `where line_user_id`,資料庫也要擋。**
1. **專用角色** `pico_app`(無 BYPASSRLS、非 service_role)。Edge Functions 以此角色連線,
   每個交易開頭 `set local app.line_user_id = '<id>'`(外部 app 另設 `app.connection_id`)。
2. 每張 `pico_*` 個人表 `enable` + `force row level security`;policy `line_user_id = current_setting('app.line_user_id', true)`;
   未設定 → 讀不到任何資料。`anon`、`authenticated` 全部 revoke。
3. **身分只從驗證過的來源取得**:Webhook 驗 LINE 簽章後取 `source.userId`;LIFF 驗 LINE ID token;
   pico-mcp 驗自家 OAuth token → 對應 `pico_connections` 的 line_user_id。絕不信任 request body 裡的 user id。
4. 群組表:只有該群組成員能讀,policy 用成員表判斷。
5. 系統表(budget、ticks、平台 `line_oa_kit_*`)不給 `pico_app`,由另一個系統角色存取。
6. **自動測試(CI 必過才能部署)**:
   - 結構檢查:任何 `pico_*` 個人表缺 `line_user_id`、沒開 RLS、沒 policy → 失敗(可用 pgTAP)。
   - 跨使用者測試:以使用者 A 身分對每張表 select/update/delete B 的資料 → 必須 0 列。
   - 未設身分時查詢 → 0 列;偽造 webhook 簽章 → 拒絕;過期/撤銷的 MCP token → 拒絕。
7. 稽核:`pico_access_log` 記使用者、來源(LINE/LIFF/哪個 app)、動作、筆數;每晚檢查異常。

## 5. 保險箱位置更新(覆蓋 vault 交付單)
- 即用版:`pico_vault`、`pico_vault_keys`、`pico_vault_log`,放新專案,隔離規則同第 4 節。
- 客戶自建版:維持 vault 交付單原設計 `{px}_vault*`,在客戶自己的 Supabase。
- 其餘(只給擁有者、名稱預設加密可逐筆開放、密碼+救援碼、PBKDF2 600k + AES-256-GCM、不送 AI、薰衣草藍)不變。
- **保險箱永遠不經 pico-mcp 開放**,連名稱也不給外部 app。

## 6. 皮可記憶新規則
- 分層:L0 公開 / L1 工作 / L2 生活;**L3(密碼、證件、卡號、帳號)不進記憶,一律引導到保險箱**。
- 秘書與外部 app 都只能「提議」→ `pico_inbox`(kind=memory),使用者按「記住」才寫入 `pico_memories`。
- 來源標記:本人說的 / 秘書推斷 / 外部 app / 外部內容(外部內容標不可信,不能直接成為事實)。
- 檢索:pgroonga 中文全文 + `text-embedding-3-small` 向量(HNSW),一律先依使用者過濾。
- `pico_memories` 與 `mem_*` 完全不相通。

## 7. 大腦串接:pico-mcp(付費即用版使用者)
### 架構
- 一支 Edge Function `pico-mcp`:遠端 MCP(streamable HTTP)+ OAuth 2.1(以 LINE Login 當登入)。
- 客戶流程:LIFF「🔌 連接其他 AI」→ 複製網址 → 在 Muse/Dots/Duet 新增自訂連接器 → LINE 登入 → 授權頁勾範圍 → 允許。
  完成後皮可傳 LINE:「Muse 已連上你的皮可」+ 管理按鈕。
- `pico_connections`:id、line_user_id、app 名稱、client_id、token 雜湊、scopes、`write_until`、建立/最後使用/撤銷時間。
- **只限付費**:每次呼叫檢查方案有效(依 `pico_users` 的 `pico_until` / 平台 subscriptions 判斷,請建置中心確認以哪個欄位為準);過期即停用並通知。

### MCP 工具
| 工具 | 說明 |
|---|---|
| `pico_rules` | 讀規則(連線時也經 MCP instructions 自動送出) |
| `pico_search` | 記憶混合檢索(只含已授權層級) |
| `pico_agenda` | 行程、待辦(結構化查詢,不走 RAG) |
| `pico_propose` | 提議新增/修改行程、待辦、記憶 → `pico_inbox`,等使用者在 LINE 確認 |
| `pico_write` | **只在限時寫入期間可用**(見下) |
- 不提供:刪除、保險箱、其他使用者、群組他人訊息、原始聊天紀錄。
- 寫入類必須帶 `rules_version`;版本不符就拒絕並回傳最新規則。

### 限時寫入(使用者要求)
- 平常:外部 app 只能讀 + 提議。
- 使用者在 LINE 對某個 app 按「開放寫入」,選 **15 分鐘 / 1 小時 / 今天結束前** → 設定 `write_until`。
- 開放期間 `pico_write` 可直接新增/修改行程、待辦、記憶 L0–L1(**不能刪除、不能碰 L2 以上、不能碰保險箱**)。
- 每次開放最多 20 筆寫入;超過自動結束。
- 每筆寫入標記來源 app,**24 小時內可一鍵復原**(修改保留舊版本)。
- 時間到或使用者按「立即結束」→ 自動收回,並用 LINE 傳摘要:「Muse 在這一小時新增 3 筆行程、修改 1 筆記憶」+ 復原按鈕。

### 其他控制
- 每個 app 獨立 token、獨立範圍,可單獨撤銷;LIFF 有「已連接的 AI」管理頁。
- 呼叫次數上限(防 OpenAI 向量費用失控),依方案設定。
- 每週 LINE 摘要:各 app 讀取/寫入次數。

### 相容性(需實測,不可假設)
- Claude Duet:Anthropic 官方說明以 Claude 連接器(MCP)接外部工具 → 可行性最高。
- Meta Muse:第三方文章對「自訂連接器」說法矛盾。
- ChatGPT Dots:第三方說 ChatGPT 自訂連接器在 dot 可用,無 OpenAI 官方說明;需 ChatGPT Pro/Business。
- 這些 app 多半要求 OAuth(可能含動態註冊)。**第一步先做最小版 pico-mcp,實接三家各一次**,結果回報使用者再做完整版。

### 對客戶的說明(要寫在授權頁)
- 即用版資料存在 Aprico 的資料庫,營運者技術上看得到(保險箱除外,保險箱是手機端加密)。
- 外部 app 讀到的資料會進入該 app 廠商(Meta / OpenAI / Anthropic)的處理範圍。

## 8. 搬遷順序
| 步驟 | 內容 | 需使用者同意 |
|---|---|---|
| 0 | 盤點 `aprico-line-oa-kit` 所有讀寫 `line_oa_kit_*` 的程式;heart-cards 備份 | — |
| 1 | 新專案啟用 `vector`、`pgroonga`、`pg_cron`;建 `pico_*`、`pico_app`、RLS、隔離測試 | ✅ migration |
| 2 | 改程式指向新專案與新表;先在測試 LINE 帳號跑完整流程 | ✅ 部署 |
| 3 | 半夜短暫停機搬即用版 + 平台資料;切換;新舊筆數核對 | ✅ 部署 |
| 4 | pico-mcp 最小版 → 實接 Duet/Muse/Dots → 回報 → 完整版 | ✅ 部署 |
| 5 | 舊表保留 30 天唯讀 → 再問使用者是否刪除 | ✅ 刪除 |

## 前置需求
- 新專案 Edge Function secrets:`OPENAI_API_KEY`、即用版 LINE channel 資料、Aprico 既有 secrets(名稱沿用 heart-cards,值由使用者在後台設定,不可進 repo)
- 建議使用者到 Supabase 後台 Access Tokens 撤銷不認得的 token(兩個廢棄 OA 開站時用過能存取使用者帳號的 token)

## 外部資料連結
- Claude Duet:https://claude.com/resources/articles/claude-duet
- Dots 與自訂連接器(第三方):https://mcp-ads.com/docs/ai-clients/openai-dots
- Muse 與 MCP(第三方,說法不一):https://www.aiagentslibrary.com/blog/meta-muse-mcp/

## 注意事項 / 已知限制
- `aprico-line-oa-kit` repo 尚未讀,程式改動範圍需建置中心盤點。
- 搬遷期間新訊息:採「停機窗口」或「新舊雙寫」,由建置中心評估後提給使用者選。
- 平台表照原名搬只是降低本次風險;是否改名另案。

## 驗證狀態
- 已查(唯讀):heart-cards 表清單、即用版欄位與資料量、`line_oa_kit_runtime_keys`(確認多數客戶在自己的 Supabase,兩筆指向 heart-cards)。
- 已測:OpenAI `text-embedding-3-small` 回傳 1536 維。
- 未做:任何建表、搬資料、程式修改、pico-mcp 實測。
