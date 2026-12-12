---
status: new
from: 秘書串接 / 資訊安全規劃討論(session 2026-12-12)
date: 2026-12-12
type: data
---
# 皮可搬家:全部移到新資料庫 + 共用多租戶排版 — 規格,待建置

## 一句話用途
把皮可(即用版 + 客戶自建版)與 Aprico 平台資料,從 `heart-cards` 搬到新專案 **Agents Brain design**,
秘書資料改成**所有皮可共用一套 `pico_*` 表、以 `tenant_id` 隔離**,並把隔離做在資料庫層。
**這是規格,不是程式;請 LINE OA 建置中心照此規劃,開工前先用文字跟使用者確認。**
保險箱細節見同日交付單 `2026-12-12-pico-vault-spec.md`(本單第 5 節覆蓋其中的表名與位置)。

## 檔案位置
- `docs/agent-inbox/2026-12-12-pico-migration-spec.md` — 本交付單
- 尚無程式碼;新專案目前 public schema 為空(2026-12-12 查過)

## 已定案(使用者 2026-12-12 確認)
| 項目 | 決定 |
|---|---|
| 新資料庫 | Supabase 專案 `pcqdwmxlsvfsaofmzcrx`(Agents Brain design,東京) |
| 搬什麼 | **皮可相關全部搬**:`line_oa_kit_*`(含平台的建置/付款/訂閱/額度/km)+ 客戶自建 OA 前綴表 |
| 不搬 | LadyS(`ladys_*`)與其他作品,留在 `heart-cards` |
| 排版 | 秘書資料改**共用 `pico_*` + `tenant_id`**;隔離風險必須在資料庫層確保並有自動測試 |
| 向量化 | OpenAI `text-embedding-3-small`(1536 維);新專案需設 `OPENAI_API_KEY` secret |
| 客戶自建 OA | `oa5f40db`、`oa56d0bb` = **真實客戶**(客戶自己按重跑);`test1` = 測試站 |

## 1. 現況盤點(2026-12-12 從 heart-cards 實查)
| 類型 | 表 | 資料量 |
|---|---|---|
| 皮可即用版 | `line_oa_kit_sec_*` 17 張 | users 10、events 217、messages 30、inbox 7、budget 11、groups 1、group_msgs 8、iching 1;memories 0 |
| 平台 | 其他 `line_oa_kit_*` 約 60 張 | 建置、付款、訂閱、額度、km_、links、runtime_keys… |
| 客戶自建 | `oa5f40db_*` 20、`oa56d0bb_*` 19、`test1_*` 13 張 | 各數十筆 |

## 2. 新資料庫分區(同一專案、互不相通)
| 前綴 | 用途 | 誰能存取 |
|---|---|---|
| `mem_` | 使用者個人大腦(Duet/Muse/LadyS 共用記憶,另案) | 只有 mem-gateway;**皮可程式一律不得碰** |
| `pico_` | 皮可秘書資料(所有租戶) | 只有 `pico_app` 角色(見第 4 節) |
| `line_oa_kit_` | 平台資料(建置/付款/訂閱等) | **照原表名搬**,降低風險;之後要改名另案 |

## 3. `pico_` 表規劃(舊表 → 新表)
所有表:`tenant_id uuid not null references pico_tenants`,主鍵/索引以 `tenant_id` 開頭。

