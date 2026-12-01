// LadyS — 早上推播(pg_cron → ladys_tick() → 這裡)
//   supabase functions deploy ladys-morning --no-verify-jwt
// 推「今天 + 明天」行程(含每年重複的紀念日)與紀念日倒數到綁定群組;今天沒行程時依設定推「今天沒有安排」。
// 經期預測提醒不進群組,改用一對一私訊(依設定:老婆 / 兩人 / 關閉)。
// 每日待辦(ladys_notes kind=daily)放在卡片【🔁 今日待辦】並進 AI 講稿。
// 家庭記憶(_shared/ladys-memory.ts)只當講稿背景。
// 英文單字卡(_shared/ladys-words.ts):跟昨晚同一組,附在同一次 push。
// AI 講稿(開場一句 + 今日重點 + 鼓勵)與卡通感語音見 _shared/ladys-voice.ts;AI 或語音失敗就退回原本的卡片。

import {
  ladysAddDays, ladysCard, ladysCheckCronKey, ladysClaimRun, ladysDayLabel, ladysEventLine,
  ladysEventsBetween, ladysFinishRun, ladysGroupByDay, ladysJson, ladysPush,
  ladysSelect, ladysSettings, ladysTodayTaipei,
} from "../_shared/ladys.ts";
import {
  ladysAnniversaryReminders, ladysDaysBetween, ladysExpandYearly, ladysLoadPeriodStats, ladysYearlyEvents,
} from "../_shared/ladys-life.ts";
import { type LadysScript, ladysMorningScript, ladysMorningVoice } from "../_shared/ladys-voice.ts";
import { ladysWordsCarousel, ladysWordsFor } from "../_shared/ladys-words.ts";
import { ladysMemRecall } from "../_shared/ladys-memory.ts";

const LADYS_GREETING: Record<string, string> = {
  butler: "早安 ☀️ 今天也要好好照顧自己喔",
  secretary: "早安,今日行程如下",
  buddy: "早安啊兩位 😎 今天的任務來囉",
  custom: "早安 ☀️",
};

