-- LadyS:馬斯克每日語錄(ladys-musk 每天 08:00 搜尋 → 翻譯 → 推播到主人一對一)
-- 記錄送過的發言,避免重送;只給 service role(RLS 開、無 policy)
create table if not exists public.ladys_musk_quotes (
  id bigint generated always as identity primary key,
  ladys_key text not null unique,            -- 原文正規化後前 80 字,去重用
  ladys_quote text not null check (char_length(ladys_quote) <= 600),
  ladys_zh text not null check (char_length(ladys_zh) <= 400),
  ladys_context text not null default '' check (char_length(ladys_context) <= 200),
  ladys_said_on date,
  ladys_url text not null default '' check (char_length(ladys_url) <= 500),
  ladys_sent_at timestamptz not null default now()
);
alter table public.ladys_musk_quotes enable row level security;

-- 排程(台北 08:00 = UTC 00:00):
--   select cron.schedule('ladys-musk', '0 0 * * *', $$ select net.http_post(
--     url := 'https://hhcubvixldieuwdeqnwc.supabase.co/functions/v1/ladys-musk',
--     headers := jsonb_build_object('content-type','application/json','x-ladys-key',(select ladys_token from public.ladys_push_auth where id = 1)),
--     body := '{}'::jsonb, timeout_milliseconds := 300000) $$);
