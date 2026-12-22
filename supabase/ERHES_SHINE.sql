-- ============================================================
-- ЭРХЭС: САЙТ БОЛОН АДМИНЫ ӨГӨГДЛИЙН САН (нэг файл, бүгд)
-- Supabase → SQL Editor → New query → БҮХ агуулгыг хуулж буулгаад → Run
--
-- * Байгаа цэс, захиалга, өрөө, оноо УСТАХГҮЙ. Хэдэн ч удаа ажиллуулж болно.
-- * Алдаа гарвал юу ч өөрчлөгдөхгүй (бүхэлдээ буцна).
-- * "Allow new users to sign up"-ийг ЭНЭ ФАЙЛ АМЖИЛТТАЙ АЖИЛЛАСНЫ ДАРАА л асаана.
-- * huuchin/ хавтас дахь хуучин файлуудыг дахиж ажиллуулахгүй.
-- ============================================================
begin;

-- ============ 1. ХҮСНЭГТҮҮД ============
-- Тохиргоо (ганц мөр)
create table if not exists settings (
  id int primary key default 1 check (id = 1),
  open_time time not null default '11:00',
  close_time time not null default '21:30',
  lat double precision not null default 43.57203,
  lng double precision not null default 104.43022,
  -- [{"km":3,"fee":3000}, ...] — өсөх дарааллаар
  zones jsonb not null default '[{"km":3,"fee":3000},{"km":6,"fee":8000}]'
);
insert into settings (id) values (1) on conflict do nothing;
alter table settings add column if not exists pack_fee int not null default 3000 check (pack_fee >= 0);
-- Хуучин жишээ үнийг шинэ үнээр солино (өөрөө өөрчилсөн бол хөндөхгүй)
update settings set zones = '[{"km":3,"fee":3000},{"km":6,"fee":8000}]'
where id = 1 and zones = '[{"km":1.5,"fee":3000},{"km":3,"fee":5000},{"km":6,"fee":8000}]'::jsonb;

-- Цэс
create table if not exists menu_items (
  id serial primary key,
  category text not null,
  name text not null,
  price int not null check (price >= 0),
  img text,
  description text,
  ingredients text,
  portion text,
  active boolean not null default true,     -- цэсэнд харагдах эсэх
  available boolean not null default true,  -- өнөөдөр байгаа эсэх (дууссан бол false)
  sort int not null default 0
);

-- Захиалга
create table if not exists orders (
  id bigserial primary key,
  token text not null default replace(gen_random_uuid()::text, '-', ''),
  status text not null default 'new'
    check (status in ('new','accepted','cooking','delivering','ready','done','cancelled')),
  type text not null check (type in ('delivery','pickup')),
  phone text not null check (phone ~ '^[0-9]{8}$'),
  address text,
  lat double precision,
  lng double precision,
  distance_km numeric(6,2),
  note text,
  payment text not null default 'cash',
  payment_status text not null default 'unpaid',
  vat_type text not null default 'person' check (vat_type in ('person','org')),
  vat_reg text,
  vat_name text,
  items jsonb not null,
  subtotal int not null,
  delivery_fee int not null default 0,
  total int not null,
  scheduled_for timestamptz,
  status_times jsonb not null default '{}',
  courier_name text,
  courier_phone text,
  created_at timestamptz not null default now()
);
alter table orders add column if not exists paid_at timestamptz;
alter table orders add column if not exists pack_fee int not null default 0;           -- хоолны савны төлбөр
alter table orders add column if not exists dine_in boolean not null default false;    -- ирж идэх (type = 'pickup')
alter table orders add column if not exists guests int check (guests between 1 and 30);
alter table orders add column if not exists user_id uuid references auth.users(id) on delete set null;
alter table orders alter column user_id set default auth.uid();                        -- нэвтэрсэн бол бүртгэлтэй нь холбоно
create index if not exists orders_created_idx on orders (created_at desc);
create index if not exists orders_phone_idx on orders (phone, created_at desc);
create index if not exists orders_user_idx on orders (user_id, id desc) where user_id is not null;
-- Захиалгын дугаар 1001-ээс эхэлнэ
select setval(pg_get_serial_sequence('orders', 'id'), greatest(1000, (select coalesce(max(id), 0) from orders)));

-- Захиалагчийн бүртгэл (утас, хаяг)
create table if not exists customers (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  name text check (length(name) <= 80),
  phone text check (phone ~ '^[0-9]{8}$'),
  address text check (length(address) <= 300),
  lat double precision,
  lng double precision,
  updated_at timestamptz not null default now()
);

