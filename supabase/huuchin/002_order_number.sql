-- 2-р шинэчлэл: захиалгын дугаар 1001-ээс эхэлнэ, апп төлбөр төлөгдсөн эсэхийг хардаг болно.
-- Supabase → SQL Editor дээр нэг удаа ажиллуулна.

-- Захиалгын дугаар 1001-ээс эхэлнэ (өмнөх захиалгуудын дугаар өөрчлөгдөхгүй)
select setval(pg_get_serial_sequence('orders', 'id'), greatest(1000, (select coalesce(max(id), 0) from orders)));

-- Захиалгын явц харах функц: payment_status нэмэгдсэн
create or replace function get_order(p_id bigint, p_token text) returns jsonb
language sql security definer set search_path = public as $$
  select jsonb_build_object(
    'id', id, 'status', status, 'type', type, 'items', items, 'subtotal', subtotal,
    'delivery_fee', delivery_fee, 'total', total, 'scheduled_for', scheduled_for,
    'created_at', created_at, 'payment', payment, 'payment_status', payment_status,
    'address', address, 'lat', lat, 'lng', lng,
    'distance_km', distance_km, 'status_times', status_times,
    'courier_name', courier_name, 'courier_phone', courier_phone)
  from orders where id = p_id and token = p_token;
$$;
revoke all on function get_order(bigint, text) from public;
grant execute on function get_order(bigint, text) to anon, authenticated;

-- Ресторан шилжүүлэг ирснийг баталгаажуулахдаа:
--   update orders set payment_status = 'paid' where id = 1001;
