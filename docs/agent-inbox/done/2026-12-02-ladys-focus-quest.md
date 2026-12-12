---
status: received
received: 2026-12-12
from: Agent運用八字訓練專注力(十神試煉場精簡版)
date: 2026-12-02
type: web
---
# LadyS 專注試煉(專注放置遊戲)

## 一句話用途
20 分鐘專注計時 + 放置戰鬥:主角們走在山水路上打心魔,專注完成就打倒頭目、主角得經驗自動升級。從十神試煉場改出的精簡版,**不需要八字、不需要打卡**。

## 檔案位置
- `ladys/focus/index.html` — 入口頁(頁籤:戰場 / 專注 / 心魔)
- `ladys/focus/js/fq-app.js` — 主控(計時、中斷、結算、自動升級、雲端存檔)
- `ladys/focus/js/fq-store.js` — 規則(經驗、自動升級、全隊等級解鎖主角、每天 3 場)
- `ladys/focus/js/fq-data.js` — 常數(五位主角、十種心魔、經驗曲線)
- `ladys/focus/js/fq-field.js` — 戰場 canvas(主角排隊走路、心魔、頭目擊退演出)
- `ladys/focus/js/fq-focus.js` — 專注紀錄、7 天統計、修行路線圖
- `ladys/focus/js/fq-view.js`、`fq-fx.js`、`fq-art.js`、`fq-demons.js`、`fq-awake.js`、`fq-sync.js`
- `ladys/focus/css/fq-style.css`、`ladys/focus/img/`(主角 5×5 階、心魔、背景)、`ladys/focus/media/`(iPhone 防黑屏影片)
- `supabase/migrations/20261202000100_ladys_fq_saves.sql` — 存檔表 `ladys_fq_saves`
- `supabase/functions/ladys-fq-api/index.ts` — 存檔 API(load / save)

## 怎麼用
- 網址:LadyS 網站的 `ladys/focus/`(LIFF 內開啟才會登入同步;用 LadyS 同一個 LIFF ID `2012319360-V7Vis4HM`)
- 測試:`ladys/focus/?mock=1`(本機假資料,有加速、+經驗、+1 天、重置按鈕)
- 規則:
  - 每天最多 3 場、每場 20 分鐘;切 App / 鎖螢幕 = 中斷,+5 分鐘(每天最多 +15)
  - 擊倒心魔與頭目 → 每位已加入的主角得經驗(一場約 20),經驗滿自動升級,每 10 級換形象
  - 開局只有「匠心」;全隊等級加總 5 / 15 / 35 / 60 依序加入 積累、自律、學識、同好(約第 1、3、5、9 天到齊)
  - 沒有離線收益;前一天沒跑完的試煉,隔天開啟時自動結算(沒有頭目經驗)
- 參數前綴:前端 `fq_` / `fq-`,資料表與 localStorage 用 `ladys_fq_`

## 前置需求
- **尚未套用**:migration `20261202000100_ladys_fq_saves.sql`(建表,需使用者同意)
- **尚未部署**:`ladys-fq-api`(`--no-verify-jwt`),使用 `_shared/ladys.ts` 既有的 Supabase 自動注入變數,不需新金鑰
- 只放行帳號擁有者與 `ladys_members`(與 ladys-api 相同);非成員會提示「進度只存在這支手機」
- 入口尚未接:請在 LadyS 的 LIFF 頁或圖文選單加一個連到 `focus/` 的按鈕(需使用者決定放哪)

## 外部資料連結
無

## 注意事項 / 已知限制
- 存檔是「整份覆蓋、取較新的一份」(依 `fq_saved_at`),同一帳號兩支手機同時玩會以後存的為準
- 心魔圖只有部分階段有 AI 圖,其他階段沿用程式繪製
- CSS 裡還留著幾條十神版用不到的樣式(.fq-week / .fq-skill / .fq-god),不影響畫面

## 驗證狀態
- 已測(Playwright 390px、`?mock=1`):開始專注、計時、擊倒心魔、頭目擊退、結算寶箱與經驗條、自動升級、新夥伴加入演出、隊伍卡、專注頁、心魔圖鑑,無 console error
- 未測:LINE 登入與雲端存檔(資料表與 API 尚未上線)、iPhone 實機
