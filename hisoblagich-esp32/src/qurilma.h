// Hamma qurilmalar uchun bir xil sozlamalar (git'da). Mijozga xos narsa (Wi-Fi, API kalit) bu yerda YO'Q:
// ular sozlash sahifasida kiritiladi va ESP32 xotirasida (NVS) saqlanadi.
// O'zgartirish kerak bo'lsa, src/sozlama.h ga yozing (git'ga tushmaydi) — u shu qiymatlardan ustun.
#pragma once

#if __has_include("sozlama.h")
#include "sozlama.h"
#endif

// Server (Cloudflare Worker). /api/ulash va /api/ingest shu manzilga qo'shiladi.
#ifndef HM_SERVER
#define HM_SERVER "https://hisoblagich-api.dalerqurbonaliyev05.workers.dev"
#endif

// Sozlash tarmog'i «EnergyVibe-XXXX» paroli. Qurilma qutisiga yorliq qilib yopishtiriladi.
// HOZIRCHA TAXMINIY: hamma qurilmada bir xil. Sotuvdan oldin har qurilmaga alohida parol qilish tavsiya etiladi.
#ifndef HM_AP_PAROL
#define HM_AP_PAROL "EVhisob2026"
#endif

// Qayta sozlash tugmasi: 5 soniya bosib turilsa Wi-Fi va kalitlar o'chadi, sozlash sahifasi qaytadan ochiladi.
// Standart — ESP32 platasidagi BOOT tugmasi (GPIO0). Qutiga chiqarilgan tugma bo'lsa, o'sha pin.
#ifndef HM_TUGMA
#define HM_TUGMA 0
#endif

// O'lchash har necha soniyada. 1 s — qurilmalarni tanish uchun (ishga tushish cho'qqisi ko'rinadi).
#ifndef OLCHASH_S
#define OLCHASH_S 1
#endif
// Serverga har necha soniyada yuboriladi. Bepul tarifni tejash uchun 300 (5 daqiqa) qo'yish mumkin.
#ifndef YUBORISH_S
#define YUBORISH_S 60
#endif

// Serverning ildiz sertifikati (PEM) — sozlama.h da (README, «Sertifikat»).
#ifndef HM_ROOT_CA_BOR
#error "src/sozlama.h da HM_ROOT_CA yo'q: sozlama.example.h dan nusxa oling (README, «Sertifikat»)"
#endif
