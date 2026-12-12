---
status: received
received: 2026-12-12
from: Agent運用八字訓練專注力
date: 2026-12-07
type: script
---
# 秘書版「卜卦」模組(指令卜卦 → 卡片按鈕搖 6 爻)

## 一句話用途
在**個人秘書版**新增卜卦:使用者傳「卜卦」才會出現卡片,按「搖一爻」6 次成卦,回本卦 / 變爻 / 變卦卦辭;一天一卦。只用 reply,不用 LIFF、不用 AI。

## 檔案位置
- `dm-ai-secretary/iching/iching.ts` — 模組本體(Deno,可直接 import 進 webhook)
- `dm-ai-secretary/iching/iching-data.json` — 周易 64 卦資料
- `dm-ai-secretary/iching/iching.test.ts` — 自我測試
- `dm-ai-secretary/iching/README.md` — 接法、建議資料表 SQL、規則

## 怎麼用
見 README「接進 webhook」:文字訊息 `ichingIsCommand` → `ichingOnCommand`;postback `ic=yao` → `ichingOnPostback`。
**只能用指令「卜卦」叫出**,不要加進圖文選單或其他入口(使用者要求)。

## 前置需求
- 一天一卦需要存檔:在秘書版的資料庫建一張表(README 有建議 SQL),實作 `IcStore` 的 get / set
- 參數前綴 `ic_` 請改成秘書版自己的程式代號
- 建表、部署、push 前請先問使用者

## 外部資料連結
無

## 注意事項 / 已知限制
- 與 2026-11-28 交付的「今日卜卦(功能拼圖)」是同一套卦資料,這份是聊天室按鈕版,給秘書版用
- 連按兩次可能只多一爻(不壞資料)

## 驗證狀態
- 已測:`iching.test.ts` 全過(64 卦資料、本卦 / 變卦、一天一卦、隔天重來、4096 種爻組合都能出結果卡,最大 5KB)
- 已用簡易 Flex 預覽畫面看過三種卡片排版
- 未測:在 LINE 實際送出(秘書版尚未接上)
