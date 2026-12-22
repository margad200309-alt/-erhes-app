-- 014: НУУЦ ҮГ СЭРГЭЭХ (ажилтнаар код авах)
-- Supabase → SQL Editor → New query → БҮХ агуулгыг хуулж буулгаад → Run
--
-- * Захиалагч сайтаас хүсэлт илгээнэ → админд гарна → ажилтан тэр дугаар руу залгаж 6 оронтой код хэлнэ → захиалагч шинэ нууц үгээ өөрөө тавина.
-- * Одоо байгаа бүртгэл, нууц үг, захиалга өөрчлөгдөхгүй. Хэдэн ч удаа ажиллуулж болно.
-- * Алдаа гарвал юу ч өөрчлөгдөхгүй.
begin;

do $$ begin
  if to_regprocedure('public.is_site_admin()') is null or to_regclass('public.customers') is null then
    raise exception 'Эхлээд ERHES_SHINE.sql-ийг ажиллуулна уу.';
  end if;
end $$;

-- Кодын зөвхөн шифрлэсэн хэлбэр хадгалагдана. Хүснэгт рүү шууд хандах эрх хэнд ч байхгүй
create table if not exists pw_resets (
  phone text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  requested_at timestamptz not null default now(),
  dismissed_at timestamptz,
  code_hash text,
  code_until timestamptz,
  tries int not null default 0
);
alter table pw_resets enable row level security;
revoke all on pw_resets from public, anon, authenticated;

-- 1. Захиалагч: хүсэлт илгээх. Бүртгэлгүй дугаар байсан ч адилхан хариулна (хэн бүртгэлтэйг задлахгүй)
create or replace function pw_request(p_phone text) returns void
language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  if coalesce(p_phone, '') !~ '^[0-9]{8}$' then raise exception 'bad_phone'; end if;
  select id into u from auth.users where email = p_phone || '@swewuxxubpkuwhdifjtr.supabase.co';
  if u is null or exists (select 1 from site_admins where user_id = u) then return; end if;
  if (select count(*) from pw_resets where requested_at > now() - interval '1 hour') >= 50 then return; end if;
  insert into pw_resets(phone, user_id) values (p_phone, u)
  on conflict (phone) do update
    set user_id = excluded.user_id, requested_at = now(), dismissed_at = null, code_hash = null, code_until = null, tries = 0
    where pw_resets.requested_at < now() - interval '24 hours' or pw_resets.dismissed_at < now() - interval '1 hour';
end $$;

-- 2. Ажилтан: хүлээгдэж буй хүсэлтүүд
create or replace function pw_list() returns table (phone text, name text, requested_at timestamptz, code_until timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_site_admin() then raise exception 'forbidden'; end if;
  return query select r.phone,
      left(coalesce(nullif(trim(c.name), ''), nullif(trim(a.raw_user_meta_data->>'name'), '')), 80),
      r.requested_at, case when r.code_hash is not null and r.code_until > now() then r.code_until end
    from pw_resets r join auth.users a on a.id = r.user_id left join customers c on c.user_id = r.user_id
    where r.dismissed_at is null and r.requested_at > now() - interval '24 hours' order by r.requested_at;
end $$;

-- 3. Ажилтан: код гаргах (30 минут хүчинтэй). Шинэ код гаргавал хуучин нь хүчингүй болно
create or replace function pw_code(p_phone text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare b bytea := gen_random_bytes(6); c text;
begin
  if not is_site_admin() then raise exception 'forbidden'; end if;
  c := lpad(((('x' || encode(b, 'hex'))::bit(48)::bigint) % 1000000)::text, 6, '0');
  update pw_resets r set code_hash = crypt(c, gen_salt('bf')), code_until = now() + interval '30 minutes', tries = 0
    where r.phone = p_phone and r.dismissed_at is null and r.requested_at > now() - interval '24 hours'
      and not exists (select 1 from site_admins s where s.user_id = r.user_id);
  if not found then raise exception 'no_request'; end if;
  return c;
end $$;

-- 4. Ажилтан: хүсэлтийг хаах
create or replace function pw_dismiss(p_phone text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_site_admin() then raise exception 'forbidden'; end if;
  update pw_resets set dismissed_at = now(), code_hash = null, code_until = null where phone = p_phone;
end $$;

-- 5. Захиалагч: код + шинэ нууц үг. Нэг кодыг 5 удаа буруу оруулбал хүчингүй болно
create or replace function pw_reset(p_phone text, p_code text, p_password text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare r pw_resets;
begin
  if length(coalesce(p_password, '')) < 6 then raise exception 'pw_short'; end if;
  if octet_length(p_password) > 72 then raise exception 'pw_long'; end if;
  select * into r from pw_resets where phone = p_phone for update;
  if not found or r.dismissed_at is not null or r.code_hash is null or r.code_until < now() or r.tries >= 5
     or exists (select 1 from site_admins where user_id = r.user_id) then return false; end if;
  if r.code_hash <> crypt(coalesce(p_code, ''), r.code_hash) then
    update pw_resets set tries = tries + 1 where phone = p_phone;
    return false;
  end if;
  update auth.users set encrypted_password = crypt(p_password, gen_salt('bf', 10)), updated_at = now() where id = r.user_id;
  delete from pw_resets where phone = p_phone;
  -- Хуучин төхөөрөмжүүдээс гаргана. Энэ хэсэг болоогүй ч нууц үг солигдоно
  begin
    delete from auth.sessions where user_id = r.user_id;
    if to_regclass('public.push_subs') is not null then execute 'delete from public.push_subs where user_id = $1' using r.user_id; end if;
  exception when others then raise warning 'sessions: %', sqlerrm; end;
  return true;
end $$;

revoke all on function pw_request(text), pw_list(), pw_code(text), pw_dismiss(text), pw_reset(text, text, text) from public, anon, authenticated;
grant execute on function pw_request(text), pw_reset(text, text, text) to anon, authenticated;
grant execute on function pw_list(), pw_code(text), pw_dismiss(text) to authenticated;

notify pgrst, 'reload schema';
commit;

select 'Бэлэн. Нууц үг сэргээх хэсэг ажиллана.' as "Үр дүн";
