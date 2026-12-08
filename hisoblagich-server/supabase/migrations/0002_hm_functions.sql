-- Serverning barcha baza amallari shu funksiyalar orqali (/rest/v1/rpc/<nom>).
-- Faqat service_role chaqira oladi (fayl oxiridagi grant).

create function public.hm_ms(t timestamptz) returns bigint
language sql immutable set search_path = '' as $$ select (extract(epoch from t) * 1000)::bigint $$;

create function public.hm_ts(ms double precision) returns timestamptz
language sql immutable set search_path = '' as $$ select to_timestamp(ms / 1000.0) $$;

-- Urinishlar soni cheklovi: true = ruxsat.
create function public.hm_rate_hit(p_bucket text, p_limit int, p_window_s int) returns boolean
language plpgsql set search_path = '' as $$
declare hits int;
begin
    insert into public.hm_rate as r (bucket, window_start, n)
    values (p_bucket, to_timestamp(floor(extract(epoch from now()) / p_window_s) * p_window_s), 1)
    on conflict (bucket, window_start) do update set n = r.n + 1
    returning n into hits;
    return hits <= p_limit;
end $$;

-- ---------- Hisob va hisoblagichlar ----------

create function public.hm_owner_create(p_user uuid, p_login text, p_name text, p_phone text) returns void
language sql set search_path = '' as $$
    insert into public.hm_owners (user_id, login, display_name, phone_e164) values (p_user, p_login, p_name, p_phone)
$$;

create function public.hm_account(p_user uuid) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object(
        'login', o.login,
        'display_name', o.display_name,
        'phone', o.phone_e164,
        'linked', o.telegram_chat_id is not null and o.consent_at is not null,
        'muted_until_ms', public.hm_ms(o.muted_until),
        'meters', coalesce((
            select jsonb_agg(jsonb_build_object(
                'id', m.public_id,
                'label', m.label,
                'interval_s', m.sample_interval_s,
                'last_reading_ms', public.hm_ms(m.last_reading_at),
                'snapshot', m.snapshot,
                'devices', coalesce((
                    select jsonb_agg(jsonb_build_object('key', d.device_key, 'kind', d.kind, 'label', d.label, 'nominal_w', d.nominal_w)
                                     order by d.device_key)
                    from public.hm_devices d where d.meter_id = m.id), '[]'::jsonb)
            ) order by m.id)
            from public.hm_meters m where m.owner_id = o.user_id), '[]'::jsonb))
    from public.hm_owners o where o.user_id = p_user
$$;

-- Qurilmalar ro'yxatini almashtiradi; qolgan qurilmalarning o'rganilgan bazasi saqlanadi.
create function public.hm_set_devices(p_meter bigint, p_devices jsonb) returns void
language plpgsql set search_path = '' as $$
begin
    delete from public.hm_devices d
    where d.meter_id = p_meter
      and not exists (select 1 from jsonb_array_elements(p_devices) e where e ->> 'key' = d.device_key and e ->> 'kind' = d.kind);
    insert into public.hm_devices as d (meter_id, device_key, kind, label, nominal_w)
    select p_meter, e ->> 'key', e ->> 'kind', e ->> 'label', (e ->> 'nominal_w')::real
    from jsonb_array_elements(p_devices) e
    on conflict (meter_id, device_key) do update set label = excluded.label, nominal_w = excluded.nominal_w;
end $$;

create function public.hm_meter_create(p_user uuid, p_label text, p_key_hash text, p_devices jsonb, p_max_total int, p_max_own int)
returns jsonb language plpgsql set search_path = '' as $$
declare m public.hm_meters;
begin
    perform pg_advisory_xact_lock(hashtext('hm_meter_create'));
    if (select count(*) from public.hm_meters where owner_id = p_user) >= p_max_own then
        return jsonb_build_object('error', 'limit_own');
    end if;
    if (select count(*) from public.hm_meters) >= p_max_total then
        return jsonb_build_object('error', 'limit_total');
    end if;
    insert into public.hm_meters (owner_id, label, api_key_hash) values (p_user, p_label, p_key_hash) returning * into m;
    perform public.hm_set_devices(m.id, p_devices);
    return jsonb_build_object('id', m.public_id);
end $$;

