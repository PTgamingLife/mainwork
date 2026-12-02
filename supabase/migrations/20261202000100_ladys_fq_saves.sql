-- LadyS 專注試煉(ladys/focus/):每位成員一份遊戲存檔
-- 只由 ladys-fq-api(service role)讀寫;前端不直接存取
create table if not exists public.ladys_fq_saves (
  ladys_line_uid      text primary key,
  ladys_fq_state      jsonb not null,
  ladys_fq_updated_at timestamptz not null default now()
);
alter table public.ladys_fq_saves enable row level security;
