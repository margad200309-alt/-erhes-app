-- 018: АЖИЛТАН (админ) НЭМЭХ, ХАСАХ, ТҮҮХ ХАРАХ. Мөн мэдэгдэл дэх рестораны шинэ утас
-- Supabase → SQL Editor → New query → БҮХ агуулгыг хуулж буулгаад → Run
--
-- * Байгаа захиалга, цэс, админ хэвээр үлдэнэ. Хэдэн ч удаа ажиллуулж болно. Алдаа гарвал юу ч өөрчлөгдөхгүй.
-- * Хамгийн эртний админ "Эзэн" болно. Зөвхөн эзэн ажилтан нэмж, хасаж, түүх харна.
-- * Эзнийг солих бол SQL Editor дээр:  select set_site_owner('name@mail.com');
begin;

do $$ begin
  if to_regclass('public.pw_resets') is null or to_regclass('public.hotel_room_types') is null then
    raise exception 'Эхлээд 011, 014 SQL-ийг ажиллуулна уу.';
  end if;
end $$;

alter table site_admins add column if not exists name text check (length(name) <= 60);
alter table site_admins add column if not exists owner boolean not null default false;
update site_admins set owner = true
where not exists (select 1 from site_admins where owner)
  and user_id = (select a.user_id from site_admins a join auth.users u on u.id = a.user_id order by u.created_at, a.created_at, a.user_id limit 1);

create table if not exists admin_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  user_id uuid,          -- ажилтныг хассан ч түүх нь үлдэнэ
  who text not null,
  action text not null
);
create index if not exists admin_log_user on admin_log(user_id, id desc);
create index if not exists admin_log_at on admin_log(at);
alter table admin_log enable row level security;
revoke all on admin_log from anon, authenticated;

create or replace function is_site_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from site_admins where user_id = auth.uid() and owner);
$$;

-- Түүхэнд бичих. Админ биш (захиалагч, систем) бол бичихгүй. 30 хоног хадгална
create or replace function admin_note(p_action text) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into admin_log(user_id, who, action)
  select user_id, coalesce(name, email, 'Админ'), left(p_action, 300) from site_admins where user_id = auth.uid();
  if found then delete from admin_log where at < now() - interval '30 days'; end if;
end $$;

create or replace function admin_log_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end; n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  r jsonb := coalesce(n, o); t text; c text[] := '{}';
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
    if c <> '{}' then t := (r->>'number') || ' тоот өрөө: ' || array_to_string(c, ', '); end if;
  elsif tg_table_name = 'hotel_room_types' then
    t := 'Өрөөний төрөл "' || (r->>'name') || '": ' || case tg_op when 'INSERT' then 'нэмсэн' when 'DELETE' then 'устгасан' else 'зассан' end;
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

drop trigger if exists admin_log_t on orders;
create trigger admin_log_t after update or delete on orders for each row execute function admin_log_change();
drop trigger if exists admin_log_t on menu_items;
create trigger admin_log_t after insert or update or delete on menu_items for each row execute function admin_log_change();
drop trigger if exists admin_log_t on rooms;
create trigger admin_log_t after insert or update or delete on rooms for each row execute function admin_log_change();
drop trigger if exists admin_log_t on hotel_room_types;
create trigger admin_log_t after insert or update or delete on hotel_room_types for each row execute function admin_log_change();
drop trigger if exists admin_log_t on loyalty_log;
create trigger admin_log_t after insert on loyalty_log for each row execute function admin_log_change();
drop trigger if exists admin_log_t on loyalty;
create trigger admin_log_t after delete on loyalty for each row execute function admin_log_change();
drop trigger if exists admin_log_t on settings;
create trigger admin_log_t after update on settings for each row execute function admin_log_change();
drop trigger if exists admin_log_t on pw_resets;
create trigger admin_log_t after update on pw_resets for each row execute function admin_log_change();

