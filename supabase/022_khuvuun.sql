-- 022: ХӨВҮҮН БУУДАЛ (хоёр дахь буудлын өрөө, төрөл)
-- Supabase → SQL Editor → New query → БҮХ агуулгыг хуулж буулгаад → Run
--
-- * Эрхэс буудлын одоо байгаа өрөө, төрөл, үнэ, зураг, оноо, захиалга ХЭВЭЭР үлдэнэ.
-- * Хэдэн ч удаа ажиллуулж болно. Алдаа гарвал юу ч өөрчлөгдөхгүй.
begin;

do $$ begin
  if to_regclass('public.rooms') is null or to_regclass('public.hotel_room_types') is null or to_regclass('public.admin_log') is null then
    raise exception 'Эхлээд ERHES_SHINE.sql, 011_buudal.sql, 018_ajiltan.sql-ийг ажиллуулна уу.';
  end if;
end $$;

-- Аль буудлынх вэ. Одоо байгаа бүх мөр Эрхэсийнх болно
alter table rooms add column if not exists hotel text not null default 'erkhes' check (hotel in ('erkhes', 'khovuun'));
alter table hotel_room_types add column if not exists hotel text not null default 'erkhes' check (hotel in ('erkhes', 'khovuun'));

-- Хоёр буудалд адилхан дугаартай өрөө, адилхан нэртэй төрөл байж болно (нэг буудал дотор давхцахгүй)
create unique index if not exists rooms_hotel_number on rooms(hotel, number);
create unique index if not exists hotel_room_types_hotel_name on hotel_room_types(hotel, name);
alter table rooms drop constraint if exists rooms_number_key;
alter table hotel_room_types drop constraint if exists hotel_room_types_name_key;

-- Төрлийн нэр солиход зөвхөн тэр буудлын өрөө дагаж солигдоно
create or replace function hotel_type_renamed() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.name is distinct from old.name then
    update rooms set type = new.name, updated_at = now() where trim(type) = old.name and hotel = old.hotel;
  end if;
  return null;
end $$;

-- Сайтад харуулах мэдээлэл: зөвхөн төрөл, сул өрөөний тоо. Зочны нэр, утас, өрөөний дугаар ГАРАХГҮЙ
create or replace function hotel_rooms() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'hotel', t.hotel, 'name', t.name, 'price', t.price, 'capacity', t.capacity,
      'amenities', t.amenities, 'description', t.description, 'images', t.images,
      'total', (select count(*) from rooms r where r.hotel = t.hotel and trim(r.type) = t.name),
      'free', (select count(*) from rooms r where r.hotel = t.hotel and trim(r.type) = t.name and r.status = 'free')) order by t.sort, t.id), '[]'::jsonb)
  from hotel_room_types t where t.active;
$$;

