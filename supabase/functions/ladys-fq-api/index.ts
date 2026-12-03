// LadyS 專注試煉 — 雲端存檔(ladys/focus/ 前端專用)
//   supabase functions deploy ladys-fq-api --no-verify-jwt
// 每次請求帶 LadyS LIFF ID token → 向 LINE 驗證 → 只放行帳號擁有者與 ladys_members
// action: load → { state } ;save { state } → { ok }
// 自成一檔(不 import _shared),部署時只需這一個檔案

const LADYS_LIFF_CHANNEL_ID = "2012319360"; // 與 ladys-api 相同
const LADYS_OWNER_UID = "U55b426b2cefa9787c9c23c97b45963fe"; // 與 ladys-api 相同
const LADYS_FQ_MAX_BYTES = 100_000;
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const sbHeaders = (prefer = "") => ({
  apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, "Content-Type": "application/json",
  ...(prefer ? { Prefer: prefer } : {}),
});

async function ladysSelect(table: string, query: string): Promise<any[]> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${query}`, { headers: sbHeaders() });
  if (!res.ok) throw new Error(`SB_SELECT_${table}_${res.status}`);
  return await res.json();
}

async function ladysUpsertSave(uid: string, state: unknown) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/ladys_fq_saves?on_conflict=ladys_line_uid`, {
    method: "POST", headers: sbHeaders("resolution=merge-duplicates,return=minimal"),
    body: JSON.stringify({ ladys_line_uid: uid, ladys_fq_state: state, ladys_fq_updated_at: new Date().toISOString() }),
  });
  if (!res.ok) throw new Error(`SB_UPSERT_${res.status}`);
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

async function ladysFqVerify(idToken: string): Promise<string> {
  if (!idToken) throw new Error("NO_ID_TOKEN");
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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "METHOD" }, 405);
  let body: any;
  try { body = await req.json(); } catch { return json({ error: "BAD_JSON" }, 400); }

  let uid: string;
  try { uid = await ladysFqVerify(String(body?.idToken ?? "")); } catch (e) {
    console.error("ladys-fq-api auth", e instanceof Error ? e.message : e);
    return json({ error: "UNAUTHORIZED" }, 401);
  }
  try {
    const [m] = await ladysSelect("ladys_members", `ladys_line_uid=eq.${encodeURIComponent(uid)}&select=ladys_line_uid`);
    if (!m && uid !== LADYS_OWNER_UID) return json({ error: "NOT_MEMBER" }, 403);

    const a = String(body.action ?? "");
    if (a === "load") {
      const [row] = await ladysSelect("ladys_fq_saves", `ladys_line_uid=eq.${encodeURIComponent(uid)}&select=ladys_fq_state`);
      return json({ state: row?.ladys_fq_state ?? null });
    }
    if (a === "save") {
      const s = body.state;
      if (!s || typeof s !== "object" || !s.fq_levels || !Array.isArray(s.fq_unlocked)) return json({ error: "BAD_STATE" }, 400);
      if (JSON.stringify(s).length > LADYS_FQ_MAX_BYTES) return json({ error: "TOO_LARGE" }, 400);
      await ladysUpsertSave(uid, s);
      return json({ ok: true });
    }
    return json({ error: "BAD_ACTION" }, 400);
  } catch (e) {
    console.error("ladys-fq-api", e);
    return json({ error: "SERVER" }, 500);
  }
});
