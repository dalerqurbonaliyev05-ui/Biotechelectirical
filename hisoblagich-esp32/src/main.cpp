// EnergyVibe hisoblagich qo'shimchasi: ESP32 + PZEM-004T v3.0.
//
// Nima qiladi:
//   1. Har OLCHASH_S soniyada (standart 1 s) PZEM dan kuchlanish, tok, quvvat, chastota va PF ni o'qiydi.
//      1 soniyada server qurilma yoqilgandagi ishga tushish cho'qqisini ham ko'radi (qurilmani tanish).
//   2. O'qishni vaqt belgisi (NTP, UTC) bilan xotiradagi buferga qo'yadi (BUFER_YOZUV ta, kanallarga bo'linadi).
//   3. Har YUBORISH_S soniyada buferni HTTPS orqali serverning /api/ingest manziliga paket qilib yuboradi.
//      Internet uzilsa, o'qishlar yo'qolmaydi: bufer to'lguncha saqlanadi va keyin yuboriladi.
// Anomaliyani qurilmaning o'zi hisoblamaydi: tahlil serverda (Rust/JS dvigateli) bajariladi.
//
// Ulanish (faqat elektrik bajaradi!): PZEM tok transformatori (CT) faza simiga kiygiziladi,
// kuchlanish kirishi L/N ga; PZEM TX → ESP32 GPIO16 (RX2), PZEM RX → GPIO17 (TX2), 5V va GND.
//
// Bir nechta PZEM (kanal): shchitda ko'p guruh avtomati bo'lsa, har guruhga alohida PZEM qo'yish mumkin.
// Hammasi bitta UART'da parallel turadi (TX lar birga, RX lar birga, 5V, GND), har biriga o'z Modbus
// manzili beriladi (README: "Bir nechta PZEM"). Har kanal serverda alohida hisoblagich: o'z API kaliti,
// o'z buferi. Kanallar sozlama.h dagi HM_KANALLAR da; u bo'lmasa — bitta PZEM, HM_API_KALIT bilan.
//
// 3 faza (HM_UCH_FAZA): har fazaga bitta PZEM (manzillar 0x01, 0x02, 0x03), CT lar L1, L2, L3 ga,
// kuchlanish har fazaning o'zi va N orasidan (220 V; 380 V ga ULANMAYDI). Uchalasi bitta hisoblagich:
// bitta API kalit, o'qishlarda deviceId "L1"/"L2"/"L3". Server fazalar muvozanati va faza yo'qolishini kuzatadi.
#include <Arduino.h>
#include <HTTPClient.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <time.h>

#include "paket.h"
#include "pzem.h"
#include "sozlama.h"

namespace {

struct Kanal {
  uint8_t manzil;                // PZEM Modbus manzili: bitta PZEM bo'lsa 0xF8, ko'p bo'lsa 0x01, 0x02, ...
  const char* nomi;              // jurnal uchun: "Umumiy", "Konditsioner" ...
  const char* apiKalit;          // kabinetda shu hisoblagich uchun berilgan kalit
  const char* deviceId = nullptr;  // 3 fazada "L1"/"L2"/"L3" (bitta hisoblagich ichidagi faza), boshqa holda nullptr
};

#if defined(HM_UCH_FAZA) && defined(HM_KANALLAR)
#error "HM_UCH_FAZA va HM_KANALLAR dan bittasini tanlang"
#endif

#if defined(HM_QOSHIMCHA) && !defined(HM_UCH_FAZA)
#error "HM_QOSHIMCHA faqat HM_UCH_FAZA bilan; boshqa holda HM_KANALLAR ishlating"
#endif

#if defined(HM_UCH_FAZA)
// Kirishdagi 3 PZEM bitta hisoblagich; HM_QOSHIMCHA — muhim motor oldidagi 4-PZEM (alohida hisoblagich, o'z kaliti).
const Kanal KANALLAR[] = {
    {0x01, "L1", HM_API_KALIT, "L1"}, {0x02, "L2", HM_API_KALIT, "L2"}, {0x03, "L3", HM_API_KALIT, "L3"},
#if defined(HM_QOSHIMCHA)
    HM_QOSHIMCHA,
#endif
};
#elif defined(HM_KANALLAR)
const Kanal KANALLAR[] = {HM_KANALLAR};
#else
const Kanal KANALLAR[] = {{hisob::UMUMIY_MANZIL, "Umumiy", HM_API_KALIT}};
#endif
constexpr size_t KANAL_SONI = sizeof KANALLAR / sizeof KANALLAR[0];
static_assert(KANAL_SONI >= 1 && KANAL_SONI <= 4, "1 dan 4 tagacha PZEM (xotira: har kanalga 1 soatlik bufer)");

constexpr int PZEM_RX = 16, PZEM_TX = 17;
constexpr size_t PAKET_MAX = 500;  // server bitta so'rovda 500 tagacha qabul qiladi
// Xotira: jami 1800 yozuv (~58 KB), kanallarga teng bo'linadi. 1 s va 1 kanalda 30 daqiqa,
// 3 kanalda 10 daqiqa internetsiz zaxira. Undan uzoq uzilsa eng eski o'qishlar o'chadi.
constexpr size_t BUFER_YOZUV = 1800 / KANAL_SONI;
hisob::Bufer<BUFER_YOZUV> buferlar[KANAL_SONI];

uint32_t oxirgiOlchash = 0, oxirgiYuborish = 0;

// So'rov yuborib, aynan `uzunlik` bayt javob kutadi (timeout setTimeout bilan).
size_t sorov(const uint8_t* req, size_t reqLen, uint8_t* javob, size_t uzunlik) {
  while (Serial2.available()) Serial2.read();  // eski baytlar
  Serial2.write(req, reqLen);
  return Serial2.readBytes(javob, uzunlik);
}

bool pzemOqi(uint8_t manzil, hisob::Olchov& o) {
  uint8_t req[8], buf[25];
  hisob::readRequest(manzil, req);
  return hisob::parseResponse(buf, sorov(req, sizeof req, buf, sizeof buf), manzil, o);
}

// Bir martalik sozlash: liniyada FAQAT bitta PZEM ulangan holda unga PZEM_YANGI_MANZIL beriladi.
// sozlama.h ga `#define PZEM_YANGI_MANZIL 0x02` yozib yuklang, "manzil berildi" chiqqach o'chiring.
#ifdef PZEM_YANGI_MANZIL
static_assert(PZEM_YANGI_MANZIL >= 0x01 && PZEM_YANGI_MANZIL <= 0xF7, "manzil 0x01–0xF7 bo'lsin");
void manzilBer() {
  uint8_t req[8], javob[8];
  hisob::setAddressRequest(hisob::UMUMIY_MANZIL, PZEM_YANGI_MANZIL, req);
  const bool ok = hisob::setAddressOk(javob, sorov(req, sizeof req, javob, sizeof javob), req);
  Serial.printf(ok ? "manzil berildi: 0x%02X. PZEM_YANGI_MANZIL ni o'chirib, keyingisini ulang\n"
                   : "manzil berilmadi (0x%02X): liniyada faqat bitta PZEM va 220 V bormi?\n",
                PZEM_YANGI_MANZIL);
}
#endif

bool vaqtTayyor() { return time(nullptr) > 1700000000; }  // NTP hali kelmagan bo'lsa 1970 bo'ladi

void wifiUlan() {
  if (WiFi.status() == WL_CONNECTED) return;
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_NOMI, WIFI_PAROL);
  for (int i = 0; i < 40 && WiFi.status() != WL_CONNECTED; i++) delay(250);
}

