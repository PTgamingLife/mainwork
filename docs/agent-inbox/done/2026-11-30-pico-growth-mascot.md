---
status: received
received: 2026-12-12
from: 煩惱獸皮可五階段角色圖
date: 2026-11-30
type: data
---
# 煩惱獸 皮可 — 五階段成長角色圖

## 一句話用途
Aprico AI 秘書吉祥物「煩惱獸 皮可」的五個成長階段圖(蛋 → 幼兒 → 青少年 → 青年 → 成熟專業),含眨眼/吐舌疊圖,給成長機制與 LIFF 畫面使用。

## 檔案位置
- `dm-ai-secretary/mascot/pico/png/` — 15 張去背 PNG 原檔(1024×1024)
- `dm-ai-secretary/mascot/pico/webp/` — 同名 15 張 WebP(每張 23–52 KB,建議網頁用這份)
- `dm-ai-secretary/mascot/pico/preview-lineup.png` — 五階段主圖並排預覽(藍底僅供預覽)
- `dm-ai-secretary/mascot/pico/preview-variants.png` — 變化圖總覽

| 階段 | 主圖 | 變化圖 |
|---|---|---|
| 1 蛋 | `egg`(有一條橫向裂痕) | `egg-peek-half`(破殼露半雙眼)、`egg-peek`(破殼露一雙眼) |
| 2 幼兒 | `baby`(奶嘴+尿布) | `baby-blink`、`baby-tongue`(內容是「吸奶嘴」,不是吐舌) |
| 3 青少年 | `teen` | `teen-blink`、`teen-tongue` |
| 4 青年 | `adult` | `adult-blink`、`adult-tongue` |
| 5 成熟專業 | `pro`(領結) | `pro-blink`、`pro-tongue` |

## 怎麼用
- 全部同一張 1024×1024 畫布:角色水平置中、腳底貼齊 y=942、最大的 pro 上下留白 8%。
  五階段用同一個容器尺寸顯示,體型大小差異已畫在圖裡,不用另外縮放。
- 眨眼/吐舌:變化圖和同階段主圖輪廓完全相同(alpha 差 0 像素),只有臉部不同,
  直接整張疊在主圖上切換 opacity 即可。
- 蛋的三張可依序播放:`egg` → `egg-peek-half` → `egg-peek`(孵化前的預告動畫)。

## 前置需求
無

## 外部資料連結
無

## 注意事項 / 已知限制
- 配色是米白+蜜桃橘(照現有 secretary.png),不是薰衣草藍。
- 青年主圖 `adult` 是高清重繪版,和 oaw-template 現有的 `liff/assets/secretary.png`(402×480)
  不是同一張;做眨眼疊圖時要連主圖一起換成 `adult`,否則對不上。
- 蛋沒有閉眼/吐舌圖(設計如此)。
- 本交付只有圖,不含成長機制程式;接進 oaw-template / Aprico-LINE-OA-KIT 由建置中心處理。

## 驗證狀態
- 已檢查:15 張四角透明、尺寸 1024×1024、腳底基準線一致、變化圖與主圖 alpha 完全一致、WebP 皆小於 80 KB。
- 未測:實際放進 LIFF 頁面的顯示與動畫效果。