-- Админ хүмүүс
create table if not exists site_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  created_at timestamptz not null default now()
);

-- Захиалга хайх оролдлогын тоолуур
create table if not exists order_lookups (order_id bigint, phone text, at timestamptz not null default now());
create index if not exists order_lookups_at_idx on order_lookups (at);

-- Зочид буудал: өрөө, оноо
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
insert into rooms(number, sort) select n::text, n from generate_series(1, 27) n where not exists (select 1 from rooms);

-- ============ 2. АДМИН ХҮМҮҮС ============
-- Эхний удаад одоо байгаа админ хэрэглэгчид автоматаар орно
insert into site_admins(user_id, email)
select id, email from auth.users
where not exists (select 1 from site_admins)
  and coalesce(raw_app_meta_data->>'provider', 'email') = 'email'
  and email not like '%@swewuxxubpkuwhdifjtr.supabase.co';   -- захиалагчийн бүртгэл админ болохгүй

do $$ begin
  if not exists (select 1 from site_admins) then
    raise exception 'Админ хэрэглэгч алга. Эхлээд Authentication → Users → Add user дээр админаа үүсгээд, энэ файлыг дахин ажиллуулна уу.';
  end if;
end $$;

-- ============ 3. ФУНКЦУУД ============
-- Өмнөх хувилбаруудыг цэвэрлэнэ (хуучин апп-ын мэдэгдлийн функцэд хүрэхгүй)
drop trigger if exists rooms_guard on rooms;
drop trigger if exists loyalty_guard on loyalty;
drop trigger if exists orders_stamp on orders;
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('place_order','get_order','find_order','my_orders','stamp_status','guard_site_admin',
      'check_in','check_out','add_stay_points','redeem_points','set_loyalty','_loyalty_add','reset_customer','add_site_admin','purge_old_orders')
  loop execute 'drop function ' || f; end loop;
end $$;

-- Энэ хүн админ мөн үү
create or replace function is_site_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from site_admins where user_id = auth.uid());
$$;

-- Төлөв өөрчлөгдсөн, төлбөр орсон цагийг тэмдэглэнэ
create or replace function stamp_status() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    new.status_times := coalesce(new.status_times, '{}'::jsonb) || jsonb_build_object(new.status, now());
  end if;
  if new.payment_status = 'paid' and (tg_op = 'INSERT' or old.payment_status is distinct from 'paid') then
    new.paid_at := now();
  end if;
  return new;
end $$;
create trigger orders_stamp before insert or update on orders for each row execute function stamp_status();

