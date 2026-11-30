// LadyS — 每日英文單字卡(3 個:2 個小孩入門 + 1 個大人實用)
// 同一組在「前一天晚間整理」與「當天早安卡」各推一次(都是附在原本那次 push,不多算額度)。
// 產生:Haiku 挑字 → Sonnet 畫 SVG 簡筆圖 → resvg 轉 PNG;OpenAI TTS 念「單字 ×2 + 例句」→ MP3;
// 圖與音檔放公開 bucket ladys_words,資料存 ladys_words 表。卡片「🔊 發音」按鈕 → ladys-webhook 用 reply 回語音(免費,處理寫在 webhook 內)。
// secrets:ANTHROPIC_API_KEY、LADYS_OPENAI_API_KEY
import Anthropic from "npm:@anthropic-ai/sdk";
import { initWasm, Resvg } from "npm:@resvg/resvg-wasm@2.6.2";
import { LADYS_C, ladysInsert, ladysSelect } from "./ladys.ts";
import { ladysStoragePut, ladysTtsMp3 } from "./ladys-voice.ts";

const BUCKET = "ladys_words";
const WASM_URL = "https://cdn.jsdelivr.net/npm/@resvg/resvg-wasm@2.6.2/index_bg.wasm";
const client = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") ?? "" });
const clip = (s: unknown, n: number) => String(s ?? "").trim().slice(0, n);

const S = { type: "string" };
const WORD = { type: "object", additionalProperties: false, required: ["word", "phonetic", "pos", "zh", "example", "example_zh", "scene"],
  properties: { word: S, phonetic: S, pos: S, zh: S, example: S, example_zh: S, scene: S } };
const SCHEMA = { type: "object", additionalProperties: false, required: ["kids", "adult"],
  properties: { kids: { type: "array", items: WORD }, adult: WORD } };

const PICK = `你是英文老師,幫一個台灣家庭(爸媽 + 兩個小學以下的兒子)挑今天的 3 個英文單字。
- kids:2 個小孩入門字,具體、好畫(動物、食物、物品、動作、顏色、天氣等)。
- adult:1 個大人日常或職場實用字(例如 schedule、receipt、deadline)。
- phonetic:KK 音標,用 [ ] 包起來。pos:詞性縮寫(n. / v. / adj. / adv.)。zh:繁體中文意思(10 字內)。
- example:簡單英文例句(12 字內);example_zh:例句的繁體中文翻譯。
- scene:用英文描述一張簡單示意圖要畫什麼(20 字內,畫得出來的具體畫面)。
- 不要挑「最近用過」清單裡的字。`;

const DRAW = `You draw tiny flat illustrations as SVG for a vocabulary flashcard.
Output ONLY one <svg> element: viewBox="0 0 400 300", first child a full-size <rect> background fill="#F5F5F7".
Style: simple flat shapes, soft muted colors, thick friendly outlines are OK, centered subject, no text, no letters, no numbers,
no <text>, no <image>, no external links, no scripts, no filters. Under 60 shapes.`;

