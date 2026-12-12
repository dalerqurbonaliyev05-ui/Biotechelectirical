// Sozlash sahifasi (Wi-Fi + Telegram kodi) uchun platformaga bog'liq bo'lmagan qismlar:
// HTML sahifalar, forma o'qish, /api/ulash so'rovi va javobi. Kompyuterda sinaladi (test/host_test.cpp).
#pragma once
#include <cstdint>
#include <string>
#include <vector>

namespace hisob {

struct Tarmoq {
  std::string nomi;
  int rssi = 0;        // dBm
  bool ochiq = false;  // parolsiz
  int kanal = 0;       // Wi-Fi kanali (1–13)
};

// Serverda alohida hisoblagich bo'ladigan narsa: bitta PZEM yoki 3 fazali kirishning uchala PZEM'i.
struct HisoblagichTavsif {
  const char* nomi;
  int faza;  // 1 yoki 3
};

std::string chipId(uint64_t mac);  // "A1B2C3D44F2A" (12 ta hex, katta harf)
std::string apNomi(uint64_t mac);  // "EnergyVibe-4F2A"

std::string htmlEsc(const std::string& s);
std::string jsonEsc(const std::string& s);
bool kodYaroqli(const std::string& kod);  // aynan 6 ta raqam

// 1-ekran: tarmoqlar ro'yxati, parol, 6 xonali kod. `xato` bo'sh bo'lmasa, tepada qizil xabar.
std::string sozlashSahifa(const std::vector<Tarmoq>& tarmoqlar, const std::string& id, const std::string& xato);
// 2–3-ekran: /holat ni so'rab turadi va qadamlarni ko'rsatadi.
std::string holatSahifa(const std::string& id);

// POST /api/ulash tanasi.
std::string ulashJson(const std::string& kod, const std::string& chip, const std::vector<HisoblagichTavsif>& h);
// Javobdagi "kalitlar" massivi. Soni `kutilgan` ga teng bo'lmasa yoki kalit shakli noto'g'ri bo'lsa false.
bool kalitlarniOl(const std::string& javob, size_t kutilgan, std::vector<std::string>& kalitlar);
// Javobdagi "error" matni (bo'lmasa bo'sh).
std::string xatoMatni(const std::string& javob);

}  // namespace hisob
