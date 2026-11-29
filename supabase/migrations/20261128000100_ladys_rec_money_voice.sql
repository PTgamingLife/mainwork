-- LadyS:錄音記帳(待確認區新增 receivable)+ 早晨語音(開關 + 公開語音 bucket)
alter table public.ladys_pending drop constraint if exists ladys_pending_ladys_kind_check;
alter table public.ladys_pending add constraint ladys_pending_ladys_kind_check
  check (ladys_kind in ('event', 'todo', 'expense', 'event_note', 'receivable'));

alter table public.ladys_settings add column if not exists ladys_morning_voice boolean not null default true;

-- 早晨語音 MP3(檔名隨機 UUID、只收 audio/mpeg、上限 2MB;每天上傳新檔後刪舊檔)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ladys_voice', 'ladys_voice', true, 2097152, array['audio/mpeg'])
on conflict (id) do update set public = true, file_size_limit = 2097152, allowed_mime_types = array['audio/mpeg'];
