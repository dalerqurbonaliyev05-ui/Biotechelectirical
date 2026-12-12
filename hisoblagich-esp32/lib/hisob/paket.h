// O'qishlarni xotirada yig'ish va serverga JSON paket qilib yuborish (platformaga bog'liq emas).
#pragma once
#include <cstddef>
#include <cstdint>
#include <string>
#include "pzem.h"

namespace hisob {

struct Oqish {
  int64_t unixS;  // UTC, soniya (NTP dan)
  Olchov o;
};

// Halqa bufer: to'lsa eng eski o'qish o'chadi (internet uzoq uzilganda xotira tugamasin).
template <size_t N>
class Bufer {
 public:
  void push(const Oqish& x) {
    data_[(head_ + size_) % N] = x;
    if (size_ < N) size_++;
    else { head_ = (head_ + 1) % N; dropped_++; }
  }
  size_t size() const { return size_; }
  uint32_t dropped() const { return dropped_; }
  const Oqish& at(size_t i) const { return data_[(head_ + i) % N]; }
  // Server qabul qilgan eng eski n tasini olib tashlaydi.
  void pop(size_t n) {
    if (n > size_) n = size_;
    head_ = (head_ + n) % N;
    size_ -= n;
  }

 private:
  Oqish data_[N];
  size_t head_ = 0, size_ = 0;
  uint32_t dropped_ = 0;
};

// Unix vaqtni ISO 8601 (UTC) satriga: 2026-12-12T09:00:05Z. gmtime'siz, istalgan platformada bir xil.
std::string isoUtc(int64_t unixS);

// Buferning boshidagi ko'pi bilan `max` ta o'qishdan /api/ingest uchun JSON massiv.
// `count` ga nechtasi kirgani yoziladi.
// deviceId berilsa (masalan 3 fazada "L1"), har o'qishga qo'shiladi: server fazalarni alohida saqlaydi.
template <size_t N>
std::string jsonPaket(const Bufer<N>& b, size_t max, size_t& count, const char* deviceId = nullptr);

std::string oqishJson(const Oqish& x, const char* deviceId = nullptr);

template <size_t N>
std::string jsonPaket(const Bufer<N>& b, size_t max, size_t& count, const char* deviceId) {
  count = b.size() < max ? b.size() : max;
  std::string out = "[";
  for (size_t i = 0; i < count; i++) {
    if (i) out += ',';
    out += oqishJson(b.at(i), deviceId);
  }
  out += ']';
  return out;
}

}  // namespace hisob