-- Ажилтны түүхэнд аль буудлын өрөө болохыг бичнэ
create or replace function admin_log_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end; n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  r jsonb := coalesce(n, o); h text := case when coalesce(n, o)->>'hotel' = 'khovuun' then 'Хөвүүн · ' else '' end; t text; c text[] := '{}';
begin
  if auth.uid() is null or pg_trigger_depth() > 1 then return null; end if;
  if tg_table_name = 'orders' then
    if tg_op = 'DELETE' then c := array['устгасан'];
    else
      if n->>'status' is distinct from o->>'status' then
        c := c || case n->>'status' when 'accepted' then 'хүлээж авсан' when 'cooking' then 'бэлтгэж эхэлсэн' when 'delivering' then 'хүргэлтэнд гаргасан'
          when 'ready' then 'бэлэн болгосон' when 'done' then 'дуусгасан' when 'cancelled' then 'цуцалсан' else 'шинэ төлөвт буцаасан' end; end if;
      if n->>'payment_status' is distinct from o->>'payment_status' then
        c := c || case when n->>'payment_status' = 'paid' then 'төлбөр орсон гэж тэмдэглэсэн' else 'төлбөрийн тэмдэглэгээг буцаасан' end; end if;
      if c = '{}' and (n->>'courier_name' is distinct from o->>'courier_name' or n->>'courier_phone' is distinct from o->>'courier_phone') then c := c || 'хүргэгчийг өөрчилсөн'::text; end if;
    end if;
    if c <> '{}' then t := 'Захиалга #' || (r->>'id') || ': ' || array_to_string(c, ', '); end if;
  elsif tg_table_name = 'menu_items' then
    if tg_op = 'INSERT' then c := array['нэмсэн, ' || (n->>'price') || '₮']; elsif tg_op = 'DELETE' then c := array['устгасан'];
    else
      if n->>'price' is distinct from o->>'price' then c := c || ('үнэ ' || (o->>'price') || '₮ → ' || (n->>'price') || '₮'); end if;
      if n->>'available' is distinct from o->>'available' then c := c || case when (n->>'available')::boolean then 'байгаа болгосон' else 'дууссан болгосон' end; end if;
      if n->>'active' is distinct from o->>'active' then c := c || case when (n->>'active')::boolean then 'цэсэнд буцааж нэмсэн' else 'цэснээс хассан' end; end if;
      if n->>'name' is distinct from o->>'name' then c := c || ('нэр сольсон, өмнө нь "' || (o->>'name') || '"'); end if;
      if n->>'img' is distinct from o->>'img' then c := c || 'зураг сольсон'::text; end if;
      if (n - array['price','available','active','name','img']) is distinct from (o - array['price','available','active','name','img']) then c := c || 'мэдээлэл зассан'::text; end if;
    end if;
    if c <> '{}' then t := 'Хоол "' || (r->>'name') || '": ' || array_to_string(c, ', '); end if;
  elsif tg_table_name = 'rooms' then
    if tg_op = 'INSERT' then c := array['нэмсэн']; elsif tg_op = 'DELETE' then c := array['устгасан'];
    else
      if n->>'status' is distinct from o->>'status' then
        c := c || case when n->>'status' = 'free' then 'чөлөөлсөн' else 'зочин оруулсан' || coalesce(' (' || (n->>'guest_phone') || ')', '') end; end if;
      if n->>'number' is distinct from o->>'number' then c := c || ('дугаар сольсон, өмнө нь ' || (o->>'number')); end if;
      if n->>'type' is distinct from o->>'type' then c := c || ('төрөл: ' || (n->>'type')); end if;
    end if;
    if c <> '{}' then t := h || (r->>'number') || ' тоот өрөө: ' || array_to_string(c, ', '); end if;
  elsif tg_table_name = 'hotel_room_types' then
    t := h || 'Өрөөний төрөл "' || (r->>'name') || '": ' || case tg_op when 'INSERT' then 'нэмсэн' when 'DELETE' then 'устгасан' else 'зассан' end;
  elsif tg_table_name = 'loyalty_log' then
    if n->>'reason' = 'redeem' then t := 'Оноо ' || (n->>'phone') || ': хөнгөлөлт ашигласан (' || (n->>'delta') || ')';
    elsif n->>'reason' <> 'stay' then t := 'Оноо ' || (n->>'phone') || ': гараар зассан (' || case when (n->>'delta')::int > 0 then '+' else '' end || (n->>'delta') || ')'; end if;
  elsif tg_table_name = 'loyalty' then t := 'Оноо ' || (o->>'phone') || ': дугаарыг устгасан';
  elsif tg_table_name = 'settings' then t := 'Тохиргоо зассан';
  elsif tg_table_name = 'pw_resets' then
    if n->>'code_hash' is not null and n->>'code_hash' is distinct from o->>'code_hash' then t := 'Нууц үг сэргээх код гаргасан: ' || (n->>'phone'); end if;
  end if;
  if t is not null then perform admin_note(t); end if;
  return null;
exception when others then raise warning 'admin_log: %', sqlerrm; return null; -- түүх бичиж чадаагүй ч үйлдэл хэвийн хадгалагдана
end $$;

commit;
notify pgrst, 'reload schema';

-- Доор хоёр буудал гарвал амжилттай (Хөвүүн эхэндээ 0 өрөөтэй, админаас нэмнэ)
select h.n as "Буудал", (select count(*) from rooms r where r.hotel = h.k) as "Өрөөний тоо", (select count(*) from hotel_room_types t where t.hotel = h.k) as "Төрлийн тоо"
from (values ('erkhes', 'Эрхэс'), ('khovuun', 'Хөвүүн')) h(k, n);
