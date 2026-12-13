-- ElektrUy: keep-alive. Bepul Supabase 7 kun faoliyatsiz qolsa to'xtatiladi.
-- GitHub Actions (.github/workflows/elektruy-keepalive.yml) har 2 kunda shu funksiyani chaqiradi.
create or replace function public.ew_ping()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object('ok', true, 'at', now(),
    'materials', (select count(*) from public.ew_materials));
$$;
revoke all on function public.ew_ping() from public;
grant execute on function public.ew_ping() to anon, authenticated;
