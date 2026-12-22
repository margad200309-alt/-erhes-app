-- 008: Зочид буудлын засвар — 007_hotel.sql-ийн дараа нэг удаа ажиллуулна (дахин ажиллуулсан ч алдаагүй).
--   * Өрөөний дугаарыг 1–27 болгоно (хуучин 101–309 дугаартай байсан бол).
--   * Оноо давхар нэмэгдэхээс хамгаална: нэг дугаар өөр өрөөнд хүнтэй байгаа үед,
--     эсвэл сүүлийн 6 цагт оноо авсан бол дахин 3 оноо нэмэхгүй.
--   * Гараар "+3 оноо" нэмэх функцийг хасаж, оронд нь ажилтан оноог яг тоогоор засах боломжтой болгоно.

-- 1. 101–309 → 1–27 (зөвхөн хуучин анхны 27 өрөө яг хэвээрээ байвал)
do $$
begin
  if (select count(*) from rooms) = 27
     and not exists (select 1 from rooms where number !~ '^[1-3]0[1-9]$') then
    update rooms set number = ((left(number, 1)::int - 1) * 9 + right(number, 1)::int)::text,
                     sort   =  (left(number, 1)::int - 1) * 9 + right(number, 1)::int,
                     updated_at = now();
  end if;
end $$;

-- 2. Өрөөнд зочин оруулах: давхар оноо өгөхгүй
create or replace function check_in(p_room bigint, p_phone text default null, p_name text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare rm rooms; ph text := nullif(trim(coalesce(p_phone, '')), ''); l loyalty;
begin
  if ph is not null and ph !~ '^[0-9]{8}$' then raise exception 'invalid'; end if;
  update rooms set status = 'occupied', guest_phone = ph, guest_name = nullif(trim(coalesce(p_name, '')), ''),
      checked_in_at = now(), updated_at = now()
    where id = p_room and status = 'free' returning * into rm;
  if not found then raise exception 'room_taken'; end if;
  if ph is null then return jsonb_build_object('points', null); end if;
  -- Нэг удаагийн буудаллалтад нэг л удаа 3 оноо
  if exists (select 1 from rooms where guest_phone = ph and status = 'occupied' and id <> p_room)
     or exists (select 1 from loyalty_log where phone = ph and reason = 'stay' and created_at > now() - interval '6 hours') then
    select * into l from loyalty where phone = ph;
    return coalesce(to_jsonb(l), jsonb_build_object('phone', ph, 'points', 0))
           || jsonb_build_object('skipped', true, 'reached', false, 'sent', 0);
  end if;
  return _loyalty_add(ph, p_name, 3, 'stay', rm.number);
end $$;

-- 3. Гараар +3 нэмэх функц хасагдлаа (давхар нэмэгдэх шалтгаан болж байсан)
drop function if exists add_stay_points(text, text);

-- 4. Ажилтан: оноо / буудалласан тоо / нэрийг яг тоогоор засах
create or replace function set_loyalty(p_phone text, p_name text, p_points int, p_stays int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare before int; r loyalty; sent int := 0;
begin
  if p_phone !~ '^[0-9]{8}$' then raise exception 'invalid'; end if;
  if p_points < 0 or p_stays < 0 then raise exception 'invalid'; end if;
  insert into loyalty(phone) values (p_phone) on conflict (phone) do nothing;
  select points into before from loyalty where phone = p_phone for update;
  update loyalty set points = p_points, stays = p_stays,
         name = nullif(trim(coalesce(p_name, '')), ''), updated_at = now()
    where phone = p_phone returning * into r;
  if p_points <> before then
    insert into loyalty_log(phone, delta, reason) values (p_phone, p_points - before, 'adjust');
  end if;
  if before < 100 and r.points >= 100 then
    sent := _loyalty_notify(p_phone);
    update loyalty set notified_at = now() where phone = p_phone;
  end if;
  return to_jsonb(r) || jsonb_build_object('reached', before < 100 and r.points >= 100, 'sent', sent);
end $$;

revoke all on function check_in(bigint, text, text) from public, anon;
revoke all on function set_loyalty(text, text, int, int) from public, anon;
grant execute on function check_in(bigint, text, text) to authenticated;
grant execute on function set_loyalty(text, text, int, int) to authenticated;
