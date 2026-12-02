-- LadyS 長期記憶:四格(老公、老婆 + 兩個自訂主題),每格最多 30 條、每條 60 字;pending = 等家庭群組按「記住 / 不要」
create table if not exists public.ladys_memories (
  id                uuid primary key default gen_random_uuid(),
  ladys_topic       text not null check (char_length(ladys_topic) between 1 and 8),
  ladys_content     text not null check (char_length(ladys_content) between 1 and 60),
  ladys_status      text not null default 'active' check (ladys_status in ('active', 'pending')),
  ladys_source      text not null default 'ai' check (ladys_source in ('ai', 'manual')),
  ladys_deleted     boolean not null default false,
  ladys_created_at  timestamptz not null default now(),
  ladys_updated_at  timestamptz not null default now()
);
create index if not exists ladys_memories_topic_idx on public.ladys_memories (ladys_topic, ladys_created_at) where not ladys_deleted;
alter table public.ladys_memories enable row level security;
revoke all on public.ladys_memories from anon, authenticated;
-- 兩個自訂主題(老公、老婆固定)
alter table public.ladys_settings add column if not exists ladys_mem_topics text[] not null default array['小孩', '工作'];
