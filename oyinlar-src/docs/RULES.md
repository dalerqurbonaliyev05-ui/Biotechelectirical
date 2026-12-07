# Energetika shaxmati — qoidalar va qabul qilingan qarorlar

Sahifa: `/oyinlar/energetika-shaxmati/` — alohida ilova (EnergyVibe → Ilovalar bo'limi; Milliy o'yinlar ro'yxati va navbar'iga kirmaydi). Kod `oyinlar-src` ichida (Next.js 16 static export).
Dvigatel: `lib/shaxmat/` (sof TypeScript, React'ga bog'liq emas). Barcha raqamlar: `lib/shaxmat/rules.config.ts`.

## 1. G'oya

Klassik shaxmat, lekin figuralar energetikadagi rollarni bajaradi. Ikki tomon — **Janub tarmog'i** (pastda, to'q sariq,
birinchi yuradi) va **Shimol tarmog'i** (tepada, ko'k). Markaziy g'oya — **ULANISH ZANJIRI**: figura faqat generatorga
ulangan bo'lsagina harakatlanadi va hujum qiladi.

| Figura (klassik) | Energetika roli | Harakat | Quvvat |
|---|---|---|---|
| Shoh | **Dispetcher markazi** (bosh podstansiya) | Shoh kabi | iste'mol 1 |
| Farzin | **IES/AES** (asosiy generator) | Farzin kabi | **+10 MVt** |
| Rux | **Magistral LEP** (500/220 kV) | Rux kabi | iste'mol 2 |
| Fil | **Quyosh/Shamol stansiyasi** (generator) | Fil kabi | **+4 MVt** |
| Ot | **Transformator** | Ot kabi | iste'mol 2 |
| Piyoda | **Elektromontyor brigadasi** → oxirgi qatorda **Muhandis** | Piyoda kabi | iste'mol 1 |
| (kengaytirilgan) Rele himoyasi | b2/b7 piyoda o'rniga | Shoh kabi (1 katak) | iste'mol 1 |
| (kengaytirilgan) Akkumulyator (BESS) | g2/g7 piyoda o'rniga | Shoh kabi (1 katak) | iste'mol 1 |

Klassik qoidalar to'liq: rokirovka, en passant, piyoda ko'tarilishi (Farzin/Rux/Fil/Ot), shoh ("Dispetcherga xavf"),
mat (UI da **Blackout**), pat, 3 marta takrorlanish. `powerRules: false` da — sof klassik shaxmat (perft testi o'tadi:
20 / 400 / 8 902 / 197 281), shuningdek 50 yurish va yetarsiz material durangi ham ishlaydi.

## 2. Energetik qoidalar

### 2.1 Ulanish zanjiri
Do'st figuralar orasida "ulanish" (edge) bor, agar:
- **a)** Chebyshev masofasi ≤ 2 (`connection.maxDistance`); yoki
- **b)** ulardan biri Rux va ular bitta qator/ustunda, orasida to'siq yo'q (magistral LEP);
- **c)** ulardan biri Ot va masofa ≤ 3 (`connection.knightDistance`).

