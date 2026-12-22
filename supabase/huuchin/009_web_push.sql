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
