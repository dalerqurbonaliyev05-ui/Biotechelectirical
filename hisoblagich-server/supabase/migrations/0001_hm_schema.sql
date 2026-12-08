-- Hisoblagich anomaliyalari: jadvallar. Hammasi `hm_` bilan boshlanadi (loyihadagi boshqa jadvallarga tegmaydi).
-- RLS yoqilgan va siyosat YO'Q: brauzer (anon/authenticated) hech narsani ko'rmaydi,
-- barcha kirish saytdagi /api funksiyalari orqali (service_role).

create table public.hm_owners (
    user_id          uuid primary key references auth.users (id) on delete cascade,
    login            text not null unique,
    display_name     text not null,
    phone_e164       text not null,               -- shaxsiy ma'lumot: loglarga yozilmaydi
    terms_at         timestamptz not null default now(), -- ro'yxatdan o'tishdagi rozilik
    telegram_chat_id bigint unique,
    consent_at       timestamptz,                 -- botdagi "xabar yuborilsin" roziligi
    muted_until      timestamptz,
    created_at       timestamptz not null default now()
);

create table public.hm_meters (
    id                bigint generated always as identity primary key,
    public_id         text not null unique default 'm_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 20),
    owner_id          uuid not null references public.hm_owners (user_id) on delete cascade,
    label             text not null,
    api_key_hash      text not null unique,       -- kalitning o'zi saqlanmaydi, faqat SHA-256
    sample_interval_s real,
    engine_state      jsonb not null default '{}',
    alert_state       jsonb not null default '{}',
    snapshot          jsonb,                      -- oxirgi tahlil natijasi (bot buyruqlari uchun)
    last_eval_at      timestamptz,
    last_reading_at   timestamptz,
    created_at        timestamptz not null default now()
);
create index hm_meters_owner on public.hm_meters (owner_id);

create table public.hm_devices (
    meter_id      bigint not null references public.hm_meters (id) on delete cascade,
    device_key    text not null,
    kind          text not null,
    label         text,
    nominal_w     real,
    age_years     real,
    confirmed     boolean not null default true,
    baseline_json jsonb,
    primary key (meter_id, device_key)
);

-- Xom o'qishlar 30 kun saqlanadi. Kalit (meter, ts, qurilma) — takroriy yuborish zarar qilmaydi.
create table public.hm_readings (
    meter_id   bigint not null references public.hm_meters (id) on delete cascade,
    ts         timestamptz not null,
    device_key text not null default '',          -- '' = umumiy hisoblagich
    p_w        real not null,
    v_v        real,
    i_a        real,
    f_hz       real,
    primary key (meter_id, ts, device_key)
);

create table public.hm_readings_hourly (
    meter_id   bigint not null references public.hm_meters (id) on delete cascade,
    hour       timestamptz not null,
    device_key text not null default '',
    n          integer not null,
    sum_p      double precision not null,
    min_p      real not null,
    primary key (meter_id, hour, device_key)
);

create table public.hm_events (
    meter_id      bigint not null references public.hm_meters (id) on delete cascade,
    ts_on         timestamptz not null,
    device_key    text not null,
    ts_off        timestamptz,
    features_json jsonb not null,
    primary key (meter_id, ts_on, device_key)
);

create table public.hm_alerts (
    id           bigint generated always as identity primary key,
    meter_id     bigint not null references public.hm_meters (id) on delete cascade,
    device_key   text not null,
    key          text not null,
    kind         text not null,
    level        text not null check (level in ('yellow', 'red')),
    risk         integer not null,
    reason_json  jsonb not null,                  -- sababsiz signal yo'q
    text_json    jsonb not null,
    created_at   timestamptz not null default now(),
    last_seen_at timestamptz not null default now(),
    resolved_at  timestamptz
);
create unique index hm_alerts_active on public.hm_alerts (meter_id, key) where resolved_at is null;
create index hm_alerts_recent on public.hm_alerts (meter_id, created_at);

create table public.hm_notifications (
    id       bigint generated always as identity primary key,
    alert_id bigint not null references public.hm_alerts (id) on delete cascade,
    channel  text not null,
    status   text not null check (status in ('sent', 'failed')),
    sent_at  timestamptz not null default now(),
    error    text
);
create index hm_notifications_alert on public.hm_notifications (alert_id);

create table public.hm_feedback (
    id         bigint generated always as identity primary key,
    alert_id   bigint not null references public.hm_alerts (id) on delete cascade,
    verdict    text not null check (verdict in ('ack', 'electrician', 'false', 'mute')),
    created_at timestamptz not null default now()
);
create index hm_feedback_alert on public.hm_feedback (alert_id);

-- Telegramga ulash: bir martalik kod (faqat SHA-256 saqlanadi).
create table public.hm_link_codes (
    code_hash    text primary key,
    owner_id     uuid not null references public.hm_owners (user_id) on delete cascade,
    expires_at   timestamptz not null,
    chat_id      bigint,
    consented_at timestamptz,
    used_at      timestamptz,
    attempts     integer not null default 0
);
create index hm_link_codes_chat on public.hm_link_codes (chat_id);

create table public.hm_rate (
    bucket       text not null,
    window_start timestamptz not null,
    n            integer not null,
    primary key (bucket, window_start)
);

do $$
declare t text;
begin
    foreach t in array array['hm_owners', 'hm_meters', 'hm_devices', 'hm_readings', 'hm_readings_hourly', 'hm_events',
                             'hm_alerts', 'hm_notifications', 'hm_feedback', 'hm_link_codes', 'hm_rate'] loop
        execute format('alter table public.%I enable row level security', t);
        execute format('revoke all on public.%I from anon, authenticated', t);
        execute format('grant select, insert, update, delete on public.%I to service_role', t);
    end loop;
end $$;
