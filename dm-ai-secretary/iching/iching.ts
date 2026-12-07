// 秘書版「卜卦」模組(三錢法・周易 64 卦)
// 使用者傳「卜卦」→ 回卡片;卡片按鈕「搖一爻」(postback)按 6 次成卦 → 回卦辭卡。一天一卦。
// 只用 reply(免費),不 push。Deno / Supabase Edge Function 可直接 import;Node 22 也可跑(測試用)。
//
// 接法(在 webhook 裡):
//   if (ichingIsCommand(text))            → reply(await ichingOnCommand(uid, store))
//   if (ichingIsPostback(postback.data))  → reply(await ichingOnPostback(uid, store))
// store:由秘書版自己實作(見 README 的 SQL),只需 get / set 兩個方法。
// 參數前綴 ic_:接進秘書版時請改成秘書版自己的程式代號。

import IC_DATA from "./iching-data.json" with { type: "json" };

export type IcHex = { no: number; name: string; full: string; bits: string; judg: string; plain: string; lines: string[]; extra: string | null };
export type IcRecord = { ic_lines: number[]; ic_coins: number[][] }; // 初爻→上爻;6 老陰 7 少陽 8 少陰 9 老陽
export interface IcStore {
  get(uid: string, date: string): Promise<IcRecord | null>;
  set(uid: string, date: string, rec: IcRecord): Promise<void>;
}

export const IC_COMMAND = "卜卦";
export const IC_POSTBACK = "ic=yao";

// 配色 A 煙雨水墨
const IC_C = { paper: "#F4F4F2", ink: "#1E1E1E", ink2: "#3A3A38", gray: "#7A7A78", gold: "#E3BE2B", goldDeep: "#B8951A", line: "#D9DAD6" };

const IC_HEX = IC_DATA as IcHex[];
const IC_BY_BITS = new Map(IC_HEX.map((h) => [h.bits, h]));
const IC_YAO_NAME: Record<number, string> = { 6: "老陰", 7: "少陽", 8: "少陰", 9: "老陽" };
const IC_POS = ["初", "二", "三", "四", "五", "上"];