-- null berilgan maydon o'zgarmaydi.
create function public.hm_meter_update(p_user uuid, p_meter text, p_label text, p_key_hash text, p_devices jsonb) returns boolean
language plpgsql set search_path = '' as $$
declare target bigint;
begin
    update public.hm_meters
    set label = coalesce(p_label, label), api_key_hash = coalesce(p_key_hash, api_key_hash)
    where public_id = p_meter and owner_id = p_user
    returning id into target;
    if target is null then return false; end if;
    if p_devices is not null then perform public.hm_set_devices(target, p_devices); end if;
    return true;
end $$;

create function public.hm_meter_delete(p_user uuid, p_meter text) returns boolean
language plpgsql set search_path = '' as $$
begin
    delete from public.hm_meters where public_id = p_meter and owner_id = p_user;
    return found;
end $$;

create function public.hm_link_create(p_user uuid, p_code_hash text, p_ttl_s int) returns void
language sql set search_path = '' as $$
    delete from public.hm_link_codes where owner_id = p_user;
    insert into public.hm_link_codes (code_hash, owner_id, expires_at) values (p_code_hash, p_user, now() + make_interval(secs => p_ttl_s));
$$;

create function public.hm_unlink(p_user uuid) returns void
language sql set search_path = '' as $$
    update public.hm_owners set telegram_chat_id = null, consent_at = null where user_id = p_user;
    delete from public.hm_link_codes where owner_id = p_user;
$$;

-- ---------- Ma'lumot qabul qilish ----------

create function public.hm_meter_auth(p_key_hash text) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object('meter', id, 'public_id', public_id) from public.hm_meters where api_key_hash = p_key_hash
$$;

