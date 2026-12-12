-- Qurilmani Telegram'dagi 6 xonali kod bilan ulash (ESP32 sozlash sahifasi).
-- Kod botda beriladi, ESP32 uni /api/ulash ga yuboradi va o'rniga doimiy API kalit oladi.
-- Bazada kodning o'zi emas, xeshi. Bitta egada bir vaqtda bitta kod; kod bir marta ishlaydi.
CREATE TABLE hm_pair_codes (
    code_hash  TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL UNIQUE REFERENCES hm_users (id) ON DELETE CASCADE,
    expires_ms INTEGER NOT NULL,
    fails      INTEGER NOT NULL DEFAULT 0
);

-- Qaysi ESP32 kanali shu hisoblagich ("<chip id>:<kanal tartibi>"). Qayta sozlanganda (tugma bilan)
-- yangi hisoblagich ochilmaydi: o'sha hisoblagichning kaliti yangilanadi.
ALTER TABLE hm_meters ADD COLUMN device_ref TEXT;
CREATE UNIQUE INDEX hm_meters_device ON hm_meters (owner_id, device_ref);
