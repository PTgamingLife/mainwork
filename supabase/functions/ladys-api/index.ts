// LadyS — LIFF 前端唯一的後端入口
//   supabase functions deploy ladys-api --no-verify-jwt
// 每次請求帶 LIFF ID token → 向 LINE 驗證 → 只放行帳號擁有者與 ladys_members(你、老婆)
// secrets:見 _shared/ladys.ts

import {
  ladysAddDays, ladysDayStartIso, ladysDeleteWhere, ladysInsert, ladysLine, ladysSelect, ladysSettings, ladysTodayTaipei, ladysUpdate,
} from "../_shared/ladys.ts";
import { ladysGcalSweep } from "../_shared/ladys-gcal.ts";
import { ladysPeriodStats } from "../_shared/ladys-life.ts";
import { LADYS_MEM_LEN, ladysMemSecret, ladysMemTrim } from "../_shared/ladys-memory.ts";

// LIFF 所在的 LINE Login 頻道(LadyS)。頻道 ID 是公開資訊,寫死避免 audience 設錯。
const LADYS_LIFF_CHANNEL_ID = "2012319360";
const LADYS_OWNER_UID = "U55b426b2cefa9787c9c23c97b45963fe";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

class LadysBad extends Error {}
const bad = (m: string): never => { throw new LadysBad(m); };

const isYmd = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const isHm = (s: unknown): s is string => typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const isUuid = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f-]{36}$/i.test(s);
const str = (s: unknown, n: number) => String(s ?? "").trim().slice(0, n);
const owner = (o: unknown) => (o === "husband" || o === "wife" ? o : "both");
const now = () => new Date().toISOString();

async function ladysVerify(idToken: string): Promise<string> {
  if (!idToken) bad("NO_ID_TOKEN");
  const res = await fetch("https://api.line.me/oauth2/v2.1/verify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ id_token: idToken, client_id: LADYS_LIFF_CHANNEL_ID }),
  });
  if (!res.ok) throw new Error(`LINE_VERIFY_${res.status}`);
  const p = await res.json();
  if (!p?.sub || p.aud !== LADYS_LIFF_CHANNEL_ID) throw new Error("AUD_MISMATCH");
  return p.sub;
}