// 經期預測:預測日前 N 天,一對一私訊提醒(不進群組);回傳送出的人數
async function ladysPeriodRemind(settings: any, today: string): Promise<number> {
  const to = settings.ladys_period_remind_to ?? "both";
  if (to === "off") return 0;
  const stats = await ladysLoadPeriodStats();
  if (!stats.next || ladysDaysBetween(today, stats.next) !== Number(settings.ladys_period_remind_days ?? 2)) return 0;
  const members = await ladysSelect("ladys_members", "select=ladys_line_uid,ladys_role");
  const targets = members.filter((m: any) => to === "both" || m.ladys_role === "wife");
  const card = ladysCard("🌸 貼心提醒", [
    `預計 ${ladysDayLabel(stats.next)} 生理期報到`,
    `平均週期 ${stats.avg} 天(依最近紀錄推算)`,
    "記得準備好用品,這幾天多休息、多喝溫水 ☕",
  ], { view: "calendar" });
  for (const m of targets) await ladysPush(m.ladys_line_uid, [card]);
  return targets.length;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return ladysJson({ error: "METHOD" }, 405);
  if (!(await ladysCheckCronKey(req))) return ladysJson({ error: "UNAUTHORIZED" }, 401);
  let runDate = ladysTodayTaipei(), dryRun = false, wordsOnly = false;
  try { const b = await req.json(); dryRun = b?.dry_run === true; wordsOnly = b?.words === true; if (/^\d{4}-\d{2}-\d{2}$/.test(b?.run_date ?? "")) runDate = b.run_date; } catch { /* 用今天 */ }

  // 測試:只產講稿與語音、回傳結果,不推播、不記執行紀錄
  if (dryRun) {
    try {
      if (wordsOnly) {
        const t0 = Date.now();
        const rows = await ladysWordsFor(runDate);
        return ladysJson({ ok: true, words: rows, build_ms: Date.now() - t0, card: ladysWordsCarousel(rows) });
      }
      const evs = await ladysEventsBetween(runDate, ladysAddDays(runDate, 2));
      const script = await ladysMorningScript([`【今天 ${ladysDayLabel(runDate)}】`, ...evs.map(ladysEventLine)].join("\n") || "(今天沒有安排)");
      const t0 = Date.now();
      const voice = await ladysMorningVoice(script.say);
      return ladysJson({ ok: true, script, voice, voice_build_ms: Date.now() - t0 });
    } catch (e) { return ladysJson({ error: String(e instanceof Error ? e.message : e).slice(0, 300) }, 500); }
  }

  const runId = await ladysClaimRun("morning", runDate);
  if (!runId) return ladysJson({ ok: true, skipped: "already_ran" });
  try {
    const settings = await ladysSettings();
    if (!settings.ladys_group_id) throw new Error("NO_GROUP");
    // 單字卡先開始做(通常昨晚已產好,只是讀取);失敗就不附
    const wordsP = ladysWordsFor(runDate).then(ladysWordsCarousel)
      .catch((e) => { console.error("ladys morning words", e instanceof Error ? e.message : e); return null; });
    const tomorrow = ladysAddDays(runDate, 1);
    const yearly = await ladysYearlyEvents();
    const byDay = ladysGroupByDay([
      ...(await ladysEventsBetween(runDate, ladysAddDays(runDate, 2))),
      ...ladysExpandYearly(yearly, runDate, ladysAddDays(runDate, 2)),
    ].sort((a, b) => a.ladys_start_at.localeCompare(b.ladys_start_at)));
    const remindDays: number[] = Array.isArray(settings.ladys_anniv_remind_days) ? settings.ladys_anniv_remind_days : [7, 0];
    const annivLines = ladysAnniversaryReminders(yearly, runDate, remindDays);
    const periodSent = await ladysPeriodRemind(settings, runDate);
    const todayList = byDay.get(runDate) ?? [];
    const tomorrowList = byDay.get(tomorrow) ?? [];

    if (!todayList.length && !annivLines.length && !settings.ladys_push_empty) {
      await ladysFinishRun(runId, "skipped", { reason: "empty", periodSent });
      return ladysJson({ ok: true, skipped: "empty" });
    }
    // 每日待辦(每天重複):今天還沒打勾的都列出來
    const daily = await ladysSelect("ladys_notes",
      `ladys_deleted=eq.false&ladys_kind=eq.daily&or=(ladys_done_date.is.null,ladys_done_date.neq.${runDate})&order=ladys_created_at.asc&limit=10&select=ladys_content`)
      .catch((e) => { console.error("ladys morning daily", e instanceof Error ? e.message : e); return []; });
    const schedule = [
      `【今天 ${ladysDayLabel(runDate)}】`,
      ...(todayList.length ? todayList.map(ladysEventLine) : ["今天沒有安排 🌿"]),
      ...(tomorrowList.length ? [`【明天 ${ladysDayLabel(tomorrow)}】`, ...tomorrowList.map(ladysEventLine)] : []),
      ...(annivLines.length ? ["【紀念日倒數】", ...annivLines] : []),
      ...(daily.length ? ["【🔁 今日待辦】", ...daily.map((t: any) => `□ ${t.ladys_content}`)] : []),
    ];
    // AI 講稿:失敗就用原本的問候語
    let script: LadysScript | null = null, aiErr = "";
    try {
      const todos = await ladysSelect("ladys_notes", "ladys_deleted=eq.false&ladys_done=eq.false&ladys_kind=eq.todo&order=ladys_created_at.desc&limit=10&select=ladys_content");
      const mem = await ladysMemRecall(settings).catch(() => []);
      script = await ladysMorningScript([...schedule, "【未完成待辦】", ...(todos.length ? todos.map((t: any) => `・${t.ladys_content}`) : ["(無)"]),
        ...(mem.length ? ["【家庭記憶(背景,只在跟今天行程有關時才提)】", ...mem.slice(0, 60)] : [])].join("\n"));
    } catch (e) { aiErr = String(e instanceof Error ? e.message : e).slice(0, 160); }
    const lines = [
      script?.headline || (LADYS_GREETING[settings.ladys_persona] ?? LADYS_GREETING.butler),
      ...schedule,
      ...(script?.points.length ? ["【今日重點】", ...script.points.map((p) => `・${p}`)] : []),
      ...(script?.cheer ? [`💪 ${script.cheer}`] : []),
    ];
    const card = ladysCard("今日行程", lines, { view: "calendar" }, { hero: "morning" });
    // 語音:任何一步失敗就只送卡片;卡片 + 語音同一次 push 算一則
    let voice: any = null, voiceErr = "";
    if (script?.say && settings.ladys_morning_voice !== false) {
      try { voice = await ladysMorningVoice(script.say); } catch (e) { voiceErr = String(e instanceof Error ? e.message : e).slice(0, 160); }
    }
    let words = await wordsP;
    const extras = [...(voice ? [voice] : []), ...(words ? [words] : [])];
    try { await ladysPush(settings.ladys_group_id, [card, ...extras]); } catch (e) {
      if (!extras.length) throw e;
      voiceErr = `PUSH:${String(e instanceof Error ? e.message : e).slice(0, 120)}`;
      voice = null; words = null;
      await ladysPush(settings.ladys_group_id, [card]);
    }
    if (aiErr || voiceErr) console.error("ladys morning voice", aiErr, voiceErr);
    await ladysFinishRun(runId, "done", { today: todayList.length, tomorrow: tomorrowList.length, anniv: annivLines.length, daily: daily.length, periodSent,
      voice: !!voice, words: !!words, voice_ms: voice?.duration ?? 0, ai_error: aiErr || undefined, voice_error: voiceErr || undefined });
    return ladysJson({ ok: true, today: todayList.length, tomorrow: tomorrowList.length });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("ladys morning error", msg);
    await ladysFinishRun(runId, "error", { error: msg.slice(0, 300) });
    return ladysJson({ error: msg.slice(0, 200) }, 500);
  }
});
