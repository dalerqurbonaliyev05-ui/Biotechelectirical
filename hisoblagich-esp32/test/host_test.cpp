// Kompyuterda sinov (ESP32 kerak emas): g++ -std=c++17 -I lib/hisob test/host_test.cpp lib/hisob/*.cpp -o test/host_test
#include <cassert>
#include <cstdio>
#include <cstring>
#include "paket.h"
#include "pzem.h"
#include "portal.h"

using namespace hisob;

static int failed = 0;
#define CHECK(c) do { if (!(c)) { std::printf("XATO %s:%d  %s\n", __FILE__, __LINE__, #c); failed++; } } while (0)

int main() {
  // Modbus CRC: standart misol "01 04 00 00 00 0A" → 70 0D
  uint8_t req[8];
  readRequest(0x01, req);
  CHECK(req[6] == 0x70 && req[7] == 0x0D);
  readRequest(0xF8, req);
  CHECK(crc16(req, 8) == 0);  // CRC bilan birga hisoblansa 0 chiqadi

  // Sun'iy javob: 230.4 V, 1.582 A, 350.1 Vt, 12345 Vt·soat, 50.0 Hz, pf 0.96
  uint8_t r[25] = {0xF8, 0x04, 20};
  const uint16_t regs[10] = {2304, 1582, 0, 3501, 0, 12345, 0, 500, 96, 0};
  for (int k = 0; k < 10; k++) { r[3 + 2 * k] = regs[k] >> 8; r[4 + 2 * k] = regs[k] & 0xFF; }
  uint16_t c = crc16(r, 23);
  r[23] = c & 0xFF; r[24] = c >> 8;
  Olchov o;
  CHECK(parseResponse(r, 25, 0xF8, o));
  CHECK(o.voltV > 230.39f && o.voltV < 230.41f);
  CHECK(o.currentA > 1.5819f && o.currentA < 1.5821f);
  CHECK(o.powerW > 350.09f && o.powerW < 350.11f);
  CHECK(o.energyWh == 12345 && o.freqHz == 50.0f);
  r[10] ^= 1;  // bitta bit buzilsa — rad etiladi
  CHECK(!parseResponse(r, 25, 0xF8, o));

  // Manzil berish: F8 06 00 02 00 02 + CRC; javob — so'rovning nusxasi
  uint8_t sa[8];
  setAddressRequest(UMUMIY_MANZIL, 0x02, sa);
  CHECK(sa[0] == 0xF8 && sa[1] == 0x06 && sa[3] == 0x02 && sa[5] == 0x02);
  CHECK(crc16(sa, 8) == 0);
  CHECK(setAddressOk(sa, 8, sa));
  uint8_t bad[8];
  std::memcpy(bad, sa, 8); bad[5] = 0x03;
  CHECK(!setAddressOk(bad, 8, sa));
  CHECK(!setAddressOk(sa, 7, sa));
  CHECK(manzilYaroqli(0x01) && manzilYaroqli(0xF7));
  CHECK(!manzilYaroqli(0x00) && !manzilYaroqli(0xF8));
  // Har PZEM faqat o'z manzilidagi javobni qabul qiladi (0x02 javobi 0x01 ga yozilmaydi)
  r[10] ^= 1; r[0] = 0x02; c = crc16(r, 23); r[23] = c & 0xFF; r[24] = c >> 8;
  CHECK(parseResponse(r, 25, 0x02, o));
  CHECK(!parseResponse(r, 25, 0x01, o));

  CHECK(isoUtc(0) == "1970-01-01T00:00:00Z");
  CHECK(isoUtc(1796893205) == "2026-12-10T09:00:05Z");
  CHECK(isoUtc(951782400) == "2000-02-29T00:00:00Z");  // kabisa kuni

  Bufer<3> b;
  for (int i = 0; i < 5; i++) b.push({1796893200 + i * 5, o});
  CHECK(b.size() == 3 && b.dropped() == 2 && b.at(0).unixS == 1796893210);
  size_t n = 0;
  std::string json = jsonPaket(b, 2, n);
  CHECK(n == 2);
  CHECK(json.rfind("[{\"ts\":\"2026-12-10T09:00:10Z\",\"p_w\":350.1,\"v_v\":230.4,\"i_a\":1.582,\"f_hz\":50.0,\"pf\":0.96}", 0) == 0);
  // 3 faza: har o'qishga faza nomi
  size_t n3 = 0;
  std::string j3 = jsonPaket(b, 1, n3, "L2");
  CHECK(j3 == "[{\"ts\":\"2026-12-10T09:00:10Z\",\"p_w\":350.1,\"v_v\":230.4,\"i_a\":1.582,\"f_hz\":50.0,\"pf\":0.96,\"deviceId\":\"L2\"}]");
  b.pop(n);
  CHECK(b.size() == 1 && b.at(0).unixS == 1796893220);

  // ---------- Sozlash sahifasi ----------
  const uint64_t mac = 0x2A4FD4C3B2A1ULL;  // ESP.getEfuseMac(): baytlar teskari
  CHECK(chipId(mac) == "A1B2C3D44F2A");
  CHECK(apNomi(mac) == "EnergyVibe-4F2A");
  CHECK(kodYaroqli("482917") && !kodYaroqli("48291") && !kodYaroqli("48291a") && !kodYaroqli("4829170"));

  // Tarmoq nomi sahifaga xavfsiz yoziladi (qo'shnining "<script>" nomli tarmog'i ishlamaydi)
  std::vector<Tarmoq> nets = {{"Uy_Wifi_5G", -50, false, 6}, {"<script>x</script>", -85, true, 1}};
  const std::string sahifa = sozlashSahifa(nets, "4F2A", "Kod eskirgan");
  CHECK(sahifa.find("<script>x") == std::string::npos);
  CHECK(sahifa.find("&lt;script&gt;x") != std::string::npos);
  CHECK(sahifa.find("value=\"Uy_Wifi_5G\" checked") != std::string::npos);
  CHECK(sahifa.find("class=xato>Kod eskirgan") != std::string::npos);
  CHECK(sahifa.find("name=kod") != std::string::npos && sahifa.find("action=/ulash") != std::string::npos);
  CHECK(holatSahifa("4F2A").find("fetch('/holat')") != std::string::npos);

  // /api/ulash so'rovi va javobi
  std::vector<HisoblagichTavsif> h = {{"Kirish", 3}, {"Kompressor \"A\"", 1}};
  CHECK(ulashJson("482917", "A1B2C3D44F2A", h) ==
        "{\"kod\":\"482917\",\"qurilma\":\"A1B2C3D44F2A\",\"kanallar\":[{\"nomi\":\"Kirish\",\"faza\":3},"
        "{\"nomi\":\"Kompressor \\\"A\\\"\",\"faza\":1}]}");
  std::vector<std::string> kalit;
  const std::string javob = "{\"kalitlar\":[\"hm_abcdefghijklmnopqrstuvwxyz012345678\",\"hm_ABCDEFGHIJKLMNOPQRSTUVWXYZ-_01234567\"],"
                            "\"hisoblagichlar\":[{\"id\":\"m_1\",\"nomi\":\"Kirish\"}]}";
  CHECK(kalitlarniOl(javob, 2, kalit) && kalit.size() == 2 && kalit[1].rfind("hm_ABC", 0) == 0);
  CHECK(!kalitlarniOl(javob, 1, kalit));                               // soni mos emas
  CHECK(!kalitlarniOl("{\"kalitlar\":[\"hm_qisqa\"]}", 1, kalit));   // shakli noto'g'ri
  CHECK(!kalitlarniOl("{\"kalitlar\":[\"hm_abcdefghijklmnopqrstu<vwxyz\"]}", 1, kalit));
  CHECK(!kalitlarniOl("{\"error\":\"x\"}", 1, kalit));
  CHECK(xatoMatni("{\"error\":\"Kod noto\u2018g\u2018ri yoki eskirgan\"}") == "Kod noto\u2018g\u2018ri yoki eskirgan");
  CHECK(xatoMatni("{\"ok\":1}") == "");

  std::printf(failed ? "%d ta xato\n" : "hammasi o'tdi\n", failed);
  return failed ? 1 : 0;
}