async function ladysLoad(uid: string) {
  const today = ladysTodayTaipei();
  const [settings, members, events, yearly, expenses, notes, life, receivables, shoots, kids, memories] = await Promise.all([
    ladysSettings(),
    ladysSelect("ladys_members", "select=ladys_line_uid,ladys_name,ladys_emoji,ladys_role&order=ladys_created_at.asc"),
    ladysSelect("ladys_events", `ladys_deleted=eq.false&ladys_start_at=gte.${encodeURIComponent(ladysDayStartIso(ladysAddDays(today, -62)))}` +
      `&ladys_start_at=lt.${encodeURIComponent(ladysDayStartIso(ladysAddDays(today, 400)))}&order=ladys_start_at.asc` +
      "&ladys_recur=eq.none&select=id,ladys_title,ladys_start_at,ladys_end_at,ladys_all_day,ladys_location,ladys_note,ladys_owner,ladys_source,ladys_recur"),
    ladysSelect("ladys_events", "ladys_deleted=eq.false&ladys_recur=eq.yearly" +
      "&select=id,ladys_title,ladys_start_at,ladys_end_at,ladys_all_day,ladys_location,ladys_note,ladys_owner,ladys_source,ladys_recur"),
    ladysSelect("ladys_expenses", `ladys_deleted=eq.false&ladys_date=gte.${Number(today.slice(0, 4)) - 1}-01-01&order=ladys_date.desc,ladys_created_at.desc` +
      "&select=id,ladys_date,ladys_amount,ladys_category,ladys_payer,ladys_note,ladys_flow"),
    ladysSelect("ladys_notes", "ladys_deleted=eq.false&order=ladys_done.asc,ladys_created_at.desc&select=id,ladys_content,ladys_kind,ladys_owner,ladys_done,ladys_done_date"),
    ladysSelect("ladys_life", `ladys_deleted=eq.false&ladys_date=gte.${ladysAddDays(today, -400)}&order=ladys_date.desc,ladys_created_at.desc` +
      "&select=id,ladys_date,ladys_kind,ladys_content,ladys_owner"),
    ladysSelect("ladys_receivables", "ladys_deleted=eq.false&order=ladys_status.asc,ladys_created_at.desc&limit=300" +
      "&select=id,ladys_party,ladys_amount,ladys_owner,ladys_status,ladys_received_at,ladys_created_at"),
    ladysSelect("ladys_shoots", `ladys_deleted=eq.false&or=(ladys_date.is.null,ladys_date.gte.${ladysAddDays(today, -60)})&order=ladys_date.asc.nullsfirst,ladys_time.asc&limit=300` +
      "&select=id,ladys_date,ladys_time,ladys_owner,ladys_topic,ladys_content,ladys_prep,ladys_status,ladys_next_step,ladys_blocker," +
      "ladys_brief,ladys_script,ladys_assets_url,ladys_final_url,ladys_updated_by,ladys_created_at"),
    ladysSelect("ladys_kid_logs", `ladys_deleted=eq.false&ladys_date=gte.${ladysAddDays(today, -30)}&order=ladys_date.desc,ladys_created_at.asc&limit=500` +
      "&select=id,ladys_date,ladys_child,ladys_content,ladys_source"),
    ladysSelect("ladys_memories", "ladys_deleted=eq.false&order=ladys_created_at.asc&limit=500&select=id,ladys_topic,ladys_content,ladys_status,ladys_source,ladys_created_at"),
  ]);
  delete settings.ladys_group_id;
  const workIds: string[] = Array.isArray(settings.ladys_work_group_ids) ? settings.ladys_work_group_ids : [];
  delete settings.ladys_work_group_ids;
  const workGroups = await Promise.all(workIds.map(async (id) => {
    try { return { id, name: String((await ladysLine(`group/${id}/summary`, undefined, "GET")).groupName ?? "工作群") }; }
    catch { return { id, name: "工作群(名稱讀取失敗)" }; }
  }));
  const gcalReady = !!Deno.env.get("LADYS_GOOGLE_CREDENTIALS_JSON");
  return { me: uid, today, settings, gcalReady, workGroups, members, events, yearly, expenses, receivables, shoots, kids, memories, notes, life, period: ladysPeriodStats(life) };
}

function ladysEventRow(b: any) {
  const title = str(b.title, 80) || bad("BAD_TITLE");
  if (!isYmd(b.date)) bad("BAD_DATE");
  const allDay = !isHm(b.time);
  const start = new Date(`${b.date}T${allDay ? "00:00" : b.time}:00+08:00`).toISOString();
  const end = !allDay && isHm(b.end_time) && b.end_time > b.time ? new Date(`${b.date}T${b.end_time}:00+08:00`).toISOString() : null;
  return {
    ladys_title: title, ladys_start_at: start, ladys_end_at: end, ladys_all_day: allDay, ladys_location: str(b.location, 60), ladys_note: str(b.note, 300),
    ladys_owner: owner(b.owner), ladys_recur: b.yearly === true ? "yearly" : "none",
  };
}

function ladysExpenseRow(b: any) {
  if (!isYmd(b.date)) bad("BAD_DATE");
  const amount = Math.round(Number(b.amount));
  if (!Number.isFinite(amount) || amount <= 0 || amount >= 100_000_000) bad("BAD_AMOUNT");
  return {
    ladys_date: b.date, ladys_amount: amount, ladys_category: str(b.category, 10) || "其他", ladys_payer: owner(b.payer),
    ladys_note: str(b.note, 60), ladys_flow: b.flow === "in" ? "in" : "out",
  };
}

