// LadyS — LINE webhook(OA 陳柏廷 Po-Ting)
//   supabase functions deploy ladys-webhook --no-verify-jwt
// 流程:驗簽 → 群組白名單 → 文字訊息存 ladys_messages(晚上整理)→ 關鍵字指令用 reply 回(不吃推播額度)
// 群組平常完全不插話。綁定:在群組輸入「LadyS 綁定 <LADYS_BIND_CODE>」。
// secrets:見 _shared/ladys.ts,另加 LADYS_BIND_CODE

import {
  LADYS_LINE_SECRET, ladysAddDays, ladysCard, ladysDayLabel, ladysEventLine, ladysEventsBetween,
  ladysGroupByDay, ladysInsert, ladysJson, ladysLine, ladysPush, ladysReply, ladysSelect,
  ladysMask, ladysSettings, ladysTodayTaipei, ladysUpdate, LADYS_OWNER_LABEL, LADYS_C,
} from "../_shared/ladys.ts";
import { ladysProcessPending } from "../_shared/ladys-extract.ts";
import { ladysExpandYearly, ladysYearlyEvents } from "../_shared/ladys-life.ts";
import { ladysMemorizeImages, ladysRememberImage } from "../_shared/ladys-memo.ts";
import { ladysCheckTime } from "../_shared/ladys-timecheck.ts";
import { ladysHandleAgentAssign, ladysIsWorkCmd, ladysWorkCommand } from "../_shared/ladys-agenttask.ts";
import { ladysAskCommand, ladysIsAskCmd } from "../_shared/ladys-advice.ts";
import { ladysIsRecordMsg, ladysIsShortVoice, ladysRecordPrecheck, ladysRecordProcess } from "../_shared/ladys-record.ts";
import { ladysExecCommand, ladysHandleExecPostback, ladysIsExecCmd } from "../_shared/ladys-recexec.ts";
import { ladysHandleMemPostback, ladysIsMemAsk, ladysMemAsk, ladysMemCommand } from "../_shared/ladys-memory.ts";

// 「拍片主題 xxx」:存成一筆還沒排日期的拍片主題(狀態「構想」,誰傳的就算誰的);內文由剪片 agent 與使用者討論,LadyS 不寫
async function ladysCmdShootTopic(text: string, uid: string) {
  const topic = text.replace(/^拍片主題\s*[::]?\s*/, "").trim().slice(0, 40);
  if (!topic) return { type: "text", text: "請在後面加上主題,例如:拍片主題 LINE 秘書三分鐘設定 🎬" };
  const [m] = uid ? await ladysSelect("ladys_members", `ladys_line_uid=eq.${encodeURIComponent(uid)}&select=ladys_role`) : [];
  const owner = m?.ladys_role === "wife" || m?.ladys_role === "husband" ? m.ladys_role : "both";
  await ladysInsert("ladys_shoots", { ladys_date: null, ladys_owner: owner, ladys_topic: ladysMask(topic), ladys_source: "manual", ladys_status: "構想", ladys_updated_by: "user" }, "return=minimal");
  return { type: "text", text: `🎬 已加入拍片主題:${topic}\n(${LADYS_OWNER_LABEL[owner as "both"]} 還沒排日期;內容請跟剪片 agent 討論;排日期可到 LIFF「🎬 拍片」頁)` };
}
// 「貨款 王小明 3000」:後面每一行(或、;分隔)一筆應收帳款,誰打的就算誰要收;只在家庭群組
async function ladysCmdReceivable(text: string, uid: string) {
  const body = text.replace(/^貨款\s*[:：]?/, "");
  const parts = body.split(/[\n、;；]+/).map((s) => s.trim()).filter(Boolean).slice(0, 20);
  if (!parts.length) return { type: "text", text: "請在後面加上對象和金額,例如:\n貨款 王小明 3000\n(多筆可換行,一行一筆)💰" };
  const [m] = uid ? await ladysSelect("ladys_members", `ladys_line_uid=eq.${encodeURIComponent(uid)}&select=ladys_role`) : [];
  const owner = m?.ladys_role === "wife" || m?.ladys_role === "husband" ? m.ladys_role : "both";
  const rows: any[] = [], bad: string[] = [];
  for (const p of parts) {
    const r = p.match(/^(.+?)\s*[:：]?\s*(?:NT\$|\$)?\s*([\d,]+(?:\.\d+)?)\s*(萬|w|W|k|K|千|元)?$/);
    const mul = r?.[3] === "萬" || r?.[3] === "w" || r?.[3] === "W" ? 10000 : r?.[3] && /[kK千]/.test(r[3]) ? 1000 : 1;
    const amt = r ? Math.round(Number(r[2].replace(/,/g, "")) * mul) : 0;
    const party = ladysMask(r?.[1] ?? "").trim().slice(0, 10);
    if (!party || !(amt > 0 && amt < 100_000_000)) { bad.push(p.slice(0, 20)); continue; }
    rows.push({ ladys_party: party, ladys_amount: amt, ladys_owner: owner, ladys_source: "manual" });
  }
  if (rows.length) await ladysInsert("ladys_receivables", rows, "return=minimal");
  const fmt = (n: number) => `$${n.toLocaleString("en-US")}`;
  const lines = [
    ...(rows.length ? [`💰 已記應收帳款 ${rows.length} 筆(${LADYS_OWNER_LABEL[owner as "both"]} 要收):`, ...rows.map((x) => `・${x.ladys_party} ${fmt(x.ladys_amount)}`)] : []),
    ...(rows.length > 1 ? [`合計 ${fmt(rows.reduce((s, x) => s + x.ladys_amount, 0))}`] : []),
    ...(bad.length ? [`⚠️ 看不懂的 ${bad.length} 行(格式:對象 金額):`, ...bad.map((b) => `・${b}`)] : []),
  ];
  return { type: "text", text: lines.join("\n") };
}
import { ladysHandleNotePostback } from "../_shared/ladys-eventnote.ts";
import { ladysHandleDeletePostback } from "../_shared/ladys-obsolete.ts";
import { ladysHandleWorkPostback } from "../_shared/ladys-work.ts";