-- ---------- Зөвхөн эзэн ----------
create or replace function admin_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_site_owner() then raise exception 'forbidden'; end if;
  return (select jsonb_agg(jsonb_build_object('id', a.user_id, 'email', a.email, 'name', a.name, 'owner', a.owner, 'me', a.user_id = auth.uid(),
      'last_at', (select max(at) from admin_log l where l.user_id = a.user_id)) order by a.owner desc, a.created_at) from site_admins a);
end $$;

create or replace function admin_add(p_user uuid, p_name text) returns void
language plpgsql security definer set search_path = public as $$
declare e text;
begin
  if not is_site_owner() then raise exception 'forbidden'; end if;
  select lower(email) into e from auth.users where id = p_user;
  if e is null or e like '%@swewuxxubpkuwhdifjtr.supabase.co' or nullif(trim(p_name), '') is null then raise exception 'invalid'; end if;
  insert into site_admins(user_id, email, name) values (p_user, e, left(trim(p_name), 60));
  perform admin_note('Ажилтан нэмсэн: ' || left(trim(p_name), 60) || ' (' || e || ')');
exception when unique_violation then raise exception 'exists';
end $$;

create or replace function admin_remove(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare a site_admins;
begin
  if not is_site_owner() then raise exception 'forbidden'; end if;
  delete from site_admins where user_id = p_user and not owner returning * into a; -- эзнийг хасах боломжгүй
  if not found then raise exception 'invalid'; end if;
  delete from push_subs where user_id = p_user;
  perform admin_note('Ажилтан хассан: ' || coalesce(a.name || ' (' || a.email || ')', a.email, ''));
end $$;

create or replace function admin_history(p_user uuid default null, p_before bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_site_owner() then raise exception 'forbidden'; end if;
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.id desc) from
    (select id, at, who, action from admin_log where at > now() - interval '30 days' and (p_user is null or user_id = p_user) and (p_before is null or id < p_before) order by id desc limit 50) x), '[]');
end $$;

-- Ажилтан админд нэвтрэхэд түүхэнд бичнэ (админ биш бол юу ч бичихгүй)
create or replace function admin_login() returns void
language sql security definer set search_path = public as $$ select admin_note('Админд нэвтэрсэн'); $$;

-- 30 хоногоос хуучин түүхийг шөнө бүр устгана
create or replace function purge_admin_log() returns void
language sql security definer set search_path = public as $$ delete from admin_log where at < now() - interval '30 days'; $$;
do $$ begin
  perform cron.schedule('erhes-purge-admin-log', '5 19 * * *', 'select public.purge_admin_log()');
exception when others then raise notice 'pg_cron: %', sqlerrm;
end $$;

-- ЗӨВХӨН SQL Editor-оос
create or replace function set_site_owner(p_email text) returns text
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from site_admins where lower(email) = lower(trim(p_email))) then raise exception 'Ийм админ алга: %', p_email; end if;
  update site_admins set owner = (lower(email) = lower(trim(p_email)));
  return 'Эзэн: ' || p_email;
end $$;

-- Цуцлагдсан захиалгын мэдэгдэл дэх рестораны утас
do $$ begin
  if to_regprocedure('public.orders_notify()') is not null then
    execute replace(pg_get_functiondef('public.orders_notify()'::regprocedure), '88443608', '77553608');
  end if;
end $$;

revoke all on function is_site_owner(), admin_note(text), admin_log_change(), admin_list(), admin_add(uuid, text), admin_remove(uuid),
  admin_history(uuid, bigint), set_site_owner(text), admin_login(), purge_admin_log() from public, anon, authenticated;
grant execute on function admin_list(), admin_add(uuid, text), admin_remove(uuid), admin_history(uuid, bigint), admin_login() to authenticated;
notify pgrst, 'reload schema';
commit;

select a.email as "Админ", case when a.owner then 'ЭЗЭН' else 'Ажилтан' end as "Эрх",
  (select count(*) from admin_log l where l.user_id = a.user_id) as "Түүхийн тоо",
  coalesce((select action from admin_log l where l.user_id = a.user_id order by id desc limit 1), '-') as "Сүүлийн үйлдэл"
from site_admins a order by a.owner desc, a.created_at;