-- p_rows: [[ms, qurilma, p_w, v_v, i_a, f_hz], ...]
create function public.hm_ingest(p_meter bigint, p_rows jsonb, p_interval real) returns jsonb
language plpgsql set search_path = '' as $$
declare inserted int;
begin
    insert into public.hm_readings (meter_id, ts, device_key, p_w, v_v, i_a, f_hz)
    select p_meter, public.hm_ts((e ->> 0)::double precision), e ->> 1,
           (e ->> 2)::real, (e ->> 3)::real, (e ->> 4)::real, (e ->> 5)::real
    from jsonb_array_elements(p_rows) e
    on conflict do nothing;
    get diagnostics inserted = row_count;

    -- Tegilgan soatlarning agregatini qaytadan hisoblaymiz (takroriy va kechikkan o'qishlar uchun to'g'ri).
    insert into public.hm_readings_hourly as h (meter_id, hour, device_key, n, sum_p, min_p)
    select p_meter, t.hour, r.device_key, count(*), sum(r.p_w), min(r.p_w)
    from (select distinct date_trunc('hour', public.hm_ts((e ->> 0)::double precision), 'UTC') as hour
          from jsonb_array_elements(p_rows) e) t
    join public.hm_readings r on r.meter_id = p_meter and r.ts >= t.hour and r.ts < t.hour + interval '1 hour'
    group by t.hour, r.device_key
    on conflict (meter_id, hour, device_key) do update set n = excluded.n, sum_p = excluded.sum_p, min_p = excluded.min_p;

    update public.hm_meters
    set last_reading_at = greatest(last_reading_at, (select max(public.hm_ts((e ->> 0)::double precision)) from jsonb_array_elements(p_rows) e)),
        sample_interval_s = coalesce(p_interval, sample_interval_s)
    where id = p_meter;

    return jsonb_build_object('inserted', inserted);
end $$;

-- ---------- Tahlil ----------

-- Bitta hisoblagich uchun tahlil huquqini atomar oladi (parallel so'rovlar ikki marta xabar yubormasin).
create function public.hm_claim_eval(p_meter bigint, p_gap_s int) returns jsonb
language plpgsql set search_path = '' as $$
declare m public.hm_meters;
begin
    update public.hm_meters set last_eval_at = now()
    where id = p_meter and last_reading_at is not null
      and (last_eval_at is null or last_eval_at <= now() - make_interval(secs => p_gap_s))
    returning * into m;
    if m.id is null then return null; end if;

    return jsonb_build_object(
        'public_id', m.public_id,
        'label', m.label,
        'engine_state', m.engine_state,
        'alert_state', m.alert_state,
        'interval_s', m.sample_interval_s,
        'last_reading_ms', public.hm_ms(m.last_reading_at),
        'open_since_ms', public.hm_ms((select min(ts_on) from public.hm_events
                                       where meter_id = m.id and ts_off is null and ts_on > m.last_reading_at - interval '13 hours')),
        'devices', coalesce((
            select jsonb_agg(jsonb_build_object(
                'key', d.device_key, 'kind', d.kind, 'label', d.label, 'nominal_w', d.nominal_w, 'age_years', d.age_years,
                'confirmed', d.confirmed, 'baseline', d.baseline_json,
                'recent_w', (select percentile_cont(0.5) within group (order by x.w)
                             from (select (e.features_json ->> 'powerW')::double precision as w from public.hm_events e
                                   where e.meter_id = m.id and e.device_key = d.device_key
                                   order by e.ts_on desc limit 30) x)))
            from public.hm_devices d where d.meter_id = m.id), '[]'::jsonb),
        -- /stop dan keyin (rozilik yo'q) chat berilmaydi — xabar yuborilmaydi.
        'owner', (select jsonb_build_object('chat_id', case when o.consent_at is not null then o.telegram_chat_id end,
                                            'muted_until_ms', public.hm_ms(o.muted_until))
                  from public.hm_owners o where o.user_id = m.owner_id));
end $$;

create function public.hm_load(p_meter bigint, p_window_ms double precision, p_history_ms double precision) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object(
        'readings', coalesce((select jsonb_agg(jsonb_build_array(public.hm_ms(ts), device_key, p_w, v_v, f_hz) order by ts, device_key)
                              from public.hm_readings where meter_id = p_meter and ts >= public.hm_ts(p_window_ms)), '[]'::jsonb),
        'events', coalesce((select jsonb_agg(jsonb_build_array(public.hm_ms(ts_on), public.hm_ms(ts_off), device_key, features_json) order by ts_on)
                            from public.hm_events where meter_id = p_meter and ts_on >= public.hm_ts(p_history_ms)), '[]'::jsonb),
        'hourly', coalesce((select jsonb_agg(jsonb_build_array(public.hm_ms(hour), device_key, n, sum_p, min_p) order by hour)
                            from public.hm_readings_hourly where meter_id = p_meter and hour >= public.hm_ts(p_history_ms)), '[]'::jsonb))
$$;

-- Tahlil natijasini yozadi. p_events — p_cut_ms dan keyin boshlangan BARCHA sikllar (shu oraliq almashtiriladi).
-- Qaytaradi: {signal kaliti: signal id}.
create function public.hm_save_eval(
    p_meter bigint, p_cut_ms double precision, p_events jsonb, p_closed jsonb,
    p_engine_state jsonb, p_baselines jsonb, p_snapshot jsonb, p_alerts jsonb, p_interval real
) returns jsonb language plpgsql set search_path = '' as $$
declare ids jsonb;
begin
    delete from public.hm_events where meter_id = p_meter and ts_on >= public.hm_ts(p_cut_ms);
    insert into public.hm_events (meter_id, ts_on, ts_off, device_key, features_json)
    select p_meter, public.hm_ts((e ->> 0)::double precision), public.hm_ts((e ->> 1)::double precision), e ->> 2, e -> 3
    from jsonb_array_elements(p_events) e
    on conflict (meter_id, ts_on, device_key) do update set ts_off = excluded.ts_off, features_json = excluded.features_json;

    -- Oraliqdan oldin boshlanib, hozir yopilgan sikllar.
    update public.hm_events ev set ts_off = public.hm_ts((e ->> 1)::double precision), features_json = e -> 3
    from jsonb_array_elements(p_closed) e
    where ev.meter_id = p_meter and ev.device_key = e ->> 2 and public.hm_ms(ev.ts_on) = (e ->> 0)::bigint;

    update public.hm_meters
    set engine_state = p_engine_state, snapshot = p_snapshot, sample_interval_s = coalesce(p_interval, sample_interval_s)
    where id = p_meter;

    update public.hm_devices d set baseline_json = b.value
    from jsonb_each(p_baselines) b where d.meter_id = p_meter and d.device_key = b.key;

    update public.hm_alerts set resolved_at = now()
    where meter_id = p_meter and resolved_at is null
      and key not in (select a ->> 'key' from jsonb_array_elements(p_alerts) a);

    insert into public.hm_alerts as t (meter_id, device_key, key, kind, level, risk, reason_json, text_json)
    select p_meter, a ->> 'device', a ->> 'key', a ->> 'kind', a ->> 'level', (a ->> 'risk')::int, a -> 'reason', a -> 'text'
    from jsonb_array_elements(p_alerts) a
    on conflict (meter_id, key) where resolved_at is null do update
        set level = excluded.level, risk = excluded.risk, reason_json = excluded.reason_json,
            text_json = excluded.text_json, last_seen_at = now();

    select coalesce(jsonb_object_agg(key, id), '{}'::jsonb) into ids
    from public.hm_alerts where meter_id = p_meter and resolved_at is null;
    return ids;
end $$;

-- p_log: [{alert_id, channel, status, error}]
create function public.hm_save_notify(p_meter bigint, p_alert_state jsonb, p_log jsonb, p_unlink boolean) returns void
language plpgsql set search_path = '' as $$
begin
    update public.hm_meters set alert_state = p_alert_state where id = p_meter;
    insert into public.hm_notifications (alert_id, channel, status, error)
    select (l ->> 'alert_id')::bigint, l ->> 'channel', l ->> 'status', l ->> 'error' from jsonb_array_elements(p_log) l;
    if p_unlink then -- foydalanuvchi botni bloklagan
        update public.hm_owners set telegram_chat_id = null
        where user_id = (select owner_id from public.hm_meters where id = p_meter);
    end if;
end $$;

-- ---------- Telegram ----------

create function public.hm_tg_start(p_code_hash text, p_chat bigint) returns boolean
language plpgsql set search_path = '' as $$
begin
    -- Kodni birinchi ochgan chatga bog'lanadi: boshqa chat shu koddan foydalana olmaydi.
    update public.hm_link_codes set chat_id = p_chat, consented_at = null
    where code_hash = p_code_hash and used_at is null and expires_at > now() and attempts < 3
      and (chat_id is null or chat_id = p_chat);
    if not found then return false; end if;
    delete from public.hm_link_codes where chat_id = p_chat and code_hash <> p_code_hash;
    return true;
end $$;

create function public.hm_tg_consent(p_chat bigint) returns boolean
language plpgsql set search_path = '' as $$
begin
    update public.hm_link_codes set consented_at = now()
    where chat_id = p_chat and used_at is null and expires_at > now() and attempts < 3;
    return found;
end $$;

create function public.hm_tg_pending(p_chat bigint) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object('code_hash', c.code_hash, 'phone', o.phone_e164)
    from public.hm_link_codes c join public.hm_owners o on o.user_id = c.owner_id
    where c.chat_id = p_chat and c.consented_at is not null and c.used_at is null and c.expires_at > now() and c.attempts < 3
    limit 1
$$;

create function public.hm_tg_fail(p_code_hash text) returns int
language sql set search_path = '' as $$
    update public.hm_link_codes set attempts = attempts + 1 where code_hash = p_code_hash returning attempts
$$;

create function public.hm_tg_link(p_chat bigint, p_code_hash text) returns boolean
language plpgsql set search_path = '' as $$
declare target uuid;
begin
    update public.hm_link_codes set used_at = now()
    where code_hash = p_code_hash and chat_id = p_chat and consented_at is not null and used_at is null and expires_at > now()
    returning owner_id into target;
    if target is null then return false; end if;
    update public.hm_owners set telegram_chat_id = null, consent_at = null where telegram_chat_id = p_chat and user_id <> target;
    update public.hm_owners set telegram_chat_id = p_chat, consent_at = now() where user_id = target;
    update public.hm_meters set alert_state = '{}' where owner_id = target; -- faol signallar yangi chatga ham borsin
    return true;
end $$;

create function public.hm_tg_status(p_chat bigint) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object(
        'user_id', o.user_id,
        'display_name', o.display_name,
        'muted_until_ms', public.hm_ms(o.muted_until),
        'meters', coalesce((
            select jsonb_agg(jsonb_build_object(
                'id', m.public_id,
                'label', m.label,
                'last_reading_ms', public.hm_ms(m.last_reading_at),
                'snapshot', m.snapshot,
                'week_kwh', (select sum(h.sum_p / h.n * least(3600, h.n * coalesce(m.sample_interval_s, 60))) / 3600000
                             from public.hm_readings_hourly h
                             where h.meter_id = m.id and h.hour > now() - interval '7 days'),
                'week_alerts', coalesce((
                    select jsonb_agg(jsonb_build_object('created_ms', public.hm_ms(a.created_at), 'level', a.level,
                                                        'text', a.text_json, 'resolved', a.resolved_at is not null)
                                     order by a.created_at desc)
                    from (select * from public.hm_alerts where meter_id = m.id and created_at > now() - interval '7 days'
                          order by created_at desc limit 20) a), '[]'::jsonb)
            ) order by m.id)
            from public.hm_meters m where m.owner_id = o.user_id), '[]'::jsonb))
    from public.hm_owners o where o.telegram_chat_id = p_chat
$$;

create function public.hm_tg_mute(p_chat bigint, p_until_ms double precision) returns boolean
language plpgsql set search_path = '' as $$
begin
    update public.hm_owners set muted_until = public.hm_ts(p_until_ms) where telegram_chat_id = p_chat;
    return found;
end $$;

-- /stop: xabarlar darhol to'xtaydi; chat hisobni o'chirish tugmasi uchun hozircha qoladi.
create function public.hm_tg_stop(p_chat bigint) returns boolean
language plpgsql set search_path = '' as $$
begin
    update public.hm_owners set consent_at = null where telegram_chat_id = p_chat;
    return found;
end $$;

create function public.hm_tg_unlink(p_chat bigint) returns boolean
language plpgsql set search_path = '' as $$
declare existed boolean;
begin
    update public.hm_owners set telegram_chat_id = null, consent_at = null where telegram_chat_id = p_chat;
    existed := found;
    delete from public.hm_link_codes where chat_id = p_chat;
    return existed;
end $$;

-- Tugma bosilganda: signal shu chat egasiniki ekanini tekshiradi.
create function public.hm_tg_alert(p_chat bigint, p_alert bigint) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object('meter', m.id, 'alert_state', m.alert_state,
                              'alert', jsonb_build_object('key', a.key, 'deviceId', a.device_key, 'kind', a.kind, 'level', a.level))
    from public.hm_alerts a
    join public.hm_meters m on m.id = a.meter_id
    join public.hm_owners o on o.user_id = m.owner_id
    where a.id = p_alert and o.telegram_chat_id = p_chat
$$;

create function public.hm_tg_feedback(p_chat bigint, p_alert bigint, p_verdict text, p_alert_state jsonb, p_mute_ms double precision)
returns boolean language plpgsql set search_path = '' as $$
declare target bigint;
begin
    select m.id into target
    from public.hm_alerts a join public.hm_meters m on m.id = a.meter_id join public.hm_owners o on o.user_id = m.owner_id
    where a.id = p_alert and o.telegram_chat_id = p_chat;
    if target is null then return false; end if;
    insert into public.hm_feedback (alert_id, verdict) values (p_alert, p_verdict);
    update public.hm_meters set alert_state = p_alert_state where id = target;
    if p_mute_ms is not null then
        update public.hm_owners set muted_until = public.hm_ts(p_mute_ms) where telegram_chat_id = p_chat;
    end if;
    return true;
end $$;

-- ---------- Tozalash (har kuni) ----------

create function public.hm_cleanup() returns void
language sql set search_path = '' as $$
    delete from public.hm_readings where ts < now() - interval '30 days';
    delete from public.hm_events where ts_on < now() - interval '30 days';
    delete from public.hm_readings_hourly where hour < now() - interval '400 days';
    delete from public.hm_alerts where resolved_at < now() - interval '180 days';
    delete from public.hm_link_codes where expires_at < now() - interval '1 day';
    delete from public.hm_rate where window_start < now() - interval '2 days';
$$;

do $$
declare f record;
begin
    for f in select p.oid::regprocedure as signature from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname like 'hm\_%' loop
        execute format('revoke all on function %s from public, anon, authenticated', f.signature);
        execute format('grant execute on function %s to service_role', f.signature);
    end loop;
end $$;