function ladysNoteRow(b: any) {
  const kind = ["goal", "daily"].includes(b.kind) ? b.kind : "todo";
  return {
    ladys_content: str(b.content, 120) || bad("BAD_CONTENT"),
    ladys_kind: kind,
    ladys_owner: owner(b.owner),
    // 每日待辦:打勾只算今天(ladys_done_date = 今天),隔天自動回到未完成
    ladys_done: kind === "daily" ? false : b.done === true,
    ladys_done_date: kind === "daily" && b.done === true ? ladysTodayTaipei() : null,
  };
}

function ladysReceivableRow(b: any) {
  const amount = Math.round(Number(b.amount));
  if (!Number.isFinite(amount) || amount <= 0 || amount >= 100_000_000) bad("BAD_AMOUNT");
  return { ladys_party: str(b.party, 10) || bad("BAD_PARTY"), ladys_amount: amount, ladys_owner: owner(b.owner) };
}

// 標記已收款:先把狀態從 open 改掉(搶到才寫入),再記一筆收入;連按兩次不會重複
async function ladysReceive(id: unknown) {
  if (!isUuid(id)) bad("BAD_ID");
  const [r] = await ladysUpdate("ladys_receivables", `id=eq.${id}&ladys_deleted=eq.false&ladys_status=eq.open`,
    { ladys_status: "received", ladys_received_at: now(), ladys_updated_at: now() });
  if (!r) bad("NOT_FOUND");
  await ladysInsert("ladys_expenses", {
    ladys_date: ladysTodayTaipei(), ladys_amount: r.ladys_amount, ladys_category: "其他", ladys_payer: r.ladys_owner,
    ladys_note: `應收:${r.ladys_party}`, ladys_flow: "in", ladys_source: "manual",
  }, "return=minimal");
  return r;
}

// 拍片進度表(行銷 / 剪片 / LadyS 共用,見 .claude/skills/video-sync):LIFF 的修改一律記為 user;
// 排了日期且狀態是「腳本完成」→ 自動推到「待拍攝」
const SHOOT_STATUS = ["構想", "待寫腳本", "腳本完成", "待拍攝", "已拍攝", "剪輯中", "剪完待審", "已上片", "暫停"];
function ladysShootRow(b: any) {
  if (b.date && !isYmd(b.date)) bad("BAD_DATE");
  const status = SHOOT_STATUS.includes(b.status) ? b.status : "構想";
  return {
    ladys_date: b.date || null, ladys_time: isHm(b.time) ? b.time : "", ladys_owner: owner(b.owner),
    ladys_topic: str(b.topic, 40) || bad("BAD_TOPIC"), ladys_content: str(b.content, 1000), ladys_prep: str(b.prep, 300),
    ladys_status: b.date && status === "腳本完成" ? "待拍攝" : status, ladys_next_step: str(b.next_step, 100),
    ladys_content_ai: false, ladys_updated_by: "user",
  };
}

const LIFE_KINDS = ["period_start", "period_end", "health", "other"];
function ladysLifeRow(b: any) {
  if (!isYmd(b.date)) bad("BAD_DATE");
  const kind = LIFE_KINDS.includes(b.kind) ? b.kind : "other";
  const content = str(b.content, 120) || (kind === "period_start" ? "經期開始" : kind === "period_end" ? "經期結束" : bad("BAD_CONTENT"));
  return { ladys_date: b.date, ladys_kind: kind, ladys_content: content, ladys_owner: kind.startsWith("period") ? "wife" : owner(b.owner) };
}

// 小孩每日完成事項(哥哥 / 弟弟)
function ladysKidRow(b: any) {
  if (!isYmd(b.date)) bad("BAD_DATE");
  if (!["elder", "younger"].includes(b.child)) bad("BAD_CHILD");
  return { ladys_date: b.date, ladys_child: b.child, ladys_content: str(b.content, 120) || bad("BAD_CONTENT") };
}

// 長期記憶(老公 / 老婆 / 兩個自訂主題);LIFF 新增、修改或把「待確認」按成記住,一律存成 active
function ladysMemoryRow(b: any) {
  const content = str(b.content, LADYS_MEM_LEN) || bad("BAD_CONTENT");
  if (ladysMemSecret(content)) bad("SECRET");
  return { ladys_topic: str(b.topic, 8) || bad("BAD_TOPIC"), ladys_content: content, ladys_status: "active" };
}

