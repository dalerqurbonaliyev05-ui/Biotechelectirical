// Kompyuterda sinov (ESP32 kerak emas): g++ -std=c++17 -I lib/hisob test/host_test.cpp lib/hisob/*.cpp -o test/host_test
#include <cassert>
#include <cstdio>
#include <cstring>
#include "paket.h"
#include "pzem.h"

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

  CHECK(isoUtc(0) == "1970-01-01T00:00:00Z");
  CHECK(isoUtc(1796893205) == "2026-12-10T09:00:05Z");
  CHECK(isoUtc(951782400) == "2000-02-29T00:00:00Z");  // kabisa kuni

  Bufer<3> b;
  for (int i = 0; i < 5; i++) b.push({1796893200 + i * 5, o});
  CHECK(b.size() == 3 && b.dropped() == 2 && b.at(0).unixS == 1796893210);
  size_t n = 0;
  std::string json = jsonPaket(b, 2, n);
  CHECK(n == 2);
  CHECK(json.rfind("[{\"ts\":\"2026-12-10T09:00:10Z\",\"p_w\":350.1,\"v_v\":230.4,\"i_a\":1.582,\"f_hz\":50.0}", 0) == 0);
  b.pop(n);
  CHECK(b.size() == 1 && b.at(0).unixS == 1796893220);

  std::printf(failed ? "%d ta xato\n" : "hammasi o'tdi\n", failed);
  return failed ? 1 : 0;
}
