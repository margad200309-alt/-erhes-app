-- 017: НЭЭЛТИЙН ХАМГААЛАЛТ (хуурамч захиалга, давхардал, ажилтны мэдэгдэл)
-- Supabase → SQL Editor → New query → БҮХ агуулгыг хуулж буулгаад → Run
--
-- * 013_medegdel.sql-ийн дараа ажиллуулна (та аль хэдийн ажиллуулсан).
-- * Байгаа захиалга, цэс, бүртгэл өөрчлөгдөхгүй. Хэдэн ч удаа ажиллуулж болно.
-- * Алдаа гарвал юу ч өөрчлөгдөхгүй.
begin;

do $$ begin
  if to_regprocedure('public.place_order(jsonb)') is null or to_regclass('public.push_subs') is null then
    raise exception 'Эхлээд ERHES_SHINE.sql, 013_medegdel.sql-ийг ажиллуулна уу.';
  end if;
end $$;

-- ---------- 1. Хуурамч захиалгын хязгаар ----------
-- Хязгаарыг өөрчлөх бол доорх orders_guard доторх тоонуудыг засаад дахин ажиллуулна.
create table if not exists order_hits (at timestamptz not null default now(), src text);
create index if not exists order_hits_at on order_hits(at);
alter table order_hits enable row level security;
revoke all on order_hits from anon, authenticated;

-- Хүсэлтийн интернэт хаяг, буцааж уншихааргүй хураангуйлсан хэлбэрээр (мэдэгдэхгүй бол null)
create or replace function request_src() returns text
language plpgsql stable set search_path = public as $$
declare h jsonb; a text; ip inet;
begin
  h := nullif(current_setting('request.headers', true), '')::jsonb;
  a := coalesce(h->>'cf-connecting-ip', trim(split_part(h->>'x-forwarded-for', ',', 1)));
  if coalesce(a, '') = '' then return null; end if;
  ip := a::inet;
  if family(ip) = 6 then ip := network(set_masklen(ip, 64)); end if; -- нэг хэрэглэгч олон IPv6 хаягтай байдаг
  return md5('erkhes' || host(ip));
exception when others then return null;
end $$;

create or replace function orders_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_src text := request_src();
begin
  if jsonb_array_length(new.items) > 100 then raise exception 'invalid'; end if;
  if new.vat_type <> 'org' then new.vat_reg := null; end if;

  perform pg_advisory_xact_lock(hashtext('erkhes_orders_guard')); -- зэрэг ирсэн хүсэлт хязгаарыг тойрохгүй
  delete from order_hits where at < now() - interval '1 hour';
  -- Нэг интернэт хаягаас: 10 минутад 10, цагт 30 (нэг Wi-Fi, гар утасны сүлжээг олон хүн хуваалцдаг тул өгөөмөр)
  if v_src is not null and (
       (select count(*) from order_hits where src = v_src and at > now() - interval '10 minutes') >= 10
    or (select count(*) from order_hits where src = v_src) >= 30) then raise exception 'too_many'; end if;
  -- Нийт сайтаас: 10 минутад 40, цагт 150
  if (select count(*) from order_hits where at > now() - interval '10 minutes') >= 40
    or (select count(*) from order_hits) >= 150 then raise exception 'too_many'; end if;
  insert into order_hits(src) values (v_src);
  return new;
end $$;
drop trigger if exists orders_guard on orders;
create trigger orders_guard before insert on orders for each row execute function orders_guard();

-- ---------- 2. Интернэт тасрахад захиалга давхардахгүй ----------
-- Сайт захиалга бүрд давтагдашгүй код өгнө. Ижил кодтой дахин ирвэл шинэ захиалга үүсгэхгүй, өмнөхийг буцаана.
create table if not exists order_keys (
  key text primary key,
  order_id bigint not null references orders(id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists order_keys_order on order_keys(order_id);
alter table order_keys enable row level security;
revoke all on order_keys from anon, authenticated;

create or replace function place_order_once(p jsonb, p_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{32}$' then raise exception 'invalid'; end if;
  perform pg_advisory_xact_lock(hashtext(p_key));
  select jsonb_build_object('id', o.id, 'token', o.token) into r
    from order_keys k join orders o on o.id = k.order_id where k.key = p_key;
  if r is not null then return r; end if;
  r := place_order(p); -- үнэ, цаг, бүсийн бүх шалгалт хуучнаараа
  delete from order_keys where at < now() - interval '1 day';
  insert into order_keys(key, order_id) values (p_key, (r->>'id')::bigint);
  return r;
end $$;

-- ---------- 3. Шинэ захиалга ирэхэд ажилтны утсанд мэдэгдэл ----------
-- Админ дээр "Мэдэгдэл" асаасан төхөөрөмж бүрд очно. Мэдэгдэл явахгүй байсан ч захиалга хэвийн хадгалагдана.
create or replace function orders_notify_staff() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare c push_config; g record; t text; b text;
begin
  select * into c from push_config where id = 1;
  if c.vapid_private is null then return null; end if;
  t := 'Шинэ захиалга #' || new.id;
  b := case when new.type = 'delivery' then 'Хүргэлт' when new.dine_in then 'Ирж идэх' else 'Очиж авах' end
    || ' · ' || to_char(new.total, 'FM999,999,999') || '₮'
    || case when new.scheduled_for is not null then ' · ' || to_char(new.scheduled_for at time zone 'Asia/Ulaanbaatar', 'MM/DD HH24:MI') || '-д' else '' end;
  for g in -- web-push функц нэг удаад 5 төхөөрөмжид илгээдэг
    select jsonb_agg(jsonb_build_object('endpoint', endpoint, 'keys', keys)) as subs
    from (select s.endpoint, s.keys, (row_number() over (order by s.updated_at desc) - 1) / 5 as n
          from push_subs s join site_admins a on a.user_id = s.user_id) x group by n
  loop
    perform net.http_post(url := c.fn_url,
      body := jsonb_build_object('vapid', jsonb_build_object('publicKey', c.vapid_public, 'privateKey', c.vapid_private),
        'subs', g.subs, 'title', t, 'body', b, 'order', new.id),
      headers := '{"Content-Type": "application/json"}'::jsonb);
  end loop;
  return null;
exception when others then
  raise warning 'staff push failed: %', sqlerrm; return null;
end $$;
drop trigger if exists orders_notify_staff on orders;
create trigger orders_notify_staff after insert on orders for each row execute function orders_notify_staff();

revoke all on function request_src(), orders_guard(), orders_notify_staff(), place_order_once(jsonb, text) from public, anon, authenticated;
grant execute on function place_order_once(jsonb, text) to anon, authenticated;
notify pgrst, 'reload schema';
commit;

select 'Бэлэн. Хамгаалалт, ажилтны мэдэгдэл ажиллана.' as "Төлөв";
