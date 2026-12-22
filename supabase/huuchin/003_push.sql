-- 3-р шинэчлэл: хэрэглэгчийн утсанд мэдэгдэл (push notification) илгээх.
-- Supabase → SQL Editor дээр нэг удаа ажиллуулна. Дахин ажиллуулсан ч алдаагүй.
--
-- Ажиллах зарчим:
--   1) Апп захиалга өгсний дараа тухайн утасны "push token"-ийг set_push_token-оор хадгална.
--   2) Админ захиалгын төлөв эсвэл төлбөрийг өөрчлөх бүрд orders_push триггер
--      Expo-гийн мэдэгдлийн сервер (exp.host) рүү мессеж илгээнэ.
--   Нууц түлхүүр шаардлагагүй.

-- pg_net: Postgres-оос интернэт рүү HTTP хүсэлт илгээх Supabase-ийн өргөтгөл
create extension if not exists pg_net;

alter table orders add column if not exists push_token text;

-- 1. Апп push token хадгална (захиалгын id + нууц token таарах ёстой)
create or replace function set_push_token(p_id bigint, p_token text, p_push text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if p_push !~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,100}\]$' then raise exception 'invalid'; end if;
  update orders set push_token = p_push where id = p_id and token = p_token;
  return found;
end $$;
revoke all on function set_push_token(bigint, text, text) from public;
grant execute on function set_push_token(bigint, text, text) to anon, authenticated;

-- 2. Төлөв өөрчлөгдөхөд мэдэгдэл илгээнэ
create or replace function push_order_update() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare
  n text := '№' || new.id;
  amt text := to_char(new.total, 'FM999,999,999') || '₮';
  t text;
  b text;
begin
  if new.push_token is null then return new; end if;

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

  -- Мэдэгдэл илгээхэд алдаа гарсан ч захиалгын өөрчлөлт хадгалагдана
  begin
    perform net.http_post(
      url := 'https://exp.host/--/api/v2/push/send',
      body := jsonb_build_object(
        'to', new.push_token, 'title', t, 'body', b, 'sound', 'default',
        'priority', 'high', 'channelId', 'orders',
        'data', jsonb_build_object('orderId', new.id, 'token', new.token)),
      headers := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb);
  exception when others then
    raise warning 'push failed for order %: %', new.id, sqlerrm;
  end;
  return new;
end $$;

drop trigger if exists orders_push on orders;
create trigger orders_push after update of status, payment_status on orders
  for each row execute function push_order_update();
