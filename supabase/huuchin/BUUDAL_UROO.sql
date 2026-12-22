-- ============================================================================
-- ЭРХЭС ЗОЧИД БУУДАЛ: Өрөө (1–27) ба урамшууллын онооны SQL (007 + 008 нэг дор)
-- Supabase → SQL Editor → New query → бүгдийг буулгаад Run.
-- Хэдэн ч удаа ажиллуулсан алдаагүй, өгөгдөл устгахгүй.
-- Анхаар: orders хүснэгт (schema.sql) байх ёстой (100 оноо хүрэхэд мэдэгдэл явуулахад хэрэгтэй).
--          Бүх зүйлийг эхнээс нь хийх бол BUGD_NEG_DOR.sql-ийг ажиллуулна (энэ файл дотор нь орсон).
-- ============================================================================

-- 0. Хуучин (өмнөх хувилбарын) буудлын функцуудыг устгана: төрөл нь өөр байвал "cannot change return type" алдаа гардаг.
--    Хүснэгт, өгөгдөлд хүрэхгүй. Функцууд доор шинээр үүснэ.
do $$
declare f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('check_in', 'check_out', 'add_stay_points', 'redeem_points', 'set_loyalty', '_loyalty_add', '_loyalty_notify')
  loop
    execute 'drop function ' || f || ' cascade';
  end loop;
end $$;

-- 007: Зочид буудал — 27 өрөө (сул/хүнтэй) ба урамшууллын оноо
-- Supabase → SQL Editor дээр нэг удаа ажиллуулна (дахин ажиллуулсан ч алдаагүй). 003_push.sql-ийн дараа.
--
-- Дүрэм:
--   * Ажилтан админ самбараас сул (ногоон) өрөөнд зочин оруулахдаа утасны дугаарыг бичнэ →
--     өрөө "хүнтэй" (улаан) болж, тухайн дугаарт автоматаар 3 оноо нэмэгдэнэ.
--   * 100 оноо хүрмэгц тухайн дугаараар Эрхэс аппаар захиалга өгч байсан утас руу push мэдэгдэл очно.
--   * Хөнгөлөлт ашиглахад 100 оноо хасагдана (30,000₮).

create extension if not exists pg_net;

-- 1. Өрөө
create table if not exists rooms (
  id bigserial primary key,
  number text not null unique,
  type text not null default 'Стандарт',
  status text not null default 'free' check (status in ('free','occupied')),
  guest_phone text,
  guest_name text,
  checked_in_at timestamptz,
  sort int not null default 0,
  updated_at timestamptz not null default now()
);

