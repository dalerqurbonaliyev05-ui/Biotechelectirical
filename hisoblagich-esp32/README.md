# Hisoblagich qo'shimchasi — ESP32 + PZEM-004T (C++)

Uydagi yoki kichik korxonadagi elektr shchitiga o'rnatiladigan o'lchagich. Ta'minotchining hisoblagichi o'rnida
emas, uning yonida ishlaydi: plombaga tegilmaydi.

```
PZEM-004T (V, A, Vt, Hz)  →  ESP32 (vaqt belgisi, bufer)  →  HTTPS  →  Cloudflare Worker /api/ingest
       Modbus-RTU 9600                Wi-Fi, NTP                         tahlil, Telegram ogohlantirish
```

| Fayl | Vazifa |
|---|---|
| `src/main.cpp` | Sozlash rejimi (Wi-Fi tarmog'i + sahifa), NTP, har 1 s o'lchash (V, A, Vt, Hz, PF), har 60 s yuborish (Arduino) |
| `src/qurilma.h` | Hamma qurilma uchun bir xil standartlar: server, yorliq paroli, tugma, oraliqlar |
| `lib/hisob/portal.*` | Sozlash sahifasi HTML, /api/ulash so'rovi va javobi |
| `lib/hisob/pzem.*` | Modbus kadrlari va CRC16, javobni tekshirish, manzil berish |
| `lib/hisob/paket.*` | Halqa bufer (1 soat zaxira), ISO vaqt, JSON paket |
| `src/sozlama.example.h` | Ildiz sertifikat va qurilma turi (bitta PZEM / kanallar / 3 faza) namunasi |

## O'rnatish

Dastur hamma qurilmaga bir xil: unda Wi-Fi paroli ham, API kalit ham yo'q.

1. **Ustaxonada (bir marta):** `src/sozlama.example.h` ni `src/sozlama.h` ga nusxalang (ildiz sertifikat va qurilma
   turi — hamma qurilma uchun bir xil), keyin USB kabel bilan `pio run -t upload`.
   Qutiga yorliq: `EnergyVibe-XXXX` va Wi-Fi paroli (`HM_AP_PAROL`, hozircha taxminiy `EVhisob2026`).
2. **Elektrik** PZEM-004T ni ulaydi (CT faza simiga, kuchlanish L/N ga). ESP32 va PZEM'ning 5 V ini alohida
   6 A avtomatdan HLK-PM01 beradi. **Shchit ichidagi ishni faqat malakali elektrik bajaradi.**
3. **Egasi:** Telegram'da @hisoblagichapi_bot → `/royxat` (yoki `/hisoblagich`) → 6 xonali kod (15 daqiqa).
4. Telefonda `EnergyVibe-XXXX` tarmog'iga ulanadi (parol yorliqda) — sozlash sahifasi o'zi ochiladi
   (bo'lmasa brauzerda `192.168.4.1`). Uy Wi-Fi'ini tanlaydi, parolini va kodni yozadi, «Ulash».
5. ESP32 uy Wi-Fi'iga ulanadi, kodni `POST /api/ulash` ga yuboradi va har hisoblagich uchun doimiy API kalit oladi.
   Wi-Fi va kalitlar ESP32 xotirasida (NVS). Botga «✅ Hisoblagich ulandi» keladi, 1 daqiqadan keyin
   qurilma ish rejimiga o'tadi. Sahifada ulanish paytida PZEM'ning jonli o'lchovi ham ko'rinadi (elektrik uchun).

**Qayta sozlash** (Wi-Fi paroli o'zgardi, qurilma boshqa uyga o'tdi): BOOT tugmasini (`HM_TUGMA`, standart GPIO0)
5 soniya bosib turing — Wi-Fi va kalitlar o'chadi, sozlash sahifasi qaytadan ochiladi. O'sha ESP32 o'sha egaga qayta
ulansa, yangi hisoblagich ochilmaydi: eski hisoblagich qoladi (tarixi bilan), faqat kaliti yangilanadi.

**Sertifikat:** brauzerda server manzilini ochib, qulf belgisi → sertifikat → eng yuqori (root) sertifikatni PEM
qilib eksport qiling va `sozlama.h` dagi `HM_ROOT_CA` ga qo'ying.

`pio device monitor` — sozlash va har yuborishda javob kodi chiqadi.

## Shchitda ko'p avtomat bo'lsa

Shchitdagi yo'l: hisoblagich → asosiy avtomat → taroq shina → guruh avtomatlari (chiroq, rozetka, konditsioner…).

- **Butun uy (bitta PZEM):** tok halqasi asosiy avtomatdan taroq shinaga boradigan faza simiga kiygiziladi.
  Hamma guruhlarning toki shu simdan o'tadi. Guruh avtomatlariga tegilmaydi.
- **Kuchlanish va 5 V:** alohida 6 A avtomat taroq shinaga oddiy guruh kabi qo'yiladi, N — N shinaga.
  U PZEM'ning L/N kirishini va HLK-PM01 blokini oziqlantiradi (kuchlanish shchitning hamma joyida bir xil).
- **Guruhlarni alohida o'lchash:** har guruhga alohida PZEM, tok halqasi o'sha guruh avtomatidan chiqqan
  faza simiga. Hammasining L/N kirishi o'sha bitta 6 A avtomatdan.

## Bir nechta PZEM (4 tagacha)

Hamma PZEM'lar bitta UART'da parallel: TX'lar birga GPIO16 ga, RX'lar birga GPIO17 ga, 5V va GND umumiy.
Har biriga o'z Modbus manzili kerak (zavoddan hammasi 0xF8 ni tushunadi, shuning uchun avval bittadan sozlanadi):

1. Liniyaga **faqat bitta** PZEM ulang (220 V berilgan bo'lsin), `sozlama.h` ga `#define PZEM_YANGI_MANZIL 0x01` yozib yuklang.
   Monitor'da `manzil berildi: 0x01` chiqadi. Keyin keyingi PZEM'ni yolg'iz ulab `0x02`, `0x03` …
2. `PZEM_YANGI_MANZIL` ni o'chiring. `sozlama.h`: `#define HM_KANALLAR {0x01, "Umumiy"}, {0x02, "Konditsioner"}`.
3. Sozlash sahifasida bitta kod kiritiladi — server har kanalga alohida hisoblagich va kalit beradi.
   Bir egaga ruxsat etilgan hisoblagich soni `HM_MAX_METERS_PER_OWNER` (hozir 4).

ESP32 har soniyada kanallarni navbat bilan o'qiydi, har kanalning o'z buferi bor va o'z kaliti bilan yuboriladi.
Xotirada jami 1800 o'qish saqlanadi: 1 kanalda 30 daqiqa, 3 kanalda 10 daqiqa internetsiz zaxira.

## 3 fazali kirish (korxona, 380 V uy)

Bitta PZEM faqat bitta fazani ko'radi, shuning uchun har fazaga bittadan: CT lar kirish avtomatidan keyin
L1, L2, L3 simlariga, har PZEM kuchlanishi **o'z fazasi va N** orasidan (220 V). **Ikki faza orasiga (380 V)
ulanmaydi — PZEM kuyadi.**

1. Uchala PZEM'ga yuqoridagi tartibda `0x01` (L1), `0x02` (L2), `0x03` (L3) manzillarini bering.
2. `sozlama.h`: `#define HM_UCH_FAZA 1`. Sozlash sahifasida kod kiritilganda server «Kirish · 3 faza» hisoblagichini ochadi.
3. O'qishlar `deviceId: "L1"/"L2"/"L3"` bilan bitta hisoblagichga boradi. Server fazalar muvozanati,
   faza yo'qolishi va 3 fazali motor yoqilishini (uchala fazada bir vaqtda bir xil sakrash) kuzatadi.

## Korxona shiti: 3 faza + muhim motor

Kichik korxonada kirish 3 fazali, ichida motor avtomati (MS), kontaktor (KM) va issiqlik relesi bor.
Ichki rele va kontaktorlarga ulanilmaydi: o'lchash faqat simlarga kiygiziladigan CT orqali.

1. **Kirish:** 3 PZEM (`0x01`–`0x03`) yuqoridagi 3 faza tartibida — butun korxona yuklamasi, faza yo'qolishi,
   nosimmetriya va 3 fazali motorlarning yoqilishi.
2. **Muhim motor** (kompressor, nasos — to'xtasa ish to'xtaydigan): 4-PZEM (`0x04`), CT motor avtomati va
   kontaktordan **keyingi** bitta faza simiga (odatda L1), kuchlanish shu faza va N dan. Bu motorning yoqilish
   soni, ishlash vaqti va tokining sekin o'sishi (podshipnik, yuklama) alohida ko'rinadi.
3. `sozlama.h`: `#define HM_UCH_FAZA 1` va `#define HM_QOSHIMCHA {0x04, "Kompressor"}`. Bitta kod bilan server
   ikkita hisoblagich ochadi: «Kirish · 3 faza» va «Kompressor». `HM_MAX_METERS_PER_OWNER` kamida 2 (hozir 4).
4. Jami 4 PZEM bitta UART'da: internetsiz zaxira 7,5 daqiqa. Ikkinchi muhim motor kerak bo'lsa — alohida ESP32.

## Sinov

`lib/hisob` platformaga bog'liq emas, kompyuterda sinaladi (`tests/hisoblagich/esp32.test.mjs` uni g++ bilan yig'adi):

```
g++ -std=c++17 -I lib/hisob test/host_test.cpp lib/hisob/*.cpp -o test/host_test && ./test/host_test
```

**Holat:** haqiqiy ESP32 va PZEM bilan hali sinalmagan; `main.cpp` bu yerda ESP32 uchun yig'ilmagan (PlatformIO yo'q).
