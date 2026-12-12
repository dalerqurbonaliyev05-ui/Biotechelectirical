// PZEM-004T v3.0 o'lchagichi bilan Modbus-RTU orqali gaplashish (faqat kadrlar: UART'ga bog'liq emas).
// Shu sababli kompyuterda ham sinab bo'ladi (test/host_test.cpp).
#pragma once
#include <cstddef>
#include <cstdint>

namespace hisob {

// Bitta o'lchov. PZEM bir zumda o'lchaydi: kuchlanish, tok, aktiv quvvat, energiya, chastota, quvvat koeffitsienti.
struct Olchov {
  float voltV = 0;    // V
  float currentA = 0; // A
  float powerW = 0;   // Vt (aktiv)
  uint32_t energyWh = 0;
  float freqHz = 0;
  float pf = 0;
};

// Modbus CRC16 (polinom 0xA001, boshlang'ich 0xFFFF).
uint16_t crc16(const uint8_t* data, size_t len);

// "Kirish registrlarini o'qish" so'rovi (funksiya 0x04, 0x0000 dan 10 ta). out — 8 bayt.
void readRequest(uint8_t address, uint8_t out[8]);

// Javobni tekshirib (manzil, funksiya, uzunlik, CRC) Olchov ga o'giradi. Xato bo'lsa false.
// Javob uzunligi 25 bayt: manzil, 0x04, 20, 10 ta registr (20 bayt), CRC (2 bayt).
bool parseResponse(const uint8_t* buf, size_t len, uint8_t address, Olchov& out);

// Bir nechta PZEM bitta UART'da: har biriga o'z manzili kerak (0x01–0xF7).
// 0xF8 — umumiy manzil: liniyada faqat BITTA PZEM bo'lganda ishlatiladi.
constexpr uint8_t UMUMIY_MANZIL = 0xF8;
inline bool manzilYaroqli(uint8_t a) { return a >= 0x01 && a <= 0xF7; }

// Manzil berish so'rovi (funksiya 0x06, registr 0x0002 = yangi manzil). out — 8 bayt.
// Odatda current = 0xF8 va liniyada faqat sozlanayotgan PZEM ulangan bo'ladi.
void setAddressRequest(uint8_t current, uint8_t newAddress, uint8_t out[8]);

// PZEM manzil berishni tasdiqlasa, so'rovning aynan nusxasini qaytaradi (8 bayt).
bool setAddressOk(const uint8_t* resp, size_t len, const uint8_t req[8]);

}  // namespace hisob
