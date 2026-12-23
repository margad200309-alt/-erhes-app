-- 021: ЗАХИАЛГЫГ 1 ЖИЛ ХАДГАЛАХ (өмнө нь 30 хоног). 1 жилээс хуучин нь шөнө бүр автоматаар устна
-- Supabase → SQL Editor → "+" New query (хоосон цонх) → БҮХ агуулгыг буулгаад → Run
-- * Энэ SQL юу ч устгахгүй. Ажилтны түүх 30 хоног хэвээр. Хэдэн ч удаа ажиллуулж болно.
create or replace function purge_old_orders() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from orders where created_at < now() - interval '1 year';
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function purge_old_orders() from public, anon, authenticated;

select 'Болсон: захиалга 1 жил хадгалагдана' as "Төлөв", count(*) as "Одоо байгаа захиалга" from orders;
