-- Energetika shaxmati: onlayn xonalar.
-- Jadvalga brauzer (anon/authenticated) umuman kira olmaydi: barcha o'qish/yozish Edge Function orqali
-- (service_role), u esa Telegram initData imzosini tekshirgach ishlaydi.

create table public.chess_rooms (
  code        text primary key check (code ~ '^[2-9A-HJ-NP-Z]{6}$'),
  options     jsonb not null,
  moves       jsonb not null default '[]'::jsonb,
  resigned    text check (resigned in ('w', 'b')),
  white       jsonb,
  black       jsonb,
  white_id    bigint,
  black_id    bigint,
  status      text not null default 'waiting' check (status in ('waiting', 'playing', 'finished')),
  result      jsonb,
  version     integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index chess_rooms_white_idx on public.chess_rooms (white_id, updated_at desc) where white_id is not null;
create index chess_rooms_black_idx on public.chess_rooms (black_id, updated_at desc) where black_id is not null;
create index chess_rooms_updated_idx on public.chess_rooms (updated_at);

alter table public.chess_rooms enable row level security;
-- Hech qanday policy yo'q: anon va authenticated uchun hamma narsa taqiqlangan; service_role RLS'ni chetlab o'tadi.
revoke all on public.chess_rooms from anon, authenticated;

-- Eski xonalarni tozalash (qo'lda yoki pg_cron bilan): 30 kun harakatsiz.
create or replace function public.chess_cleanup_rooms() returns integer
language sql security definer set search_path = public as $$
  with d as (delete from public.chess_rooms where updated_at < now() - interval '30 days' returning 1)
  select count(*)::integer from d;
$$;
revoke all on function public.chess_cleanup_rooms() from public, anon, authenticated;
