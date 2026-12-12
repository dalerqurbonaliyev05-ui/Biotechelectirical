// Nusxa oling: sozlama.h (u git ga tushmaydi) va qiymatlarni to'ldiring.
// Bu faylda HECH QANDAY haqiqiy parol yoki kalit bo'lmasin.
#pragma once

#define WIFI_NOMI "uy-wifi"
#define WIFI_PAROL "..."

// Kabinetda "Hisoblagich qo'shish" bosilganda bir marta ko'rsatiladigan API kalit.
#define HM_API_KALIT "..."
// Server: Cloudflare Worker manzili + /api/ingest
#define HM_INGEST_URL "https://hisoblagich-api.<subdomen>.workers.dev/api/ingest"

// Server sertifikatining ildiz CA si (PEM). Brauzerda server manzilini ochib, qulf belgisi →
// sertifikat → eng yuqori (root) sertifikatni PEM qilib eksport qiling va shu yerga qo'ying.
static const char* HM_ROOT_CA = R"PEM(
-----BEGIN CERTIFICATE-----
...
-----END CERTIFICATE-----
)PEM";

// O'lchash har necha soniyada (server 1–2 s dan 1 daqiqagacha qabul qiladi; 5 s — yaxshi muvozanat).
#define OLCHASH_S 5
// Serverga har necha soniyada yuboriladi. Bepul tarifni tejash uchun 300 (5 daqiqa) qo'yish mumkin.
#define YUBORISH_S 60
