// EnergyVibe hisoblagich qo'shimchasi: ESP32 + PZEM-004T v3.0.
//
// Hamma qurilmaga bir xil dastur yoziladi (USB orqali, bir marta). Mijozga xos narsa dasturda yo'q.
//
// Birinchi yoqilganda (yoki tugma 5 s bosilgandan keyin) — SOZLASH REJIMI:
//   1. ESP32 «EnergyVibe-XXXX» Wi-Fi tarmog'ini ochadi (parol qutidagi yorliqda, HM_AP_PAROL).
//   2. Egasi telefonda shu tarmoqqa ulanadi — sozlash sahifasi o'zi ochiladi (bo'lmasa 192.168.4.1).
//   3. Sahifada uy Wi-Fi'ini, uning parolini va Telegram botdan olgan 6 xonali kodni yozadi.
//   4. ESP32 uy Wi-Fi'iga ulanadi, kodni serverga (/api/ulash) yuboradi va o'rniga doimiy API kalit oladi.
//      Wi-Fi va kalit xotirada (NVS) saqlanadi, egasiga Telegram'da «Hisoblagich ulandi» xabari keladi.
//   5. 1 daqiqadan keyin qayta yuklanadi va ISH REJIMIga o'tadi.
//
// ISH REJIMI:
//   - Har OLCHASH_S soniyada (standart 1 s) PZEM dan kuchlanish, tok, quvvat, chastota va PF ni o'qiydi.
//   - O'qishni vaqt belgisi (NTP, UTC) bilan buferga qo'yadi; har YUBORISH_S soniyada HTTPS orqali
//     /api/ingest ga yuboradi. Internet uzilsa, o'qishlar bufer to'lguncha saqlanadi.
//   - Anomaliyani qurilmaning o'zi hisoblamaydi: tahlil serverda.
//
// Ulanish (faqat elektrik bajaradi!): PZEM tok transformatori (CT) faza simiga, kuchlanish kirishi L/N ga;
// PZEM TX → ESP32 GPIO16 (RX2), PZEM RX → GPIO17 (TX2). ESP32 va PZEM'ning 5 V ini alohida 6 A avtomatdan
// HLK-PM01 bloki beradi (PZEM'ning o'zi ESP32 ni oziqlantirmaydi).
//
// Bir nechta PZEM (HM_KANALLAR) — har biri alohida hisoblagich. 3 faza (HM_UCH_FAZA) — 0x01..0x03 bitta
// hisoblagich (deviceId "L1"/"L2"/"L3"), HM_QOSHIMCHA — muhim motor oldidagi 4-PZEM, alohida hisoblagich.
#include <Arduino.h>
#include <DNSServer.h>
#include <HTTPClient.h>
#include <Preferences.h>
#include <WebServer.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <time.h>

#include <algorithm>
#include <vector>

#include "qurilma.h"
#include "paket.h"
#include "portal.h"
#include "pzem.h"

