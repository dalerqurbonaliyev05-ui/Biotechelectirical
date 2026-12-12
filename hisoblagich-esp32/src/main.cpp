// EnergyVibe hisoblagich qo'shimchasi: ESP32 + PZEM-004T v3.0.
//
// Nima qiladi:
//   1. Har OLCHASH_S soniyada PZEM dan kuchlanish, tok, quvvat, chastotani o'qiydi.
//   2. O'qishni vaqt belgisi (NTP, UTC) bilan xotiradagi buferga qo'yadi (1 soatlik zaxira).
//   3. Har YUBORISH_S soniyada buferni HTTPS orqali serverning /api/ingest manziliga paket qilib yuboradi.
//      Internet uzilsa, o'qishlar yo'qolmaydi: bufer to'lguncha saqlanadi va keyin yuboriladi.
// Anomaliyani qurilmaning o'zi hisoblamaydi: tahlil serverda (Rust/JS dvigateli) bajariladi.
//
// Ulanish (faqat elektrik bajaradi!): PZEM tok transformatori (CT) faza simiga kiygiziladi,
// kuchlanish kirishi L/N ga; PZEM TX → ESP32 GPIO16 (RX2), PZEM RX → GPIO17 (TX2), 5V va GND.
#include <Arduino.h>
#include <HTTPClient.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <time.h>

#include "paket.h"
#include "pzem.h"
#include "sozlama.h"

namespace {

constexpr uint8_t PZEM_MANZIL = 0xF8;  // PZEM ning umumiy (broadcast) manzili — bitta qurilma uchun
constexpr int PZEM_RX = 16, PZEM_TX = 17;
constexpr size_t PAKET_MAX = 500;      // server bitta so'rovda 500 tagacha qabul qiladi
hisob::Bufer<3600 / OLCHASH_S> bufer;  // 1 soatlik zaxira

uint32_t oxirgiOlchash = 0, oxirgiYuborish = 0;

bool pzemOqi(hisob::Olchov& o) {
  uint8_t req[8];
  hisob::readRequest(PZEM_MANZIL, req);
  while (Serial2.available()) Serial2.read();  // eski baytlar
  Serial2.write(req, sizeof req);
  uint8_t buf[25];
  const size_t n = Serial2.readBytes(buf, sizeof buf);  // timeout setTimeout bilan
  return hisob::parseResponse(buf, n, PZEM_MANZIL, o);
}

bool vaqtTayyor() { return time(nullptr) > 1700000000; }  // NTP hali kelmagan bo'lsa 1970 bo'ladi

void wifiUlan() {
  if (WiFi.status() == WL_CONNECTED) return;
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_NOMI, WIFI_PAROL);
  for (int i = 0; i < 40 && WiFi.status() != WL_CONNECTED; i++) delay(250);
}

// Buferdagi eng eski o'qishlarni yuboradi; server qabul qilsa, ularni o'chiradi.
void yubor() {
  if (bufer.size() == 0) return;
  wifiUlan();
  if (WiFi.status() != WL_CONNECTED) return;

  size_t soni = 0;
  const std::string body = hisob::jsonPaket(bufer, PAKET_MAX, soni);
  WiFiClientSecure tls;
  tls.setCACert(HM_ROOT_CA);
  HTTPClient http;
  if (!http.begin(tls, HM_INGEST_URL)) return;
  http.setTimeout(15000);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Authorization", String("Bearer ") + HM_API_KALIT);
  const int kod = http.POST(reinterpret_cast<const uint8_t*>(body.data()), body.size());
  http.end();

  if (kod == 200) {
    bufer.pop(soni);  // yaroqsizlari ham olinadi: qayta yuborish ularni tuzatmaydi
  } else if (kod == 401) {
    Serial.println("API kalit noto'g'ri: kabinetdan yangisini oling");
  } else if (kod == 429) {
    Serial.println("Juda tez-tez yuborilmoqda: YUBORISH_S ni oshiring");
  }
  Serial.printf("yuborildi: %u ta, javob %d, buferda %u, o'chgan %u\n", unsigned(soni), kod,
                unsigned(bufer.size()), unsigned(bufer.dropped()));
}

}  // namespace

void setup() {
  Serial.begin(115200);
  Serial2.begin(9600, SERIAL_8N1, PZEM_RX, PZEM_TX);  // PZEM: 9600 bod, 8N1
  Serial2.setTimeout(200);
  wifiUlan();
  configTime(0, 0, "pool.ntp.org", "time.google.com");  // UTC: server vaqt zonasi bilan o'zi ishlaydi
}

void loop() {
  const uint32_t now = millis();
  if (now - oxirgiOlchash >= OLCHASH_S * 1000UL) {
    oxirgiOlchash = now;
    hisob::Olchov o;
    if (vaqtTayyor() && pzemOqi(o)) bufer.push({int64_t(time(nullptr)), o});
  }
  if (now - oxirgiYuborish >= YUBORISH_S * 1000UL) {
    oxirgiYuborish = now;
    yubor();
  }
  delay(10);
}
