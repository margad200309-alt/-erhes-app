-- 020: ЗАХИАЛГЫН ХАЯГ, УТАС ШАЛГАХ. Хаяггүй хүргэлт, 00000000 шиг дугаартай захиалгыг сервер хүлээж авахгүй
-- Supabase → SQL Editor → "+" New query (хоосон цонх) → БҮХ агуулгыг буулгаад → Run
-- * Байгаа захиалга өөрчлөгдөхгүй. Хэдэн ч удаа ажиллуулж болно.
create or replace function orders_check() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.phone !~ '^[5-9][0-9]{7}$' then raise exception 'invalid'; end if;
  if new.type = 'delivery' and translate(coalesce(new.address, ''), E' .,-_/\t\n\r\u00a0', '') = '' then raise exception 'invalid'; end if;
  return new;
end $$;
revoke all on function orders_check() from public, anon, authenticated;
drop trigger if exists orders_check on orders;
create trigger orders_check before insert on orders for each row execute function orders_check();

select 'Болсон: хаяг, утасны шалгалт идэвхжлээ' as "Төлөв";
