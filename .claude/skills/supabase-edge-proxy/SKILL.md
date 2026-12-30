---
name: supabase-edge-proxy
description: 當網頁 app 需要呼叫 Anthropic API 或其他需要金鑰的外部 API 時使用。透過 Supabase Edge Function 作為 proxy,金鑰只存在 Edge Function secrets,絕不放前端。
---

# Supabase Edge Function API Proxy 模式

## 核心原則

- API key 只存 Supabase Edge Function secrets,**永不**出現在前端程式碼或 GitHub repo
- 前端用 fetch 呼叫 Edge Function,Edge Function 轉發到外部 API
- 所有 table 名稱依專案加前綴(例如 `sb_`),避免共用專案 `<SUPABASE_PROJECT_REF>` 內的衝突

## 建立流程

1. 建立 Edge Function:
   ```powershell
   supabase functions new <function名稱>
   ```

2. Edge Function 範本(含 CORS,GitHub Pages 必須):
   ```typescript
   const corsHeaders = {
     "Access-Control-Allow-Origin": "*",
     "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
   };

   Deno.serve(async (req) => {
     if (req.method === "OPTIONS") {
       return new Response("ok", { headers: corsHeaders });
     }
     const body = await req.json();
     const response = await fetch("https://api.anthropic.com/v1/messages", {
       method: "POST",
       headers: {
         "Content-Type": "application/json",
         "x-api-key": Deno.env.get("ANTHROPIC_API_KEY")!,
         "anthropic-version": "2023-06-01",
       },
       body: JSON.stringify(body),
     });
     const data = await response.json();
     return new Response(JSON.stringify(data), {
       headers: { ...corsHeaders, "Content-Type": "application/json" },
     });
   });
   ```

3. 設定 secret:
   ```powershell
   supabase secrets set ANTHROPIC_API_KEY=<金鑰>
   ```

4. 部署:
   ```powershell
   supabase functions deploy <function名稱>
   ```

5. 前端呼叫:
   ```javascript
   const res = await fetch("https://<SUPABASE_PROJECT_REF>.supabase.co/functions/v1/<function名稱>", {
     method: "POST",
     headers: { "Content-Type": "application/json" },
     body: JSON.stringify({ /* payload */ }),
   });
   ```

## 常見坑

- 忘記處理 OPTIONS preflight → 瀏覽器 CORS 錯誤
- 圖片上傳給 Vision API 前先壓縮:800px、JPEG 75%,避免 payload 過大
- Supabase join 查詢限制 → 改用兩次查詢 + 前端過濾

## 雲端環境做法

- 雲端通常沒有 Supabase CLI,也不要把 access token 貼進對話。改用 Supabase 連接器:先 `get_edge_function` 看線上版本,再 `deploy_edge_function`
- 部署屬於上線動作,**先說明內容、等使用者同意再執行**
- 設定 secret(步驟 3)由使用者自己在 Supabase Dashboard → Edge Functions → Secrets 填;對話和 repo 只寫名稱,不寫值
- 沒有連接器就只交付程式碼,由使用者在本機部署