namespace {

struct Kanal {
  uint8_t manzil;                  // PZEM Modbus manzili: bitta PZEM bo'lsa 0xF8, ko'p bo'lsa 0x01, 0x02, ...
  const char* nomi;                // "Umumiy", "Konditsioner", "L1" ...
  const char* deviceId = nullptr;  // 3 fazada "L1"/"L2"/"L3", boshqa holda nullptr
  uint8_t hisob = 0;               // qaysi hisoblagichga tegishli (kalitlar[hisob]); setup() da beriladi
};

#if defined(HM_UCH_FAZA) && defined(HM_KANALLAR)
#error "HM_UCH_FAZA va HM_KANALLAR dan bittasini tanlang"
#endif
#if defined(HM_QOSHIMCHA) && !defined(HM_UCH_FAZA)
#error "HM_QOSHIMCHA faqat HM_UCH_FAZA bilan; boshqa holda HM_KANALLAR ishlating"
#endif

#if defined(HM_UCH_FAZA)
Kanal KANALLAR[] = {
    {0x01, "L1", "L1"}, {0x02, "L2", "L2"}, {0x03, "L3", "L3"},
#if defined(HM_QOSHIMCHA)
    HM_QOSHIMCHA,
#endif
};
#elif defined(HM_KANALLAR)
Kanal KANALLAR[] = {HM_KANALLAR};
#else
Kanal KANALLAR[] = {{hisob::UMUMIY_MANZIL, "Umumiy"}};
#endif
constexpr size_t KANAL_SONI = sizeof KANALLAR / sizeof KANALLAR[0];
static_assert(KANAL_SONI >= 1 && KANAL_SONI <= 4, "1 dan 4 tagacha PZEM (xotira: har kanalga bufer)");

// Serverdagi hisoblagichlar (har birining o'z API kaliti). setup() da KANALLAR dan tuziladi.
std::vector<hisob::HisoblagichTavsif> hisoblagichlar;
String kalitlar[KANAL_SONI];

constexpr int PZEM_RX = 16, PZEM_TX = 17;
constexpr size_t PAKET_MAX = 500;  // server bitta so'rovda 500 tagacha qabul qiladi
// Xotira: jami 1800 yozuv (~58 KB), kanallarga teng bo'linadi. 1 s va 1 kanalda 30 daqiqa zaxira.
constexpr size_t BUFER_YOZUV = 1800 / KANAL_SONI;
hisob::Bufer<BUFER_YOZUV> buferlar[KANAL_SONI];

Preferences xotira;  // NVS: "hm" bo'limi — ssid, parol, n (kalitlar soni), k0..k3
String wifiNomi, wifiParol;
uint32_t oxirgiOlchash = 0, oxirgiYuborish = 0, tugmaBosildi = 0;

// ---------------- PZEM ----------------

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

// ---------------- Xotira (NVS) ----------------

bool sozlamaniOqi() {
  xotira.begin("hm", true);
  wifiNomi = xotira.getString("ssid", "");
  wifiParol = xotira.getString("parol", "");
  const size_t n = xotira.getUChar("n", 0);
  for (size_t i = 0; i < hisoblagichlar.size(); i++) kalitlar[i] = xotira.getString(("k" + String(i)).c_str(), "");
  xotira.end();
  // Qurilma turi o'zgargan bo'lsa (masalan, 4-PZEM qo'shildi) — qayta ulash kerak.
  if (wifiNomi.isEmpty() || n != hisoblagichlar.size()) return false;
  for (size_t i = 0; i < n; i++) if (kalitlar[i].isEmpty()) return false;
  return true;
}

void sozlamaniYoz(const String& ssid, const String& parol, const std::vector<std::string>& k) {
  xotira.begin("hm", false);
  xotira.putString("ssid", ssid);
  xotira.putString("parol", parol);
  for (size_t i = 0; i < k.size(); i++) xotira.putString(("k" + String(i)).c_str(), k[i].c_str());
  xotira.putUChar("n", k.size());
  xotira.end();
}

void sozlamaniOchir() {
  xotira.begin("hm", false);
  xotira.clear();
  xotira.end();
}

// Tugma 5 s bosib turilsa — xotira tozalanadi va sozlash rejimida qayta yuklanadi.
void tugmaniTekshir() {
  if (digitalRead(HM_TUGMA) != LOW) {
    tugmaBosildi = 0;
    return;
  }
  if (!tugmaBosildi) tugmaBosildi = millis();
  if (millis() - tugmaBosildi >= 5000) {
    Serial.println("Tugma: Wi-Fi va kalitlar o'chirildi, sozlash rejimi");
    sozlamaniOchir();
    delay(200);
    ESP.restart();
  }
}

// ---------------- HTTPS ----------------

// POST: javob kodi va tanasi. -1 — ulanib bo'lmadi.
int httpsPost(const String& yol, const std::string& body, const String& kalit, String& javob) {
  WiFiClientSecure tls;
  tls.setCACert(HM_ROOT_CA);
  HTTPClient http;
  if (!http.begin(tls, String(HM_SERVER) + yol)) return -1;
  http.setTimeout(15000);
  http.addHeader("Content-Type", "application/json");
  if (kalit.length()) http.addHeader("Authorization", "Bearer " + kalit);
  const int kod = http.POST(reinterpret_cast<uint8_t*>(const_cast<char*>(body.data())), body.size());
  if (kod > 0) javob = http.getString();
  http.end();
  return kod;
}

// ---------------- Sozlash rejimi ----------------

const IPAddress AP_IP(192, 168, 4, 1);
WebServer veb(80);
DNSServer dns;
std::vector<hisob::Tarmoq> tarmoqlar;
std::string qurilmaId, qisqaId;

struct Jarayon {
  bool boshlandi = false, tayyor = false;
  int qadam = 0;  // 0 Wi-Fi, 1 vaqt, 2 server, 3 saqlash
  uint32_t boshi = 0, tayyorVaqt = 0;
  String ssid, parol, kod, xato;
  hisob::Olchov olchov;
  bool olchovBor = false;
} jr;

void tarmoqlarniSkanla() {
  tarmoqlar.clear();
  const int n = WiFi.scanNetworks();
  for (int i = 0; i < n; i++) {
    const std::string nomi = WiFi.SSID(i).c_str();
    if (nomi.empty()) continue;
    auto bor = std::find_if(tarmoqlar.begin(), tarmoqlar.end(), [&](const hisob::Tarmoq& t) { return t.nomi == nomi; });
    if (bor != tarmoqlar.end()) continue;  // bir xil nomli (mesh) — eng kuchlisi qoladi
    tarmoqlar.push_back({nomi, WiFi.RSSI(i), WiFi.encryptionType(i) == WIFI_AUTH_OPEN, int(WiFi.channel(i))});
  }
  std::sort(tarmoqlar.begin(), tarmoqlar.end(), [](const hisob::Tarmoq& a, const hisob::Tarmoq& b) { return a.rssi > b.rssi; });
  if (tarmoqlar.size() > 15) tarmoqlar.resize(15);
  WiFi.scanDelete();
}

void sahifaYubor(const std::string& html) {
  veb.sendHeader("Cache-Control", "no-store");
  veb.send(200, "text/html; charset=utf-8", html.c_str());
}

void bosh() { sahifaYubor(hisob::sozlashSahifa(tarmoqlar, qisqaId, "")); }

void ulashSorovi() {
  String ssid = veb.arg("yashirin");
  ssid.trim();
  if (ssid.isEmpty()) ssid = veb.arg("ssid");
  String kod = veb.arg("kod");
  kod.trim();
  if (ssid.isEmpty()) return sahifaYubor(hisob::sozlashSahifa(tarmoqlar, qisqaId, "Uy Wi-Fi tarmog‘ini tanlang."));
  if (!hisob::kodYaroqli(kod.c_str())) {
    return sahifaYubor(hisob::sozlashSahifa(tarmoqlar, qisqaId, "Kod 6 ta raqam bo‘lsin. Botda /hisoblagich buyrug‘ini yuboring."));
  }
  if (jr.boshlandi && !jr.xato.length() && !jr.tayyor) return sahifaYubor(hisob::holatSahifa(qisqaId));  // ikki marta bosildi
  jr = Jarayon{};
  jr.boshlandi = true;
  jr.ssid = ssid;
  jr.parol = veb.arg("parol");
  jr.kod = kod;
  jr.boshi = millis();
  WiFi.disconnect(false);
  WiFi.begin(jr.ssid.c_str(), jr.parol.c_str());
  sahifaYubor(hisob::holatSahifa(qisqaId));
}

void holat() {
  String j = "{\"qadam\":" + String(jr.qadam) + ",\"tayyor\":" + (jr.tayyor ? "true" : "false");
  if (jr.xato.length()) j += ",\"xato\":\"" + String(hisob::jsonEsc(jr.xato.c_str()).c_str()) + "\"";
  if (jr.olchovBor) {
    j += ",\"v\":" + String(jr.olchov.voltV, 0) + ",\"a\":" + String(jr.olchov.currentA, 2) + ",\"w\":" + String(jr.olchov.powerW, 0);
  }
  veb.sendHeader("Cache-Control", "no-store");
  veb.send(200, "application/json", j + "}");
}

// Telefon «internet bormi?» deb tekshiradigan manzillar (Android, iPhone, Windows) va boshqa hammasi
// sozlash sahifasiga yo'naltiriladi — shuning uchun sahifa o'zi ochiladi.
void yonaltir() {
  veb.sendHeader("Location", "http://192.168.4.1/", true);
  veb.send(302, "text/plain", "");
}

void xato(const String& matn) {
  jr.xato = matn;
  WiFi.disconnect(false);  // sozlash tarmog'i ochiq qoladi
  Serial.println("Sozlash: " + matn);
}

// Har aylanishda bir qadam: sahifa so'rovlari to'xtab qolmasin.
void jarayon() {
  if (!jr.boshlandi || jr.tayyor || jr.xato.length()) return;
  const uint32_t otdi = millis() - jr.boshi;
  if (jr.qadam == 0) {
    if (WiFi.status() == WL_CONNECTED) {
      jr.qadam = 1;
      jr.boshi = millis();
      configTime(0, 0, "pool.ntp.org", "time.google.com");
    } else if (otdi > 25000) {
      xato("«" + jr.ssid + "» ga ulanib bo‘lmadi: parolni tekshiring yoki qurilmani routerga yaqinroq qo‘ying.");
    }
  } else if (jr.qadam == 1) {
    if (vaqtTayyor()) jr.qadam = 2;
    else if (otdi > 20000) xato("Wi-Fi'ga ulandi, lekin internet yo‘q (vaqtni olib bo‘lmadi).");
  } else if (jr.qadam == 2) {
    String javob;
    const int kod = httpsPost("/api/ulash", hisob::ulashJson(jr.kod.c_str(), qurilmaId, hisoblagichlar), "", javob);
    std::vector<std::string> k;
    if (kod == 200 && hisob::kalitlarniOl(javob.c_str(), hisoblagichlar.size(), k)) {
      jr.qadam = 3;
      sozlamaniYoz(jr.ssid, jr.parol, k);
      jr.qadam = 4;
      jr.tayyor = true;
      jr.tayyorVaqt = millis();
      Serial.println("Sozlash: hisoblagich ulandi");
    } else if (kod > 0) {
      const std::string m = hisob::xatoMatni(javob.c_str());
      xato(m.empty() ? String("Server javobi: ") + String(kod) : String(m.c_str()));
    } else {
      xato("Serverga ulanib bo‘lmadi. Internetni tekshirib, qayta urinib ko‘ring.");
    }
  }
}

void sozlashRejimi() {
  WiFi.mode(WIFI_AP_STA);
  WiFi.persistent(false);
  tarmoqlarniSkanla();
  // Sozlash tarmog'i eng kuchli (ehtimol uy) tarmoq kanalida: uy Wi-Fi'iga ulanganda kanal almashmaydi
  // va telefon sahifadan uzilib qolmaydi.
  const int kanal = tarmoqlar.empty() ? 1 : std::max(1, std::min(13, tarmoqlar[0].kanal));
  WiFi.softAPConfig(AP_IP, AP_IP, IPAddress(255, 255, 255, 0));
  WiFi.softAP(hisob::apNomi(ESP.getEfuseMac()).c_str(), HM_AP_PAROL, kanal);
  dns.start(53, "*", AP_IP);

  veb.on("/", HTTP_GET, bosh);
  veb.on("/ulash", HTTP_POST, ulashSorovi);
  veb.on("/holat", HTTP_GET, holat);
  veb.on("/yangila", HTTP_GET, [] { tarmoqlarniSkanla(); yonaltir(); });
  veb.onNotFound(yonaltir);
  veb.begin();
  Serial.printf("Sozlash rejimi: Wi-Fi «%s», sahifa http://192.168.4.1/\n", hisob::apNomi(ESP.getEfuseMac()).c_str());

  uint32_t oxirgiOlchov = 0;
  while (true) {
    dns.processNextRequest();
    veb.handleClient();
    jarayon();
    tugmaniTekshir();
    if (millis() - oxirgiOlchov > 2000) {  // sahifada «PZEM o'lchovi (hozir)» — elektrik ulanishni tekshiradi
      oxirgiOlchov = millis();
      jr.olchovBor = pzemOqi(KANALLAR[0].manzil, jr.olchov);
    }
    if (jr.tayyor && millis() - jr.tayyorVaqt > 60000) ESP.restart();  // ish rejimiga
    delay(5);
  }
}

// ---------------- Ish rejimi ----------------

void wifiUlan() {
  if (WiFi.status() == WL_CONNECTED) return;
  WiFi.mode(WIFI_STA);
  WiFi.begin(wifiNomi.c_str(), wifiParol.c_str());
  for (int i = 0; i < 40 && WiFi.status() != WL_CONNECTED; i++) {
    delay(250);
    tugmaniTekshir();
  }
}

template <size_t N>
void yubor(const Kanal& k, hisob::Bufer<N>& bufer) {
  if (bufer.size() == 0) return;
  wifiUlan();
  if (WiFi.status() != WL_CONNECTED) return;

  size_t soni = 0;
  const std::string body = hisob::jsonPaket(bufer, PAKET_MAX, soni, k.deviceId);
  String javob;
  const int kod = httpsPost("/api/ingest", body, kalitlar[k.hisob], javob);
  if (kod == 200) {
    bufer.pop(soni);  // yaroqsizlari ham olinadi: qayta yuborish ularni tuzatmaydi
  } else if (kod == 401) {
    Serial.printf("%s: kalit bekor qilingan. Tugmani 5 s bosib, botdagi /hisoblagich kodi bilan qayta ulang\n", k.nomi);
  } else if (kod == 429) {
    Serial.println("Juda tez-tez yuborilmoqda: YUBORISH_S ni oshiring");
  }
  Serial.printf("%s: yuborildi %u ta, javob %d, buferda %u, o'chgan %u\n", k.nomi, unsigned(soni), kod,
                unsigned(bufer.size()), unsigned(bufer.dropped()));
}

void hisoblagichlarniTuz() {
#if defined(HM_UCH_FAZA)
  hisoblagichlar.push_back({"Kirish", 3});
  for (auto& k : KANALLAR) {
    if (k.deviceId) continue;  // L1–L3 — 0-hisoblagich
    k.hisob = hisoblagichlar.size();
    hisoblagichlar.push_back({k.nomi, 1});
  }
#else
  for (size_t i = 0; i < KANAL_SONI; i++) {
    KANALLAR[i].hisob = i;
    hisoblagichlar.push_back({KANALLAR[i].nomi, 1});
  }
#endif
}

}  // namespace

void setup() {
  Serial.begin(115200);
  Serial2.begin(9600, SERIAL_8N1, PZEM_RX, PZEM_TX);  // PZEM: 9600 bod, 8N1
  Serial2.setTimeout(200);
  pinMode(HM_TUGMA, INPUT_PULLUP);
#ifdef PZEM_YANGI_MANZIL
  manzilBer();
  return;  // manzil berish rejimi: o'lchash va yuborish o'chiq
#endif
  hisoblagichlarniTuz();
  qurilmaId = hisob::chipId(ESP.getEfuseMac());
  qisqaId = qurilmaId.substr(8);
  if (!sozlamaniOqi()) sozlashRejimi();  // qaytmaydi: ulangach qayta yuklanadi

  wifiUlan();
  configTime(0, 0, "pool.ntp.org", "time.google.com");  // UTC: server vaqt zonasi bilan o'zi ishlaydi
}

void loop() {
#ifdef PZEM_YANGI_MANZIL
  delay(1000);
  return;
#endif
  tugmaniTekshir();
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
