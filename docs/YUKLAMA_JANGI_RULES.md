# «Yuklama Jangi» — qoidalar, qarorlar, kalibrlash va ishga tushirish

Sutkalik yuklama grafigi ustidagi energetik strategiya o'yini. Sahifa: `/oyinlar/yuklama-jangi/`
(Next.js loyihasi `oyinlar-src/`, kod: `oyinlar-src/src/games/yuklama-jangi/`). Barcha matn — o'zbekcha (lotin),
kod identifikatorlari — inglizcha. «Shahar Quruvchi» o'yiniga tegilmagan.

> Savollarsiz ishlash talabi bo'yicha noaniq joylarda o'zim qaror qildim — ular pastda «Qabul qilingan qarorlar» bo'limida.

---

## 1. O'yin qisqacha

- 2–4 kompaniya, **6 raund** (sozlanadi). Har raund — bitta sutka (24 soat). Raundlar: Bahor, Yoz, Kuz, Qish, Jazirama,
  Qish cho'qqisi (oxirgisi har doim N-1 raundi).
- Boshida har kompaniyada **8 000 PB** kapital va 3 ta stansiya: **IES, GTU, Quyosh**.
- G'olib — oxirida **eng ko'p kapitalli** kompaniya. Teng bo'lsa — yetishmovchilik (ENS) uchun aybdorligi kam tomon.

### Raund fazalari

