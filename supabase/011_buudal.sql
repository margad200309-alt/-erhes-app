-- 011: БУУДЛЫН ЦЭС (өрөөний төрөл: үнэ, зураг, тайлбар)
-- Supabase → SQL Editor → New query → БҮХ агуулгыг хуулж буулгаад → Run
--
-- * ERHES_SHINE.sql-ийн дараа ажиллуулна (та үүнийг аль хэдийн ажиллуулсан).
-- * Байгаа цэс, захиалга, өрөө, оноонд хүрэхгүй. Хэдэн ч удаа ажиллуулж болно.
-- * Алдаа гарвал юу ч өөрчлөгдөхгүй.
begin;

do $$ begin
  if to_regprocedure('public.is_site_admin()') is null or to_regclass('public.rooms') is null then
    raise exception 'Эхлээд ERHES_SHINE.sql-ийг ажиллуулна уу.';
  end if;
end $$;

-- Өрөөний төрөл. rooms.type-ийн нэртэй таарч холбогдоно
create table if not exists hotel_room_types (
  id bigserial primary key,
  name text not null unique check (length(trim(name)) between 1 and 40),
  price int check (price >= 0),                                   -- 1 хоногийн үнэ; хоосон бол "утсаар лавлана"
  capacity int check (capacity between 1 and 20),                 -- хэдэн хүн
  amenities text check (length(amenities) <= 300),                -- таслалаар: WiFi, ТВ, Халуун ус
  description text check (length(description) <= 600),
  images jsonb not null default '[]' check (jsonb_typeof(images) = 'array' and jsonb_array_length(images) <= 8),
  active boolean not null default true,                           -- сайтад харагдах эсэх
  sort int not null default 0,
  updated_at timestamptz not null default now()
);

-- Одоо байгаа өрөөнүүдийн төрлөөр эхлүүлнэ (үнэ, зургийг админаас оруулна)
insert into hotel_room_types(name)
select distinct trim(type) from rooms
where length(trim(type)) between 1 and 40 and not exists (select 1 from hotel_room_types);

-- Төрлийн нэрийг солиход тэр төрлийн өрөөнүүд дагаж солигдоно
create or replace function hotel_type_renamed() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.name is distinct from old.name then
    update rooms set type = new.name, updated_at = now() where trim(type) = old.name;
  end if;
  return null;
end $$;
drop trigger if exists hotel_type_renamed on hotel_room_types;
create trigger hotel_type_renamed after update of name on hotel_room_types for each row execute function hotel_type_renamed();

-- Сайтад харуулах мэдээлэл: зөвхөн төрөл, сул өрөөний тоо. Зочны нэр, утас, өрөөний дугаар ГАРАХГҮЙ
create or replace function hotel_rooms() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'price', t.price, 'capacity', t.capacity,
      'amenities', t.amenities, 'description', t.description, 'images', t.images,
      'total', (select count(*) from rooms r where trim(r.type) = t.name),
      'free', (select count(*) from rooms r where trim(r.type) = t.name and r.status = 'free')) order by t.sort, t.id), '[]'::jsonb)
  from hotel_room_types t where t.active;
$$;

-- Эрх: зөвхөн админ засна
alter table hotel_room_types enable row level security;
drop policy if exists "erhes admin room types" on hotel_room_types;
create policy "erhes admin room types" on hotel_room_types for all to authenticated using (is_site_admin()) with check (is_site_admin());
revoke all on hotel_room_types from anon, authenticated;
grant select, insert, update, delete on hotel_room_types to authenticated;
grant usage, select on sequence hotel_room_types_id_seq to authenticated;
revoke all on function hotel_rooms() from public;
grant execute on function hotel_rooms() to anon, authenticated;
revoke all on function hotel_type_renamed() from public, anon, authenticated;

commit;
notify pgrst, 'reload schema';

-- Доор өрөөний төрлүүд гарвал амжилттай
select t.name as "Төрөл", (select count(*) from rooms r where trim(r.type) = t.name) as "Өрөөний тоо", t.price as "Үнэ" from hotel_room_types t order by t.sort, t.id;
