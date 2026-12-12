# Hisoblagich qo'shimchasi — ESP32 + PZEM-004T (C++)

Uydagi yoki kichik korxonadagi elektr shchitiga o'rnatiladigan o'lchagich. Ta'minotchining hisoblagichi o'rnida
emas, uning yonida ishlaydi: plombaga tegilmaydi.

```
PZEM-004T (V, A, Vt, Hz)  →  ESP32 (vaqt belgisi, bufer)  →  HTTPS  →  Cloudflare Worker /api/ingest
       Modbus-RTU 9600                Wi-Fi, NTP                         tahlil, Telegram ogohlantirish
```

| Fayl | Vazifa |
|---|---|
| `src/main.cpp` | Wi-Fi, NTP, har 5 s o'lchash, har 60 s yuborish (Arduino) |
| `lib/hisob/pzem.*` | Modbus kadrlari va CRC16, javobni tekshirish |
| `lib/hisob/paket.*` | Halqa bufer (1 soat zaxira), ISO vaqt, JSON paket |
| `src/sozlama.example.h` | Wi-Fi, API kalit, server manzili namunasi |

## O'rnatish

1. Elektrik PZEM-004T ni ulaydi (CT faza simiga, kuchlanish L/N ga). **Shchit ichidagi ishni faqat malakali elektrik bajaradi.**
2. `src/sozlama.example.h` ni `src/sozlama.h` ga nusxalab to'ldiring (u git'ga tushmaydi).
3. PlatformIO: `pio run -t upload`, keyin `pio device monitor` — har yuborishda javob kodi chiqadi.

## Sinov

`lib/hisob` platformaga bog'liq emas, kompyuterda sinaladi (`tests/hisoblagich/esp32.test.mjs` uni g++ bilan yig'adi):

```
g++ -std=c++17 -I lib/hisob test/host_test.cpp lib/hisob/*.cpp -o test/host_test && ./test/host_test
```

**Holat:** haqiqiy ESP32 va PZEM bilan hali sinalmagan; `main.cpp` bu yerda ESP32 uchun yig'ilmagan (PlatformIO yo'q).
