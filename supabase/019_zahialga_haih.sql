-- 019: ЗАХИАЛГА ХАЙХ ХАМГААЛАЛТ. Захиалгын дугаарыг дараалуулж таахаас сэргийлнэ
-- Supabase → SQL Editor → "+" New query (хоосон цонх) → БҮХ агуулгыг буулгаад → Run
-- * Захиалга, бүртгэл өөрчлөгдөхгүй. Хэдэн ч удаа ажиллуулж болно.
-- * Буруу хайлт: нэг төхөөрөмжөөс 10 минутад 5, хоногт 15. Нэг утас, нэг захиалга дээр нийт хоногт 20. Зөв хайлт тоологдохгүй.
alter table order_lookups add column if not exists src text;

create or replace function find_order(p_id bigint, p_phone text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t text; s text := request_src(); mine int; recent int;
begin
  if p_id is null or p_phone is null or p_phone !~ '^[0-9]{8}$' then return null; end if;
  perform pg_advisory_xact_lock(hashtext('find_order' || coalesce(s, '')));
  delete from order_lookups where at < now() - interval '1 day';
  select count(*), count(*) filter (where at > now() - interval '10 minutes') into mine, recent from order_lookups where s is not null and src = s;
  if mine >= 15 or recent >= 5 then raise exception 'too_many'; end if;
  -- Огт андуураагүй төхөөрөмжийг хаахгүй: өөр хүн зориуд буруу хайж, жинхэнэ захиалагчийг түгжиж чадахгүй
  if (mine > 0 or s is null) and ((select count(*) from order_lookups where phone = p_phone) >= 20
     or (select count(*) from order_lookups where order_id = p_id) >= 20) then raise exception 'too_many'; end if;
  select token into t from orders where id = p_id and phone = p_phone;
  if t is null then
    insert into order_lookups(order_id, phone, src) values (p_id, p_phone, s);
    return null;
  end if;
  return jsonb_build_object('id', p_id, 'token', t);
end $$;
revoke all on function find_order(bigint, text) from public;
grant execute on function find_order(bigint, text) to anon, authenticated;

select 'Болсон: захиалга хайх хамгаалалт идэвхжлээ' as "Төлөв";
