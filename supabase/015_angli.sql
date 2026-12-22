-- 015: АНГЛИ НЭР, ТАЙЛБАР
-- Supabase → SQL Editor → New query → БҮХ агуулгыг хуулж буулгаад → Run
--
-- * Зөвхөн ШИНЭ, хоосон байж болох багана болон нэг ШИНЭ функц нэмнэ.
-- * Одоо байгаа багана, өгөгдөл, эрх (RLS), функц, захиалга өөрчлөгдөхгүй. Хэдэн ч удаа ажиллуулж болно.
-- * Алдаа гарвал юу ч өөрчлөгдөхгүй.
begin;

do $$ begin
  if to_regclass('public.menu_items') is null or to_regclass('public.hotel_room_types') is null then
    raise exception 'Эхлээд ERHES_SHINE.sql, 011_buudal.sql-ийг ажиллуулна уу.';
  end if;
end $$;

alter table menu_items add column if not exists name_en text;
alter table menu_items add column if not exists description_en text;
alter table hotel_room_types add column if not exists name_en text;
alter table hotel_room_types add column if not exists description_en text;

-- Сайтад зөвхөн харагдаж байгаа өрөөний төрлийн англи нэр, тайлбарыг өгнө (hotel_rooms функц хэвээр)
create or replace function hotel_rooms_en() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name_en', name_en, 'description_en', description_en) order by sort, id), '[]'::jsonb)
  from hotel_room_types where active;
$$;
revoke all on function hotel_rooms_en() from public;
grant execute on function hotel_rooms_en() to anon, authenticated;

commit;
notify pgrst, 'reload schema';

select 'Бэлэн. Англи багана нэмэгдлээ.' as "Үр дүн";
