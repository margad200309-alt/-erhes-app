-- 010: Шинэ үнэ (хүргэлт, сав) + захиалга хайх + утас, нууц үгээр нэвтрэх + админы эрхийг тусгаарлах
-- Supabase → SQL Editor дээр нэг удаа ажиллуулна (дахин ажиллуулсан ч алдаагүй).
--
-- ЧУХАЛ: "Allow new users to sign up"-ийг ЭНЭ ФАЙЛЫГ АМЖИЛТТАЙ АЖИЛЛУУЛСНЫ ДАРАА л асаана.
-- Үүнээс өмнө асаавал бүртгүүлсэн хэн ч админы эрхтэй болно.
begin;

-- 1. Ажилтны жагсаалт. Эхний удаад одоо байгаа админ хэрэглэгчид автоматаар орно.
create table if not exists site_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  created_at timestamptz not null default now()
);
alter table site_admins enable row level security;          -- бодлого байхгүй = хэн ч шууд уншихгүй, бичихгүй
revoke all on site_admins from anon, authenticated;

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

create or replace function is_site_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from site_admins where user_id = auth.uid());
$$;
revoke all on function is_site_admin() from public, anon;
grant execute on function is_site_admin() to authenticated;

-- Дараа нь шинэ ажилтан нэмэх (зөвхөн SQL Editor-оос): эхлээд Authentication → Users → Add user, дараа нь
--   select add_site_admin('name@mail.com');
-- АНХААР: "already registered" гэвэл тэр хэрэглэгчийг устгаад өөрөө дахин үүсгэнэ (имэйл баталгаажуулдаггүй тул өөр хүн бүртгүүлсэн байж болно).
create or replace function add_site_admin(p_email text) returns text
language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  select id into u from auth.users where lower(email) = lower(trim(p_email));
  if u is null then raise exception 'Ийм имэйлтэй хэрэглэгч алга: %', p_email; end if;
  insert into site_admins(user_id, email) values (u, lower(trim(p_email))) on conflict (user_id) do nothing;
  return 'Нэмэгдлээ: ' || p_email;
end $$;
revoke all on function add_site_admin(text) from public, anon, authenticated;

-- 2. "Нэвтэрсэн хүн бүр" биш, зөвхөн ажилтан
drop policy if exists "staff write settings" on settings;
create policy "staff write settings" on settings for update to authenticated using (is_site_admin()) with check (is_site_admin());
drop policy if exists "staff write menu" on menu_items;
create policy "staff write menu" on menu_items for all to authenticated using (is_site_admin()) with check (is_site_admin());
drop policy if exists "staff all orders" on orders;
create policy "staff all orders" on orders for all to authenticated using (is_site_admin()) with check (is_site_admin());
drop policy if exists "staff all rooms" on rooms;
create policy "staff all rooms" on rooms for all to authenticated using (is_site_admin()) with check (is_site_admin());
drop policy if exists "staff all loyalty" on loyalty;
create policy "staff all loyalty" on loyalty for all to authenticated using (is_site_admin()) with check (is_site_admin());
drop policy if exists "staff read loyalty_log" on loyalty_log;
create policy "staff read loyalty_log" on loyalty_log for select to authenticated using (is_site_admin());
drop policy if exists "menu images staff insert" on storage.objects;
create policy "menu images staff insert" on storage.objects for insert to authenticated with check (bucket_id = 'menu' and public.is_site_admin());
drop policy if exists "menu images staff update" on storage.objects;
create policy "menu images staff update" on storage.objects for update to authenticated using (bucket_id = 'menu' and public.is_site_admin()) with check (bucket_id = 'menu' and public.is_site_admin());
drop policy if exists "menu images staff delete" on storage.objects;
create policy "menu images staff delete" on storage.objects for delete to authenticated using (bucket_id = 'menu' and public.is_site_admin());

-- Давхар хаалт: өөр ямар ч зөвшөөрөл үлдсэн байсан захиалагч эдгээрийг харж, өөрчилж чадахгүй
drop policy if exists "only admins" on orders;
create policy "only admins" on orders as restrictive for all to authenticated using (is_site_admin()) with check (is_site_admin());
drop policy if exists "only admins" on rooms;
create policy "only admins" on rooms as restrictive for all to authenticated using (is_site_admin()) with check (is_site_admin());
drop policy if exists "only admins" on loyalty;
create policy "only admins" on loyalty as restrictive for all to authenticated using (is_site_admin()) with check (is_site_admin());
drop policy if exists "only admins" on loyalty_log;
create policy "only admins" on loyalty_log as restrictive for all to authenticated using (is_site_admin()) with check (is_site_admin());
drop policy if exists "only admins insert" on settings;
create policy "only admins insert" on settings as restrictive for insert to authenticated with check (is_site_admin());
drop policy if exists "only admins update" on settings;
create policy "only admins update" on settings as restrictive for update to authenticated using (is_site_admin()) with check (is_site_admin());
drop policy if exists "only admins delete" on settings;
create policy "only admins delete" on settings as restrictive for delete to authenticated using (is_site_admin());
drop policy if exists "only admins insert" on menu_items;
create policy "only admins insert" on menu_items as restrictive for insert to authenticated with check (is_site_admin());
drop policy if exists "only admins update" on menu_items;
create policy "only admins update" on menu_items as restrictive for update to authenticated using (is_site_admin()) with check (is_site_admin());
drop policy if exists "only admins delete" on menu_items;
create policy "only admins delete" on menu_items as restrictive for delete to authenticated using (is_site_admin());