| 新表 | 來源 | 說明 |
|---|---|---|
| `pico_tenants` | 新 | 每個 LINE OA 一列:kind(`ready` 即用版 / `self` 自建)、舊前綴(追溯用)、名稱、LINE channel ID、狀態 |
| `pico_tenant_secrets` | `{px}_owner` 的 pin_hash/aprico_key/link_key/voice_token、LINE channel secret | 敏感欄位獨立一表;只由 security definer 函式讀取本租戶 |
| `pico_config` | `{px}_config`、`{px}_orbs` | |
| `pico_owners` | `{px}_owner` 非敏感欄位(persona、daily、voice、outward、divine、review、pico、memory…) | |
| `pico_users` | `sec_users`、`{px}_members` | role:owner/member/user;方案欄位進 jsonb |
| `pico_events` | `sec_events`、`{px}_records`、`{px}_h_events` | kind 區分 |
| `pico_messages` | `sec_messages`、`sec_reports`、`{px}_messages` | kind 區分 |
| `pico_inbox` | `sec_inbox`、`{px}_pending`、`{px}_link_inbox` | kind 區分 |
| `pico_memories` | `sec_memories`、`{px}_owner.memory` | **改用新記憶規則**(第 6 節) |
| `pico_groups` / `_group_members` / `_group_msgs` / `_group_notes` | `sec_group*`、`{px}_groups` | |
| `pico_links` | `sec_links`、`sec_invites` | |
| `pico_h_profile` / `_measures` / `_scans` / `_done` / `_caregivers` | `{px}_h_*` | 健康資料,L2 |
| `pico_bookings`、`pico_study`、`pico_scratch`、`pico_stats`、`pico_iching`、`pico_gcal`、`pico_budget`、`pico_ticks` | 同名舊表 | |
| `pico_vault` / `_vault_keys` / `_vault_log` | 新 | 保險箱(第 5 節) |
| `pico_access_log` | 新 | 跨租戶存取稽核 |

欄位細節請建置中心依舊表實際欄位定稿;上表是對應關係,不是最終 DDL。

## 4. 隔離設計(使用者要求「確認好隔離風險」— 必做,不可省)
**原則:就算程式忘了加 `where tenant_id`,資料庫也要擋。**

1. **專用資料庫角色**:建 `pico_app`(無 BYPASSRLS、非 service_role)。皮可 Edge Functions 用此角色連線,
   每個交易開頭 `set local app.tenant_id = '<id>'`(必要時加 `app.line_user_id`)。
2. **RLS 強制**:每張 `pico_*` 表 `enable` + `force row level security`,policy 一律
   `tenant_id = current_setting('app.tenant_id')::uuid`;未設定時 `current_setting` 回 null → 什麼都讀不到。
   `anon`、`authenticated` 全部 revoke。
3. **租戶身分只從驗證過的來源取得**,絕不信任 request body:
   - Webhook:用該租戶的 LINE channel secret 驗簽成功才算該租戶(網址 `/pico-webhook/<tenant_id>`,驗簽失敗即拒)。
   - LIFF:驗 LINE ID token,`aud`(LINE Login channel ID)對應到租戶。
4. **即用版內的使用者隔離**:即用版是一個租戶、多個使用者,個人資料表另加 `line_user_id = current_setting('app.line_user_id')` 條件。
5. **敏感欄位分表**:`pico_tenant_secrets` 不給 `pico_app` 直接 select,只能經 security definer 函式取「本租戶」那一列。
6. **保險箱內容端對端加密**:就算隔離失效,外洩的也只是亂碼。
7. **自動測試(CI 必過才能部署)**:
   - 結構檢查:任何 `pico_*` 表沒有 `tenant_id`、沒開 RLS、沒有 policy → 失敗(可用 pgTAP)。
   - 跨租戶測試:以租戶 A 身分對**每一張** `pico_*` 表 select/update/delete 租戶 B 的資料,必須 0 列。
   - 未設 `app.tenant_id` 時查詢必須 0 列。
   - 偽造 webhook(簽章錯、tenant 對不上)必須被拒。
8. **稽核**:`pico_access_log` 記錄 tenant、動作、筆數;每晚檢查異常(例如單次讀取量暴增)。

