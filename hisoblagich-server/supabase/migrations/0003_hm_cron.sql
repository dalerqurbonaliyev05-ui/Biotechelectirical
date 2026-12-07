-- Eski ma'lumotni har kuni 02:15 UTC da o'chirish (xom o'qishlar 30 kun saqlanadi).
-- pg_cron faqat Supabase'da (lokal sinovda bu fayl o'tkazib yuboriladi).
create extension if not exists pg_cron;
select cron.schedule('hm-cleanup', '15 2 * * *', 'select public.hm_cleanup()');
