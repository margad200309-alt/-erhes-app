-- АНХААР: 010_newtreh.sql ажиллуулсны дараа энэ файлыг дахин ажиллуулбал 010-ыг заавал дахин ажиллуулна (админы эрхийн тусгаарлалт).
-- ============================================================
-- ЭРХЭС — БҮХ SQL НЭГ ДОР (schema + цэс + 002…009)
-- Supabase → SQL Editor → New query → энэ файлын БҮХ агуулгыг хуулж буулгаад → Run.
-- Хэдэн ч удаа ажиллуулсан алдаагүй: байгаа захиалга, цэс, оноо устахгүй.
-- ============================================================


-- ############ schema.sql ############
-- Эрхэс ресторан: Supabase өгөгдлийн сангийн бүтэц
-- Supabase → SQL Editor дээр энэ файлыг бүтнээр нь хуулж ажиллуулна.
-- Аппын хэрэглэгч (anon) зөвхөн цэс, тохиргоог уншиж, place_order / get_order функцээр захиалга өгч, хянана.
-- Рестораны ажилтан (Supabase Auth-аар нэвтэрсэн хэрэглэгч) захиалгыг бүрэн удирдана.

-- 0. ХУУЧИН ФУНКЦУУДЫГ УСТГАХ: өмнөх хувилбарын функц өөр төрөлтэй үлдсэн бол
--    "cannot change return type" алдаа гарч БҮХ скрипт буцаагддаг. Энд эхлээд устгаад доор шинээр үүсгэнэ.
--    Хүснэгт, өгөгдөлд хүрэхгүй (триггерүүд доор дахин үүснэ).
do $$
declare f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('place_order', 'get_order', 'save_push_token', 'set_push_token', 'push_order_update', 'purge_old_orders',
                        'stamp_status', 'check_in', 'check_out', 'add_stay_points', 'redeem_points', 'set_loyalty',
                        '_loyalty_add', '_loyalty_notify',
                        'web_push_key', 'set_web_push', '_web_push_send', 'web_push_order_update')
  loop
    execute 'drop function ' || f || ' cascade';
  end loop;
end $$;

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


