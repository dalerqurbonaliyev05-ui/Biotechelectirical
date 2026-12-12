-- Hisoblagich anomaliyalari: Cloudflare D1 (SQLite) bazasi.
-- Vaqtlar — millisekund (INTEGER, UTC), JSON — TEXT.
-- Bepul tarif (kuniga 100 000 yozish / 5 mln o'qish) uchun o'qishlar va sikllar paketlab saqlanadi:
--   hm_chunks      — 5 daqiqalik paket (bitta qator = 5 daqiqa xom o'qishlar),
--   hm_event_days  — bir kunlik sikllar (bitta qator = bir kun),
--   hm_hourly_days — bir kunlik soatlik sarf (bitta qator = bir kun).
-- Bazaga faqat Worker (server) kiradi; brauzer to'g'ridan ulanmaydi.

CREATE TABLE hm_users (
    id         TEXT PRIMARY KEY,
    email      TEXT NOT NULL UNIQUE,
    pass_hash  TEXT NOT NULL,              -- pbkdf2-sha256$iteratsiya$tuz$xesh (parolning o'zi saqlanmaydi)
    created_ms INTEGER NOT NULL
);

CREATE TABLE hm_sessions (
    token_hash TEXT PRIMARY KEY,           -- tokenning o'zi saqlanmaydi, faqat SHA-256
    user_id    TEXT NOT NULL REFERENCES hm_users (id) ON DELETE CASCADE,
    expires_ms INTEGER NOT NULL
);
CREATE INDEX hm_sessions_user ON hm_sessions (user_id);

CREATE TABLE hm_owners (
    user_id          TEXT PRIMARY KEY REFERENCES hm_users (id) ON DELETE CASCADE,
    login            TEXT NOT NULL UNIQUE,
    display_name     TEXT NOT NULL,
    phone_e164       TEXT NOT NULL,        -- shaxsiy ma'lumot: loglarga yozilmaydi
    terms_ms         INTEGER NOT NULL,
    telegram_chat_id INTEGER UNIQUE,
    consent_ms       INTEGER,
    muted_until_ms   INTEGER,
    created_ms       INTEGER NOT NULL
);

CREATE TABLE hm_meters (
    id                INTEGER PRIMARY KEY,
    public_id         TEXT NOT NULL UNIQUE,
    owner_id          TEXT NOT NULL REFERENCES hm_owners (user_id) ON DELETE CASCADE,
    label             TEXT NOT NULL,
    api_key_hash      TEXT NOT NULL UNIQUE,
    sample_interval_s REAL,
    engine_state      TEXT NOT NULL DEFAULT '{}',
    alert_state       TEXT NOT NULL DEFAULT '{}',
    snapshot          TEXT,
    last_eval_ms      INTEGER,
    last_reading_ms   INTEGER,
    rate_window_ms    INTEGER,             -- ingest tezlik cheklovi shu qatorda (alohida yozuv sarflamaslik uchun)
    rate_n            INTEGER NOT NULL DEFAULT 0,
    created_ms        INTEGER NOT NULL
);
CREATE INDEX hm_meters_owner ON hm_meters (owner_id);

CREATE TABLE hm_devices (
    meter_id      INTEGER NOT NULL REFERENCES hm_meters (id) ON DELETE CASCADE,
    device_key    TEXT NOT NULL,
    kind          TEXT NOT NULL,
    label         TEXT,
    nominal_w     REAL,
    age_years     REAL,
    confirmed     INTEGER NOT NULL DEFAULT 1,
    baseline_json TEXT,
    PRIMARY KEY (meter_id, device_key)
) WITHOUT ROWID;

-- data: [[ms, p_w, v_v, i_a, f_hz], ...] vaqt bo'yicha tartiblangan; takroriy ms saqlanmaydi.
CREATE TABLE hm_chunks (
    meter_id   INTEGER NOT NULL REFERENCES hm_meters (id) ON DELETE CASCADE,
    start_ms   INTEGER NOT NULL,           -- 5 daqiqaga yaxlitlangan
    device_key TEXT NOT NULL DEFAULT '',   -- '' = umumiy hisoblagich
    data       TEXT NOT NULL,
    PRIMARY KEY (meter_id, start_ms, device_key)
) WITHOUT ROWID;

-- data: {"<soat ms>": {"<qurilma>": [n, sum_p, min_p]}}
CREATE TABLE hm_hourly_days (
    meter_id INTEGER NOT NULL REFERENCES hm_meters (id) ON DELETE CASCADE,
    day_ms   INTEGER NOT NULL,
    data     TEXT NOT NULL,
    PRIMARY KEY (meter_id, day_ms)
) WITHOUT ROWID;

-- data: [[ts_on, ts_off|null, qurilma, features], ...] ts_on bo'yicha tartiblangan.
CREATE TABLE hm_event_days (
    meter_id INTEGER NOT NULL REFERENCES hm_meters (id) ON DELETE CASCADE,
    day_ms   INTEGER NOT NULL,
    data     TEXT NOT NULL,
    PRIMARY KEY (meter_id, day_ms)
) WITHOUT ROWID;

CREATE TABLE hm_alerts (
    id           INTEGER PRIMARY KEY,
    meter_id     INTEGER NOT NULL REFERENCES hm_meters (id) ON DELETE CASCADE,
    device_key   TEXT NOT NULL,
    key          TEXT NOT NULL,
    kind         TEXT NOT NULL,
    level        TEXT NOT NULL CHECK (level IN ('yellow', 'red')),
    risk         INTEGER NOT NULL,
    reason_json  TEXT NOT NULL,
    text_json    TEXT NOT NULL,
    created_ms   INTEGER NOT NULL,
    last_seen_ms INTEGER NOT NULL,
    resolved_ms  INTEGER
);
CREATE UNIQUE INDEX hm_alerts_active ON hm_alerts (meter_id, key) WHERE resolved_ms IS NULL;
CREATE INDEX hm_alerts_recent ON hm_alerts (meter_id, created_ms);

CREATE TABLE hm_notifications (
    id       INTEGER PRIMARY KEY,
    alert_id INTEGER NOT NULL REFERENCES hm_alerts (id) ON DELETE CASCADE,
    channel  TEXT NOT NULL,
    status   TEXT NOT NULL CHECK (status IN ('sent', 'failed')),
    sent_ms  INTEGER NOT NULL,
    error    TEXT
);
CREATE INDEX hm_notifications_alert ON hm_notifications (alert_id);

CREATE TABLE hm_feedback (
    id         INTEGER PRIMARY KEY,
    alert_id   INTEGER NOT NULL REFERENCES hm_alerts (id) ON DELETE CASCADE,
    verdict    TEXT NOT NULL CHECK (verdict IN ('ack', 'electrician', 'false', 'mute')),
    created_ms INTEGER NOT NULL
);
CREATE INDEX hm_feedback_alert ON hm_feedback (alert_id);

CREATE TABLE hm_link_codes (
    code_hash    TEXT PRIMARY KEY,
    owner_id     TEXT NOT NULL REFERENCES hm_owners (user_id) ON DELETE CASCADE,
    expires_ms   INTEGER NOT NULL,
    chat_id      INTEGER,
    consented_ms INTEGER,
    used_ms      INTEGER,
    attempts     INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX hm_link_codes_chat ON hm_link_codes (chat_id);
CREATE INDEX hm_link_codes_owner ON hm_link_codes (owner_id);

CREATE TABLE hm_rate (
    bucket       TEXT NOT NULL,
    window_start INTEGER NOT NULL,
    n            INTEGER NOT NULL,
    PRIMARY KEY (bucket, window_start)
) WITHOUT ROWID;

-- Telegram orqali ro'yxatdan o'tish: rozilik va raqam kutilayotgan chatlar (15 daqiqa).
CREATE TABLE hm_tg_reg (
    chat_id      INTEGER PRIMARY KEY,
    name         TEXT NOT NULL,
    consented_ms INTEGER,
    expires_ms   INTEGER NOT NULL
);

-- Botdagi /kabinet havolasi uchun bir martalik kirish kodi (10 daqiqa).
CREATE TABLE hm_login_codes (
    code_hash  TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES hm_users (id) ON DELETE CASCADE,
    expires_ms INTEGER NOT NULL
);
