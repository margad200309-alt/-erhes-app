-- 5-р шинэчлэл: админ хуудаснаас хоолны зургийг компьютерээс оруулах.
-- Supabase → SQL Editor дээр нэг удаа ажиллуулна. Дахин ажиллуулсан ч алдаагүй.

-- "menu" нэртэй нийтэд харагдах зургийн сав (5MB хүртэл, зөвхөн зураг)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menu', 'menu', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Хэн ч харж болно; зөвхөн нэвтэрсэн ажилтан (админ) оруулах, солих, устгах эрхтэй
drop policy if exists "menu images read" on storage.objects;
drop policy if exists "menu images staff insert" on storage.objects;
drop policy if exists "menu images staff update" on storage.objects;
drop policy if exists "menu images staff delete" on storage.objects;

create policy "menu images read" on storage.objects for select using (bucket_id = 'menu');
create policy "menu images staff insert" on storage.objects for insert to authenticated with check (bucket_id = 'menu');
create policy "menu images staff update" on storage.objects for update to authenticated using (bucket_id = 'menu') with check (bucket_id = 'menu');
create policy "menu images staff delete" on storage.objects for delete to authenticated using (bucket_id = 'menu');
