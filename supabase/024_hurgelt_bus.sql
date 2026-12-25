-- Хүргэлтийн бүс: 0–1 км 3,000₮, 1–8 км 8,000₮. 8 км-ээс цааш хүргэхгүй.
update settings set zones='[{"km":1,"fee":3000},{"km":8,"fee":8000}]'::jsonb where id=1;
select zones as "Шинэ бүс" from settings where id=1;