// Kanal buferidagi eng eski o'qishlarni yuboradi; server qabul qilsa, ularni o'chiradi.
template <size_t N>
void yubor(const Kanal& k, hisob::Bufer<N>& bufer) {
  if (bufer.size() == 0) return;
  wifiUlan();
  if (WiFi.status() != WL_CONNECTED) return;

  size_t soni = 0;
  const std::string body = hisob::jsonPaket(bufer, PAKET_MAX, soni, k.deviceId);
  WiFiClientSecure tls;
  tls.setCACert(HM_ROOT_CA);
  HTTPClient http;
  if (!http.begin(tls, HM_INGEST_URL)) return;
  http.setTimeout(15000);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Authorization", String("Bearer ") + k.apiKalit);
  const int kod = http.POST(reinterpret_cast<const uint8_t*>(body.data()), body.size());
  http.end();

  if (kod == 200) {
    bufer.pop(soni);  // yaroqsizlari ham olinadi: qayta yuborish ularni tuzatmaydi
  } else if (kod == 401) {
    Serial.printf("%s: API kalit noto'g'ri, kabinetdan yangisini oling\n", k.nomi);
  } else if (kod == 429) {
    Serial.println("Juda tez-tez yuborilmoqda: YUBORISH_S ni oshiring");
  }
  Serial.printf("%s: yuborildi %u ta, javob %d, buferda %u, o'chgan %u\n", k.nomi, unsigned(soni), kod,
                unsigned(bufer.size()), unsigned(bufer.dropped()));
}

}  // namespace

void setup() {
  Serial.begin(115200);
  Serial2.begin(9600, SERIAL_8N1, PZEM_RX, PZEM_TX);  // PZEM: 9600 bod, 8N1
  Serial2.setTimeout(200);
#ifdef PZEM_YANGI_MANZIL
  manzilBer();
  return;  // sozlash rejimi: o'lchash va yuborish o'chiq
#endif
  wifiUlan();
  configTime(0, 0, "pool.ntp.org", "time.google.com");  // UTC: server vaqt zonasi bilan o'zi ishlaydi
}

void loop() {
#ifdef PZEM_YANGI_MANZIL
  delay(1000);
  return;
#endif
  const uint32_t now = millis();
  if (now - oxirgiOlchash >= OLCHASH_S * 1000UL) {
    oxirgiOlchash = now;
    for (size_t i = 0; i < KANAL_SONI && vaqtTayyor(); i++) {
      hisob::Olchov o;
      if (pzemOqi(KANALLAR[i].manzil, o)) buferlar[i].push({int64_t(time(nullptr)), o});
      else Serial.printf("%s (0x%02X): PZEM javob bermadi\n", KANALLAR[i].nomi, KANALLAR[i].manzil);
      if (KANAL_SONI > 1) delay(20);  // liniyada keyingi so'rovdan oldin pauza
    }
  }
  if (now - oxirgiYuborish >= YUBORISH_S * 1000UL) {
    oxirgiYuborish = now;
    for (size_t i = 0; i < KANAL_SONI; i++) yubor(KANALLAR[i], buferlar[i]);
  }
  delay(10);
}
