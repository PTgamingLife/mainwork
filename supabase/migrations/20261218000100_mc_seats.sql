-- Muse 課（12/24）選位：專用座位表與 RPC。照 aisec 版複製，不動 aisec_ 表。上架時才執行。
create table if not exists public.mc_seats (
  mc_seat_no smallint primary key check (mc_seat_no between 1 and 15),
  mc_animal text not null unique,
  mc_name text not null,
  mc_phone text not null unique,
  mc_pin_hash text not null,
  mc_fail_count smallint not null default 0,
  mc_created_at timestamptz not null default now()
);
alter table public.mc_seats enable row level security;
revoke all on public.mc_seats from anon, authenticated;

create or replace function public.mc_get_seats()
returns table(seat_no smallint, animal text, name text)
language sql security definer set search_path to 'public'
as $$ select mc_seat_no, mc_animal, mc_name from public.mc_seats order by mc_seat_no; $$;

create or replace function public.mc_book(p_seat integer, p_animal text, p_name text, p_phone text, p_pin text)
returns text language plpgsql security definer set search_path to 'public', 'extensions'
as $$
declare v_name text := btrim(coalesce(p_name, ''));
begin
  if p_seat is null or p_seat not between 1 and 15 then return 'bad_seat'; end if;
  if p_animal is null or p_animal not in ('cat','dog','rabbit','bear','panda','penguin','fox','owl','tiger','pig','frog','koala','chick','mouse','sheep') then return 'bad_animal'; end if;
  if char_length(v_name) not between 1 and 20 then return 'bad_name'; end if;
  if p_phone is null or p_phone !~ '^09[0-9]{8}$' then return 'bad_phone'; end if;
  if p_pin is null or p_pin !~ '^[0-9]{4}$' then return 'bad_pin'; end if;
  if exists (select 1 from public.mc_seats where mc_seat_no = p_seat) then return 'seat_taken'; end if;
  if exists (select 1 from public.mc_seats where mc_animal = p_animal) then return 'animal_taken'; end if;
  if exists (select 1 from public.mc_seats where mc_phone = p_phone) then return 'phone_used'; end if;
  insert into public.mc_seats (mc_seat_no, mc_animal, mc_name, mc_phone, mc_pin_hash)
  values (p_seat, p_animal, v_name, p_phone, crypt(p_pin, gen_salt('bf')));
  return 'ok';
exception when unique_violation then
  return 'taken';
end; $$;

create or replace function public.mc_cancel(p_seat integer, p_pin text)
returns text language plpgsql security definer set search_path to 'public', 'extensions'
as $$
declare r public.mc_seats%rowtype;
begin
  select * into r from public.mc_seats where mc_seat_no = p_seat for update;
  if not found then return 'empty'; end if;
  if r.mc_fail_count >= 5 then return 'locked'; end if;
  if p_pin is null or p_pin !~ '^[0-9]{4}$' or crypt(p_pin, r.mc_pin_hash) <> r.mc_pin_hash then
    update public.mc_seats set mc_fail_count = mc_fail_count + 1 where mc_seat_no = p_seat;
    return case when r.mc_fail_count + 1 >= 5 then 'locked' else 'wrong_pin' end;
  end if;
  delete from public.mc_seats where mc_seat_no = p_seat;
  return 'ok';
end; $$;

grant execute on function public.mc_get_seats(), public.mc_book(integer,text,text,text,text), public.mc_cancel(integer,text) to anon, authenticated;
