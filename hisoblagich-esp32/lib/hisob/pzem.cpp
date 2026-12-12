#include "pzem.h"

namespace hisob {

uint16_t crc16(const uint8_t* data, size_t len) {
  uint16_t crc = 0xFFFF;
  for (size_t i = 0; i < len; i++) {
    crc ^= data[i];
    for (int b = 0; b < 8; b++) crc = (crc & 1) ? (crc >> 1) ^ 0xA001 : crc >> 1;
  }
  return crc;
}

void readRequest(uint8_t address, uint8_t out[8]) {
  out[0] = address;
  out[1] = 0x04;              // Read Input Registers
  out[2] = 0x00; out[3] = 0x00; // boshlanish: 0x0000
  out[4] = 0x00; out[5] = 0x0A; // 10 ta registr
  const uint16_t crc = crc16(out, 6);
  out[6] = crc & 0xFF;        // Modbus'da CRC kichik bayti oldin
  out[7] = crc >> 8;
}

static uint16_t reg(const uint8_t* buf, int k) { return (uint16_t(buf[3 + 2 * k]) << 8) | buf[4 + 2 * k]; }
// 32 bitli qiymatlar: avval kichik so'z (low word), keyin katta.
static uint32_t reg32(const uint8_t* buf, int k) { return uint32_t(reg(buf, k)) | (uint32_t(reg(buf, k + 1)) << 16); }

bool parseResponse(const uint8_t* buf, size_t len, uint8_t address, Olchov& out) {
  if (len != 25 || buf[0] != address || buf[1] != 0x04 || buf[2] != 20) return false;
  const uint16_t crc = crc16(buf, 23);
  if (buf[23] != (crc & 0xFF) || buf[24] != (crc >> 8)) return false;
  out.voltV = reg(buf, 0) / 10.0f;      // 0.1 V
  out.currentA = reg32(buf, 1) / 1000.0f; // 0.001 A
  out.powerW = reg32(buf, 3) / 10.0f;    // 0.1 Vt
  out.energyWh = reg32(buf, 5);          // 1 Vt·soat
  out.freqHz = reg(buf, 7) / 10.0f;      // 0.1 Hz
  out.pf = reg(buf, 8) / 100.0f;         // 0.01
  return true;
}

void setAddressRequest(uint8_t current, uint8_t newAddress, uint8_t out[8]) {
  out[0] = current;
  out[1] = 0x06;                // Write Single Register
  out[2] = 0x00; out[3] = 0x02; // registr: Modbus manzili
  out[4] = 0x00; out[5] = newAddress;
  const uint16_t crc = crc16(out, 6);
  out[6] = crc & 0xFF;
  out[7] = crc >> 8;
}

bool setAddressOk(const uint8_t* resp, size_t len, const uint8_t req[8]) {
  if (len != 8) return false;
  for (int i = 0; i < 8; i++) if (resp[i] != req[i]) return false;
  return true;
}

}  // namespace hisob