### ⚠️ 現有風險(請建置中心先查證)
客戶自建 OA 目前部署在使用者自己的 `heart-cards` 專案,開站流程需要 `SUPABASE_ACCESS_TOKEN`。
**若客戶 repo 的 secrets 裡存著能存取使用者 Supabase 組織的 token,客戶等於能讀整個專案(含 LadyS、付款)。**
新架構改成:**皮可 Edge Functions 由 Aprico 集中部署一套,服務所有租戶**;客戶 repo 只負責把 LINE channel 資料交給 Aprico 登記,
**不再持有任何能存取共用專案的 token**。搬完後請使用者撤銷舊 token。

## 5. 保險箱位置更新(覆蓋 vault 交付單)
- 表名 `{px}_vault*` → `pico_vault`、`pico_vault_keys`、`pico_vault_log`(都帶 `tenant_id`),放新專案。
- 其餘(只給擁有者、名稱預設加密可逐筆開放、密碼+救援碼、PBKDF2 600k + AES-256-GCM、不送 AI、薰衣草藍配色)不變。

## 6. 皮可記憶的新規則(與使用者個人大腦一致)
- 分層:L0 公開 / L1 工作 / L2 生活;**L3(密碼、證件、卡號、帳號)不進記憶,一律引導到保險箱**。
- 秘書只能「提議」→ 進 `pico_inbox`(kind=memory),擁有者按「記住」才寫入 `pico_memories`(沿用現有記住/不要 UI)。
- 來源標記:本人說的 / 秘書推斷 / 外部內容(外部內容標不可信,不能直接成為事實)。
- 檢索:pgroonga 中文全文 + `text-embedding-3-small` 向量(`vector(1536)`、HNSW),一律先依 tenant 過濾。
- `pico_memories` 與 `mem_*` 完全不相通。

## 7. 搬遷順序
| 步驟 | 內容 | 需使用者同意 |
|---|---|---|
| 0 | 盤點 `aprico-line-oa-kit` 與 `oaw-template` 所有讀寫上述表的程式;heart-cards 備份 | — |
| 1 | 新專案啟用 `vector`、`pgroonga`、`pg_cron`;建 `pico_*`、`pico_app` 角色、RLS、測試 | ✅ migration |
| 2 | 改程式:集中式多租戶 Edge Functions(webhook/api/digest/health…);模板改成「登記到 Aprico」流程 | — |
| 3 | **`test1` 演練**:搬資料 → 跑完整隔離測試 → LINE 實際操作一輪 | ✅ 部署 |
| 4 | 即用版 + 平台表(`line_oa_kit_*`)搬遷,半夜短暫停機;切換 aprico-line-oa-kit 指向新專案 | ✅ 部署 |
| 5 | 事先用 LINE 通知兩位客戶 → 客戶自己按重跑開站 → 搬其資料 → 驗證 | ✅ 推播 / 部署 |
| 6 | 新舊筆數核對;舊表保留 30 天唯讀 → 再問使用者是否刪除 | ✅ 刪除 |

## 前置需求
- 新專案 Edge Function secrets:`OPENAI_API_KEY`、各 LINE channel 資料(搬進 `pico_tenant_secrets` 或 Vault)、Aprico 既有 secrets
- 名稱沿用 heart-cards 現有設定,值由使用者在 Supabase 後台設定,不可寫進 repo

## 外部資料連結
無

## 注意事項 / 已知限制
- 本規格的表對應依 2026-12-12 實查的欄位;`aprico-line-oa-kit` repo 尚未讀,程式改動範圍需建置中心盤點。
- 搬遷期間的新訊息:採「停機窗口」或「新舊雙寫」由建置中心評估後提給使用者選。
- LINE user ID 依 provider 不同而不同,所以所有查詢都必須同時帶 `tenant_id`。
- 平台表照原名搬,只是降低本次風險;是否改名另案討論。

## 驗證狀態
- 已查(唯讀):heart-cards 表清單、皮可相關表資料量與欄位;新專案為空、可用擴充(vector、pgroonga、pg_cron)。
- 已測:OpenAI `text-embedding-3-small` 回傳 1536 維(本 session 代理)。
- 未做:任何建表、搬資料、程式修改。