async function ladysPickWords(recent: string[]) {
  const res: any = await client.messages.create({
    model: "claude-haiku-5-5", max_tokens: 1500, system: PICK,
    messages: [{ role: "user", content: `最近用過(不要重複):${recent.join(", ") || "(無)"}` }],
    output_config: { format: { type: "json_schema", schema: SCHEMA } },
  } as any);
  if (res.stop_reason === "refusal" || res.stop_reason === "max_tokens") throw new Error(`WORDS_AI_${res.stop_reason}`);
  const o = JSON.parse((res.content.find((b: any) => b.type === "text") as any)?.text ?? "{}");
  const seen = new Set(recent.map((w) => w.toLowerCase()));
  const kids = (Array.isArray(o.kids) ? o.kids : []).map((w: any) => ({ ...w, level: "kid" }));
  return [...kids.slice(0, 2), { ...o.adult, level: "adult" }]
    .filter((w) => /^[A-Za-z][A-Za-z' -]{0,29}$/.test(clip(w?.word, 30)) && !seen.has(clip(w.word, 30).toLowerCase()));
}

// 只留 <svg>…</svg>,擋掉腳本、外部連結與文字(resvg 本來就不會執行腳本,這裡再保險一次)
function ladysCleanSvg(raw: string): string {
  const m = raw.match(/<svg[\s\S]*<\/svg>/i);
  if (!m) throw new Error("NO_SVG");
  const svg = m[0].replace(/<(script|text|image|foreignObject)[\s\S]*?<\/\1>/gi, "").replace(/<(script|image|text)[^>]*\/>/gi, "")
    .replace(/\s(href|xlink:href)\s*=\s*"[^"]*"/gi, "");
  if (svg.length > 40000) throw new Error("SVG_TOO_BIG");
  return svg;
}

let wasmReady: Promise<void> | null = null;
async function ladysSvgToPng(svg: string): Promise<Uint8Array> {
  wasmReady ??= fetch(WASM_URL).then((r) => { if (!r.ok) throw new Error(`WASM_${r.status}`); return initWasm(r); });
  await wasmReady;
  return new Resvg(svg, { fitTo: { mode: "width", value: 800 } }).render().asPng();
}

async function ladysDrawPng(w: any): Promise<Uint8Array> {
  const res: any = await client.messages.create({
    model: "claude-sonnet-5-5", max_tokens: 6000, system: DRAW,
    messages: [{ role: "user", content: `Word: ${clip(w.word, 30)} (${clip(w.zh, 10)}). Draw: ${clip(w.scene, 120)}` }],
  });
  const text = res.content.filter((b: any) => b.type === "text").map((b: any) => b.text).join("");
  return await ladysSvgToPng(ladysCleanSvg(text));
}

// 一個字:圖與音檔平行做,任一失敗只少那一項,不擋整組
async function ladysBuildWord(date: string, idx: number, w: any) {
  const base = `${date}-${idx}-${crypto.randomUUID().slice(0, 8)}`;
  const [img, audio] = await Promise.all([
    ladysDrawPng(w).then((png) => ladysStoragePut(BUCKET, `${base}.png`, png, "image/png"))
      .catch((e) => { console.error("ladys word img", w.word, e instanceof Error ? e.message : e); return null; }),
    ladysTtsMp3(`${clip(w.word, 30)}. ${clip(w.word, 30)}. ${clip(w.example, 120)}`, { voice: "nova", speed: 0.85 })
      .then(async ({ mp3, ms }) => ({ url: await ladysStoragePut(BUCKET, `${base}.mp3`, mp3, "audio/mpeg"), ms }))
      .catch((e) => { console.error("ladys word audio", w.word, e instanceof Error ? e.message : e); return null; }),
  ]);
  return {
    ladys_date: date, ladys_idx: idx, ladys_level: w.level, ladys_word: clip(w.word, 30), ladys_phonetic: clip(w.phonetic, 40),
    ladys_pos: clip(w.pos, 10), ladys_zh: clip(w.zh, 20), ladys_example: clip(w.example, 120), ladys_example_zh: clip(w.example_zh, 120),
    ladys_img_url: img, ladys_audio_url: audio?.url ?? null, ladys_audio_ms: audio?.ms ?? 0,
  };
}

const COLS = "select=id,ladys_idx,ladys_level,ladys_word,ladys_phonetic,ladys_pos,ladys_zh,ladys_example,ladys_example_zh,ladys_img_url,ladys_audio_url";

// 取某天那組單字;還沒有就產生(晚間整理產明天的,早安卡用今天的 → 同一組)
export async function ladysWordsFor(date: string): Promise<any[]> {
  const have = await ladysSelect("ladys_words", `ladys_date=eq.${date}&order=ladys_idx.asc&${COLS}`);
  if (have.length) return have;
  const recent = (await ladysSelect("ladys_words", "order=ladys_date.desc&limit=300&select=ladys_word")).map((r: any) => r.ladys_word);
  const picks = await ladysPickWords(recent);
  if (!picks.length) throw new Error("NO_WORDS");
  const rows = await Promise.all(picks.map((w, i) => ladysBuildWord(date, i, w)));
  await ladysInsert("ladys_words?on_conflict=ladys_date,ladys_idx", rows, "resolution=ignore-duplicates,return=minimal");
  return await ladysSelect("ladys_words", `ladys_date=eq.${date}&order=ladys_idx.asc&${COLS}`);
}

// 3 張卡一則左右滑訊息(配色 B 莫蘭迪雙人)
export function ladysWordsCarousel(rows: any[]) {
  const bubbles = rows.slice(0, 10).map((w, i) => ({
    type: "bubble", size: "kilo",
    styles: { hero: { backgroundColor: LADYS_C.bg }, body: { backgroundColor: LADYS_C.bg }, footer: { backgroundColor: LADYS_C.bg } },
    ...(w.ladys_img_url ? { hero: { type: "image", url: w.ladys_img_url, size: "full", aspectRatio: "4:3", aspectMode: "fit", backgroundColor: LADYS_C.bg } } : {}),
    body: {
      type: "box", layout: "vertical", spacing: "xs",
      contents: [
        { type: "box", layout: "horizontal", contents: [
          { type: "text", text: "LadyS 英文單字", size: "xxs", color: LADYS_C.wife, weight: "bold", flex: 1 },
          { type: "text", text: `${w.ladys_level === "adult" ? "大人" : "小孩"} ${i + 1}/${rows.length}`, size: "xxs", color: LADYS_C.muted, align: "end" },
        ] },
        { type: "text", text: w.ladys_word, size: "xxl", weight: "bold", color: LADYS_C.husband, wrap: true },
        { type: "text", text: `${w.ladys_phonetic} ${w.ladys_pos}`.trim(), size: "xs", color: LADYS_C.muted, wrap: true },
        { type: "text", text: w.ladys_zh, size: "md", weight: "bold", color: LADYS_C.ink, wrap: true },
        { type: "separator", color: LADYS_C.wife, margin: "md" },
        { type: "text", text: w.ladys_example, size: "sm", color: LADYS_C.ink, wrap: true, margin: "md" },
        { type: "text", text: w.ladys_example_zh, size: "xs", color: LADYS_C.muted, wrap: true },
      ],
    },
    footer: { type: "box", layout: "vertical", contents: [
      { type: "button", style: "primary", height: "sm", color: LADYS_C.husband,
        action: { type: "postback", label: "🔊 發音", data: `ladys_word=${w.id}` } },
    ] },
  }));
  return { type: "flex", altText: `📚 今日英文單字:${rows.map((w) => w.ladys_word).join("、")}`.slice(0, 380), contents: { type: "carousel", contents: bubbles } };
}
