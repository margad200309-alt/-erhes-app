-- 4-р шинэчлэл: аппын "Мэдэгдэл" хэсэгт төлбөр баталгаажсан цагийг харуулна.
-- 003_push.sql-ийн дараа Supabase → SQL Editor дээр нэг удаа ажиллуулна.

alter table orders add column if not exists paid_at timestamptz;

-- Төлөв өөрчлөгдсөн цаг + төлбөр орсон цагийг тэмдэглэнэ
create or replace function stamp_status() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    new.status_times := coalesce(new.status_times, '{}'::jsonb) || jsonb_build_object(new.status, now());
  end if;
  if new.payment_status = 'paid' and (tg_op = 'INSERT' or old.payment_status is distinct from 'paid') then
    new.paid_at := now();
  end if;
  return new;
end $$;

-- Захиалгын явц: paid_at нэмэгдсэн
create or replace function get_order(p_id bigint, p_token text) returns jsonb
language sql security definer set search_path = public as $$
  select jsonb_build_object(
    'id', id, 'status', status, 'type', type, 'items', items, 'subtotal', subtotal,
    'delivery_fee', delivery_fee, 'total', total, 'scheduled_for', scheduled_for,
    'created_at', created_at, 'payment', payment, 'payment_status', payment_status, 'paid_at', paid_at,
    'address', address, 'lat', lat, 'lng', lng,
    'distance_km', distance_km, 'status_times', status_times,
    'courier_name', courier_name, 'courier_phone', courier_phone)
  from orders where id = p_id and token = p_token;
$$;
revoke all on function get_order(bigint, text) from public;
grant execute on function get_order(bigint, text) to anon, authenticated;
