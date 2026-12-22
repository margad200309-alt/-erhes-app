-- 012: АДМИНЫ ЗАХИАЛГА ДЭЭР БҮРТГЭЛИЙН НЭР ХАРУУЛАХ
-- Supabase → SQL Editor → New query → БҮХ агуулгыг хуулж буулгаад → Run
--
-- * ERHES_SHINE.sql-ийн дараа ажиллуулна (та үүнийг аль хэдийн ажиллуулсан).
-- * Захиалгад зөвхөн "нэр" багана нэмнэ, өөр юу ч өөрчлөхгүй. Хэдэн ч удаа ажиллуулж болно.
-- * Алдаа гарвал юу ч өөрчлөгдөхгүй.
begin;

do $$ begin
  if to_regprocedure('public.is_site_admin()') is null or to_regclass('public.customers') is null then
    raise exception 'Эхлээд ERHES_SHINE.sql-ийг ажиллуулна уу.';
  end if;
end $$;

alter table orders add column if not exists customer_name text;

-- Бүртгэлийн нэр: "Миний бүртгэл" дэх нэр, байхгүй бол бүртгүүлэхдээ бичсэн нэр
create or replace function customer_name_of(u uuid) returns text
language sql stable security definer set search_path = public as $$
  select left(coalesce(
    (select nullif(trim(name), '') from customers where user_id = u),
    (select nullif(trim(raw_user_meta_data->>'name'), '') from auth.users where id = u)), 80);
$$;

-- Шинэ захиалга бүрд нэвтэрсэн хүний нэрийг сервер өөрөө бичнэ (нэвтрээгүй бол хоосон)
create or replace function orders_set_name() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.customer_name := case when new.user_id is null then null else customer_name_of(new.user_id) end;
  return new;
end $$;
drop trigger if exists orders_set_name on orders;
create trigger orders_set_name before insert on orders for each row execute function orders_set_name();

revoke all on function customer_name_of(uuid), orders_set_name() from public, anon, authenticated;

-- Нэвтэрч өгсөн өмнөх захиалгуудад нэрийг нөхнө
update orders set customer_name = customer_name_of(user_id)
where user_id is not null and customer_name is null and customer_name_of(user_id) is not null;

commit;
notify pgrst, 'reload schema';

select count(*) as "Нийт захиалга", count(customer_name) as "Нэртэй захиалга" from orders;
