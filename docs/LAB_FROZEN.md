# Laboratoriya muzlatildi — `lab-v1` → muzlatishdan chiqarildi (`lab-v2`)

> **2026-12-13, sayt egasining qarori:** laboratoriya muzlatishdan chiqarildi (`lab-v2`) — telefon, to‘liq ekran va sxema
> yig‘ish qulayligi tuzatishlari uchun. `scripts/check-lab-frozen.mjs` endi faqat eski trenajorlarni («Vositalar») tekshiradi.
> «Uy» bo‘limi avvalgidek `lab-v1` nusxasida ishlaydi (`uy/vendor/lab-v1`, `uy/schemes`): laboratoriyadagi o‘zgarishlar unga
> avtomatik o‘tmaydi. Quyidagi matn tarixiy (lab-v1 davri).


| | |
|---|---|
| Teg | `lab-v1` (annotatsiyali: «Laboratoriya muzlatildi») |
| Commit | `113313467adf3db91b2d3fc07000e50014eb1f75` — `Merge #66: VR — barcha katalog sxemalari (21) VR rejimida` |
| Holat | Katalogdagi 21 sxemaning hammasi 2D, 3D va VR bilan ulangan (`laboratoriya/schemes/*.json` da `"vr"`) |

## Qoida

**`lab-v1` dan keyin pastdagi yo‘llarga o‘zgartirish kiritilmaydi** — na tuzatish, na refaktor, na import yo‘llari.
Yangi bo‘limlar (masalan «Uy», `uy/`) laboratoriyadan import qilmaydi: kerakli kod `uy/vendor/lab-v1/` ga nusxa olinadi
(manba commit README da), sxema JSON'lari `scripts/sync-lab-schemes.mjs` bilan faqat o‘qish uchun nusxalanadi.
Laboratoriyani o‘zgartirish kerak bo‘lsa — sayt egasining alohida qarori bilan, yangi teg (`lab-v2`) va shu hujjat yangilanadi.

## Muzlatilgan yo‘llar

- `laboratoriya/` — kod (`engine/`, `elements/`), sxemalar, `vendor/`, `tools/`, sahifalar, `lab.css`
- `laboratoriya.html`, `laborat/`
- `vr-test.html`
- `tests/laboratoriya/`
- `docs/vr-audit.md`, `docs/vr-pult-spec.md`, `docs/vr-reja.md`, `docs/vr-unumdorlik-byudjeti.md`,
  `docs/vr-barcha-sxemalar-audit.md`, `docs/vr-barcha-sxemalar-hisobot.md`
- Eski trenajorlar: `shit-montaji/`, `avtomat-yigish/`, `chastota-yigish/`, `reversiv-yuritma/`, `uy-elektr-shiti/`,
  `podstansiya-simulyatori/`, `transformator-yigish/`

Ro‘yxatning manbasi — `scripts/check-lab-frozen.mjs` (`MUZLATILGAN`).

## Tekshirish

```
node scripts/check-lab-frozen.mjs
```

lab-v1 → HEAD commit'lari va ishchi daraxtdagi o‘zgarishlar (kuzatilmagan fayllar ham) tekshiriladi; o‘zgarish bo‘lsa — exit 1.
Ulangan: `cd uy/tools && npm test` (birinchi qadam) va GitHub Actions `.github/workflows/uy-test.yml`.
Teg olinmagan muhitda skript yuqoridagi commit bo‘yicha tekshiradi.

## Teg holati

Teg lokal yaratilgan. Bu sessiyadan GitHub'ga teg push qilish proksi siyosati bilan taqiqlangan (git push ham, API ham),
shuning uchun uni sayt egasi bir marta push qiladi:

```
git fetch origin && git tag -a lab-v1 -m "Laboratoriya muzlatildi" 113313467adf3db91b2d3fc07000e50014eb1f75 && git push origin lab-v1
```

(yoki GitHub → Releases → «Draft a new release» → teg `lab-v1`, target — yuqoridagi commit).
