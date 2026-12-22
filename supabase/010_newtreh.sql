-- 010: Захиалагчийн нэвтрэлт (заавал биш) + админы эрхийг тусгаарлах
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
  and coalesce(raw_app_meta_data->>'provider', 'email') = 'email';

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

-- Дараа нь шинэ ажилтан нэмэх (зөвхөн SQL Editor-оос): select add_site_admin('name@mail.com');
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

commit;
notify pgrst, 'reload schema';

-- Доор админ хүмүүсийн имэйл гарна. Танихгүй имэйл байх ёсгүй.
select email as admin_email, created_at from site_admins order by created_at;
