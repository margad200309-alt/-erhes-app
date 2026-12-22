-- 6-р шинэчлэл: 30 хоногоос хуучин захиалгыг шөнө бүр автоматаар устгана.
-- Supabase → SQL Editor дээр нэг удаа ажиллуулна. Дахин ажиллуулсан ч алдаагүй.
-- Хадгалах хугацааг өөрчлөх бол доорх '30 days'-ийг солиод дахин ажиллуулна.

-- pg_cron: Supabase-ийн цагийн хуваарьт ажил (Database → Extensions → pg_cron)
create extension if not exists pg_cron;

-- Хуучин захиалгыг устгах функц (гараар ч дуудаж болно: select purge_old_orders();)
create or replace function purge_old_orders() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from orders where created_at < now() - interval '30 days';
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function purge_old_orders() from public, anon, authenticated;

-- Өдөр бүр 19:00 UTC = Улаанбаатарын 03:00-д ажиллана (ижил нэртэй ажил байвал шинэчилнэ)
select cron.schedule('erhes-purge-old-orders', '0 19 * * *', 'select public.purge_old_orders()');

-- Одоо байгаа хуучин захиалгыг шууд нэг удаа цэвэрлэнэ
select purge_old_orders() as deleted_now;
