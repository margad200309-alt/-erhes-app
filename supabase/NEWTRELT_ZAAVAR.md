# Google нэвтрэлт асаах заавар (компьютер дээр, нэг удаа)

Дарааллыг солихгүй. 1-р алхам амжилттай болохоос өмнө 4-р алхмыг ХИЙЖ БОЛОХГҮЙ.

## 1. Админы эрхийг тусгаарлах
Supabase → SQL Editor → New query → `010_newtreh.sql`-ийн бүх агуулгыг хуулаад Run.
Доор зөвхөн таны админ имэйл гарах ёстой.
"Админ хэрэглэгч алга" гэвэл Authentication → Users → Add user дээр админаа үүсгээд дахин Run.
Дараа нь админ панелдаа нэвтэрч, захиалга, өрөө харагдаж байгааг шалгана.

## 2. Google талд
console.cloud.google.com → шинэ төсөл → Google Auth Platform (OAuth consent screen)
- App name: Эрхэс ресторан · Audience: External · дараа нь **Publish app**
- Clients → Create client → Web application
- Authorized redirect URIs: `https://swewuxxubpkuwhdifjtr.supabase.co/auth/v1/callback`
- Гарсан Client ID, Client secret-ийг зөвхөн Supabase-д хийнэ (чат, код руу бичихгүй).

## 3. Supabase талд
- Authentication → Sign In / Providers → Google → Enable, Client ID ба secret → Save
- Authentication → URL Configuration
  - Site URL: сайтын хаяг
  - Redirect URLs: `https://margad200309-alt.github.io/-erhes-app/web/**` ба шинэ domain `https://ТАНЫ-DOMAIN/**`

## 4. Бүртгэлийг нээх
Authentication → Sign In / Providers → "Allow new users to sign up" → асаана.
Сайт дээр "Нэвтрэх" товч өөрөө гарч ирнэ.
