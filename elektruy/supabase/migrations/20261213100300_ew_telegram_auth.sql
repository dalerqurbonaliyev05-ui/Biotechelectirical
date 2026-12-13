-- ElektrUy: Telegram orqali kod bilan kirish.
-- Oqim: ilova tg-auth(start) -> so'rov id -> t.me/<bot>?start=<id> -> bot (tg-webhook) 6 xonali kod yuboradi
-- -> ilova tg-auth(verify, id, kod) -> Supabase foydalanuvchisi (user_metadata.app = 'elektruy') + magic link token_hash.
-- Jadvallar ew_private da (API orqali ko'rinmaydi); funksiyalar faqat service_role uchun (edge function'lar).

create table ew_private.tg_login_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '15 minutes',
  telegram_id bigint,
  tg_first_name text,
  tg_last_name text,
  tg_username text,
  code_hash text,
  attempts int not null default 0,
  used_at timestamptz
);
create index tg_login_requests_created_idx on ew_private.tg_login_requests (created_at);

create table ew_private.tg_users (
  telegram_id bigint primary key,
  user_id uuid not null unique references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table ew_private.tg_login_requests enable row level security;
alter table ew_private.tg_users enable row level security;
revoke all on ew_private.tg_login_requests, ew_private.tg_users from public, anon, authenticated;

-- 1) New request (called by tg-auth start). Old rows are cleaned up; a simple global rate limit.
create or replace function public.ew_tg_start()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare v_id uuid;
begin
  delete from ew_private.tg_login_requests where created_at < now() - interval '1 day';
  if (select count(*) from ew_private.tg_login_requests where created_at > now() - interval '1 minute') >= 60 then
    raise exception 'ew: too many telegram login requests' using errcode = 'P0001';
  end if;
  insert into ew_private.tg_login_requests default values returning id into v_id;
  return v_id;
end $$;

-- 2) Bot got "/start <id>": bind the Telegram account and store the code hash.
--    A second /start from the same Telegram user issues a fresh code.
create or replace function public.ew_tg_attach(
  p_id uuid, p_tg_id bigint, p_first text, p_last text, p_username text, p_code_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update ew_private.tg_login_requests
     set telegram_id = p_tg_id,
         tg_first_name = left(p_first, 120),
         tg_last_name = left(p_last, 120),
         tg_username = left(p_username, 64),
         code_hash = p_code_hash,
         attempts = 0,
         expires_at = now() + interval '10 minutes'
   where id = p_id
     and used_at is null
     and created_at > now() - interval '30 minutes'
     and (telegram_id is null or telegram_id = p_tg_id);
  return found;
end $$;

-- 3) App sends the code: at most 5 attempts per request; a match marks the request used.
create or replace function public.ew_tg_verify(p_id uuid, p_code_hash text)
returns table (telegram_id bigint, first_name text, last_name text, username text, user_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare r ew_private.tg_login_requests;
begin
  select * into r from ew_private.tg_login_requests t where t.id = p_id for update;
  if not found or r.used_at is not null or r.code_hash is null or r.expires_at < now() or r.attempts >= 5 then
    return;
  end if;
  if r.code_hash <> p_code_hash then
    update ew_private.tg_login_requests t set attempts = t.attempts + 1 where t.id = p_id;
    return;
  end if;
  update ew_private.tg_login_requests t set used_at = now() where t.id = p_id;
  return query
    select r.telegram_id, r.tg_first_name, r.tg_last_name, r.tg_username,
           (select u.user_id from ew_private.tg_users u where u.telegram_id = r.telegram_id);
end $$;

-- 4) Remember which Supabase user belongs to a Telegram account.
create or replace function public.ew_tg_link(p_tg_id bigint, p_user uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into ew_private.tg_users (telegram_id, user_id) values (p_tg_id, p_user)
  on conflict (telegram_id) do update set user_id = excluded.user_id;
$$;

revoke all on function public.ew_tg_start(), public.ew_tg_attach(uuid, bigint, text, text, text, text),
  public.ew_tg_verify(uuid, text), public.ew_tg_link(bigint, uuid) from public, anon, authenticated;
grant execute on function public.ew_tg_start(), public.ew_tg_attach(uuid, bigint, text, text, text, text),
  public.ew_tg_verify(uuid, text), public.ew_tg_link(bigint, uuid) to service_role;

-- Shared project: the mushuk-it trigger made a mushuk-it profile for every new user.
-- ElektrUy users created by tg-auth carry user_metadata.app = 'elektruy' and are skipped.
-- (Google users cannot be told apart here: signInWithIdToken sends no app marker.)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(new.raw_user_meta_data ->> 'app', '') = 'elektruy' then
    return new;
  end if;
  insert into public.profiles (user_id, full_name, google_id, avatar_url)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), nullif(new.raw_user_meta_data ->> 'name', ''), ''),
    coalesce(nullif(new.raw_user_meta_data ->> 'provider_id', ''), nullif(new.raw_user_meta_data ->> 'sub', '')),
    coalesce(nullif(new.raw_user_meta_data ->> 'avatar_url', ''), nullif(new.raw_user_meta_data ->> 'picture', ''))
  )
  on conflict (user_id) do nothing;
  return new;
end $$;