-- ############ seed.sql ############
-- Эхний цэс (Qmenu-гээс авсан жишээ). schema.sql-ийн дараа нэг удаа ажиллуулна.
-- Цэс хоосон үед л нэмнэ (админаас устгасан хоол буцаж орохгүй)
insert into menu_items (id, category, name, price, img, description, ingredients, portion, active, available, sort)
select * from (values
  (1, 'Салат', 'Тахиан махан салат', 19000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/Z7JdFhxtuA.jpeg', 'Chicken salad', 'Тахианы мах, шинэ ногоо, соус', null, true, true, 0),
  (2, 'Салат', 'Шинэ ногооны салат', 18000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/T1ay6Iys6Z.jpeg', 'Fresh veggie salad', 'Өргөст хэмх, улаан лооль, байцаа', null, true, true, 1),
  (3, 'Салат', 'Шарсан төмс', 12000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/ZJWrFXV10n.jpg', 'Fries', null, null, true, true, 2),
  (4, 'Шөлтэй хоол', 'Баавар банштай цай', 50000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/QNcrCkk5JL.jpg', 'Gobi traditional dumpling soup with ribs', null, null, true, true, 3),
  (5, 'Шөлтэй хоол', 'Монгол өег шөл', 31000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/odwVZN_uYJ.jpg', 'Mongolian nourishing soup', null, 'Бүтэн', true, true, 4),
  (6, 'Шөлтэй хоол', 'Тахиан махан шөл', 26000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/vE6T1YuLsw.jpeg', 'Chicken soup', 'Тахианы мах, төмс, лууван', null, true, true, 5),
  (7, 'Шөлтэй хоол', 'Рамен шөл', 25000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/-_qMvQZ4GD.jpg', null, null, null, true, true, 6),
  (8, 'Шөлтэй хоол', 'Жигнэсэн гурилтай шөл', 20000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/VWoLvGlX1s.jpeg', 'Steamed noodle soup', null, 'Бүтэн', true, true, 7),
  (9, 'Үндсэн хоол', 'Жимбий', 39000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/FZzxXft4Mv.jpeg', 'Gobi Jimbii', null, null, true, true, 8),
  (10, 'Үндсэн хоол', 'Үхрийн шарсан хавирга', 38000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/thklR13A2Z.jpeg', 'Fried beef ribs', null, 'Бүтэн', true, true, 9),
  (11, 'Үндсэн хоол', 'Үхрийн жигнэсэн мах', 37000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/I6qLHvD46p.jpg', 'Steamed beef', null, 'Хагас', true, true, 10),
  (12, 'Үндсэн хоол', 'Спагетти болоньезе', 32000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/vZcowUsX-P.jpeg', null, null, null, true, true, 11),
  (13, 'Үндсэн хоол', 'Ананастай тахиа', 28000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/FsZkYjIilR.jpeg', 'Pineapple chicken', 'Тахианы мах, хан боргоцой, амтат соус', 'Бүтэн', true, true, 12),
  (14, 'Үндсэн хоол', 'Үдон хуурга', 26000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/7LEPp8j8ih.jpeg', 'Fried udon', null, null, true, true, 13),
  (15, 'Үндсэн хоол', 'Шарсан мах', 24000, 'https://images.qrms.mn/4dc16bda-1bd5-4731-b5b9-bccf508a9078/fbb15942-da3b-4c02-8116-b4e67b73f890.jfif', 'Fried mutton', null, 'Хагас', true, true, 14),
  (16, 'Цуйван', 'Баавар цуйван /2-3 хүн/', 60000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/Wjieb0Y545.jpg', null, 'Өвчүү, хавирга, гурил', '2-3 хүн', true, true, 15),
  (17, 'Цуйван', 'Өвчүүтэй цуйван', 35000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/GoWHiCTRAz.jpg', null, 'Өвчүү, гурил, ногоо', null, true, true, 16),
  (18, 'Цуйван', 'Борцтой цуйван', 30000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/DRFs7gzc3m.jpg', 'Jerky tsuivan, the most unique food of Mongolia', 'Борц, гурил, ногоо', 'Бүтэн', true, true, 17),
  (19, 'Цуйван', 'Хавиргатай цуйван', 28000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/fQS0cXeoeB.jpg', 'Ribs tsuivan', 'Хавирга, гурил, ногоо', 'Бүтэн', true, true, 18),
  (20, 'Цуйван', 'Гахайн махтай цуйван', 26000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/ETBzKpNI5g.jpg', 'Pork tsuivan', 'Гахайн мах, гурил, ногоо', null, true, true, 19),
  (21, 'Цуйван', 'Цуйван', 25000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/ZeFjU8onP6.jpg', 'Tsuivan noodles', 'Үхрийн мах, гурил, лууван, байцаа', 'Бүтэн', true, true, 20),
  (22, 'Шейр хоол', 'Салями пицца', 41900, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/xj0DXJSjTs.png', null, null, null, true, true, 21),
  (23, 'Шейр хоол', 'Хавай пицца', 42900, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/D3p0vyFR-n.png', null, null, null, true, true, 22),
  (24, 'Шейр хоол', 'Мантуутай гахайн мах', 55000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/ta5fsx12H_.jpg', null, null, null, true, true, 23),
  (25, 'Шейр хоол', 'Тахиан махан сет /хагас 2 хүн/', 60000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/MB2vuvSPPV.jpg', null, null, 'Хагас · 2 хүн', true, true, 24),
  (26, 'Шейр хоол', 'Тахиан махан сет /бүтэн 4 хүн/', 90000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/G_3uNfcjpI.jpg', null, null, 'Бүтэн · 4 хүн', true, true, 25),
  (27, 'Шейр хоол', 'Махан цуглуулга /хагас/', 85000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/o4ldOx6FOY.png', 'Meat platter', null, null, true, true, 26),
  (28, 'Шейр хоол', 'Махан цуглуулга /бүтэн/', 125000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/mC78utLszi.png', 'Meat platter', null, null, true, true, 27),
  (29, 'Солонгос', 'Тактуритан /бүтэн/', 53000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/iW_F8sckpv.jpg', 'Spicy braised chicken stew', 'Тахиа, төмс, лууван, халуун соус', null, true, true, 28),
  (30, 'Солонгос', 'Тактуритан /хагас/', 30000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/9-yFCm1Zi1.jpg', 'Spicy braised chicken stew', 'Тахиа, төмс, лууван, халуун соус', null, true, true, 29),
  (31, 'Солонгос', 'Жэюгбуггим /бүтэн/', 70000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/RVAqwy3tcY.jpg', 'Stir-fried spicy pork', null, 'Бүтэн · 3-4 хүн', true, true, 30),
  (32, 'Солонгос', 'Жэюгбуггим /хагас/', 38000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/ozNqaZWpEm.jpg', 'Stir-fried spicy pork', null, 'Хагас · 1-2 хүн', true, true, 31),
  (33, 'Солонгос', 'Бяслагтай Дакгалби /бүтэн/', 60000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/pvR3MepwhG.jpeg', 'Cheese fried spicy chicken', null, null, true, true, 32),
  (34, 'Солонгос', 'Бяслагтай Дакгалби /хагас/', 36000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/hvgSvoLzfi.jpeg', 'Cheese fried spicy chicken', null, null, true, true, 33),
  (35, 'Солонгос', 'Бяслагтай Жэюгбуггим /бүтэн/', 75000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/j8lb9c5Rip.jpg', 'Cheese stir-fried spicy pork', null, 'Бүтэн · 3-4 хүн', true, true, 34),
  (36, 'Солонгос', 'Бяслагтай Жэюгбуггим /хагас/', 43000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/DB4fQ1DyRN.jpg', 'Cheese stir-fried spicy pork', null, 'Хагас · 1-2 хүн', true, true, 35),
  (37, 'Ундаа, ус', 'Сэргээнээ', 5000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/Y4osNF2Fyt.jpeg', null, null, null, true, true, 36),
  (38, 'Ундаа, ус', 'Sprite', 6500, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/vlMHL3OIlO.jpeg', null, null, null, true, true, 37),
  (39, 'Ундаа, ус', 'Coca cola', 6500, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/0UiwT9QEjD.jpeg', null, null, null, true, true, 38),
  (40, 'Ундаа, ус', 'Жүржийн талст', 6000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/QD_KGsFRpM.jpeg', null, null, null, true, true, 39),
  (41, 'Ундаа, ус', 'Fuze tea', 6000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/bKrz_mWAeB.jpeg', null, null, null, true, true, 40),
  (42, 'Ундаа, ус', 'MCS', 3500, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/5tJdRlUWH4.jpeg', null, null, null, true, true, 41),
  (43, 'Ундаа, ус', 'Цэвэр ус', 4000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/KiEVT9mAZd.jpeg', null, null, null, true, true, 42),
  (44, 'Цай', 'Гүцтэй 9 эрдэнийн цай', 7000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/Xg8GwzKSJ8.png', null, null, null, true, true, 43),
  (45, 'Цай', 'Будаатай ногоон цай', 9000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/VRVPeORyRT.jpeg', null, null, null, true, true, 44),
  (46, 'Цай', 'Гүцтэй ногоон цай', 8000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/Iryx9e7Jlq.png', null, null, null, true, true, 45),
  (47, 'Цай', 'Алим жимсний цай', 4000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/umclE6TTh0.png', null, null, null, true, true, 46),
  (48, 'Цай', 'Гүзээлзгэнэ жимсний цай', 4000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/lyhjSXU57r.png', null, null, null, true, true, 47),
  (49, 'Цай', 'Ялам жимстэй цай', 4000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/zSOb-Lro0z.png', null, null, null, true, true, 48),
  (50, 'Цай', 'Ногоон цай', 2500, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/9BCSDzuW4j.jpg', null, null, null, true, true, 49),
  (51, 'Цай', 'Гүцтэй Жасмин цай', 9000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/Ee9YFfq1-H.png', null, null, null, true, true, 50),
  (52, 'Нэмэлт', 'Жигнэсэн будаа', 3000, 'https://cdn.qmenu.mn/resized/sm/4dc16bda-1bd5-4731-b5b9-bccf508a9078/o3DjY92dQs.jpg', null, null, null, true, true, 51)) as v(id, category, name, price, img, description, ingredients, portion, active, available, sort)
where not exists (select 1 from menu_items)
on conflict (id) do nothing;
select setval(pg_get_serial_sequence('menu_items', 'id'), greatest(1, (select coalesce(max(id), 0) from menu_items)));


-- ############ 002_order_number.sql ############
-- 2-р шинэчлэл: захиалгын дугаар 1001-ээс эхэлнэ, апп төлбөр төлөгдсөн эсэхийг хардаг болно.
-- Supabase → SQL Editor дээр нэг удаа ажиллуулна.

-- Захиалгын дугаар 1001-ээс эхэлнэ (өмнөх захиалгуудын дугаар өөрчлөгдөхгүй)
select setval(pg_get_serial_sequence('orders', 'id'), greatest(1000, (select coalesce(max(id), 0) from orders)));

-- Захиалгын явц харах функц: payment_status нэмэгдсэн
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
revoke all on function get_order(bigint, text) from public;
grant execute on function get_order(bigint, text) to anon, authenticated;

-- Ресторан шилжүүлэг ирснийг баталгаажуулахдаа:
--   update orders set payment_status = 'paid' where id = 1001;


-- ############ 003_push.sql ############
-- 3-р шинэчлэл: хэрэглэгчийн утсанд мэдэгдэл (push notification) илгээх.
-- Supabase → SQL Editor дээр нэг удаа ажиллуулна. Дахин ажиллуулсан ч алдаагүй.
--
-- Ажиллах зарчим:
--   1) Апп захиалга өгсний дараа тухайн утасны "push token"-ийг set_push_token-оор хадгална.
--   2) Админ захиалгын төлөв эсвэл төлбөрийг өөрчлөх бүрд orders_push триггер
--      Expo-гийн мэдэгдлийн сервер (exp.host) рүү мессеж илгээнэ.
--   Нууц түлхүүр шаардлагагүй.

-- pg_net: Postgres-оос интернэт рүү HTTP хүсэлт илгээх Supabase-ийн өргөтгөл
create extension if not exists pg_net;

alter table orders add column if not exists push_token text;

-- 1. Апп push token хадгална (захиалгын id + нууц token таарах ёстой)
create or replace function set_push_token(p_id bigint, p_token text, p_push text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if p_push !~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,100}\]$' then raise exception 'invalid'; end if;
  update orders set push_token = p_push where id = p_id and token = p_token;
  return found;
end $$;
revoke all on function set_push_token(bigint, text, text) from public;
grant execute on function set_push_token(bigint, text, text) to anon, authenticated;

-- 2. Төлөв өөрчлөгдөхөд мэдэгдэл илгээнэ
create or replace function push_order_update() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare
  n text := '№' || new.id;
  amt text := to_char(new.total, 'FM999,999,999') || '₮';
  t text;
  b text;
begin
  if new.push_token is null then return new; end if;

  if new.status is distinct from old.status then
    case new.status
      when 'accepted' then
        t := '✅ Захиалга баталгаажлаа';
        b := n || ' захиалгыг ресторан хүлээж авлаа.' ||
             case when new.scheduled_for is not null
                  then ' Таны сонгосон цагт бэлэн болно.'
                  else ' Удахгүй бэлтгэж эхэлнэ.' end;
      when 'cooking' then
        t := '👨‍🍳 Хоолыг бэлтгэж байна';
        b := n || ' таны хоол хийгдэж байна.';
      when 'delivering' then
        t := '🛵 Захиалга замд гарлаа';
        b := n || ' таны захиалга хүргэлтэд гарлаа.' ||
             case when new.courier_name is not null or new.courier_phone is not null
                  then ' Хүргэгч: ' || trim(coalesce(new.courier_name, '') || ' ' || coalesce(new.courier_phone, '')) || '.'
                  else '' end;
      when 'ready' then
        t := '🛍️ Захиалга бэлэн боллоо';
        b := n || ' бэлэн боллоо. Эрхэс ресторанаас ирж авна уу.';
      when 'done' then
        if new.type = 'delivery' then
          t := '🎉 Захиалга хүргэгдлээ';
          b := n || ' хүргэгдлээ. Сайхан хооллоорой!';
        else
          t := '🎉 Захиалга хүлээлгэн өглөө';
          b := n || '. Эрхэсийг сонгосонд баярлалаа. Сайхан хооллоорой!';
        end if;
      when 'cancelled' then
        t := '❌ Захиалга цуцлагдлаа';
        b := n || ' цуцлагдлаа. Асуух зүйл байвал 88443608 руу залгана уу.';
      else
        return new;
    end case;
  elsif new.payment_status = 'paid' and old.payment_status is distinct from 'paid' then
    t := '💳 Төлбөр баталгаажлаа';
    b := n || ' захиалгын ' || amt || ' төлбөр орлоо. Баярлалаа!';
  else
    return new;
  end if;

  -- Мэдэгдэл илгээхэд алдаа гарсан ч захиалгын өөрчлөлт хадгалагдана
  begin
    perform net.http_post(
      url := 'https://exp.host/--/api/v2/push/send',
      body := jsonb_build_object(
        'to', new.push_token, 'title', t, 'body', b, 'sound', 'default',
        'priority', 'high', 'channelId', 'orders',
        'data', jsonb_build_object('orderId', new.id, 'token', new.token)),
      headers := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb);
  exception when others then
    raise warning 'push failed for order %: %', new.id, sqlerrm;
  end;
  return new;
end $$;

drop trigger if exists orders_push on orders;
create trigger orders_push after update of status, payment_status on orders
  for each row execute function push_order_update();


-- ############ 004_notifications.sql ############
-- 4-р шинэчлэл: аппын "Мэдэгдэл" хэсэгт төлбөр баталгаажсан цагийг харуулна.
-- 003_push.sql-ийн дараа Supabase → SQL Editor дээр нэг удаа ажиллуулна.

alter table orders add column if not exists paid_at timestamptz;

-- Төлөв өөрчлөгдсөн цаг + төлбөр орсон цагийг тэмдэглэнэ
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

-- Захиалгын явц: paid_at нэмэгдсэн
create or replace function get_order(p_id bigint, p_token text) returns jsonb
language sql security definer set search_path = public as $$
  select jsonb_build_object(
    'id', id, 'status', status, 'type', type, 'items', items, 'subtotal', subtotal,
    'delivery_fee', delivery_fee, 'total', total, 'scheduled_for', scheduled_for,
    'created_at', created_at, 'payment', payment, 'payment_status', payment_status, 'paid_at', paid_at,
    'address', address, 'lat', lat, 'lng', lng,
    'distance_km', distance_km, 'status_times', status_times,
    'courier_name', courier_name, 'courier_phone', courier_phone)
  from orders where id = p_id and token = p_token;
$$;
revoke all on function get_order(bigint, text) from public;
grant execute on function get_order(bigint, text) to anon, authenticated;


-- ############ 005_storage.sql ############
-- 5-р шинэчлэл: админ хуудаснаас хоолны зургийг компьютерээс оруулах.
-- Supabase → SQL Editor дээр нэг удаа ажиллуулна. Дахин ажиллуулсан ч алдаагүй.

-- "menu" нэртэй нийтэд харагдах зургийн сав (5MB хүртэл, зөвхөн зураг)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menu', 'menu', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Хэн ч харж болно; зөвхөн нэвтэрсэн ажилтан (админ) оруулах, солих, устгах эрхтэй
drop policy if exists "menu images read" on storage.objects;
drop policy if exists "menu images staff insert" on storage.objects;
drop policy if exists "menu images staff update" on storage.objects;
drop policy if exists "menu images staff delete" on storage.objects;

create policy "menu images read" on storage.objects for select using (bucket_id = 'menu');
create policy "menu images staff insert" on storage.objects for insert to authenticated with check (bucket_id = 'menu');
create policy "menu images staff update" on storage.objects for update to authenticated using (bucket_id = 'menu') with check (bucket_id = 'menu');
create policy "menu images staff delete" on storage.objects for delete to authenticated using (bucket_id = 'menu');


-- ############ 006_cleanup.sql ############
-- 6-р шинэчлэл: 30 хоногоос хуучин захиалгыг шөнө бүр автоматаар устгана.
-- Supabase → SQL Editor дээр нэг удаа ажиллуулна. Дахин ажиллуулсан ч алдаагүй.
-- Хадгалах хугацааг өөрчлөх бол доорх '30 days'-ийг солиод дахин ажиллуулна.

-- pg_cron: Supabase-ийн цагийн хуваарьт ажил (Database → Extensions → pg_cron)
create extension if not exists pg_cron;

-- Хуучин захиалгыг устгах функц (гараар ч дуудаж болно: select purge_old_orders();)
create or replace function purge_old_orders() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from orders where created_at < now() - interval '30 days';
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function purge_old_orders() from public, anon, authenticated;

-- Өдөр бүр 19:00 UTC = Улаанбаатарын 03:00-д ажиллана (ижил нэртэй ажил байвал шинэчилнэ)
select cron.schedule('erhes-purge-old-orders', '0 19 * * *', 'select public.purge_old_orders()');

-- Одоо байгаа хуучин захиалгыг шууд нэг удаа цэвэрлэнэ
select purge_old_orders() as deleted_now;


-- ############ 007_hotel.sql ############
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


-- ############ 008_hotel_zasvar.sql ############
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


-- ############ 009_web_push.sql ############
-- 9-р шинэчлэл: вэб апп (утсанд суулгасан PWA) руу push мэдэгдэл.
-- Supabase → SQL Editor дээр нэг удаа ажиллуулна. Дахин ажиллуулсан ч алдаагүй.
-- Өмнөх (утасны апп-ын Expo) мэдэгдэлд огт хүрэхгүй — түүнтэй зэрэгцэн ажиллана.
--
-- Ажиллах зарчим:
--   1) Хэрэглэгч "Мэдэгдэл асаах" дарахад вэб апп subscription-оо set_web_push-оор захиалгад холбоно.
--   2) Захиалгын төлөв/төлбөр өөрчлөгдөхөд orders_web_push триггер "web-push" функц руу илгээнэ.
--   3) VAPID түлхүүрийг анх хэрэглэгдэх үед автоматаар үүсгэж энд хадгална (хэн ч гараар оруулахгүй).

create extension if not exists pg_net;

alter table orders add column if not exists web_push jsonb;

-- Тохиргоо: зөвхөн серверийн функцууд уншина (anon/authenticated хандах эрхгүй)
create table if not exists push_config (
  id int primary key default 1 check (id = 1),
  fn_url text not null default 'https://swewuxxubpkuwhdifjtr.supabase.co/functions/v1/web-push',
  vapid_public text,
  vapid_private text,
  gen_req bigint,
  gen_at timestamptz
);
insert into push_config (id) values (1) on conflict do nothing;
alter table push_config enable row level security;
revoke all on push_config from anon, authenticated;

-- 1. Апп-д нээлттэй (public) VAPID түлхүүрийг өгнө. Анх удаа бол үүсгүүлж эхэлнэ → хэдэн секундын дараа бэлэн.
create or replace function web_push_key() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare c push_config; r record; k jsonb;
begin
  select * into c from push_config where id = 1 for update;
  if c.vapid_public is not null then return c.vapid_public; end if;
  if c.gen_req is not null then
    select status_code, content into r from net._http_response where id = c.gen_req;
    if found and r.status_code = 200 then
      k := r.content::jsonb;
      if k ? 'publicKey' and k ? 'privateKey' then
        update push_config set vapid_public = k->>'publicKey', vapid_private = k->>'privateKey' where id = 1;
        return k->>'publicKey';
      end if;
    end if;
    if not found and c.gen_at > now() - interval '1 minute' then return null; end if; -- хүлээж байна
  end if;
  update push_config set gen_req = net.http_get(c.fn_url || '?gen=1'), gen_at = now() where id = 1;
  return null;
end $$;
revoke all on function web_push_key() from public;
grant execute on function web_push_key() to anon, authenticated;

-- 2. Subscription-ийг захиалгад холбоно (захиалгын id + нууц token таарах ёстой)
create or replace function set_web_push(p_id bigint, p_token text, p_sub jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(p_sub->>'endpoint', '') !~ '^https://' or length(p_sub::text) > 2000
     or p_sub->'keys'->>'p256dh' is null or p_sub->'keys'->>'auth' is null then
    raise exception 'invalid';
  end if;
  update orders set web_push = jsonb_build_object('endpoint', p_sub->>'endpoint', 'keys',
    jsonb_build_object('p256dh', p_sub->'keys'->>'p256dh', 'auth', p_sub->'keys'->>'auth'))
  where id = p_id and token = p_token;
  return found;
end $$;
revoke all on function set_web_push(bigint, text, jsonb) from public;
grant execute on function set_web_push(bigint, text, jsonb) to anon, authenticated;

-- Дотоод: web-push функц руу илгээнэ (алдаа гарсан ч өөрчлөлт хадгалагдана)
create or replace function _web_push_send(p_subs jsonb, p_title text, p_body text, p_url text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare c push_config;
begin
  select * into c from push_config where id = 1;
  if c.vapid_private is null or jsonb_array_length(p_subs) = 0 then return; end if;
  perform net.http_post(
    url := c.fn_url,
    body := jsonb_build_object(
      'vapid', jsonb_build_object('publicKey', c.vapid_public, 'privateKey', c.vapid_private),
      'subs', p_subs, 'title', p_title, 'body', p_body, 'url', p_url),
    headers := '{"Content-Type": "application/json"}'::jsonb);
exception when others then
  raise warning 'web push failed: %', sqlerrm;
end $$;
revoke all on function _web_push_send(jsonb, text, text, text) from public, anon, authenticated;

-- 3. Төлөв өөрчлөгдөхөд вэб мэдэгдэл (текст нь утасны апп-ын мэдэгдэлтэй яг ижил)
create or replace function web_push_order_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  n text := '№' || new.id;
  amt text := to_char(new.total, 'FM999,999,999') || '₮';
  t text;
  b text;
begin
  if new.web_push is null then return new; end if;

  if new.status is distinct from old.status then
    case new.status
      when 'accepted' then
        t := '✅ Захиалга баталгаажлаа';
        b := n || ' захиалгыг ресторан хүлээж авлаа.' ||
             case when new.scheduled_for is not null
                  then ' Таны сонгосон цагт бэлэн болно.'
                  else ' Удахгүй бэлтгэж эхэлнэ.' end;
      when 'cooking' then
        t := '👨‍🍳 Хоолыг бэлтгэж байна';
        b := n || ' таны хоол хийгдэж байна.';
      when 'delivering' then
        t := '🛵 Захиалга замд гарлаа';
        b := n || ' таны захиалга хүргэлтэд гарлаа.' ||
             case when new.courier_name is not null or new.courier_phone is not null
                  then ' Хүргэгч: ' || trim(coalesce(new.courier_name, '') || ' ' || coalesce(new.courier_phone, '')) || '.'
                  else '' end;
      when 'ready' then
        t := '🛍️ Захиалга бэлэн боллоо';
        b := n || ' бэлэн боллоо. Эрхэс ресторанаас ирж авна уу.';
      when 'done' then
        if new.type = 'delivery' then
          t := '🎉 Захиалга хүргэгдлээ';
          b := n || ' хүргэгдлээ. Сайхан хооллоорой!';
        else
          t := '🎉 Захиалга хүлээлгэн өглөө';
          b := n || '. Эрхэсийг сонгосонд баярлалаа. Сайхан хооллоорой!';
        end if;
      when 'cancelled' then
        t := '❌ Захиалга цуцлагдлаа';
        b := n || ' цуцлагдлаа. Асуух зүйл байвал 88443608 руу залгана уу.';
      else
        return new;
    end case;
  elsif new.payment_status = 'paid' and old.payment_status is distinct from 'paid' then
    t := '💳 Төлбөр баталгаажлаа';
    b := n || ' захиалгын ' || amt || ' төлбөр орлоо. Баярлалаа!';
  else
    return new;
  end if;

  perform _web_push_send(jsonb_build_array(new.web_push), t, b, 'order/' || new.id || '?t=' || new.token);
  return new;
end $$;

drop trigger if exists orders_web_push on orders;
create trigger orders_web_push after update of status, payment_status on orders
  for each row execute function web_push_order_update();

-- 4. Буудлын 100 оноо: тухайн дугаартай вэб апп-ууд руу мөн илгээнэ (утасны апп-ынх хэвээр)
create or replace function _loyalty_notify(p_phone text) returns int
language plpgsql security definer set search_path = public as $$
declare t text; n int := 0; w jsonb;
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

  select coalesce(jsonb_agg(s), '[]'::jsonb) into w from (
    select web_push s from orders
    where phone = p_phone and web_push is not null
    group by web_push order by max(created_at) desc limit 3) q;
  if jsonb_array_length(w) > 0 then
    perform _web_push_send(w, '🎉 Баяр хүргэе!',
      'Та 100 оноо хүрч 30,000₮-ийн хөнгөлөлт эдлэх эрхтэй боллоо. Баяр хүргэе!', '');
    n := n + jsonb_array_length(w);
  end if;
  return n;
end $$;
revoke all on function _loyalty_notify(text) from public, anon, authenticated;

-- Түлхүүр үүсгэлтийг одоо эхлүүлнэ (хэдэн секундын дараа бэлэн болно)
select web_push_key();
