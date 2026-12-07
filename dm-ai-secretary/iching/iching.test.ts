// 卜卦模組自我測試:deno run iching.test.ts  或  node --experimental-strip-types iching.test.ts
import {
  ichingIsCommand, ichingIsPostback, ichingOnCommand, ichingOnPostback, icBits, icChangedBits, icHex, icResultCard,
  IC_POSTBACK, type IcRecord, type IcStore,
} from "./iching.ts";
import IC_DATA from "./iching-data.json" with { type: "json" };

const ok = (cond: unknown, msg: string) => { if (!cond) throw new Error(`✗ ${msg}`); console.log(`✓ ${msg}`); };

// 記憶體版 store(正式版改成資料表)
const mem = new Map<string, IcRecord>();
const store: IcStore = {
  get: async (uid, date) => structuredClone(mem.get(`${uid}|${date}`) ?? null),
  set: async (uid, date, rec) => { mem.set(`${uid}|${date}`, structuredClone(rec)); },
};

ok((IC_DATA as unknown[]).length === 64, "64 卦資料齊全");
ok(new Set((IC_DATA as { bits: string }[]).map((h) => h.bits)).size === 64, "64 種卦象不重複");
ok(icHex("111111")?.name === "乾" && icHex("000000")?.name === "坤", "乾、坤卦象正確");
ok(icBits([7, 8, 9, 6, 7, 8]) === "101010" && icChangedBits([7, 8, 9, 6, 7, 8]) === "100110", "本卦 / 變卦 bits");
ok(icChangedBits([7, 8, 7, 8, 7, 8]) === "", "無變爻時沒有變卦");
ok(ichingIsCommand(" 卜卦 ") && !ichingIsCommand("卜卦吧") && ichingIsPostback(IC_POSTBACK), "指令與 postback 判斷");

const first = await ichingOnCommand("U1", store, "2026-12-07");
ok((first[0] as any).altText.includes("心裡默想"), "第一次傳「卜卦」→ 起卦卡");

let last: any[] = [];
for (let i = 0; i < 6; i++) last = await ichingOnPostback("U1", store, "2026-12-07", () => 0.3);
ok(last[1].altText.startsWith("今日一卦:") && last[1].contents.body.contents.length > 5, "搖滿 6 次 → 結果卡");

const again = await ichingOnPostback("U1", store, "2026-12-07");
ok(again.length === 1 && (await store.get("U1", "2026-12-07"))!.ic_lines.length === 6, "成卦後再按不會多加爻(一天一卦)");
const cmd = await ichingOnCommand("U1", store, "2026-12-07");
ok((cmd[0] as any).altText === last[1].altText, "當天再傳「卜卦」→ 回同一卦");
ok((await ichingOnCommand("U1", store, "2026-12-08"))[0] && !(await store.get("U1", "2026-12-08")), "隔天重新起卦");

// 全部 4096 種 6 爻組合(每爻 6/7/8/9)都能產生結果卡,且 Flex JSON 在 LINE 限制內(單則 < 30KB)
let maxLen = 0;
const vals = [6, 7, 8, 9];
for (let n = 0; n < 4096; n++) {
  const lines = Array.from({ length: 6 }, (_, k) => vals[(n >> (k * 2)) & 3]);
  const card = icResultCard({ ic_lines: lines, ic_coins: [] }) as any;
  if (card.type !== "flex") throw new Error(`✗ 組合 ${lines} 無結果卡`);
  maxLen = Math.max(maxLen, JSON.stringify(card).length);
}
ok(maxLen < 30000, `4096 種組合都有結果卡,最大 ${maxLen} bytes`);
console.log("全部通過");