const TABLES: Record<string, [string, (b: any) => Record<string, unknown>]> = {
  event: ["ladys_events", ladysEventRow],
  expense: ["ladys_expenses", ladysExpenseRow],
  note: ["ladys_notes", ladysNoteRow],
  life: ["ladys_life", ladysLifeRow],
  receivable: ["ladys_receivables", ladysReceivableRow],
  shoot: ["ladys_shoots", ladysShootRow],
  kid: ["ladys_kid_logs", ladysKidRow],
  memory: ["ladys_memories", ladysMemoryRow],
};

async function ladysSave(kind: string, b: any) {
  const [table, toRow] = TABLES[kind] ?? bad("BAD_KIND");
  const row = { ...toRow(b), ladys_updated_at: now() };
  if (b.id) {
    if (!isUuid(b.id)) bad("BAD_ID");
    const [r] = await ladysUpdate(table, `id=eq.${b.id}&ladys_deleted=eq.false`, row);
    return r ?? bad("NOT_FOUND");
  }
  const [r] = await ladysInsert(table, { ...row, ladys_source: "manual" });
  return r;
}

async function ladysDelete(kind: string, id: unknown) {
  const [table] = TABLES[kind] ?? bad("BAD_KIND");
  if (!isUuid(id)) bad("BAD_ID");
  await ladysUpdate(table, `id=eq.${id}`, { ladys_deleted: true, ladys_updated_at: now() });
}

async function ladysSaveSettings(b: any) {
  const patch: Record<string, unknown> = { ladys_updated_at: now() };
  if (["butler", "secretary", "buddy", "custom"].includes(b.persona)) patch.ladys_persona = b.persona;
  if (b.persona_custom !== undefined) patch.ladys_persona_custom = str(b.persona_custom, 200);
  if (isHm(b.morning_time)) patch.ladys_morning_time = b.morning_time;
  if (isHm(b.nightly_time)) patch.ladys_nightly_time = b.nightly_time;
  if (isHm(b.workout_time)) patch.ladys_workout_time = b.workout_time;
  if (isHm(b.shoot_time)) patch.ladys_shoot_time = b.shoot_time;
  if (b.shoot_dir_husband !== undefined) patch.ladys_shoot_dir_husband = str(b.shoot_dir_husband, 60) || "LINE 個人 AI 秘書設定與教學";
  if (b.shoot_dir_wife !== undefined) patch.ladys_shoot_dir_wife = str(b.shoot_dir_wife, 60) || "銅鑼浴";
  if (b.gcal_calendar_id !== undefined) {
    const id = str(b.gcal_calendar_id, 200);
    if (id && !/^[\w.+-]+@[\w.-]+$/.test(id)) bad("BAD_CALENDAR_ID");
    patch.ladys_gcal_calendar_id = id || null;
  }
  if (Array.isArray(b.anniv_remind_days)) {
    const days = [...new Set(b.anniv_remind_days.map(Number).filter((n: number) => Number.isInteger(n) && n >= 0 && n <= 60))].slice(0, 5);
    patch.ladys_anniv_remind_days = days;
  }
  if (b.period_remind_days !== undefined) {
    const n = Number(b.period_remind_days);
    if (Number.isInteger(n) && n >= 0 && n <= 14) patch.ladys_period_remind_days = n;
  }
  if (["wife", "both", "off"].includes(b.period_remind_to)) patch.ladys_period_remind_to = b.period_remind_to;
  if (Array.isArray(b.mem_topics)) {
    const t = b.mem_topics.map((x: unknown) => str(x, 8)).slice(0, 2);
    if (t.length !== 2 || t.some((x: string) => !x || x === "老公" || x === "老婆") || t[0] === t[1]) bad("BAD_TOPICS");
    patch.ladys_mem_topics = t;
  }
  for (const k of ["push_empty", "extract_events", "extract_expenses", "extract_notes", "gcal_enabled", "workout_enabled", "shoot_enabled", "morning_voice"]) {
    if (typeof b[k] === "boolean") patch[`ladys_${k}`] = b[k];
  }
  await ladysUpdate("ladys_settings", "id=eq.1", patch);
}