// ---------- 規則 ----------
export function icTodayTaipei(d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

// 三枚錢:正面 3、反面 2,合計 6–9
export function icCastYao(rand = Math.random): { value: number; coins: number[] } {
  const coins = [0, 1, 2].map(() => (rand() < 0.5 ? 2 : 3));
  return { value: coins.reduce((a, b) => a + b, 0), coins };
}

const icBit = (v: number) => (v === 7 || v === 9 ? "1" : "0");
export const icBits = (lines: number[]) => lines.map(icBit).join(""); // 由下而上 1=陽
export function icChangedBits(lines: number[]): string {
  if (!lines.some((v) => v === 6 || v === 9)) return "";
  return lines.map((v) => (v === 6 ? "1" : v === 9 ? "0" : icBit(v))).join("");
}
export const icHex = (bits: string) => IC_BY_BITS.get(bits) ?? null;
const icYaoLabel = (i: number, v: number) => {
  const n = icBit(v) === "1" ? "九" : "六";
  return i === 0 || i === 5 ? `${IC_POS[i]}${n}` : `${n}${IC_POS[i]}`;
};

// ---------- 卡片 ----------
// 爻象:由上往下畫(上爻在最上);陽爻一整條、陰爻中間斷開;變爻右側標「變」
function icYaoRows(lines: number[]) {
  return lines.map((v, i) => {
    const yang = icBit(v) === "1", moving = v === 6 || v === 9;
    const bar = (flex: number) => ({ type: "box", layout: "vertical", flex, height: "10px", backgroundColor: moving ? IC_C.goldDeep : IC_C.ink, cornerRadius: "2px", contents: [] });
    return {
      type: "box", layout: "horizontal", spacing: "sm", alignItems: "center",
      contents: [
        { type: "text", text: icYaoLabel(i, v), size: "xs", color: IC_C.gray, flex: 2 },
        { type: "box", layout: "horizontal", flex: 6, spacing: "md", contents: yang ? [bar(1)] : [bar(1), bar(1)] },
        { type: "text", text: `${IC_YAO_NAME[v]}${moving ? "・變" : ""}`, size: "xs", color: moving ? IC_C.goldDeep : IC_C.gray, flex: 3, align: "end" },
      ],
    };
  }).reverse();
}

function icBubble(title: string, body: unknown[], button?: { label: string; data: string; display: string }) {
  return {
    type: "bubble",
    styles: { body: { backgroundColor: IC_C.paper }, footer: { backgroundColor: IC_C.paper } },
    body: {
      type: "box", layout: "vertical", spacing: "md",
      contents: [
        { type: "text", text: "今日一卦", size: "xs", color: IC_C.goldDeep, weight: "bold" },
        { type: "text", text: title, size: "lg", color: IC_C.ink, weight: "bold", wrap: true },
        { type: "separator", color: IC_C.gold },
        ...body,
      ],
    },
    ...(button ? {
      footer: {
        type: "box", layout: "vertical",
        contents: [{ type: "button", style: "primary", color: IC_C.ink, height: "sm",
          action: { type: "postback", label: button.label, data: button.data, displayText: button.display } }],
      },
    } : {}),
  };
}

const icText = (text: string, opt: Record<string, unknown> = {}) => ({ type: "text", text, size: "sm", color: IC_C.ink2, wrap: true, ...opt });

// 起卦中(0–5 爻)
export function icProgressCard(rec: IcRecord | null) {
  const lines = rec?.ic_lines ?? [];
  const n = lines.length;
  const body = n
    ? [icText(`已得 ${n} 爻,再搖 ${6 - n} 次成卦。`), { type: "box", layout: "vertical", spacing: "sm", contents: icYaoRows(lines) }]
    : [icText("心裡默想今天最在意的一件事,按下「搖一爻」擲三枚古錢;搖滿 6 次成卦。一天只占一卦。")];
  return {
    type: "flex", altText: n ? `今日一卦:已得 ${n} 爻` : "今日一卦:心裡默想一件事,按下搖一爻",
    contents: icBubble(n ? "繼續搖卦" : "靜心起卦", body, { label: `搖一爻(第 ${n + 1}/6 爻)`, data: IC_POSTBACK, display: "搖一爻" }),
  };
}

// 成卦:本卦、變爻、變卦
export function icResultCard(rec: IcRecord) {
  const lines = rec.ic_lines;
  const main = icHex(icBits(lines));
  const changedBits = icChangedBits(lines);
  const changed = changedBits ? icHex(changedBits) : null;
  if (!main) return { type: "text", text: "卦象資料讀取失敗,請稍後再傳「卜卦」。" };
  const moving = lines.map((v, i) => (v === 6 || v === 9 ? i : -1)).filter((i) => i >= 0);
  const tag = (t: string) => ({ type: "text", text: t, size: "xs", color: IC_C.goldDeep, weight: "bold", margin: "lg" });
  const body: unknown[] = [
    { type: "box", layout: "vertical", spacing: "sm", contents: icYaoRows(lines) },
    tag("本卦"),
    icText(`第 ${main.no} 卦・${main.full}`, { weight: "bold", color: IC_C.ink, size: "md" }),
    icText(`${main.name}:${main.judg}`),
    icText(main.plain, { color: IC_C.gray }),
    tag(moving.length ? "變爻" : "爻象"),
    ...(moving.length === 6 && main.extra ? [icText(main.extra)]
      : moving.length ? moving.map((i) => icText(main.lines[i])) : [icText("六爻皆不變,以本卦卦辭為主。")]),
  ];
  if (changed) {
    body.push(tag("變卦・事情的走向"), icText(`第 ${changed.no} 卦・${changed.full}`, { weight: "bold", color: IC_C.ink }), icText(changed.plain, { color: IC_C.gray }));
  }
  body.push({ type: "text", text: "卦象只是提醒,怎麼走仍由你決定。", size: "xxs", color: IC_C.gray, margin: "lg", wrap: true });
  return { type: "flex", altText: `今日一卦:${main.full}${changed ? ` → ${changed.full}` : ""}`, contents: icBubble(main.full, body) };
}

// ---------- 給 webhook 用的入口 ----------
export const ichingIsCommand = (text: string) => String(text ?? "").trim() === IC_COMMAND;
export const ichingIsPostback = (data: string) => data === IC_POSTBACK;

// 「卜卦」:今天已成卦 → 回結果卡;還沒 → 回起卦 / 繼續卡
export async function ichingOnCommand(uid: string, store: IcStore, today = icTodayTaipei()) {
  const rec = await store.get(uid, today);
  return [rec && rec.ic_lines.length >= 6 ? icResultCard(rec) : icProgressCard(rec)];
}

// 「搖一爻」:加一爻並存回;滿 6 爻回結果卡(之後再按只會再看到今天這一卦)
export async function ichingOnPostback(uid: string, store: IcStore, today = icTodayTaipei(), rand = Math.random) {
  const rec: IcRecord = (await store.get(uid, today)) ?? { ic_lines: [], ic_coins: [] };
  if (rec.ic_lines.length >= 6) return [icResultCard(rec)];
  const yao = icCastYao(rand);
  rec.ic_lines.push(yao.value);
  rec.ic_coins.push(yao.coins);
  await store.set(uid, today, rec);
  const coins = { type: "text", text: `得一爻:${yao.coins.map((c) => (c === 3 ? "正" : "反")).join("、")} → ${IC_YAO_NAME[yao.value]}` };
  return [coins, rec.ic_lines.length >= 6 ? icResultCard(rec) : icProgressCard(rec)];
}
