-- Do'kon: mahsulotlar (admin paneldan tahrirlanadi) va buyurtmalar (zaxira nusxa; asosiy ro'yxat Google Sheets'da).
CREATE TABLE hm_products (
    id         INTEGER PRIMARY KEY,
    name       TEXT NOT NULL,
    price_uzs  INTEGER,                    -- NULL: "narxi kelishiladi"
    summary    TEXT NOT NULL DEFAULT '',
    specs      TEXT NOT NULL DEFAULT '[]', -- [["Kuchlanish","220 V"], ...]
    photo      TEXT,                       -- base64 (WebP/JPEG/PNG, <= 300 KB)
    photo_type TEXT,
    photo_v    INTEGER NOT NULL DEFAULT 0, -- kesh uchun versiya
    active     INTEGER NOT NULL DEFAULT 1,
    sort       INTEGER NOT NULL DEFAULT 0,
    is_test    INTEGER NOT NULL DEFAULT 0,
    updated_ms INTEGER NOT NULL
);

CREATE TABLE hm_orders (
    id           INTEGER PRIMARY KEY,
    created_ms   INTEGER NOT NULL,
    product_id   INTEGER,
    product_name TEXT NOT NULL,
    qty          INTEGER NOT NULL,
    name         TEXT NOT NULL,
    phone        TEXT NOT NULL,
    telegram     TEXT,
    email        TEXT,
    note         TEXT,
    sheets_ok    INTEGER NOT NULL DEFAULT 0,
    sheets_error TEXT
);
CREATE INDEX hm_orders_created ON hm_orders (created_ms);

-- Sinov mahsulotlari: admin panelda almashtiriladi yoki o'chiriladi.
INSERT INTO hm_products (name, price_uzs, summary, specs, sort, is_test, updated_ms) VALUES
('EnergyVibe Uy to‘plami (sinov)', 890000,
 'Kvartira yoki hovli uchun: shchitga o‘rnatiladigan o‘lchagich, Wi-Fi modul va Telegram ogohlantirishlari.',
 '[["O‘lchaydi","kuchlanish, tok, quvvat, chastota"],["Oraliq","5 soniya"],["Aloqa","Wi-Fi 2.4 GHz"],["Tok","100 A gacha (tok transformatori)"],["O‘rnatish","elektrik tomonidan, 30 daqiqa"]]',
 1, 1, 0),
('EnergyVibe Korxona to‘plami (sinov)', 2450000,
 'Kichik korxona uchun: uch fazali o‘lchash, bir nechta liniya va bosh muhandisga ogohlantirish.',
 '[["Fazalar","3 (har biri alohida)"],["Liniyalar","4 tagacha"],["Aloqa","Wi-Fi yoki Ethernet"],["Ogohlantirish","egasi va bosh muhandis"],["Kafolat","12 oy"]]',
 2, 1, 0),
('Aqlli rozetka (sinov)', 189000,
 'Bitta qurilmani (muzlatkich, konditsioner) alohida kuzatish uchun.',
 '[["Yuklama","16 A / 3500 Vt gacha"],["O‘lchaydi","quvvat, kuchlanish"],["Aloqa","Wi-Fi"]]',
 3, 1, 0);
