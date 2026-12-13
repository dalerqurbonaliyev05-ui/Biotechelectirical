-- ElektrUy: namuna (demo) elektriklar. Haqiqiy ustalar ro'yxatdan o'tguncha bo'lim bo'sh turmasin.
-- Ism oxirida "(namuna)", telefon raqamlari mavjud bo'lmagan +998 00 ... formatida, Telegram yo'q.
-- O'chirish: delete from public.ew_electricians where admin_note = 'demo';
insert into public.ew_electricians
  (name, phone, city, district, experience_years, price_from, price_to, bio, services, status, admin_note, reviewed_at)
values
  ('Akmal Usta (namuna)', '+998 00 000 00 01', 'tashkent_city', 'Chilonzor', 12, 50000, 300000,
   'Bu namuna yozuv. Haqiqiy elektriklar tez orada qo''shiladi. Rozetka, kalit, chiroq o''rnatish.', '{sockets,lighting,wiring}', 'approved', 'demo', now()),
  ('Sardor Elektrik (namuna)', '+998 00 000 00 02', 'tashkent_city', 'Yunusobod', 8, 60000, 400000,
   'Bu namuna yozuv. Haqiqiy elektriklar tez orada qo''shiladi. Shchit va yerga ulash ishlari.', '{panel,grounding,inspection}', 'approved', 'demo', now()),
  ('Bobur Usta (namuna)', '+998 00 000 00 03', 'samarkand', 'Samarqand sh.', 10, 40000, 250000,
   'Bu namuna yozuv. Haqiqiy elektriklar tez orada qo''shiladi.', '{sockets,lighting,wiring,inspection}', 'approved', 'demo', now()),
  ('Jasur Elektrik (namuna)', '+998 00 000 00 04', 'fergana', 'Farg''ona sh.', 6, 40000, 200000,
   'Bu namuna yozuv. Haqiqiy elektriklar tez orada qo''shiladi.', '{sockets,lighting}', 'approved', 'demo', now()),
  ('Otabek Usta (namuna)', '+998 00 000 00 05', 'bukhara', 'Buxoro sh.', 15, 50000, 300000,
   'Bu namuna yozuv. Haqiqiy elektriklar tez orada qo''shiladi.', '{wiring,panel,grounding}', 'approved', 'demo', now()),
  ('Dilshod Elektrik (namuna)', '+998 00 000 00 06', 'andijan', 'Andijon sh.', 7, 40000, 220000,
   'Bu namuna yozuv. Haqiqiy elektriklar tez orada qo''shiladi.', '{sockets,lighting,inspection}', 'approved', 'demo', now()),
  ('Rustam Usta (namuna)', '+998 00 000 00 07', 'tashkent', 'Chirchiq', 9, 45000, 250000,
   'Bu namuna yozuv. Haqiqiy elektriklar tez orada qo''shiladi.', '{sockets,wiring,inspection}', 'approved', 'demo', now()),
  ('Sherzod Elektrik (namuna)', '+998 00 000 00 08', 'namangan', 'Namangan sh.', 5, 35000, 200000,
   'Bu namuna yozuv. Haqiqiy elektriklar tez orada qo''shiladi.', '{sockets,lighting}', 'approved', 'demo', now());