-- Захиалга өгөх: үнэ, хүргэлт, савны төлбөрийг сервер өөрөө тооцно (сайтаас ирсэн үнэд итгэхгүй)
create or replace function place_order(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s settings;
  v_type text := p->>'type';
  v_phone text := p->>'phone';
  v_sched timestamptz := nullif(p->>'scheduled_for','')::timestamptz;
  v_local time := (now() at time zone 'Asia/Ulaanbaatar')::time;
  v_items jsonb := '[]';
  v_sub int := 0;
  v_fee int := 0;
  v_pack int := 0;
  v_dine boolean := p->>'type' = 'pickup' and coalesce((p->>'dine_in')::boolean, false);
  v_dist numeric;
  v_zone jsonb;
  it jsonb;
  m menu_items;
  q int;
  r orders;
begin
  select * into s from settings where id = 1;

  if v_type not in ('delivery','pickup') or v_phone !~ '^[0-9]{8}$' then raise exception 'invalid'; end if;
  if coalesce(p->>'vat_type','person') = 'org' and coalesce(p->>'vat_reg','') !~ '^[0-9]{7}$' then raise exception 'vat'; end if;

  if coalesce(p->>'payment','cash') not in ('cash','transfer','qpay') then raise exception 'invalid'; end if;

  -- Нэг дугаараас 10 минутад 5-аас олон захиалга өгөхийг хориглоно
  if (select count(*) from orders where phone = v_phone and created_at > now() - interval '10 minutes') >= 5 then
    raise exception 'too_many';
  end if;

  if v_sched is null then
    if v_local < s.open_time or v_local >= s.close_time then raise exception 'closed'; end if;
  else
    if v_sched < now() + interval '30 minutes' or v_sched > now() + interval '3 days' then raise exception 'slot'; end if;
    -- Урьдчилсан цаг ажлын цагт багтах ёстой
    if (v_sched at time zone 'Asia/Ulaanbaatar')::time not between s.open_time and s.close_time then raise exception 'slot'; end if;
  end if;

  if jsonb_typeof(p->'items') <> 'array' or jsonb_array_length(p->'items') = 0 then raise exception 'invalid'; end if;
  for it in select * from jsonb_array_elements(p->'items') loop
    q := (it->>'qty')::int;
    if q is null or q < 1 or q > 50 then raise exception 'invalid'; end if;
    select * into m from menu_items where id = (it->>'id')::int and active and available;
    if not found then raise exception 'sold_out'; end if;
    v_items := v_items || jsonb_build_object('id', m.id, 'name', m.name, 'price', m.price, 'qty', q);
    v_sub := v_sub + m.price * q;
  end loop;

  if v_type = 'delivery' then
    if (p->>'lat') is null or (p->>'lng') is null then raise exception 'invalid'; end if;
    -- Шулуун зай (haversine), км
    v_dist := round((2 * 6371 * asin(sqrt(
      power(sin(radians((p->>'lat')::float8 - s.lat) / 2), 2) +
      cos(radians(s.lat)) * cos(radians((p->>'lat')::float8)) *
      power(sin(radians((p->>'lng')::float8 - s.lng) / 2), 2))))::numeric, 2);
    select z into v_zone from jsonb_array_elements(s.zones) z where (z->>'km')::numeric >= v_dist order by (z->>'km')::numeric limit 1;
    if v_zone is null then raise exception 'out_of_zone'; end if;
    v_fee := (v_zone->>'fee')::int;
  end if;

  v_pack := case when v_dine then 0 else s.pack_fee end;
  insert into orders (type, phone, address, lat, lng, distance_km, note, payment, vat_type, vat_reg, vat_name,
                      items, subtotal, delivery_fee, pack_fee, total, scheduled_for, dine_in, guests)
  values (v_type, v_phone, left(p->>'address', 300),
          case when v_type = 'delivery' then (p->>'lat')::float8 end,
          case when v_type = 'delivery' then (p->>'lng')::float8 end,
          v_dist, left(p->>'note', 300), coalesce(p->>'payment','cash'),
          coalesce(p->>'vat_type','person'), p->>'vat_reg', left(p->>'vat_name', 120),
          v_items, v_sub, v_fee, v_pack, v_sub + v_fee + v_pack, v_sched, v_dine,
          case when v_dine then least(30, greatest(1, coalesce((p->>'guests')::int, 1))) end)
  returning * into r;

  return jsonb_build_object('id', r.id, 'token', r.token);
end $$;

-- Захиалгын явц (дугаар + нууц түлхүүр хоёулаа таарна)
create or replace function get_order(p_id bigint, p_token text) returns jsonb
language sql security definer set search_path = public as $$
  select jsonb_build_object(
    'id', id, 'status', status, 'type', type, 'items', items, 'subtotal', subtotal,
    'delivery_fee', delivery_fee, 'pack_fee', pack_fee, 'total', total, 'scheduled_for', scheduled_for,
    'created_at', created_at, 'payment', payment, 'payment_status', payment_status, 'paid_at', paid_at,
    'address', address, 'lat', lat, 'lng', lng,
    'distance_km', distance_km, 'status_times', status_times,
    'courier_name', courier_name, 'courier_phone', courier_phone,
    'dine_in', dine_in, 'guests', guests)
  from orders where id = p_id and token = p_token;
$$;

-- Захиалга хайх: дугаар ба утас хоёулаа таарна. 10 минутад 10 удаа
create or replace function find_order(p_id bigint, p_phone text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t text;
begin
  if p_id is null or p_phone is null or p_phone !~ '^[0-9]{8}$' then return null; end if;
  delete from order_lookups where at < now() - interval '10 minutes';
  if (select count(*) from order_lookups where phone = p_phone) >= 10
     or (select count(*) from order_lookups where order_id = p_id) >= 10 then raise exception 'too_many'; end if;
  insert into order_lookups(order_id, phone) values (p_id, p_phone);
  select token into t from orders where id = p_id and phone = p_phone;
  if t is null then return null; end if;
  return jsonb_build_object('id', p_id, 'token', t);
end $$;

-- Нэвтэрсэн хүний өөрийн захиалгууд
create or replace function my_orders() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'token', token) order by id), '[]'::jsonb)
  from (select id, token from orders where user_id = auth.uid() order by id desc limit 15) o;
$$;

-- 100 оноо хүрэхэд мэдэгдэл илгээх функц байхгүй бол хоосон хувилбарыг үүсгэнэ
do $$ begin
  if to_regprocedure('public._loyalty_notify(text)') is null then
    execute 'create function _loyalty_notify(p_phone text) returns int language sql as ''select 0''';
  end if;