Figura **QUVVATLI**, agar uning komponentida kamida bitta *manba* bo'lsa: tirik generator (Farzin, Fil) yoki buferi tugamagan
Akkumulyator. **Quvvatsiz ("orol") figura yura olmaydi va hujum qila olmaydi** (shuning uchun shoh ham qo'ya olmaydi),
ammo tutib olinishi va yo'lni to'sishi mumkin.

Qarorlar:
- Rux chizig'idagi "to'siq" — **har qanday** figura (o'ziniki ham, raqibniki ham). Diagonal chiziq LEP emas.
- Raqib figuralari ulanishni uzmaydi (masofa bo'yicha ulanishda), faqat Rux chizig'ini to'sadi.
- Har yurishdan keyin ikkala tomon uchun quvvat qayta hisoblanadi. Yurish qonuniyligi (Dispetcher xavfsizligi) ham
  yurishdan keyingi quvvat holatini **simulyatsiya qilib** tekshiriladi: raqibning hujumchisi quvvatsiz qolsa, xavf yo'qoladi
  (masalan, hujumchining ulanishini uzib himoyalanish — testlarda bor).
- Boshlang'ich holatda hamma figura quvvatli (test: `energy.test.ts`).

### 2.2 Blackout
- Dispetcher quvvatsiz qolsa, **taymer** ishga tushadi: egasi **2 ta o'z yurishi** (`blackoutMoves`) ichida uni qayta
  ulamasa (yoki generator tiklamasa) yutqazadi. Taymer o'zgarish sodir bo'lgan yurishdan keyin 2 ga o'rnatiladi;
  egasining har keyingi yurishidan keyin 1 ga kamayadi; 0 bo'lsa — Blackout. Qayta ulansa taymer o'chadi.
- Klassik **mat** ham Blackout (`reason: mate`).
- **Tomonda generator qolmasa** (Farzin va Fil yo'q, akkumulyator buferi ham tugagan) — Dispetcherni qayta ulashning
  iloji yo'q, shuning uchun taymer kutilmaydi: **darhol Blackout** (`blackout-generator`). Bu piyoda ko'tarilishi bilan
  ham tuzalmaydi (quvvatsiz piyoda yura olmaydi).
- Dispetcher quvvatsiz va hech qanday qonuniy yurish yo'q bo'lsa — pat emas, Blackout (`blackout-stuck`).
- Ikkala tomon bir vaqtda yutqazsa — durang.

### 2.3 Quvvat balansi
- Ishlab chiqarish = tirik generatorlar yig'indisi: Farzin +10, Fil +4 (ko'tarilgan Farzin/Fil ham).
- Iste'mol = Rux 2, Ot 2, Piyoda 1, Shoh 1, Rele 1, Akkumulyator 1 (tirik figuralar; Farzin/Fil iste'mol qilmaydi).
- Iste'mol > ishlab chiqarish bo'lsa tomon **ORTIQCHA YUKLANGAN**: uning Farzin/Rux/Fil figuralari bir yurishda ko'pi bilan
  **3 katak** (Chebyshev, to'g'ri chiziq) yuradi va piyoda **ikki katak yura olmaydi**. Rejim determinik (tasodifsiz).
- Boshlang'ich: ishlab chiqarish 18, iste'mol 17 (zaxira 1 MVt). Bitta Filni yo'qotish (−4) yuklanishga olib keladi;
  piyodalar almashinuvi balansni tiklaydi.

### 2.4 Iste'molchi kataklar
`d4,e4,d5,e5` — **Shahar** (2 MVt); `c4,f4,c5,f5` — **Zavod** (1 MVt). Jami 12 MVt.
Katak tomon tomonidan **ta'minlangan**, agar:
- uni shu tomonning **quvvatli** figurasi egallagan bo'lsa; yoki
- katak bo'sh va faqat shu tomonning quvvatli figuralari unga hujum qilsa.

Qarorlar: quvvatsiz figura egallagan katak — hech kimniki emas; bo'sh katakka ikkala tomon hujum qilsa — hech kimniki
emas (bahsli). Himoyalangan (Rele) yoki bog'langan figura ham hujum qiladi. Ta'minlangan MVt o'yin davomida panelda
ko'rinib turadi.

### 2.5 40 yurish qoidasi
Har tomon 40 yurish qilgach (Shimolning 40-yurishidan keyin) o'yin tugaydi: **ko'proq ta'minlangan MVt** yutadi; teng
bo'lsa **ko'proq ishlab chiqarish**; yana teng bo'lsa **durang**. Faqat `powerRules: true` da.

### 2.6 Kengaytirilgan rejim (sozlamada yoqiladi)
`b2, g2` (va `b7, g7`) piyodalar o'rniga:
- **Rele himoyasi** (b2/b7): Shoh kabi 1 katak yuradi. Uning yonidagi (8 yo'nalish) do'st figura (**Shohdan tashqari**)
  Rele **quvvatli** bo'lsa **tutib olinmaydi** (en passant bilan ham). Releni o'zini tutib olish mumkin.
- **Akkumulyator / BESS** (g2/g7): Shoh kabi 1 katak yuradi. Uning komponenti generatordan uzilsa, **3 ta o'z yurishi**
  davomida hamon *manba* hisoblanadi (bufer: u orolning o'zini quvvatli ushlab turadi). Generatorga qayta ulansa bufer 3 ga
  tiklanadi. Bufer egasining har yurishidan keyin hisoblanadi.
- Rele va Akkumulyator Shoh kabi hujum qiladi (qo'shni katakka). Ular oxirgi qatorda ko'tarilmaydi, rokirovkada qatnashmaydi.

## 3. Qabul qilingan qarorlar (savol berilmagan joylar)

1. **Joylashuv.** Loyiha statik HTML, Next.js faqat `oyinlar-src/` da (→ `oyinlar/`). O'yin shu loyihaga yangi marshrut
   (`/oyinlar/energetika-shaxmati/`) sifatida qo'shildi; `src/game/` o'rniga loyiha uslubi bo'yicha `lib/shaxmat/`.
2. **Test vositasi.** Loyihada yo'q edi — Vitest qo'shildi (`npm test`), simulyatsiya: `npm run simulate` (tsx).
3. **Tomonlar.** Oq = Janub (pastda, to'q sariq, birinchi yuradi); qora = Shimol (tepada, ko'k).
4. **Hujum.** Hujum faqat quvvatli figuradan; Rele/Akkumulyator ham Shoh kabi hujum qiladi va xavf solishi mumkin.
5. **Rokirovka.** Shoh va Rux ikkalasi quvvatli bo'lishi shart (Shoh quvvatsiz bo'lsa umuman yura olmaydi).
6. **Takrorlanish kaliti.** Taxta + navbat + huquqlar + (mumkin bo'lsa) en passant + energetik holat (taymer, bufer).
7. **Saqlash.** O'yin `GameRecord` (variantlar + yurishlar ro'yxati) sifatida `localStorage` ga yoziladi va qayta o'ynatib tiklanadi.
8. **Til.** Barcha UI matni o'zbekcha (lotin); kod identifikatorlari inglizcha.
9. **Onlayn.** Backend tanlovi egasi bilan kelishilgunga qadar boshlanmaydi (1-6 bosqich tayyor).
10. **UI.** Sahifa `app/energetika-shaxmati/`, komponentlar `components/shaxmat/`. Holat — `GameRecord` (`localStorage`,
    kalit `milliy-oyinlar:shaxmat:game:v1`), sozlamalar (rejim/daraja/tomon) — `…:shaxmat:cfg:v1`; UI har safar yozuvdan
    `playRecord()` (oldingi natijadan davom ettiruvchi keshli replay) orqali holatni tiklaydi. Figuralarga barqaror id beriladi (animatsiya).
11. **Kompyuter.** Web Worker (`lib/shaxmat/ai.worker.ts`); Worker ochilmasa — asosiy oqimda zaxira. Yurish bo'yicha "Ortga"
    kompyuterga qarshi rejimda odamning navbatigacha qaytaradi.
12. **Tarmoq ko'rinishi.** Har komponentning minimal yoyilgan daraxti + barcha magistral LEP chiziqlari chiziladi (chiziqlar
    tiqilib ketmasligi uchun); oldingi yurishda ulangan, endi uzilgan juftliklar qizil chiziq bilan 1,8 s yonib o'chadi.

## 4. Sinov va sozlash natijalari

`npm run simulate -- random 200` va `npm run simulate -- ai 20 medium 200` (tasodifiy urug' bilan takrorlanadi).

**200 ta tasodifiy-tasodifiy o'yin** (standart sozlama): ~85% o'yin 40 yurish qoidasi bilan tugaydi, ~97% hal qiluvchi
(g'olib bor), 1–2 yurishda Blackout hodisasi yo'q. O'yin buzilmagan — `rules.config.ts` o'zgartirilmadi.

**20 ta AI(o'rta, 200 ms) — AI o'yin:** Janub 6 (30%), Shimol 10 (50%), durang 4 (20%); o'rtacha uzunlik 68,2 ply
(7–80); sabablar: 40 yurish 10, generator qolmadi 4, takrorlanish 3, mat 3. Blackout taymeri 7/20 o'yinda ishga tushdi.
Ya'ni o'yin ham taktik (mat/generator yo'qotish), ham pozitsion (iste'molchi kataklar) tarzda hal bo'ladi; doimiy durang yo'q.
Shimolning ozgina ustunligi 20 o'yinli tanlanmada statistik ahamiyatga ega emas — **sozlash talab qilinmadi**, lekin ko'proq
o'yin (`ai 100 medium 200`) bilan qayta tekshirish tavsiya etiladi.

## 5. Ishga tushirish

```bash
cd oyinlar-src
npm ci
npm run dev            # http://localhost:3000/oyinlar/energetika-shaxmati/
npm test               # dvigatel testlari (perft, energetika)
npm run lint && npm run typecheck && npm run build
npm run deploy         # build + out/ → ../oyinlar/ (natijani commit qiling)
```

## 6. Onlayn rejim (Telegram Mini App)

Ikki o'yinchi turli qurilmalarda Telegram orqali o'ynaydi.

- **Oqim.** O'yinchi 1: «Yangi o'yin → Onlayn → Yangi xona ochish» → 6 belgili kod va «Do'stga yuborish» havolasi
  (`t.me/<bot>?start=KOD`). O'yinchi 2 havolani ochadi → bot «O'yinga qo'shilish» tugmasini yuboradi → Mini App `?room=KOD`
  bilan ochiladi va xonaga o'zi qo'shiladi. Kodni qo'lda ham kiritish mumkin («Kod bilan qo'shilish»). Botda `/new` ham xona yaratadi.
- **Haqiqat manbasi — server.** Xona (`chess_rooms`, Supabase) yurishlar ro'yxatini saqlaydi. Har yurishni server **o'sha
  dvigatel bilan** qayta o'ynab tekshiradi (navbat, qonuniylik, energiya qoidalari); noto'g'ri yurish rad etiladi.
  Mijoz yurishni darhol ko'rsatadi (optimistik), server javobi bilan tasdiqlanadi.
- **Autentifikatsiya.** Har so'rovda Telegram `initData`; server uni bot tokeni bilan HMAC-SHA256 orqali tekshiradi
  (24 soatdan eskirgan rad etiladi). Brauzerdan jadvalga to'g'ridan-to'g'ri kirish yo'q (RLS yoqilgan, siyosat yo'q).
- **Sinxronlash.** Mijoz xonani davriy so'raydi (raqib yurishini kutganda ~1.5 s, o'z navbatida ~4 s, sahifa yashirin bo'lsa ~15 s,
  o'yin tugagach to'xtaydi). Server har o'zgarishda Realtime Broadcast ham yuboradi (kelajakda polling o'rniga ulanadi).
- **Cheklovlar.** Onlayn rejimda «Ortga» yo'q; «Taslim» serverga boradi. Faqat Telegram ichida ishlaydi (tashqarida
  «faqat Telegram ichida» xabari). Bir xonada aynan ikki o'yinchi. Server sozlash: `shaxmat-server/README.md`.

