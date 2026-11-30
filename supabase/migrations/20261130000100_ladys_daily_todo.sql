-- LadyS 每日待辦:ladys_notes 多一種 kind = 'daily'(每天重複,跟早安卡一起推)
-- 每日待辦的「今天做完」記在 ladys_done_date(台北日期),隔天自動變回未完成;ladys_done 維持 false
alter table public.ladys_notes drop constraint if exists ladys_notes_ladys_kind_check;
alter table public.ladys_notes add constraint ladys_notes_ladys_kind_check
  check (ladys_kind in ('goal', 'todo', 'daily', 'shopping', 'memo'));
alter table public.ladys_notes add column if not exists ladys_done_date date;
