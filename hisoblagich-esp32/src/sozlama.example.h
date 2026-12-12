// Nusxa oling: sozlama.h (u git ga tushmaydi) va qiymatlarni to'ldiring.
// Bu faylda HECH QANDAY haqiqiy parol yoki kalit bo'lmasin.
#pragma once

#define WIFI_NOMI "uy-wifi"
#define WIFI_PAROL "..."

// Kabinetda "Hisoblagich qo'shish" bosilganda bir marta ko'rsatiladigan API kalit (bitta PZEM uchun).
#define HM_API_KALIT "..."

// Bir nechta PZEM (ixtiyoriy, 4 tagacha). Har biri kabinetda alohida hisoblagich, o'z kaliti bilan.
// {manzil, nomi, API kalit}. Manzillarni avval PZEM_YANGI_MANZIL bilan bering (README). Bu qator
// yozilsa, HM_API_KALIT ishlatilmaydi.
// #define HM_KANALLAR {0x01, "Umumiy", "..."}, {0x02, "Konditsioner", "..."}, {0x03, "Oshxona", "..."}

// 3 fazali kirish (korxona yoki 380 V uy): 3 ta PZEM, manzillari 0x01 (L1), 0x02 (L2), 0x03 (L3).
// Bitta hisoblagich, bitta HM_API_KALIT. HM_KANALLAR bilan birga yozilmaydi.
// #define HM_UCH_FAZA 1
// Korxona: 3 fazaga qo'shimcha muhim motor oldidagi 4-PZEM (manzil 0x04). Kabinetda alohida hisoblagich, o'z kaliti.
// Faqat HM_UCH_FAZA bilan. Jami 4 PZEM: internetsiz zaxira 7,5 daqiqa.
// #define HM_QOSHIMCHA {0x04, "Kompressor", "..."}

// Bir martalik: liniyada FAQAT bitta PZEM ulangan holda unga manzil berish. Berilgach o'chiring.
// #define PZEM_YANGI_MANZIL 0x02
// Server: Cloudflare Worker manzili + /api/ingest
#define HM_INGEST_URL "https://hisoblagich-api.<subdomen>.workers.dev/api/ingest"

// Server sertifikatining ildiz CA si (PEM). Brauzerda server manzilini ochib, qulf belgisi →
// sertifikat → eng yuqori (root) sertifikatni PEM qilib eksport qiling va shu yerga qo'ying.
static const char* HM_ROOT_CA = R"PEM(
-----BEGIN CERTIFICATE-----
...
-----END CERTIFICATE-----
)PEM";

// O'lchash har necha soniyada. 1 s — qurilmalarni tanish uchun (ishga tushish cho'qqisi ko'rinadi).
// Server 1 s dan 1 daqiqagacha qabul qiladi.
#define OLCHASH_S 1
// Serverga har necha soniyada yuboriladi. Bepul tarifni tejash uchun 300 (5 daqiqa) qo'yish mumkin.
#define YUBORISH_S 60