-- Буудлын функцууд (check_in, check_out, set_loyalty, redeem_points) RLS-ийг тойрдог тул хүснэгт дээр нь хаалт тавина
create or replace function guard_site_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not is_site_admin() then raise exception 'forbidden'; end if;
  return null;
end $$;
drop trigger if exists rooms_guard on rooms;
create trigger rooms_guard before insert or update or delete on rooms for each statement execute function guard_site_admin();
drop trigger if exists loyalty_guard on loyalty;
create trigger loyalty_guard before insert or update or delete on loyalty for each statement execute function guard_site_admin();

-- 3. Захиалагчийн мэдээлэл: хүн бүр зөвхөн өөрийнхөө мөрийг харна
create table if not exists customers (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  name text check (length(name) <= 80),
  phone text check (phone ~ '^[0-9]{8}$'),
  address text check (length(address) <= 300),
  lat double precision,
  lng double precision,
  updated_at timestamptz not null default now()
);
alter table customers enable row level security;
drop policy if exists "own customer row" on customers;
create policy "own customer row" on customers for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on customers from anon;
grant select, insert, update, delete on customers to authenticated;

-- 4. Нэвтэрсэн хүний захиалгыг бүртгэлтэй нь холбоно (нэвтрээгүй бол хоосон)
alter table orders add column if not exists user_id uuid references auth.users(id) on delete set null;
alter table orders alter column user_id set default auth.uid();
create index if not exists orders_user_idx on orders (user_id, id desc) where user_id is not null;

create or replace function my_orders() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'token', token) order by id), '[]'::jsonb)
  from (select id, token from orders where user_id = auth.uid() order by id desc limit 15) o;
$$;
revoke all on function my_orders() from public;
grant execute on function my_orders() to anon, authenticated;   -- anon-д үргэлж хоосон буцна

-- 5. Үнэ: 3 км хүртэл 3,000₮, 3–6 км 8,000₮. Хоолны сав захиалга бүрд нэг удаа 3,000₮ (очиж авахад ч)
alter table settings add column if not exists pack_fee int not null default 3000 check (pack_fee >= 0);
alter table orders add column if not exists pack_fee int not null default 0;
-- Ирж идэх: урьдчилж захиалаад ресторанд иднэ (type = 'pickup'). Савны төлбөр авахгүй
alter table orders add column if not exists dine_in boolean not null default false;
alter table orders add column if not exists guests int check (guests between 1 and 30);
update settings set zones = '[{"km":3,"fee":3000},{"km":6,"fee":8000}]' where id = 1;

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

  -- Нэг дугаараас 10 минутад 5-аас олон захиалга өгөхийг хориглоно
  if (select count(*) from orders where phone = v_phone and created_at > now() - interval '10 minutes') >= 5 then
    raise exception 'too_many';
  end if;

  if v_sched is null then
    if v_local < s.open_time or v_local >= s.close_time then raise exception 'closed'; end if;
  else
    if v_sched < now() + interval '30 minutes' or v_sched > now() + interval '3 days' then raise exception 'slot'; end if;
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
revoke all on function place_order(jsonb) from public;
grant execute on function place_order(jsonb) to anon, authenticated;

alter table orders add column if not exists paid_at timestamptz;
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
revoke all on function get_order(bigint, text) from public;
grant execute on function get_order(bigint, text) to anon, authenticated;

-- 6. Захиалга хайх: дугаар ба утас ХОЁУЛАА таарах ёстой. Таах оролдлогыг 10 минутад 10-аар хязгаарлана
create table if not exists order_lookups (order_id bigint, phone text, at timestamptz not null default now());
create index if not exists order_lookups_at_idx on order_lookups (at);
alter table order_lookups enable row level security;
revoke all on order_lookups from anon, authenticated;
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
revoke all on function find_order(bigint, text) from public;
grant execute on function find_order(bigint, text) to anon, authenticated;

-- 7. Захиалагч нууц үгээ мартвал (зөвхөн SQL Editor-оос): select reset_customer('99112233', 'шинэ нууц үг');
create or replace function reset_customer(p_phone text, p_password text) returns text
language plpgsql security definer set search_path = public, extensions as $$
begin
  if length(p_password) < 6 then raise exception 'Нууц үг 6-аас доошгүй тэмдэгт байна'; end if;
  update auth.users set encrypted_password = crypt(p_password, gen_salt('bf')), updated_at = now()
  where email = p_phone || '@swewuxxubpkuwhdifjtr.supabase.co';
  if not found then raise exception 'Ийм дугаартай бүртгэл алга: %', p_phone; end if;
  return 'Солигдлоо: ' || p_phone;
end $$;
revoke all on function reset_customer(text, text) from public, anon, authenticated;

commit;
notify pgrst, 'reload schema';

-- Доор админ хүмүүсийн имэйл гарна. Танихгүй имэйл байх ёсгүй.
select email as admin_email, created_at from site_admins order by created_at;
