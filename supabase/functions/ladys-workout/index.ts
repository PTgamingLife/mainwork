// LadyS — 傍晚運動提醒(pg_cron → ladys_tick() → 這裡)
//   supabase functions deploy ladys-workout --no-verify-jwt
// 2026-11-30 起運動卡改成跟晚間整理卡一起推(見 ladys-nightly + _shared/ladys-workout-cards.ts),省 LINE 推播額度。
// 這支保留給排程呼叫,只記一筆 skipped,不推播。
import { ladysCheckCronKey, ladysClaimRun, ladysFinishRun, ladysJson, ladysTodayTaipei } from "../_shared/ladys.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return ladysJson({ error: "METHOD" }, 405);
  if (!(await ladysCheckCronKey(req))) return ladysJson({ error: "UNAUTHORIZED" }, 401);
  let runDate = ladysTodayTaipei();
  try { const b = await req.json(); if (/^\d{4}-\d{2}-\d{2}$/.test(b?.run_date ?? "")) runDate = b.run_date; } catch { /* 用今天 */ }
  const runId = await ladysClaimRun("workout", runDate);
  if (!runId) return ladysJson({ ok: true, skipped: "already_ran" });
  await ladysFinishRun(runId, "skipped", { reason: "merged_into_nightly" });
  return ladysJson({ ok: true, skipped: "merged_into_nightly" });
});