-- 2. Урамшууллын оноо (утасны дугаараар)
create table if not exists loyalty (
  phone text primary key check (phone ~ '^[0-9]{8}$'),
  name text,
  points int not null default 0 check (points >= 0),
  stays int not null default 0,
  redeemed int not null default 0,
  notified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists loyalty_log (
  id bigserial primary key,
  phone text not null,
  delta int not null,
  reason text not null,            -- 'stay' | 'redeem'
  room text,
  created_at timestamptz not null default now()
);
create index if not exists loyalty_log_phone_idx on loyalty_log(phone, created_at desc);

-- 3. Эрх: зөвхөн ажилтан (нэвтэрсэн хэрэглэгч)
alter table rooms enable row level security;
alter table loyalty enable row level security;
alter table loyalty_log enable row level security;
drop policy if exists "staff all rooms" on rooms;
create policy "staff all rooms" on rooms for all to authenticated using (true) with check (true);
drop policy if exists "staff all loyalty" on loyalty;
create policy "staff all loyalty" on loyalty for all to authenticated using (true) with check (true);
drop policy if exists "staff read loyalty_log" on loyalty_log;
create policy "staff read loyalty_log" on loyalty_log for select to authenticated using (true);

-- 4. 100 оноо хүрсэн мэдэгдэл: тухайн дугаараар захиалга өгсөн утаснуудын push token руу илгээнэ
create or replace function _loyalty_notify(p_phone text) returns int
language plpgsql security definer set search_path = public as $$
declare t text; n int := 0;
begin
  for t in
    select push_token from orders
    where phone = p_phone and push_token is not null
    group by push_token order by max(created_at) desc limit 3
  loop
    begin
      perform net.http_post(
        url := 'https://exp.host/--/api/v2/push/send',
        body := jsonb_build_object(
          'to', t,
          'title', '🎉 Баяр хүргэе!',
          'body', 'Та 100 оноо хүрч 30,000₮-ийн хөнгөлөлт эдлэх эрхтэй боллоо. Баяр хүргэе!',
          'sound', 'default', 'priority', 'high', 'channelId', 'orders',
          'data', jsonb_build_object('kind', 'loyalty')),
        headers := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb);
      n := n + 1;
    exception when others then null;  -- мэдэгдэл явахгүй байсан ч оноо хадгалагдана
    end;
  end loop;
  return n;
end $$;

-- 5. Оноо нэмэх/хасах (100-г давах үед мэдэгдэл илгээнэ)
create or replace function _loyalty_add(p_phone text, p_name text, p_delta int, p_reason text, p_room text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare before int; r loyalty; sent int := 0;
begin
  insert into loyalty(phone, name) values (p_phone, nullif(trim(coalesce(p_name, '')), ''))
    on conflict (phone) do update set name = coalesce(nullif(trim(coalesce(excluded.name, '')), ''), loyalty.name);
  select points into before from loyalty where phone = p_phone for update;
  update loyalty set
      points = points + p_delta,
      stays = stays + case when p_reason = 'stay' then 1 else 0 end,
      redeemed = redeemed + case when p_reason = 'redeem' then 1 else 0 end,
      updated_at = now()
    where phone = p_phone returning * into r;
  insert into loyalty_log(phone, delta, reason, room) values (p_phone, p_delta, p_reason, p_room);
  if before < 100 and r.points >= 100 then
    sent := _loyalty_notify(p_phone);
    update loyalty set notified_at = now() where phone = p_phone;
  end if;
  return to_jsonb(r) || jsonb_build_object('reached', before < 100 and r.points >= 100, 'sent', sent);
end $$;

-- 6. Ажилтан: өрөөнд зочин оруулах → хүнтэй, дугаар өгвөл +3 оноо
create or replace function check_in(p_room bigint, p_phone text default null, p_name text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare rm rooms; ph text := nullif(trim(coalesce(p_phone, '')), '');
begin
  if ph is not null and ph !~ '^[0-9]{8}$' then raise exception 'invalid'; end if;
  update rooms set status = 'occupied', guest_phone = ph, guest_name = nullif(trim(coalesce(p_name, '')), ''),
      checked_in_at = now(), updated_at = now()
    where id = p_room and status = 'free' returning * into rm;
  if not found then raise exception 'room_taken'; end if;
  if ph is null then return jsonb_build_object('points', null); end if;
  return _loyalty_add(ph, p_name, 3, 'stay', rm.number);
end $$;

-- 7. Ажилтан: өрөө чөлөөлөх → сул
create or replace function check_out(p_room bigint) returns void
language sql security definer set search_path = public as $$
  update rooms set status = 'free', guest_phone = null, guest_name = null, checked_in_at = null, updated_at = now() where id = p_room;
$$;

-- 8. Ажилтан: гараар +3 оноо (өрөөгүйгээр)
create or replace function add_stay_points(p_phone text, p_name text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if p_phone !~ '^[0-9]{8}$' then raise exception 'invalid'; end if;
  return _loyalty_add(p_phone, p_name, 3, 'stay');
end $$;

-- 9. Ажилтан: 100 оноогоор 30,000₮-ийн хөнгөлөлт ашиглах
create or replace function redeem_points(p_phone text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if coalesce((select points from loyalty where phone = p_phone), 0) < 100 then raise exception 'not_enough'; end if;
  return _loyalty_add(p_phone, null, -100, 'redeem');
end $$;

revoke all on function _loyalty_notify(text) from public, anon, authenticated;
revoke all on function _loyalty_add(text, text, int, text, text) from public, anon, authenticated;
revoke all on function check_in(bigint, text, text) from public, anon;
revoke all on function check_out(bigint) from public, anon;
revoke all on function add_stay_points(text, text) from public, anon;
revoke all on function redeem_points(text) from public, anon;
grant execute on function check_in(bigint, text, text) to authenticated;
grant execute on function check_out(bigint) to authenticated;
grant execute on function add_stay_points(text, text) to authenticated;
grant execute on function redeem_points(text) to authenticated;

-- 10. 27 өрөө (зөвхөн хоосон үед): 1–27. Өөр дугаартай бол админ самбараас засна / устгана.
insert into rooms(number, sort)
select n::text, n from generate_series(1, 27) n
where not exists (select 1 from rooms);


-- 008: Зочид буудлын засвар — 007_hotel.sql-ийн дараа нэг удаа ажиллуулна (дахин ажиллуулсан ч алдаагүй).
--   * Өрөөний дугаарыг 1–27 болгоно (хуучин 101–309 дугаартай байсан бол).
--   * Оноо давхар нэмэгдэхээс хамгаална: нэг дугаар өөр өрөөнд хүнтэй байгаа үед,
--     эсвэл сүүлийн 6 цагт оноо авсан бол дахин 3 оноо нэмэхгүй.
--   * Гараар "+3 оноо" нэмэх функцийг хасаж, оронд нь ажилтан оноог яг тоогоор засах боломжтой болгоно.

-- 1. 101–309 → 1–27 (зөвхөн хуучин анхны 27 өрөө яг хэвээрээ байвал)
do $$
begin
  if (select count(*) from rooms) = 27
     and not exists (select 1 from rooms where number !~ '^[1-3]0[1-9]$') then
    update rooms set number = ((left(number, 1)::int - 1) * 9 + right(number, 1)::int)::text,
                     sort   =  (left(number, 1)::int - 1) * 9 + right(number, 1)::int,
                     updated_at = now();
  end if;
end $$;

-- 2. Өрөөнд зочин оруулах: давхар оноо өгөхгүй
create or replace function check_in(p_room bigint, p_phone text default null, p_name text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare rm rooms; ph text := nullif(trim(coalesce(p_phone, '')), ''); l loyalty;
begin
  if ph is not null and ph !~ '^[0-9]{8}$' then raise exception 'invalid'; end if;
  update rooms set status = 'occupied', guest_phone = ph, guest_name = nullif(trim(coalesce(p_name, '')), ''),
      checked_in_at = now(), updated_at = now()
    where id = p_room and status = 'free' returning * into rm;
  if not found then raise exception 'room_taken'; end if;
  if ph is null then return jsonb_build_object('points', null); end if;
  -- Нэг удаагийн буудаллалтад нэг л удаа 3 оноо
  if exists (select 1 from rooms where guest_phone = ph and status = 'occupied' and id <> p_room)
     or exists (select 1 from loyalty_log where phone = ph and reason = 'stay' and created_at > now() - interval '6 hours') then
    select * into l from loyalty where phone = ph;
    return coalesce(to_jsonb(l), jsonb_build_object('phone', ph, 'points', 0))
           || jsonb_build_object('skipped', true, 'reached', false, 'sent', 0);
  end if;
  return _loyalty_add(ph, p_name, 3, 'stay', rm.number);
end $$;

-- 3. Гараар +3 нэмэх функц хасагдлаа (давхар нэмэгдэх шалтгаан болж байсан)
drop function if exists add_stay_points(text, text);

-- 4. Ажилтан: оноо / буудалласан тоо / нэрийг яг тоогоор засах
create or replace function set_loyalty(p_phone text, p_name text, p_points int, p_stays int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare before int; r loyalty; sent int := 0;
begin
  if p_phone !~ '^[0-9]{8}$' then raise exception 'invalid'; end if;
  if p_points < 0 or p_stays < 0 then raise exception 'invalid'; end if;
  insert into loyalty(phone) values (p_phone) on conflict (phone) do nothing;
  select points into before from loyalty where phone = p_phone for update;
  update loyalty set points = p_points, stays = p_stays,
         name = nullif(trim(coalesce(p_name, '')), ''), updated_at = now()
    where phone = p_phone returning * into r;
  if p_points <> before then
    insert into loyalty_log(phone, delta, reason) values (p_phone, p_points - before, 'adjust');
  end if;
  if before < 100 and r.points >= 100 then
    sent := _loyalty_notify(p_phone);
    update loyalty set notified_at = now() where phone = p_phone;
  end if;
  return to_jsonb(r) || jsonb_build_object('reached', before < 100 and r.points >= 100, 'sent', sent);
end $$;

revoke all on function check_in(bigint, text, text) from public, anon;
revoke all on function set_loyalty(text, text, int, int) from public, anon;
grant execute on function check_in(bigint, text, text) to authenticated;
grant execute on function set_loyalty(text, text, int, int) to authenticated;


-- ============================================================================
-- ХЭРЭГТЭЙ ШАЛГАХ КОМАНДУУД (доорх нь тайлбар; ажиллуулах бол -- -г устгаад тусад нь Run)
-- ============================================================================
-- Бүх өрөө:                  select number, type, status, guest_phone, guest_name, checked_in_at from rooms order by sort, number;
-- Сул / хүнтэй тоо:          select status, count(*) from rooms group by status;
-- Онооны жагсаалт:           select phone, name, points, stays, redeemed from loyalty order by points desc;
-- Нэг дугаарын түүх:         select * from loyalty_log where phone = '88802228' order by created_at desc;
-- Бүх өрөөг сул болгох:      update rooms set status = 'free', guest_phone = null, guest_name = null, checked_in_at = null, updated_at = now();
