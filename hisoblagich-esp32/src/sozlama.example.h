// Nusxa oling: src/sozlama.h (u git'ga tushmaydi). Bu fayl HAMMA qurilmalar uchun bir xil:
// Wi-Fi paroli va API kalit bu yerga YOZILMAYDI — egasi ularni sozlash sahifasida kiritadi.
#pragma once

// Server sertifikatining ildiz CA si (PEM). Brauzerda server manzilini ochib, qulf belgisi →
// sertifikat → eng yuqori (root) sertifikatni PEM qilib eksport qiling va shu yerga qo'ying.
#define HM_ROOT_CA_BOR 1
static const char* HM_ROOT_CA = R"PEM(
-----BEGIN CERTIFICATE-----
...
-----END CERTIFICATE-----
)PEM";

// ---- Qurilma turi (bittasini tanlang; hech biri bo'lmasa — bitta PZEM, «Umumiy») ----

// Bir nechta PZEM (4 tagacha): har biri serverda alohida hisoblagich. {manzil, nomi}.
// Manzillarni avval PZEM_YANGI_MANZIL bilan bering (README).
// #define HM_KANALLAR {0x01, "Umumiy"}, {0x02, "Konditsioner"}, {0x03, "Oshxona"}

// 3 fazali kirish (korxona yoki 380 V uy): 3 ta PZEM, manzillari 0x01 (L1), 0x02 (L2), 0x03 (L3). Bitta hisoblagich.
// #define HM_UCH_FAZA 1
// Faqat HM_UCH_FAZA bilan: muhim motor oldidagi 4-PZEM (manzil 0x04), alohida hisoblagich.
// #define HM_QOSHIMCHA {0x04, "Kompressor"}

// Bir martalik: liniyada FAQAT bitta PZEM ulangan holda unga manzil berish. Berilgach o'chiring.
// #define PZEM_YANGI_MANZIL 0x02

// Ixtiyoriy: standart qiymatlarni almashtirish (qurilma.h ga qarang).
// #define HM_SERVER "https://..."
// #define HM_AP_PAROL "..."      // yorliqdagi parol, kamida 8 belgi
// #define HM_TUGMA 0
// #define YUBORISH_S 300