async function ladysSaveMember(b: any) {
  if (typeof b.uid !== "string" || !/^U[0-9a-f]{32}$/.test(b.uid)) bad("BAD_ID");
  const patch: Record<string, unknown> = {};
  if (b.name !== undefined) patch.ladys_name = str(b.name, 20) || "成員";
  if (b.role === "husband" || b.role === "wife") patch.ladys_role = b.role;
  if (b.emoji !== undefined) patch.ladys_emoji = str(b.emoji, 4) || "🙂";
  const [r] = await ladysUpdate("ladys_members", `ladys_line_uid=eq.${b.uid}`, patch);
  return r ?? bad("NOT_FOUND");
}

// 解除工作群:移出名單並讓 LadyS 退出該群組(待整理的原文一併刪除)
async function ladysUnbindWork(id: unknown) {
  if (typeof id !== "string" || !/^C[0-9a-f]{32}$/.test(id)) bad("BAD_ID");
  const s = await ladysSettings();
  const list: string[] = (s.ladys_work_group_ids ?? []).filter((g: string) => g !== id);
  await ladysUpdate("ladys_settings", "id=eq.1", { ladys_work_group_ids: list, ladys_updated_at: now() });
  await ladysDeleteWhere("ladys_messages", `ladys_group_id=eq.${id}`);
  let left = true;
  try { await ladysLine(`group/${id}/leave`); } catch { left = false; }
  return { left };
}

// 行程異動後順手同步 Google;失敗不影響儲存,只回報錯誤
async function ladysGcalSafe() {
  try { return await ladysGcalSweep(); } catch (e) { return { synced: 0, deleted: 0, errors: [String(e instanceof Error ? e.message : e).slice(0, 160)] }; }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "METHOD" }, 405);
  let body: any;
  try { body = await req.json(); } catch { return json({ error: "BAD_JSON" }, 400); }

  let uid: string;
  try { uid = await ladysVerify(String(body?.idToken ?? "")); } catch (e) {
    console.error("ladys-api auth", e instanceof Error ? e.message : e);
    return json({ error: "UNAUTHORIZED" }, 401);
  }
  try {
    const [m] = await ladysSelect("ladys_members", `ladys_line_uid=eq.${encodeURIComponent(uid)}&select=ladys_line_uid`);
    if (!m && uid !== LADYS_OWNER_UID) return json({ error: "NOT_MEMBER" }, 403);

    const a = String(body.action ?? "");
    if (a === "load") return json(await ladysLoad(uid));
    if (a === "save") {
      const row = await ladysSave(body.kind, body.data ?? {});
      if (body.kind === "memory" && row?.ladys_topic) await ladysMemTrim(row.ladys_topic);
      return json({ ok: true, row, gcal: body.kind === "event" ? await ladysGcalSafe() : null });
    }
    if (a === "delete") {
      await ladysDelete(body.kind, body.id);
      return json({ ok: true, gcal: body.kind === "event" ? await ladysGcalSafe() : null });
    }
    if (a === "settings") { await ladysSaveSettings(body.data ?? {}); return json({ ok: true, gcal: await ladysGcalSafe() }); }
    if (a === "receive") return json({ ok: true, row: await ladysReceive(body.id) });
    if (a === "member") return json({ ok: true, row: await ladysSaveMember(body.data ?? {}) });
    if (a === "unbindWork") return json({ ok: true, ...(await ladysUnbindWork(body.id)) });
    return json({ error: "BAD_ACTION" }, 400);
  } catch (e) {
    if (e instanceof LadysBad) return json({ error: e.message }, 400);
    console.error("ladys-api", e instanceof Error ? e.message : e);
    return json({ error: "SERVER" }, 500);
  }
});
