# 秘書版「卜卦」模組

使用者在秘書版 LINE OA 傳 **「卜卦」** → 回一張卡片;按卡片上的 **「搖一爻」** 6 次成卦 → 回本卦、變爻、變卦的卦辭與白話。
**一天一卦**(台北日期),當天再傳「卜卦」或再按按鈕,都只會看到今天那一卦。只用 reply(免費),不用 push、不用 LIFF、不用 AI。

## 檔案
| 檔案 | 說明 |
|---|---|
| `iching.ts` | 模組本體(Deno / Supabase Edge Function 直接 import) |
| `iching-data.json` | 周易 64 卦:卦名、全名、卦象 bits(由下而上 1=陽)、卦辭、白話、6 條爻辭、用九/用六 |
| `iching.test.ts` | 自我測試:`deno run iching.test.ts` 或 `node --experimental-strip-types iching.test.ts` |

## 接進 webhook
```ts
import { ichingIsCommand, ichingIsPostback, ichingOnCommand, ichingOnPostback, type IcStore } from "./iching/iching.ts";

// 文字訊息
if (ev.type === "message" && ev.message.type === "text" && ichingIsCommand(ev.message.text)) {
  return reply(ev.replyToken, await ichingOnCommand(ev.source.userId, icStore));
}
// postback(卡片按鈕 data = "ic=yao")
if (ev.type === "postback" && ichingIsPostback(ev.postback.data)) {
  return reply(ev.replyToken, await ichingOnPostback(ev.source.userId, icStore));
}
```
- 只認完整的「卜卦」兩個字(前後空白可);其他訊息照原本流程走。
- 「搖一爻」回 2 則訊息:擲錢結果文字 + 更新後的卡片(滿 6 爻時是結果卡)。

## 存檔(一天一卦需要)
`IcStore` 只要兩個方法,用秘書版自己的資料表實作。建議的表(請把前綴改成秘書版的程式代號):
```sql
create table if not exists public.ic_daily (
  ic_line_uid   text not null,
  ic_date       date not null,             -- 台北日期
  ic_record     jsonb not null,            -- { ic_lines: [6..9]×n, ic_coins: [[2|3]×3]×n }
  ic_updated_at timestamptz not null default now(),
  primary key (ic_line_uid, ic_date)
);
alter table public.ic_daily enable row level security; -- 只給 service role
```
```ts
const icStore: IcStore = {
  async get(uid, date) {
    const [r] = await select("ic_daily", `ic_line_uid=eq.${encodeURIComponent(uid)}&ic_date=eq.${date}&select=ic_record`);
    return r?.ic_record ?? null;
  },
  async set(uid, date, rec) {
    await upsert("ic_daily?on_conflict=ic_line_uid,ic_date", { ic_line_uid: uid, ic_date: date, ic_record: rec, ic_updated_at: new Date().toISOString() });
  },
};
```

## 規則
- 三錢法:每爻擲三枚錢,正面 3、反面 2;合計 6 老陰(變)、7 少陽、8 少陰、9 老陽(變)。
- 本卦 = 6 爻陰陽;變卦 = 老陰變陽、老陽變陰;沒有變爻就沒有變卦。
- 有變爻:顯示變爻的爻辭;六爻全變且有用九 / 用六 → 顯示用九 / 用六;無變爻:以本卦卦辭為主。
- 配色:煙雨水墨(霧白 #F4F4F2、墨 #1E1E1E、梅黃 #E3BE2B / #B8951A)。

## 已知限制
- 使用者在一秒內連按兩次,可能兩次都讀到同樣的爻數,只多一爻(不會壞資料,最多少一次)。
- 卦辭、爻辭依維基文庫《周易》整理;白話說明為自撰,非經典原文。
