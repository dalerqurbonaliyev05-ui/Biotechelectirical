# «Uy» xonalari v2 — reja (shox `uy/rooms-v2`)

## Audit: nima bor (main @ 1487262, Merge #67)

1. `/uy/` — `uy/index.html` + bitta yig‘ilgan `uy/uy.min.js` (esbuild, safari14.1, importmap yo‘q); manba `uy/src/` (= topshiriqdagi `src/uy`).
2. `uy/house.json` — zal + 21 sxema xonasi (id = sxema id), qiyinlik/guruh tartibida, `unlock` zanjiri; validatsiya `uy/src/uy-reja.js`, `scripts/validate-house.mjs`.
3. Xona turlari reestri `uy/src/xona-turlari.js` (`hall`, `scheme`) — yangi tur bitta joyda.
4. `RoomLoader` (`uy/src/xona-yuklash.js`) — bir vaqtda bitta xona, to‘liq tozalash, VR holati (`kir/chiq({ otish })`) uzatiladi.
5. `ProgressStore` (`uy/src/progress.js`) — localStorage `uy:progress:v1`, buzuq qiymatda tiklash.
6. 3D/VR — `uy/vendor/lab-v1/` (lab-v1 nusxasi, `UY-PATCH` lar `nusxa.json` da): View3D o‘z xonasini (`xonaQur`) va yorug‘ligini quradi,
   avto sxemada qurilmalar shitga 2D tartibda (`view3d-avto.js`), simlar yo‘li `avto.shit`/`map2d` ga bog‘liq.
7. VR runtime (lab-v1): yostiq distortsiya, IPD, linza o‘qi, nazar `Dwell` (1.2 s), MENYU/chiplar, panel, C maslahati, eshik dwell.
8. Zal — 21 eshik (holat, «Avval: …»), progress paneli; sxema xonasida eshiklar o‘ng devorda.
9. Sinovlar: `cd uy/tools && npm test` (lab-frozen, house, sxemalar, 192 birlik), e2e: oqim, 21 xona, xotira, sayqal, ikki ko‘z.
10. GSAP repoda yo‘q (root'da `package.json` yo‘q; `uy/tools/package.json` da faqat esbuild).

## Qarorlar

- **GSAP** `uy/tools/` ga o‘rnatiladi (root'ga `package.json` qo‘yish Vercel'ning statik deployini o‘zgartirishi mumkin — arxitektura
  hujjatidagi sabab). Faqat `uy/src/` dinamik `import('gsap')` qiladi; esbuild `splitting` bilan alohida chunk (`uy/build/`), lab bundle'ga tegmaydi.
- **RoomBuilder** (`uy/src/rooms/`): `layout` obyektidan protsedura bilan xona (Box/Plane/Cylinder), bitta canvas-atlas, birlashtirilgan
  mesh'lar (vertex rang, 1 material/daraja). Nusxadagi View3D ga `UY-PATCH`: `o.sahna` (lab xonasi o‘rniga RoomBuilder), `o.avtoMoslash`
  (avto qurilmalar layout shitiga 1.6×; shitdan tashqaridagi hamma qurilma — lampa, kalit, rozetka, motor — shit yonidagi
  **stendga**: tepada yoritish, o‘rtada kalit/rozetka, pastda polkada motorlar; `shit-joylash.js stendJoylash`, RoomBuilder `uyStend` ni chizadi;
  menyudan tanlanganda kamera qurilmaga yaqinlashadi — `joy.fokus`; nusxada `UY-PATCH`: `view3d-avto.js avtoModel` `j.model`, `view3d.js fokusNuqta` `j.fokus`), `o.sifat`, `o.kadrOldi` (bitta render sikli), `tur: 'uy'` nishonlar, eshik joylari.
- **Koordinata:** layout X (0…W) → sahna `x = X − W/2`, Z → `z`; shimol devori `z = 0` (lab shiti ham shu tekislikda).
- **Yurish:** stansiya grafi layoutda; pol halqasiga dwell (mavjud `Dwell`, `tur: 'uy'`) → GSAP glide rig'ni siljitadi, kamera rig pozitsiyasiga
  bog‘lanadi (VR runtime kamerani dunyo koordinatasida ishlatadi — parent qilinmaydi). GSAP `View3D.kadr` ichidan qo‘lda tiklanadi
  (`gsap.ticker` o‘chiriladi, `lagSmoothing(0)`).
- **Xonalar:** `house.json` ga `layout` (preset yoki inline); 1-xona `lab-1` = eng oddiy sxema (yoritish-02: avtomat + kalit + lampa).
- **Sifat:** past/orta/yuqori (past — Lambert/Basic, soya yo‘q, atlas 512²), avto pasaytirish (3 s FPS < 24), qo‘lda tugma.
- **Yorug‘ mavzu** (egasi talabi: «qorong‘u ranglar emas, yorqinroq»): layout `palitra` — devor `#A9B7C4`/`devorOch #EEF1F4`, pol `pol`,
  shift `shift` (yangi kalitlar), fon = `devorOch`; VR panellar (`ui/PanelRenderer.js RANG`) — och fon, to‘q matn; aksent ranglar matnda
  to‘qroq soyada (`matnRang`). Zal (markaz) — och devor/pol, och gologramma yorliqlari. DOM — `body.oq` (lab-v1 oq mavzusi);
  sanoq va parda qora qoladi (telefon qutida — ko‘z qamashmasin). `grafit/aksent/hud` o‘zgarmagan (matn va urg‘u ranglari).
- **Real (hajmli) qurilmalar** (egasi talabi: «rasm yopishtirilgandek emas, realga yaqin»): `uy/src/rooms/real-qurilma.js`
  View3D `o.realModel` hook'i orqali (nusxada `UY-PATCH`: `view3d-avto.js avtoModel` → `realModel`, `view3d.js statikniBirlashtir` →
  `m.statikQism`). Shit/stend qurilmasi 2D rasm o‘rniga hajmli quriladi: DIN modul profili (yelka + old panel), vintli klemma
  quduqlari (qisqich + krest vint), avtomat dastagi va holat oynasi, kontaktor yakori, issiqlik relesining ko‘k tok diski va
  TEST/RESET, 22 mm tugmalar (xrom halqa, avariya — sariq fonda qo‘ziqorin), signal linzalari (yonganda nur sochadi), hisoblagich
  LCD, analog strelka, VFD displeyi, radio pult, suzgich baki, motor — quyma korpus, qovurg‘alar, ventilyator qopqog‘i, klemma
  qutisi, pasport, val/mufta. Ranglar: modul — oq-kulrang (RAL 9003 ga yaqin), kirish klemmalari — L1 sariq / L2 yashil / L3 qizil
  (2D bilan bir xil), N ko‘k, PE sariq-yashil; kabel tomirlari IEC 60445 (jigarrang/qora/kulrang/ko‘k/sariq-yashil).
  Klemma joylari, amallar (`data-amal` → uv) va VR stansiyalari 2D rasmi bilan bir xil (o‘lchov `naqsh()` dan). Bosma yozuvlar —
  har qurilmaga bitta zich atlas, statik qismlar vertex-rang bilan birlashadi (draw call). `?real=0` — eski naqsh modellari (A/B).

## Qadamlar (har biri alohida commit)

1 audit/reja · 2 GSAP · 3 RoomBuilder + `lab-standard` · 4 shitni sxemadan to‘ldirish · 5 stansiya grafi, rig, glide, dwell halqa, sozlamalar ·
6 layout variantlari + barcha xonalar · 7 eshik/zal/progress · 8 `/uy/yurish-testi` · 9 sinovlar, hujjat, PR.
