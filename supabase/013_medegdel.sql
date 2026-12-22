-- 013: НЭВТЭРСЭН ЗАХИАЛАГЧИД ЗАХИАЛГЫН МЭДЭГДЭЛ ИЛГЭЭХ
-- Supabase → SQL Editor → New query → БҮХ агуулгыг хуулж буулгаад → Run
--
-- * ERHES_SHINE.sql-ийн дараа. Мөн Edge Functions дээр "web-push" функц үүсгэсэн байна (MEDEGDEL_ZAAVAR.txt).
-- * Байгаа захиалга, цэс, бүртгэлд хүрэхгүй. Хэдэн ч удаа ажиллуулж болно.
create extension if not exists pg_net;
begin;

do $$ begin
  if to_regprocedure('public.is_site_admin()') is null or to_regclass('public.customers') is null then
    raise exception 'Эхлээд ERHES_SHINE.sql-ийг ажиллуулна уу.';
  end if;
end $$;

-- Илгээх түлхүүр. Анх удаа автоматаар үүснэ, зөвхөн сервер уншина
create table if not exists push_config (
  id int primary key default 1 check (id = 1),
  fn_url text not null default 'https://swewuxxubpkuwhdifjtr.supabase.co/functions/v1/web-push',
  vapid_public text, vapid_private text, gen_req bigint, gen_at timestamptz
);
insert into push_config(id) values (1) on conflict do nothing;
alter table push_config enable row level security;
revoke all on push_config from anon, authenticated;

-- Мэдэгдэл асаасан төхөөрөмжүүд
create table if not exists push_subs (
  endpoint text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  keys jsonb not null,
  updated_at timestamptz not null default now()
);
create index if not exists push_subs_user on push_subs(user_id, updated_at desc);
alter table push_subs enable row level security;
revoke all on push_subs from anon, authenticated;

-- Нээлттэй түлхүүр. Бэлэн биш бол үүсгүүлж эхлээд null буцаана
create or replace function push_key() returns text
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
        update push_config set vapid_public = k->>'publicKey', vapid_private = k->>'privateKey', gen_req = null where id = 1;
        return k->>'publicKey';
      end if;
    end if;
    if c.gen_at > now() - interval '10 seconds' then return null; end if;
  end if;
  update push_config set gen_req = net.http_get(c.fn_url || '?gen=1'), gen_at = now() where id = 1;
  return null;
end $$;

-- Энэ төхөөрөмжид мэдэгдэл асаах / унтраах. Нэг хүнд хамгийн сүүлийн 5 төхөөрөмж
create or replace function save_push(p_sub jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
declare e text := p_sub->>'endpoint';
begin
  if auth.uid() is null then raise exception 'login'; end if;
  if e is null or length(p_sub::text) > 2000
     or e !~ '^https://([a-z0-9-]+\.)*(googleapis\.com|google\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)/'
     or p_sub->'keys'->>'p256dh' is null or p_sub->'keys'->>'auth' is null then raise exception 'invalid'; end if;
  insert into push_subs(endpoint, user_id, keys)
  values (e, auth.uid(), jsonb_build_object('p256dh', p_sub->'keys'->>'p256dh', 'auth', p_sub->'keys'->>'auth'))
  on conflict (endpoint) do update set user_id = excluded.user_id, keys = excluded.keys, updated_at = now();
  delete from push_subs where user_id = auth.uid() and endpoint not in
    (select endpoint from push_subs where user_id = auth.uid() order by updated_at desc, endpoint limit 5);
  return true;
end $$;
create or replace function delete_push(p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from push_subs where endpoint = p_endpoint and user_id = auth.uid();
$$;

-- Захиалгын төлөв, төлбөр өөрчлөгдөхөд илгээнэ. Мэдэгдэл явахгүй байсан ч захиалга хэвийн хадгалагдана
create or replace function orders_notify() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare c push_config; subs jsonb; t text; b text; n text := 'Захиалга #' || new.id;
begin
  if new.user_id is null then return null; end if;
  if new.status is distinct from old.status then
    case new.status
      when 'accepted' then t := 'Захиалгыг хүлээн авлаа';
        b := n || case when new.scheduled_for is not null then '. Таны сонгосон цагт бэлэн болно.' else '. Удахгүй бэлтгэж эхэлнэ.' end;
      when 'cooking' then t := 'Хоолыг бэлтгэж байна'; b := n || '. Таны хоол хийгдэж байна.';
      when 'delivering' then t := 'Захиалга замд гарлаа';
        b := n || '.' || case when coalesce(new.courier_name, new.courier_phone) is not null
          then ' Хүргэгч: ' || trim(coalesce(new.courier_name, '') || ' ' || coalesce(new.courier_phone, '')) else ' Хүргэгч таны зүг явж байна.' end;
      when 'ready' then t := 'Захиалга бэлэн боллоо'; b := n || case when new.dine_in then '. Ресторанд ирээд хооллоорой.' else '. Ресторан дээр ирж авна уу.' end;
      when 'done' then t := case when new.type = 'delivery' then 'Захиалга хүргэгдлээ' else 'Захиалга дууслаа' end; b := n || '. Сайхан хооллоорой!';
      when 'cancelled' then t := 'Захиалга цуцлагдлаа'; b := n || '. Асуух зүйл байвал 88443608 руу залгана уу.';
      else return null;
    end case;
  elsif new.payment_status = 'paid' and old.payment_status is distinct from 'paid' then
    t := 'Төлбөр баталгаажлаа'; b := n || '. ' || to_char(new.total, 'FM999,999,999') || '₮ төлбөр орлоо. Баярлалаа!';
  else return null;
  end if;

  select * into c from push_config where id = 1;
  select jsonb_agg(jsonb_build_object('endpoint', endpoint, 'keys', keys)) into subs from push_subs where user_id = new.user_id;
  if c.vapid_private is null or subs is null then return null; end if;
  perform net.http_post(url := c.fn_url,
    body := jsonb_build_object('vapid', jsonb_build_object('publicKey', c.vapid_public, 'privateKey', c.vapid_private),
      'subs', subs, 'title', t, 'body', b, 'order', new.id),
    headers := '{"Content-Type": "application/json"}'::jsonb);
  return null;
exception when others then
  raise warning 'push failed: %', sqlerrm; return null;
end $$;
drop trigger if exists orders_web_push on orders; -- хуучин апп-ынх байсан бол давхар илгээхээс сэргийлнэ
drop trigger if exists orders_notify on orders;
create trigger orders_notify after update of status, payment_status on orders for each row execute function orders_notify();

revoke all on function push_key(), save_push(jsonb), delete_push(text), orders_notify() from public, anon, authenticated;
grant execute on function push_key(), save_push(jsonb), delete_push(text) to authenticated;
do $$ begin perform push_key(); end $$; -- түлхүүр үүсгэж эхэлнэ (хүсэлт commit-ийн дараа явна)
notify pgrst, 'reload schema';
commit;
select pg_sleep(4);
select case when push_key() is not null then 'Бэлэн. Мэдэгдэл ажиллана.'
  else 'web-push функц хариу өгсөнгүй. Функцийг үүсгээд (Verify JWT унтраалттай) энэ SQL-ийг дахин ажиллуулна уу.' end as "Төлөв";