const LADYS_BIND_CODE = Deno.env.get("LADYS_BIND_CODE") ?? "";
// 帳號擁有者(陳柏廷)的 LINE userId,沿用既有每日推播的 LINE_USER_ID;還沒綁定群組前也能用一對一指令
const LADYS_OWNER_UID = "U55b426b2cefa9787c9c23c97b45963fe";
const enc = new TextEncoder();
const LADYS_COMMANDS = ["行程", "帳", "目標", "待辦", "瑣事", "選單", "指令集", "更新行事曆", "記憶圖片", "記憶以上圖片", "記憶以下圖片", "確認時間"];

async function ladysVerifySignature(raw: string, sig: string): Promise<boolean> {
  if (!LADYS_LINE_SECRET || !sig) return false;
  const key = await crypto.subtle.importKey("raw", enc.encode(LADYS_LINE_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, enc.encode(raw));
  const expected = btoa(String.fromCharCode(...new Uint8Array(mac)));
  if (expected.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0;
}

// 綁定群組裡第一次說話的人自動成為成員;綁定者 = 老公,第二位 = 老婆(LIFF 設定頁可改)
async function ladysEnsureMember(groupId: string, uid: string, isBinder = false) {
  const [m] = await ladysSelect("ladys_members", `ladys_line_uid=eq.${encodeURIComponent(uid)}&select=ladys_line_uid`);
  if (m) return;
  const all = await ladysSelect("ladys_members", "select=ladys_role");
  if (all.length >= 2) return; // 只服務兩個人
  let name = "成員";
  try {
    const p = await ladysLine(`group/${groupId}/member/${uid}`, undefined, "GET");
    name = String(p.displayName ?? name).slice(0, 20);
  } catch { /* 拿不到暱稱就用預設 */ }
  const role = isBinder || !all.some((x) => x.ladys_role === "husband") ? "husband" : "wife";
  await ladysInsert("ladys_members?on_conflict=ladys_line_uid", {
    ladys_line_uid: uid, ladys_name: name, ladys_role: role, ladys_emoji: LADYS_OWNER_LABEL[role],
  }, "resolution=ignore-duplicates,return=minimal");
  // 新成員也套上 LadyS 圖文選單(若已設定)
  try {
    const { richmenus = [] } = await ladysLine("richmenu/list", undefined, "GET");
    const menu = richmenus.find((r: any) => r.name === "ladys-main");
    if (menu) await ladysLine(`user/${uid}/richmenu/${menu.richMenuId}`);
  } catch (e) { console.error("ladys link richmenu", e instanceof Error ? e.message : e); }
}

async function ladysIsMember(uid: string): Promise<boolean> {
  const [m] = await ladysSelect("ladys_members", `ladys_line_uid=eq.${encodeURIComponent(uid)}&select=ladys_line_uid`);
  return !!m;
}

// ---------- 指令 ----------
async function ladysCmdSchedule() {
  const today = ladysTodayTaipei();
  const events = [
    ...(await ladysEventsBetween(today, ladysAddDays(today, 8))),
    ...ladysExpandYearly(await ladysYearlyEvents(), today, ladysAddDays(today, 8)),
  ].sort((a, b) => a.ladys_start_at.localeCompare(b.ladys_start_at));
  const byDay = ladysGroupByDay(events);
  const lines: string[] = [];
  for (const [day, list] of byDay) {
    lines.push(`【${ladysDayLabel(day)}${day === today ? " 今天" : ""}】`);
    for (const e of list) lines.push(ladysEventLine(e));
  }
  return ladysCard("未來 7 天行程", lines.length ? lines : ["這 7 天沒有安排 🌿"], { view: "calendar" });
}

async function ladysCmdExpenses() {
  const today = ladysTodayTaipei();
  const monthStart = `${today.slice(0, 7)}-01`;
  const all = await ladysSelect("ladys_expenses",
    `ladys_deleted=eq.false&ladys_date=gte.${monthStart}&order=ladys_date.desc&select=*`);
  const rows = all.filter((r) => r.ladys_flow !== "in");
  const income = all.filter((r) => r.ladys_flow === "in").reduce((s, r) => s + Number(r.ladys_amount), 0);
  const total = rows.reduce((s, r) => s + Number(r.ladys_amount), 0);
  const byPayer: Record<string, number> = {};
  for (const r of rows) byPayer[r.ladys_payer] = (byPayer[r.ladys_payer] ?? 0) + Number(r.ladys_amount);
  const fmt = (n: number) => `$${n.toLocaleString("en-US")}`;
  const recv = await ladysSelect("ladys_receivables", "ladys_deleted=eq.false&ladys_status=eq.open&select=ladys_amount");
  const recvTotal = recv.reduce((s, r) => s + Number(r.ladys_amount), 0);
  const lines = [
    `本月支出 ${fmt(total)}(${rows.length} 筆)`,
    ...(income ? [`本月收入 ${fmt(income)}・結餘 ${fmt(income - total)}`] : []),
    ...Object.entries(byPayer).map(([p, n]) => `${LADYS_OWNER_LABEL[p as "husband"]} ${fmt(n)}`),
    ...(recv.length ? [`應收未收 ${fmt(recvTotal)}(${recv.length} 筆)`] : []),
    "【最近 5 筆】",
    ...rows.slice(0, 5).map((r) => `${r.ladys_date.slice(5)} ${r.ladys_category} ${fmt(Number(r.ladys_amount))} ${r.ladys_note}`.trim()),
  ];
  return ladysCard(`${Number(today.slice(5, 7))} 月支出`, lines, { view: "money" });
}

async function ladysCmdNotes(goal: boolean) {
  const rows = await ladysSelect("ladys_notes",
    `ladys_deleted=eq.false&ladys_done=eq.false&ladys_kind=${goal ? "eq.goal" : "neq.goal"}&order=ladys_created_at.desc&limit=20&select=*`);
  const lines = rows.map((r) => `${goal ? "🎯" : "☐"} ${LADYS_OWNER_LABEL[r.ladys_owner as "both"] ?? ""} ${r.ladys_content}`);
  return goal
    ? ladysCard("進行中的目標", lines.length ? lines : ["還沒有目標 🌱"], { view: "goals" })
    : ladysCard("未完成待辦", lines.length ? lines : ["全部完成了 ✨"], { view: "todos" });
}

// 記憶相關指令;有處理回 true
async function ladysMemReply(token: string, text: string, settings: any): Promise<boolean> {
  let msgs: unknown[] | null = null;
  try {
    msgs = ladysIsMemAsk(text) ? await ladysMemAsk(text, settings) : await ladysMemCommand(text, settings);
  } catch (e) {
    console.error("ladys mem cmd", e instanceof Error ? e.message : e);
    if (ladysIsMemAsk(text)) msgs = [{ type: "text", text: "想的時候出了點問題,請稍後再問一次 🙏" }];
  }
  if (!msgs) return false;
  await ladysReply(token, msgs);
  return true;
}

// 「專注」:夫妻群組回專注試煉入口卡(LIFF 開 ladys/focus/,LINE 登入後雲端存檔)
const LADYS_FQ_URI = "https://liff.line.me/2012319360-V7Vis4HM/focus/";
function ladysCmdFocus() {
  const card = ladysCard("🧘 專注試煉", ["每天最多 3 場、每場 20 分鐘", "專注完成就打倒心魔,主角升級"]) as any;
  card.contents.footer = {
    type: "box", layout: "vertical", backgroundColor: LADYS_C.bg,
    contents: [{ type: "button", style: "primary", color: LADYS_C.husband, action: { type: "uri", label: "開始專注", uri: LADYS_FQ_URI } }],
  };
  return card;
}

// 「指令集」:列出所有指令(新增指令時記得同步這裡)
function ladysCmdHelp() {
  return ladysCard("📖 LadyS 指令集", [
    "【群組 · 查詢】",
    "行程・帳・目標・待辦・選單・指令集",
    "【群組 · 記錄】",
    "貨款 王小明 3000(可換行一次多筆)",
    "拍片主題 xxx",
    "專注:開專注試煉遊戲",
    "【群組 · 記憶】",
    "秘書 + 問題:用記住的事回答(例:秘書 老婆鞋子尺寸?)",
    "記憶清單・記憶主題 A B・忘記 主題 編號",
    "更新行事曆:馬上整理到目前的對話",
    "傳錄音(10 分鐘內):記待辦、行程、支出、應收",
    "【長按訊息 → 回覆】",
    "記憶圖片:讀那一張圖",
    "記憶以上圖片:從那張到現在(最多 20 張)",
    "確認時間:比對那則訊息有沒有撞期",
    "執行:回覆錄音整理卡,逐筆確認(24 小時內)",
    "【一對一(限主人)】",
    "問 + 問題:用資料庫與 GitHub 紀錄給建議",
    "work + 內容:派工給行銷 / 剪片 / 教練 agent",
    "【自動】",
    "07:30 早安卡 + 語音 + 英文單字・23:00 整理當天對話 + 運動 + 明天單字",
    "平常聊天會自動整理成行程、帳、待辦、小孩每日",
  ], { view: "settings", label: "設定" });
}

function ladysCmdMenu() {
  return ladysCard("LadyS 選單", ["想看什麼?點下面的圓圈 👇"], { view: "calendar" }, { hero: "menu" });
}

// 「更新行事曆」:立刻整理到目前為止還沒整理的對話(與晚間整理同一套邏輯),用 reply 回覆不吃推播額度
async function ladysCmdUpdateNow() {
  try {
    const r = await ladysProcessPending("剛剛的對話整理好了", "update");
    if (r.cards.length) return r.cards;
    return { type: "text", text: r.status === "empty" ? "目前沒有新的對話需要整理 👌" : "看過新的對話了,沒有需要記錄的行程、支出、目標或待辦 👌" };
  } catch (e) {
    console.error("ladys update-now", e instanceof Error ? e.message : e);
    return { type: "text", text: "整理時出了點問題,晚上 23:00 會再自動整理一次 🙏" };
  }
}

async function ladysRunCommand(text: string, ev?: any, groupId = "") {
  switch (text) {
    case "確認時間": return await ladysCheckTime(ev, groupId);
    case "記憶圖片": return await ladysMemorizeImages(ev, groupId, false);
    case "記憶以上圖片": case "記憶以下圖片": return await ladysMemorizeImages(ev, groupId, true);
    case "更新行事曆": return await ladysCmdUpdateNow();
    case "行程": return await ladysCmdSchedule();
    case "帳": return await ladysCmdExpenses();
    case "目標": return await ladysCmdNotes(true);
    case "待辦": case "瑣事": return await ladysCmdNotes(false);
    case "指令集": return ladysCmdHelp();
    default: return ladysCmdMenu();
  }
}

// 多則一起回覆;若 LINE 拒收(格式問題)就退回只送第一則,確保使用者至少看到整理卡
// 讀很多張圖片可能超過 reply token 時效 → 退回推播到該群組(會用到推播額度)
async function ladysReplySafe(token: string, msgs: unknown[], to = "") {
  try { await ladysReply(token, msgs); } catch (e) {
    if (to && String(e).includes("Invalid reply token")) { await ladysPush(to, msgs); return; }
    if (msgs.length < 2) throw e;
    console.error("ladys reply multi failed, fallback", e instanceof Error ? e.message : e);
    await ladysReply(token, msgs.slice(0, 1));
  }
}

// ---------- 事件 ----------
async function ladysHandle(ev: any, settings: any) {
  const src = ev.source ?? {};
  const boundGroup: string | null = settings.ladys_group_id ?? null;

  const workGroups: string[] = Array.isArray(settings.ladys_work_group_ids) ? settings.ladys_work_group_ids : [];

  // 被拉進群組:家庭群組還沒綁定 → 提示綁定碼;已綁定 → 完全不說話,等工作群綁定碼(沒綁定的群組什麼都不記)
  if (ev.type === "join" && src.type === "group") {
    if (!boundGroup) await ladysReply(ev.replyToken, [{ type: "text", text: "我是 LadyS 👋 請輸入「LadyS 綁定 <綁定碼>」啟用。" }]);
    return;
  }
  if (src.type === "room") { await ladysLine(`room/${src.roomId}/leave`); return; }

  // 刪除確認卡的按鈕:只接受綁定群組裡的成員,或帳號擁有者 / 成員的一對一
  if (ev.type === "postback") {
    const puid: string = src.userId ?? "";
    const okSrc = src.type === "group" ? src.groupId === boundGroup : src.type === "user";
    if (!okSrc || !puid || !(puid === LADYS_OWNER_UID || await ladysIsMember(puid))) return;
    const data = String(ev.postback?.data ?? "");
    // 派工按鈕只認帳號擁有者
    if (data.startsWith("work:assign:")) {
      if (puid !== LADYS_OWNER_UID) return;
      const r = await ladysHandleAgentAssign(data);
      if (r) await ladysReply(ev.replyToken, [{ type: "text", text: r }]);
      return;
    }
    // 英文單字卡「🔊 發音」:reply 語音(免費)
    if (data.startsWith("ladys_word=")) {
      const id = data.slice(11);
      if (!/^[0-9a-f-]{36}$/i.test(id)) return;
      const [w] = await ladysSelect("ladys_words", `id=eq.${id}&select=ladys_word,ladys_zh,ladys_audio_url,ladys_audio_ms`);
      await ladysReply(ev.replyToken, [w?.ladys_audio_url
        ? { type: "audio", originalContentUrl: w.ladys_audio_url, duration: Math.max(1000, Number(w.ladys_audio_ms) || 3000) }
        : { type: "text", text: w ? `${w.ladys_word}(${w.ladys_zh})的發音檔沒做成功 🙏` : "找不到這個單字了 🤔" }]);
      return;
    }
    if (data.startsWith("ladys_rx=")) {
      const r = await ladysHandleExecPostback(data);
      if (r) await ladysReply(ev.replyToken, [{ type: "text", text: r }]);
      return;
    }
    const msg = (await ladysHandleDeletePostback(data)) ?? (await ladysHandleNotePostback(data)) ?? (await ladysHandleWorkPostback(data))
      ?? (await ladysHandleMemPostback(data));
    if (msg) await ladysReply(ev.replyToken, [{ type: "text", text: msg }]);
    return;
  }
  // 家庭群組的圖片:只記訊息編號,供「記憶以上圖片」使用
  if (ev.type === "message" && ev.message?.type === "image" && src.type === "group" && boundGroup && src.groupId === boundGroup) {
    await ladysRememberImage(ev, boundGroup);
    return;
  }
  // 傳錄音(10 分鐘內):一對一只認帳號擁有者;家庭群組認你和老婆(誰傳就記誰的)。
  // 先回「整理中」,背景轉逐字稿 + 摘要(含行程 / 待辦 / 支出 / 應收),完成後回覆或推播
  const recGroup = src.type === "group" && !!boundGroup && src.groupId === boundGroup;
  if (ev.type === "message" && ladysIsRecordMsg(ev.message) && ((src.type === "user" && src.userId === LADYS_OWNER_UID) || (recGroup && src.userId))) {
    let owner = "husband";
    if (recGroup) {
      const [m] = await ladysSelect("ladys_members", `ladys_line_uid=eq.${encodeURIComponent(src.userId)}&select=ladys_role`);
      if (!m && src.userId !== LADYS_OWNER_UID) return;
      owner = m?.ladys_role === "wife" ? "wife" : "husband";
    }
    const no = ladysRecordPrecheck(ev.message);
    // 短語音不先回「整理中」,把 reply token 留給答案;長語音 / 音檔先回「整理中」
    const short = !no && ladysIsShortVoice(ev.message);
    if (!short) await ladysReply(ev.replyToken, [{ type: "text", text: no ?? "🎙️ 收到錄音,整理中(約 1 分鐘)…" }]);
    if (!no) {
      const job = ladysRecordProcess(ev.message, recGroup ? boundGroup! : src.userId, short ? ev.replyToken : "", owner, recGroup);
      // deno-lint-ignore no-explicit-any
      const rt = (globalThis as any).EdgeRuntime;
      if (rt?.waitUntil) rt.waitUntil(job); else await job;
    }
    return;
  }
  if (ev.type !== "message" || ev.message?.type !== "text") return; // 貼圖/語音暫不處理

  const text = String(ev.message.text ?? "").trim();
  const uid: string = src.userId ?? "";

  if (src.type === "group") {
    const gid: string = src.groupId;
    if (!boundGroup) {
      const m = text.match(/^LadyS\s*綁定\s*(\S+)$/i);
      if (m && LADYS_BIND_CODE && m[1] === LADYS_BIND_CODE && uid) {
        await ladysUpdate("ladys_settings", "id=eq.1", { ladys_group_id: gid, ladys_updated_at: new Date().toISOString() });
        await ladysEnsureMember(gid, uid, true);
        await ladysReply(ev.replyToken, [{ type: "text", text: "✅ 綁定完成!之後我會安靜記錄,每晚整理、每早推播。輸入「選單」看功能。" }]);
      }
      return;
    }
    if (gid !== boundGroup) {
      // 工作群:只記錄文字、絕不回話、不跑任何指令
      if (workGroups.includes(gid)) {
        await ladysInsert("ladys_messages?on_conflict=ladys_line_msg_id", {
          ladys_line_msg_id: String(ev.message.id), ladys_group_id: gid, ladys_user_uid: uid || null,
          ladys_text: ladysMask(text).slice(0, 2000), ladys_sent_at: new Date(Number(ev.timestamp)).toISOString(),
        }, "resolution=ignore-duplicates,return=minimal");
        return;
      }
      // 尚未綁定的群組:只認「LadyS 紀錄 <綁定碼>」,且必須是你或老婆打的;安靜綁定,不回話
      const w = text.match(/^LadyS\s*紀錄\s*(\S+)$/i);
      if (w && LADYS_BIND_CODE && w[1] === LADYS_BIND_CODE && uid && (uid === LADYS_OWNER_UID || await ladysIsMember(uid))) {
        await ladysUpdate("ladys_settings", "id=eq.1", { ladys_work_group_ids: [...new Set([...workGroups, gid])].slice(0, 5), ladys_updated_at: new Date().toISOString() });
      }
      return;
    }

    if (uid) await ladysEnsureMember(gid, uid);
    // 長期記憶:「秘書 + 問題」用記憶回答;記憶清單 / 記憶主題 a b / 忘記 主題 N
    if (await ladysMemReply(ev.replyToken, text, settings)) return;
    if (/^拍片主題/.test(text)) {
      await ladysReply(ev.replyToken, [await ladysCmdShootTopic(text, uid)]);
      return;
    }
    if (text === "專注") {
      await ladysReply(ev.replyToken, [ladysCmdFocus()]);
      return;
    }
    if (/^貨款/.test(text)) {
      await ladysReply(ev.replyToken, [await ladysCmdReceivable(text, uid)]);
      return;
    }
    // 回覆群組裡的錄音整理卡並輸入「執行」→ 逐筆確認卡(沒有引用的「執行」當一般對話)
    if (ladysIsExecCmd(text) && ev.message.quotedMessageId) {
      let msgs: unknown[];
      try { msgs = await ladysExecCommand(String(ev.message.quotedMessageId), gid); } catch (e) {
        console.error("ladys exec group", e instanceof Error ? e.message : e);
        msgs = [{ type: "text", text: "執行時出了點問題,請稍後再試一次 🙏" }];
      }
      await ladysReply(ev.replyToken, msgs);
      return;
    }
    if (LADYS_COMMANDS.includes(text)) {
      await ladysReplySafe(ev.replyToken, [await ladysRunCommand(text, ev, gid)].flat(), text.startsWith("記憶") || text === "確認時間" ? gid : "");
      return;
    }
    await ladysInsert("ladys_messages?on_conflict=ladys_line_msg_id", {
      ladys_line_msg_id: String(ev.message.id),
      ladys_group_id: gid,
      ladys_user_uid: uid || null,
      ladys_text: ladysMask(text).slice(0, 2000), // 敏感資訊先遮蔽才落地
      ladys_sent_at: new Date(Number(ev.timestamp)).toISOString(),
    }, "resolution=ignore-duplicates,return=minimal");
    return;
  }

  // 一對一聊天室:回覆錄音整理卡並輸入「執行」→ 逐筆確認加入 / 派工,只認帳號擁有者
  if (src.type === "user" && uid === LADYS_OWNER_UID && ladysIsExecCmd(text)) {
    let msgs: unknown[];
    try { msgs = await ladysExecCommand(String(ev.message.quotedMessageId ?? ""), uid); } catch (e) {
      console.error("ladys exec", e instanceof Error ? e.message : e);
      msgs = [{ type: "text", text: "執行時出了點問題,請稍後再試一次 🙏" }];
    }
    await ladysReply(ev.replyToken, msgs);
    return;
  }
  // 一對一聊天室:「問 + 問題」用資料庫與 GitHub 紀錄給建議,只認帳號擁有者
  if (src.type === "user" && uid === LADYS_OWNER_UID && ladysIsAskCmd(text)) {
    let msgs: unknown[];
    try { msgs = await ladysAskCommand(text, String(ev.message.id)); } catch (e) {
      console.error("ladys ask", e instanceof Error ? e.message : e);
      msgs = [{ type: "text", text: "想建議時出了點問題,請稍後再問一次 🙏" }];
    }
    await ladysReply(ev.replyToken, msgs);
    return;
  }
  // 一對一聊天室:「work + 內容」派工給 agent,只認帳號擁有者
  if (src.type === "user" && uid === LADYS_OWNER_UID && ladysIsWorkCmd(text)) {
    let msgs: unknown[];
    try { msgs = await ladysWorkCommand(text, String(ev.message.id)); } catch (e) {
      console.error("ladys work cmd", e instanceof Error ? e.message : e);
      msgs = [{ type: "text", text: "派工時出了點問題,請稍後再傳一次 🙏" }];
    }
    await ladysReply(ev.replyToken, msgs);
    return;
  }
  // 一對一聊天室:記憶指令(帳號擁有者與成員)
  if (src.type === "user" && uid && (uid === LADYS_OWNER_UID || await ladysIsMember(uid)) && await ladysMemReply(ev.replyToken, text, settings)) return;
  // 一對一聊天室:只回應帳號擁有者與成員(你、老婆)的指令,其他人一律不理
  if (src.type === "user" && uid && /^拍片主題/.test(text) && (uid === LADYS_OWNER_UID || await ladysIsMember(uid))) {
    await ladysReply(ev.replyToken, [await ladysCmdShootTopic(text, uid)]);
    return;
  }
  if (src.type === "user" && uid && LADYS_COMMANDS.includes(text) && (uid === LADYS_OWNER_UID || await ladysIsMember(uid))) {
    await ladysReplySafe(ev.replyToken, [await ladysRunCommand(text, ev, boundGroup ?? "direct")].flat());
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return ladysJson({ error: "METHOD" }, 405);
  const raw = await req.text();
  if (!(await ladysVerifySignature(raw, req.headers.get("x-line-signature") ?? ""))) {
    return ladysJson({ error: "BAD_SIGNATURE" }, 401);
  }
  let events: any[] = [];
  try { events = JSON.parse(raw)?.events ?? []; } catch { return ladysJson({ error: "BAD_JSON" }, 400); }
  if (!events.length) return ladysJson({ ok: true }); // LINE 後台「Verify」按鈕

  const settings = await ladysSettings();
  for (const ev of events) {
    try { await ladysHandle(ev, settings); } catch (e) { console.error("ladys event error", e instanceof Error ? e.message : e); }
  }
  return ladysJson({ ok: true });
});
