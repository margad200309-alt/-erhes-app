-- 023: ГАЗРЫН ЗУРАГ ДЭЭР ЦЭГ ТАВИХ ЗААВАЛ БИШ. Зөвхөн хаягаа бичсэн хүргэлтийн захиалгыг хүлээж авна
-- Supabase → SQL Editor → "+" New query (хоосон цонх) → БҮХ агуулгыг буулгаад → Run
-- * Байгаа захиалга өөрчлөгдөхгүй. Хэдэн ч удаа ажиллуулж болно.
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

  -- Цэг тавиагүй бол хүргэлтийн үнэ 0-ээр орж, ресторан утсаар тохироод админаас оруулна
  if v_type = 'delivery' and nullif(p->>'lat','') is not null then
    if (p->>'lng') is null then raise exception 'invalid'; end if;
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
          case when v_type = 'delivery' then nullif(p->>'lat','')::float8 end,
          case when v_type = 'delivery' then nullif(p->>'lng','')::float8 end,
          v_dist, left(p->>'note', 300), coalesce(p->>'payment','cash'),
          coalesce(p->>'vat_type','person'), p->>'vat_reg', left(p->>'vat_name', 120),
          v_items, v_sub, v_fee, v_pack, v_sub + v_fee + v_pack, v_sched, v_dine,
          case when v_dine then least(30, greatest(1, coalesce((p->>'guests')::int, 1))) end)
  returning * into r;

  return jsonb_build_object('id', r.id, 'token', r.token);
end $$;

select 'Болсон: цэггүй захиалга хүлээж авна' as "Төлөв";