| Faza | Nima bo'ladi |
|---|---|
| **BOZOR** | `3 + n` ta taklif (2 firmada 5 ta). Kapitali **kam** kompaniya birinchi tanlaydi (catch-up); teng bo'lsa tartib seed bo'yicha aralashtiriladi. Har kim sotib oladi yoki «pass» qiladi. Puli yetmaydigan avtomatik pass. |
| **REJALASHTIRISH** | Har stansiya uchun «oyna»lar (soat oralig'i) qo'yiladi. **Ketma-ket** rejim: navbat bilan, **eng boy oxirgi** (u hammaning rejasini ko'radi). **Yopiq** rejim: hamma bir vaqtda yashirin rejalaydi, so'ng bir vaqtda ochiladi. |
| **ISH** | 0–23 soat animatsiyasi. Haqiqiy talab va quyosh/shamol prognozdan farq qiladi, issiqlik stansiyalarida tasodifiy avariya bo'ladi, oxirgi raundda N-1 (18:00 da eng katta ishlayotgan birlik 4 soatga uziladi). |
| **HISOB-KITOB / TAHLIL** | Foyda, ENS, ishonchlilik, «nega shunday bo'ldi» tushuntirishlari, har soat bo'yicha narx. |

### Bozor modeli (merit order)

Har soatda: talab (+ akkumulyator zaryadi) arzon (qisqa chegaraviy xarajat, MC) stansiyadan boshlab qoplanadi.
- **Narx = oxirgi (chegaraviy) ishlayotgan stansiyaning MC si.** Hamma ishlab chiqarilgan MVt·soat shu narxda sotiladi.
- Qayta tiklanuvchilar (Quyosh, Shamol) MC = 0; ortiqcha bo'lsa qirqiladi (narx 0). Qirqib bo'lmaydigan ortiqcha energiya uchun
  jarima (`surplusPenalty` = 4 PB/MVt·soat) issiqlik stansiyalarining minimal yuklanishi hisobiga.
- Bir xil MC li stansiyalar yukni xonalariga **mutanosib** bo'lishadi (o'rin/seat ustunligi yo'q).
- Talab qoplanmasa: narx = `priceCap` (12), yetishmagan energiya = **ENS**, jarima `VoLL` = 40 PB/MVt·soat, u **barcha
  kompaniyalar o'rtasida teng bo'linadi** (yetishmovchilik — umumiy mas'uliyat).
- ENS kunlik energiyaning **10% idan** oshsa — **tizim qulashi**: musbat foydalar **yarmiga** kamayadi.
- Har stansiyaning **doimiy xarajati** (fixed) har raund to'lanadi; issiqlik stansiyasida har oyna boshida **ishga tushirish
  xarajati**.
- **Ishonchlilik %** = 100 − ENS ulushi. **Aybdorlik (blame)** — ENS soatlarida o'chiq turgan quvvatning ulushi (tie-break uchun).

### Stansiyalar (`engine/config.ts` — barcha raqamlar shu yerda)

| Tur | Quvvat, MVt | MC | Min. yuklanish | Tez-ishga tushirish / min. ishlash | Eslatma |
|---|---|---|---|---|---|
| IES | 40 | 6 | 60% | 400 PB, ≥12 soat, rampa 10/soat, 1 oyna | baza |
| PGU | 30 | 4 | 40% | 200 PB, ≥6 soat, rampa 15, 2 oyna | yarim-pik |
| GTU | 20 | 9 | 20% | 50 PB, ≥1 soat, rampa 20, 3 oyna | pik / zaxira |
| GES | 30 | 1 | — | suv zahirasi ~8 soat × raund koeffitsienti | suvni eng kerakli soatlarga |
| Quyosh | 30 | 0 | — | oyna = ixtiyoriy qirqish | quyosh profili, bulutlilik xatosi |
| Shamol | 30 | 0 | — | oyna = ixtiyoriy qirqish | tasodifiy profil, katta xato |
| BESS | 20 / 80 MVt·soat | 2 | — | zaryad va razryad oynalari alohida, aylanma 85% | arzon paytda zaryad |
| AES (ixtiyoriy) | 60 | 1 | 80% | 1500 PB, 24 soat, rampa 5 | 3-raunddan, ≥3 kompaniya |

Oyna qoidalari (`engine/validate.ts`): butun soatlar, sutka chegarasidan chiqmaydi, oynalar kesishmaydi, issiqlik/GES oynalari
orasida kamida 1 soat tanaffus, issiqlik uchun minimal ishlash vaqti. Rad etilganda aniq sabab matni ko'rsatiladi; ogohlantirishlar
(ishga tushirish xarajati, rampa, GES suvi, zaryad yo'q razryad…) rad etmaydi.

Talab kompaniyalar soniga ko'paytiriladi (`n / 2`): 2 firmada bazaviy qiymat, 4 firmada ikki barobar.

---

## 2. Rejimlar

1. **Mashq** — 4 ta o'quv daraja (baza va vodiy; quyosh; akkumulyator bilan pikni siljitish; N-1 va zaxira), har birida
   ko'rsatma va shart. Oxirida tahlil.
2. **Ikki o'yinchi, bitta qurilma** (hot-seat) — navbat almashganda ekran yopiladi («Navbat: …»), yopiq rejimda ham ishlaydi.
3. **Kompyuterga qarshi** — 3 daraja: Oson / O'rta / Kuchli (Web Worker, vaqt chegarasi bilan).
4. **Sinf xonasi** (onlayn, Firebase) — o'qituvchi xona yaratadi, o'quvchilar kod/QR bilan kiradi, jamoalarga bo'linadi.

Yordam: «Qoidalar» va «Energetika lug'ati» oynalari har ekranda.

---

## 3. Sinf xonasi

### Tuzilma
- O'qituvchi: xona yaratadi (kod + QR), sozlamalar: raundlar soni, rejalashtirish rejimi (yopiq/ketma-ket), faza taymerlari
  (bozor 90 s, reja 240 s, ish 40 s, hisob 75 s, navbat 60 s — sozlanadi), jamoalar soni (2–4), jamoalarga bo'lish (avto/qo'lda).
- O'quvchilar taxallus bilan kiradi; jamoada 1–4 kishi.
- **Rollar:** Dispetcher, Stansiya muhandisi, Prognoz va qayta tiklanuvchi muhandisi, Iqtisodchi.
  - Dispetcher — reja yuboradi, umumiy qaror; Stansiya muhandisi — issiqlik/GES/BESS oynalari; Prognoz muhandisi — Quyosh/Shamol
    va **faqat u prognoz ± oralig'ini ko'radi**; Iqtisodchi — bozor (sotib olish/pass) va moliyaviy panel.
  - Kichik jamoalarda rollar birlashadi: 1 kishi — hammasi; 2 kishi — [Dispetcher+Stansiya], [Prognoz+Iqtisodchi]; 3 kishi —
    [Dispetcher], [Stansiya], [Prognoz+Iqtisodchi]; 4 kishi — har biriga bittadan.
- **Ko'rsatma** (proposal): rol egasi jamoadoshiga «shu stansiyani shu soatlarga qo'y» deb taklif yuboradi, boshqasi «Qo'llash»/«Rad etish».
- Jamoa chati, «Tayyorman» belgisi: hamma onlayn a'zo tayyor bo'lsa faza muddatidan oldin keyingisiga o'tadi; taymer tugasa — avto-yuborish.
- O'qituvchi paneli: jonli holat, pauza, keyingi faza, ochilgandan keyin rejalarni ko'rish, **sinf ekrani** (proyektor: `#sinf/KOD/ekran`),
  **CSV eksport** (raund, jamoa, foyda, ENS, ishonchlilik, qulash, o'rtacha narx, a'zolar).

### Arxitektura
- O'yin holati = `seed + settings + action log`; hamma klient logni bir xil dvigatelda qayta o'ynaydi (deterministik). Yangilash/uzilishdan
  keyin holat logdan tiklanadi.
- Firestore: `yjRooms/{code}` (xona), `members/{uid}`, `actions/{seq}` (ochiq jurnal), `plans/{round}_{team}` (**yopiq fazadagi
  rejalar alohida hujjatda** — faqat shu jamoa va o'qituvchi o'qiy oladi), `chat/{id}` (xabar + ko'rsatma).
- **Yopiq rejim**: oyna o'zgarishlari faqat o'z jamoa reja hujjatiga yoziladi; ochiq jurnalga faqat `submitPlan` tushadi;
  o'qituvchi klienti `revealPlans` ni jurnalga yozib, fazani o'tkazadi.
- Anonim autentifikatsiya (Firebase Auth), qoidalar: `oyinlar-src/firestore.rules`.

### Firebase (loyiha `energyvibe-oyinlar`, faqat shu o'yin uchun)

**Sozlangan:** Firebase loyihasi `energyvibe-oyinlar` (Spark), Authentication → **Anonymous** yoqilgan, Firestore (default,
production mode, eur3), web ilova ro'yxatdan o'tgan. **Authorized domains:** `energyvibe.uz`, `www.energyvibe.uz`
(+ `localhost`, `energyvibe-oyinlar.firebaseapp.com` — Firebase o'zi qo'shadi). Boshqa loyihalarning Firebase'lari bilan aralashmagan.

**Muhit o'zgaruvchilari** (web config — ochiq kalitlar, brauzerga baribir chiqadi; maxfiy kalit/service-account **yo'q**):

```
NEXT_PUBLIC_FIREBASE_API_KEY
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=energyvibe-oyinlar.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=energyvibe-oyinlar
NEXT_PUBLIC_FIREBASE_APP_ID
```

Lokal: `oyinlar-src/.env.local` (git'ga tushmaydi — `.gitignore` da). **Muhim:** sayt statik — `oyinlar/` papkasi `npm run deploy`
dan keyin commit qilinadi va Vercel uni shundayligicha tarqatadi, ya'ni `NEXT_PUBLIC_*` qiymatlar **build paytida** `oyinlar/`
ichiga joylanadi; Vercel'dagi o'zgaruvchilar bu loyihaga ta'sir qilmaydi. Shuning uchun kalitlarni o'zgartirsangiz — `.env.local`
ni yangilab `cd oyinlar-src && npm run deploy` qiling va `oyinlar/` ni commit qiling. (Web API kalitini Google Cloud Console →
APIs & Services → Credentials da HTTP referrer bo'yicha `energyvibe.uz/*`, `www.energyvibe.uz/*` ga cheklash tavsiya etiladi.)

**Qoidalarni e'lon qilish** (`oyinlar-src/firestore.rules`, loyiha `.firebaserc` da `energyvibe-oyinlar`):

```bash
cd oyinlar-src
npx firebase-tools login          # bir marta, o'zingiz (brauzerda)
npx firebase-tools deploy --only firestore:rules --project energyvibe-oyinlar
```

yoki Firebase konsoli → Firestore Database → **Rules** tabiga `firestore.rules` mazmunini joylab **Publish** bosing.

**Qoidalar tuzilmasi:** hamma yo'l yopiq (`match /{document=**}` → false), ruxsatlar faqat `yjRooms/{kod}` va uning ichidagi
`members`, `presence`, `actions`, `plans`, `chat` uchun; hammasi `request.auth != null` talab qiladi. Maydonlar to'plami
(`hasOnly`), matn/ro'yxat hajmi, kod formati (`^[A-Z0-9]{5,8}$`), raund/jamoa chegaralari tekshiriladi; xona sozlamalari va `seed`
yaratilgandan keyin o'zgarmaydi; xona holati faqat oldinga (`lobby → playing → finished`); jurnal tartib bilan yoziladi va
o'zgartirilmaydi; yopiq reja va chat faqat shu jamoa + o'qituvchiga; boshqa jamoa presence'i o'qilmaydi.

**Spark limiti (kuniga 50k o'qish / 20k yozish):** yurak urishi (30 s) va «Tayyorman» a'zolik hujjatidan alohida `presence`
hujjatida — uni faqat o'qituvchi va jamoadoshlar tinglaydi (oldin har urish hamma tinglovchini uyg'otardi: 16 o'quvchi × 45 daqiqa
≈ 100k+ o'qish). Soat farqi har 10-urishda o'lchanadi. O'lchov (emulyator, 2 raund, 5 mijoz): yopiq rejim ≈ 335 o'qish /
72 yozish, ketma-ket ≈ 415 / 82; 6 raund va 16 o'quvchida ≈ 10–15 ming o'qish — limitdan ancha past. Hisoblagich: `stats` (`online/client.ts`).
Cheklov: bitta xonada ko'pi bilan 4 jamoa × 4 o'quvchi = 16 nafar.

### Emulyator testi
```bash
cd oyinlar-src
npx firebase-tools emulators:start --only firestore,auth --project demo-yj
# boshqa terminalda:
YJ_EMULATOR=1 npx vitest run src/games/yuklama-jangi/online
```
Test: o'qituvchi + 4 bot-klient, ikkala rejimda («yopiq» va «ketma-ket») 2 raundlik to'liq o'yin, uzilish va qayta ulanish,
qoidalar bo'yicha salbiy tekshiruvlar (begona jamoa rejasini o'qish/yozish, rolsiz harakat), replay tengligi.

---

## 4. Qabul qilingan qarorlar (savol bermasdan)

| Masala | Qaror | Sabab |
|---|---|---|
| Boshlang'ich to'plam | IES + GTU + Quyosh, 8 000 PB | baza + pik + qayta tiklanuvchi: birinchi raunddayoq hamma mexanika ko'rinadi |
| Taklif soni | `3 + n` | 2 firmada 5 ta, narx ±10% tebranish; bir turdan ko'pi bilan 2 ta |
| AES | 3-raunddan, ≥3 firmada | juda qimmat va qat'iy; 2 firmali kichik tizimga mos emas |
| Navbat | bozorda kam kapitalli birinchi; rejada boy oxirgi | catch-up + «yetakchi ma'lumot afzalligi»ning o'zaro muvozanati |
| Teng kapital | seed + raund bo'yicha aralashtirish | o'rin ustunligi bo'lmasligi uchun |
| N-1 tanlovi | teng quvvatli birliklar orasida seed bo'yicha tasodifiy | **kalibrlash topilmasi**: oldin doim 1-firmaning birligi uzilardi |
| ENS jarimasi | hammaga teng bo'linadi | yetishmovchilik umumiy; o'zini «yashirib» qolish imkonini bermaydi |
| Tizim qulashi | ENS > 10% → foyda ×0.5 (faqat musbat) | yo'qotishni ikki baravar jazolamaslik |
| Yopiq rejim xavfsizligi | reja hujjatlari alohida + qoidalar | raqib rejasini kutib olish imkonsiz |
| Rol cheklovlari | qoidalarda qo'pol (rol), UI da stansiya darajasida | to'liq qat'iylik uchun server kerak (Firebase Functions) — keyingi bosqich |
| Prognoz oralig'i | faqat «Prognoz» roli ko'rsatadi | vazifa talabi; texnik jihatdan klient yashiradi (qoidalarda emas) |
| O'qituvchi klienti | o'yin «hakami» (faza o'tkazish, ochish, avto-pass) | server kodisiz ishlash uchun; o'qituvchi sahifani yopsa o'yin to'xtaydi |
| Ketma-ket rejim vaqt tugashi | avtomatik «pass» (reja o'zgarmaydi) | navbat to'xtab qolmasligi uchun |
| Dvigatel | sof TS, `apply(state, action)` reducer, seeded RNG | replay, sinf rejimi, AI va testlar uchun |
| AI | Web Worker + vaqt chegarasi, 3 daraja | UI qotmaydi |

---

## 5. Kalibrlash (AI-vs-AI simulyatsiya)

Skriptlar: `src/games/yuklama-jangi/sim/` — `par.ts <A> <B> <N>` (4 jarayonda parallel, seed `sim-0…sim-N`).
«Buzuvchi» strategiyalar (`exploitPlan`): **baseload** (IES + GTU kun bo'yi, hech narsa sotib olmaydi), **withhold**
(quvvatni ushlab turish), **idle** (hech narsa qilmaydi), **nobuy** (O'rta darajali rejalashtirish, lekin hech narsa sotib olmaydi). Simulyatsiya uchun AI byudjeti qisqartirilgan
(`YJ_EVALS=300 YJ_SAMPLES=2 YJ_OPP=1`) — natijalar tendensiyani ko'rsatadi, ish rejimidagi AI biroz kuchliroq.

Maqsadlar: o'rindiq (seat) bo'yicha g'alaba ulushi 45–55%; buzuvchi strategiya AI dan ustun kelmasligi; kuchli > o'rta;
o'rtacha raund foydasi ≈ boshlang'ich kapitalning 15–30% i.

### Topilma va tuzatishlar

1. **Seat bias (1-firma yutqazadi).** Simmetrik `baseload vs baseload` testida g'alaba ulushi **21.5% / 78.5%**. Sabab:
   oxirgi raundda N-1 ning «eng katta birlik» tanlovi teng quvvatda doim birinchi firma birligini tanlardi (o'rtacha −7 800 PB
   shu raundda). Tuzatish: teng quvvatlilar orasida seed bo'yicha deterministik tasodifiy tanlov (`pickN1`). Natija: **50.0% / 50.0%**.
2. Oldingi bosqichda: bir xil MC li stansiyalar o'rtasida yuk **mutanosib** bo'linadi (birinchi indeks ustunlik olmaydi).
3. Teng kapitalda navbat — seed bo'yicha aralashtirish; g'olib tie-break'i — ENS aybdorligi.

4. **Investitsiya foydasiz edi (baseload ustun).** «Hech narsa sotib olmaydigan» `baseload` bot O'rta AI ni 62% da yutardi (bepul
   yo'lovchi: raqib qurgan quvvatdan va baland narxdan foydalanadi). Stansiya narxlari **−25%** qilindi (`buyPrice`: IES 3400, PGU 3000,
   GTU 1650, GES 2550, Quyosh 2400, Shamol 2630, BESS 2850, AES 10500). Natija: O'rta AI baseload ni **78%**, «sotib olmaydigan» o'zini
   **88%** da yutadi.
5. **«Kuchli» AI «O'rta»dan kuchsiz edi** (38–47%). Sabab: (a) qirqish oynalari tepalikka chiqish byudjetini kamaytirardi — endi avval
   issiqlik/GES/BESS to'liq byudjetda, qolgan 1/3 da qirqish; (b) g'olib kapitali eng ko'p bo'lgani uchun «Kuchli» o'z foydasi **minus raqib
   foydasining 0.4 qismini** maksimallashtiradi (`AI_RIVAL_WEIGHT`); (c) raqib-javob rejasi faqat neytral va raqib-javob baholashlari ham
   uni afzal ko'rsa tanlanadi; (d) bozorda foyda chegarasi 15% → 5%. Natija: Kuchli O'rtani **60%** da yutadi (57.5% / 62.5% — ikkala o'rindiqda).

### Yakuniy natijalar (kalibrlashdan keyin)

Simulyatsiya AI byudjeti qisqartirilgan (`YJ_EVALS=200..300`, `YJ_SAMPLES=2..3`, `YJ_OPP=1..2`); «o'rindiq» ustunida 1-/2-o'rindiq
g'alaba ulushi. Har juftlik uchun 60–300 o'yin (500 o'yinlik to'liq to'plam soatlab davom etadi — `par.ts` bilan takrorlash mumkin).

| Juftlik (1-o'rindiq vs 2-o'rindiq) | O'yinlar | G'alaba 1-/2-o'rindiq | O'rtacha foyda / raund / firma |
|---|---|---|---|
| baseload vs baseload (engine simmetriyasi) | 400 | **50.0% / 50.0%** | −13% |
| O'rta vs O'rta | 120 | **49.2% / 50.8%** | **17.4%** |
| Oson vs Oson | 300 | 52.0% / 48.0% | −222% (qasddan zaif) |
| Kuchli vs O'rta | 80 | **57.5% / 42.5%** | 15.7% |
| O'rta vs Kuchli | 80 | 37.5% / **62.5%** | 15.4% |
| O'rta vs baseload (buzuvchi) | 120 | **78% O'rta** | ≈ 29% |
| O'rta vs «sotib olmaydigan» | 120 | **88% O'rta** | 25.6% |
| Kuchli vs baseload | 60 | **85% Kuchli** | 26.8% |
| O'rta vs withhold / idle | 60 | 100% O'rta | — |
| Kuchli vs withhold | 40 | 100% Kuchli | — |
| O'rta vs Oson | 80 | 97.5% O'rta | — |

Xulosa: o'rindiq ustunligi yo'q (45–55% ichida), buzuvchi strategiyalar ustun kelmaydi, Kuchli > O'rta > Oson, O'rta darajadagi
o'rtacha raund foydasi ≈ 17% (maqsad 15–30%). Eslatma: O'rta vs O'rta o'yinlarida yakuniy kapital (~6 500) boshlang'ichdan (8 000)
past — AI foydani stansiya sotib olishga sarflaydi, g'olib esa kapitaliga qarab aniqlanadi; bu o'yin mazmuniga zid emas, lekin
stansiya narxlarini yana pasaytirish (yoki yakuniy hisobga stansiyalar qoldiq qiymatini kiritish) bo'yicha sozlash mumkin.

### Ma'lum cheklovlar
- «Oson» AI ataylab zaif: o'zaro o'yinda ENS va tizim qulashi tez-tez bo'ladi (o'rganuvchi uchun «nima xato» ko'rsatadi).
- Simulyatsiya qisqartirilgan AI byudjeti bilan; to'liq byudjetda natijalar bir oz farq qilishi mumkin.

---

## 6. Qanday ishga tushiriladi

```bash
cd oyinlar-src
npm ci
npm run dev                      # http://localhost:3000/oyinlar/yuklama-jangi/
npx vitest run                   # dvigatel + sinf mantiqi testlari
npm run lint && npx tsc --noEmit
npm run deploy                   # build -> ../oyinlar/ (kalitsiz!)
```

Dvigatel testlari: `src/games/yuklama-jangi/engine/__tests__/`. Simulyatsiya: `npx tsx src/games/yuklama-jangi/sim/par.ts medium medium 100`.

## 7. Qaysi raqamlar sozlashni talab qilishi mumkin
`engine/config.ts`: `RULES.startCapital`, `voll`, `priceCap`, `outageProb`, `collapseShare`, `offerWeights`, stansiya `buyPrice`/`fixed`
(foyda 15–30% oralig'ida bo'lishi uchun asosiy richaglar), `ROUNDS[*].peak`. Har o'zgarishdan keyin `par.ts` bilan o'rindiq
balansi va foyda qayta tekshirilsin.