end $$;

-- Буудал: оноо нэмэх (дотоод)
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

-- Буудал: зочин оруулах, +3 оноо (давхар нэмэхгүй)
create or replace function check_in(p_room bigint, p_phone text default null, p_name text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare rm rooms; ph text := nullif(trim(coalesce(p_phone, '')), ''); l loyalty;
begin
  if not is_site_admin() then raise exception 'forbidden'; end if;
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

-- Буудал: өрөө чөлөөлөх
create or replace function check_out(p_room bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_site_admin() then raise exception 'forbidden'; end if;
  update rooms set status = 'free', guest_phone = null, guest_name = null, checked_in_at = null, updated_at = now() where id = p_room;
end $$;

-- Буудал: оноог гараар засах
create or replace function set_loyalty(p_phone text, p_name text, p_points int, p_stays int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare before int; r loyalty; sent int := 0;
begin
  if not is_site_admin() then raise exception 'forbidden'; end if;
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

-- Буудал: 100 оноог 30,000₮-ийн хөнгөлөлтөд ашиглах
create or replace function redeem_points(p_phone text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not is_site_admin() then raise exception 'forbidden'; end if;
  if coalesce((select points from loyalty where phone = p_phone), 0) < 100 then raise exception 'not_enough'; end if;
  return _loyalty_add(p_phone, null, -100, 'redeem');
end $$;

-- 30 хоногоос хуучин захиалгыг устгана (шөнө бүр 03:00)
create or replace function purge_old_orders() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from orders where created_at < now() - interval '30 days';
  get diagnostics n = row_count;
  return n;
end $$;
do $$ begin
  create extension if not exists pg_cron;
  perform cron.schedule('erhes-purge-old-orders', '0 19 * * *', 'select public.purge_old_orders()');
exception when others then raise notice 'pg_cron: %', sqlerrm;
end $$;

-- ЗӨВХӨН SQL Editor-оос. Шинэ админ: Authentication → Users → Add user, дараа нь  select add_site_admin('name@mail.com');
create or replace function add_site_admin(p_email text) returns text
language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  select id into u from auth.users where lower(email) = lower(trim(p_email));
  if u is null then raise exception 'Ийм имэйлтэй хэрэглэгч алга: %', p_email; end if;
  insert into site_admins(user_id, email) values (u, lower(trim(p_email))) on conflict (user_id) do nothing;
  return 'Нэмэгдлээ: ' || p_email;
end $$;

-- ЗӨВХӨН SQL Editor-оос. Захиалагч нууц үгээ мартвал:  select reset_customer('99112233', 'шинэ нууц үг');
create or replace function reset_customer(p_phone text, p_password text) returns text
language plpgsql security definer set search_path = public, extensions as $$
begin
  if length(p_password) < 6 then raise exception 'Нууц үг 6-аас доошгүй тэмдэгт байна'; end if;
  update auth.users set encrypted_password = crypt(p_password, gen_salt('bf')), updated_at = now()
  where email = p_phone || '@swewuxxubpkuwhdifjtr.supabase.co';
  if not found then raise exception 'Ийм дугаартай бүртгэл алга: %', p_phone; end if;
  return 'Солигдлоо: ' || p_phone;
end $$;

-- ============ 4. ЭРХ ============
-- Манай хүснэгтүүд дээрх бүх хуучин зөвшөөрлийг хасаад шинээр тавина. Манайх биш зөвшөөрлийг эхлээд хуулж хадгална.
create table if not exists huuchin_erh (at timestamptz not null default now(), tbl text, name text, cmd text, roles text, using_expr text, check_expr text);
do $$ declare r record; begin
  for r in select * from pg_policies where schemaname = 'public'
    and tablename in ('settings','menu_items','orders','customers','site_admins','order_lookups','rooms','loyalty','loyalty_log','huuchin_erh')
  loop
    if r.policyname not like 'erhes %' and r.policyname not like 'staff %' and r.policyname not like 'public read %'
       and r.policyname not like 'only admins%' and r.policyname <> 'own customer row' then
      insert into huuchin_erh(tbl, name, cmd, roles, using_expr, check_expr) values (r.tablename, r.policyname, r.cmd, r.roles::text, r.qual, r.with_check);
    end if;
    execute format('drop policy %I on %I', r.policyname, r.tablename);
  end loop;
end $$;

alter table settings enable row level security;
alter table menu_items enable row level security;
alter table orders enable row level security;
alter table customers enable row level security;
alter table site_admins enable row level security;
alter table order_lookups enable row level security;
alter table rooms enable row level security;
alter table loyalty enable row level security;
alter table loyalty_log enable row level security;
alter table huuchin_erh enable row level security;

revoke all on settings, menu_items, orders, customers, site_admins, order_lookups, rooms, loyalty, loyalty_log, huuchin_erh from anon, authenticated;
grant select on settings, menu_items to anon, authenticated;
grant update on settings to authenticated;
grant insert, update, delete on menu_items to authenticated;
grant select, insert, update, delete on orders, rooms, loyalty, customers to authenticated;
grant select on loyalty_log to authenticated;
do $$ declare s text; begin
  foreach s in array array['menu_items','orders','rooms'] loop
    execute 'grant usage, select on sequence ' || pg_get_serial_sequence(s, 'id') || ' to authenticated';
  end loop;
end $$;

-- Цэс, тохиргоог хэн ч харна. Бусдыг нь зөвхөн админ. Захиалагч зөвхөн өөрийн бүртгэлээ.
create policy "erhes read settings" on settings for select using (true);
create policy "erhes admin settings" on settings for update to authenticated using (is_site_admin()) with check (is_site_admin());
create policy "erhes read menu" on menu_items for select using (true);
create policy "erhes admin menu" on menu_items for all to authenticated using (is_site_admin()) with check (is_site_admin());
create policy "erhes admin orders" on orders for all to authenticated using (is_site_admin()) with check (is_site_admin());
create policy "erhes admin rooms" on rooms for all to authenticated using (is_site_admin()) with check (is_site_admin());
create policy "erhes admin loyalty" on loyalty for all to authenticated using (is_site_admin()) with check (is_site_admin());
create policy "erhes admin loyalty log" on loyalty_log for select to authenticated using (is_site_admin());
create policy "erhes own customer" on customers for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Функцийн эрх
revoke all on function is_site_admin() from public, anon;
grant execute on function is_site_admin() to authenticated;
revoke all on function place_order(jsonb), get_order(bigint, text), find_order(bigint, text), my_orders() from public;
grant execute on function place_order(jsonb), get_order(bigint, text), find_order(bigint, text), my_orders() to anon, authenticated;
revoke all on function check_in(bigint, text, text), check_out(bigint), set_loyalty(text, text, int, int), redeem_points(text) from public, anon;
grant execute on function check_in(bigint, text, text), check_out(bigint), set_loyalty(text, text, int, int), redeem_points(text) to authenticated;
revoke all on function _loyalty_add(text, text, int, text, text), _loyalty_notify(text), purge_old_orders(), add_site_admin(text), reset_customer(text, text), stamp_status() from public, anon, authenticated;

-- Хоолны зураг: хэн ч харна, зөвхөн админ оруулна (5MB хүртэл)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menu', 'menu', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "menu images read" on storage.objects;
drop policy if exists "menu images staff insert" on storage.objects;
drop policy if exists "menu images staff update" on storage.objects;
drop policy if exists "menu images staff delete" on storage.objects;
create policy "menu images read" on storage.objects for select using (bucket_id = 'menu');
create policy "menu images staff insert" on storage.objects for insert to authenticated with check (bucket_id = 'menu' and public.is_site_admin());
create policy "menu images staff update" on storage.objects for update to authenticated using (bucket_id = 'menu' and public.is_site_admin()) with check (bucket_id = 'menu' and public.is_site_admin());
create policy "menu images staff delete" on storage.objects for delete to authenticated using (bucket_id = 'menu' and public.is_site_admin());

commit;
notify pgrst, 'reload schema';

-- ============ 5. ШАЛГАЛТ: доор гарсан хүснэгтийг бүтнээр нь зураг авч явуулна ============
select 'Админ (танихгүй имэйл байх ёсгүй)' as "Юу", coalesce(string_agg(email, ', ' order by created_at), 'АЛГА') as "Утга" from site_admins
union all select 'Хоолны тоо', count(*)::text from menu_items
union all select 'Захиалгын тоо', count(*)::text from orders
union all select 'Өрөөний тоо', count(*)::text from rooms
union all select 'Савны төлбөр', pack_fee::text from settings where id = 1
union all select 'Хүргэлтийн үнэ', zones::text from settings where id = 1
union all select 'Танихгүй хуучин зөвшөөрөл (хасагдсан)', coalesce(string_agg(distinct tbl || ': ' || name, ', '), 'байгаагүй') from huuchin_erh;
