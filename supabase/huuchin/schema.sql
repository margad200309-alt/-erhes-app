-- Эрхэс ресторан: Supabase өгөгдлийн сангийн бүтэц
-- Supabase → SQL Editor дээр энэ файлыг бүтнээр нь хуулж ажиллуулна.
-- Аппын хэрэглэгч (anon) зөвхөн цэс, тохиргоог уншиж, place_order / get_order функцээр захиалга өгч, хянана.
-- Рестораны ажилтан (Supabase Auth-аар нэвтэрсэн хэрэглэгч) захиалгыг бүрэн удирдана.

-- 1. Тохиргоо (ганц мөр)
create table if not exists settings (
  id int primary key default 1 check (id = 1),
  open_time time not null default '11:00',
  close_time time not null default '21:30',
  lat double precision not null default 43.57203,
  lng double precision not null default 104.43022,
  -- [{ "km": 1.5, "fee": 3000 }, ...] — өсөх дарааллаар
  zones jsonb not null default '[{"km":1.5,"fee":3000},{"km":3,"fee":5000},{"km":6,"fee":8000}]'
);
insert into settings (id) values (1) on conflict do nothing;

-- 2. Цэс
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

-- 3. Захиалга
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
create index if not exists orders_created_idx on orders (created_at desc);
create index if not exists orders_phone_idx on orders (phone, created_at desc);

-- Төлөв өөрчлөгдөх бүрд цагийг status_times-д тэмдэглэнэ
create or replace function stamp_status() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    new.status_times := coalesce(new.status_times, '{}'::jsonb) || jsonb_build_object(new.status, now());
  end if;
  return new;
end $$;
drop trigger if exists orders_stamp on orders;
create trigger orders_stamp before insert or update on orders for each row execute function stamp_status();

-- 4. Эрхийн тохиргоо (RLS)
alter table settings enable row level security;
alter table menu_items enable row level security;
alter table orders enable row level security;

drop policy if exists "public read settings" on settings;
create policy "public read settings" on settings for select using (true);
drop policy if exists "staff write settings" on settings;
create policy "staff write settings" on settings for update to authenticated using (true) with check (true);

drop policy if exists "public read menu" on menu_items;
create policy "public read menu" on menu_items for select using (true);
drop policy if exists "staff write menu" on menu_items;
create policy "staff write menu" on menu_items for all to authenticated using (true) with check (true);

-- anon захиалгын хүснэгтийг шууд уншиж, бичиж чадахгүй. Зөвхөн доорх функцээр.
drop policy if exists "staff all orders" on orders;
create policy "staff all orders" on orders for all to authenticated using (true) with check (true);

-- 5. Захиалга өгөх: үнэ, хүргэлтийн төлбөрийг сервер өөрөө тооцно (аппаас ирсэн үнэд итгэхгүй)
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

  insert into orders (type, phone, address, lat, lng, distance_km, note, payment, vat_type, vat_reg, vat_name,
                      items, subtotal, delivery_fee, total, scheduled_for)
  values (v_type, v_phone, left(p->>'address', 300),
          case when v_type = 'delivery' then (p->>'lat')::float8 end,
          case when v_type = 'delivery' then (p->>'lng')::float8 end,
          v_dist, left(p->>'note', 300), coalesce(p->>'payment','cash'),
          coalesce(p->>'vat_type','person'), p->>'vat_reg', left(p->>'vat_name', 120),
          v_items, v_sub, v_fee, v_sub + v_fee, v_sched)
  returning * into r;

  return jsonb_build_object('id', r.id, 'token', r.token);
end $$;

-- 6. Захиалгын явц харах (id + нууц token хоёулаа таарах ёстой). Утасны дугаар буцаахгүй.
create or replace function get_order(p_id bigint, p_token text) returns jsonb
language sql security definer set search_path = public as $$
  select jsonb_build_object(
    'id', id, 'status', status, 'type', type, 'items', items, 'subtotal', subtotal,
    'delivery_fee', delivery_fee, 'total', total, 'scheduled_for', scheduled_for,
    'created_at', created_at, 'payment', payment, 'payment_status', payment_status,
    'address', address, 'lat', lat, 'lng', lng,
    'distance_km', distance_km, 'status_times', status_times,
    'courier_name', courier_name, 'courier_phone', courier_phone)
  from orders where id = p_id and token = p_token;
$$;

revoke all on function place_order(jsonb) from public;
revoke all on function get_order(bigint, text) from public;
grant execute on function place_order(jsonb) to anon, authenticated;
grant execute on function get_order(bigint, text) to anon, authenticated;

-- Захиалгын дугаар 1001-ээс эхэлнэ
select setval(pg_get_serial_sequence('orders', 'id'), greatest(1000, (select coalesce(max(id), 0) from orders)));