### 6.1 Soat, durang taklifi va reyting

- **Soat.** Xona ochishda 5, 10 yoki 15 daqiqa (har o'yinchiga, qo'shimcha vaqtsiz; botdagi `/new` — 10 daqiqa).
  Raqib qo'shilishi bilan Janub soati yuradi. Vaqtni server hisoblaydi (har so'rovda tekshiradi); vaqti tugagan tomon yutqazadi.
- **Chiqib ketish.** Vaqti tugagan paytda o'yinchi 45 soniyadan beri ilovada ko'rinmagan bo'lsa — «chiqib ketgan»:
  oddiy mag'lubiyat va yana **−1**. Raqib ekranida «Raqib ilovada ko'rinmayapti» yozuvi chiqadi.
- **Durang taklifi.** «½ Durang» tugmasi. Raqib qabul qilsa — durang: **taklif qilgandan −1**, qabul qilganniki o'zgarmaydi.
  Rad etsa yoki javob o'rniga yursa — o'yin davom etadi. Bir yurishda bir martadan ortiq taklif yo'q.
- **Reyting** (`lib/shaxmat/online/rating.ts`, bazada `chess_rating_delta` — bir xil bo'lishi shart):
  yangi o'yinchi **100**, chegara **100–4000**. Reyting **1000 dan past**: g'alaba **+8**, mag'lubiyat **−7**;
  **1000 va undan yuqori**: **+12 / −15**. Jadval o'yin tugagan paytdagi reytingga qarab tanlanadi. Mat, pat va boshqa
  avtomatik duranglar — ikkalasiga 0.
- **Reytingsiz holatlar.** Taslim, vaqt tugashi yoki kelishilgan durang **4 yurishdan** (ikkala tomon jami) oldin bo'lsa;
  bir juftlik **24 soatda 5 tadan** ortiq o'ynasa (6-o'yindan boshlab — qo'shilish paytida aniqlanadi).
- **Bir marta qo'llash.** Reyting bazadagi `chess_apply_rating` funksiyasida xona qatorini bloklab, bir marta yoziladi
  (qayta chaqirilsa avvalgi natija qaytadi). Ikkala o'yinchi ham chiqib ketsa, natija ulardan biri ilovani ochganda yoziladi.
- **Jadval.** «🏆 Reyting» tugmasi — top 50 va sizning o'rningiz; botda `/reyting` — reyting va top 10.
