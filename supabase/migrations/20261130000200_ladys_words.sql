-- LadyS 每日英文單字卡:每天 3 個字(idx 0~2),前一天晚間整理與當天早安卡各推一次
create table if not exists public.ladys_words (
  id                uuid primary key default gen_random_uuid(),
  ladys_date        date not null,
  ladys_idx         smallint not null check (ladys_idx between 0 and 9),
  ladys_level       text not null default 'kid' check (ladys_level in ('kid', 'adult')),
  ladys_word        text not null check (char_length(ladys_word) between 1 and 30),
  ladys_phonetic    text not null default '',
  ladys_pos         text not null default '',
  ladys_zh          text not null default '',
  ladys_example     text not null default '',
  ladys_example_zh  text not null default '',
  ladys_img_url     text,
  ladys_audio_url   text,
  ladys_audio_ms    integer not null default 0,
  ladys_created_at  timestamptz not null default now(),
  unique (ladys_date, ladys_idx)
);
alter table public.ladys_words enable row level security;
revoke all on public.ladys_words from anon, authenticated;

-- 單字示意圖 PNG + 發音 MP3(公開讀取,只收這兩種格式,上限 2MB)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ladys_words', 'ladys_words', true, 2097152, array['image/png', 'audio/mpeg'])
on conflict (id) do update set public = true, file_size_limit = 2097152, allowed_mime_types = array['image/png', 'audio/mpeg'];
