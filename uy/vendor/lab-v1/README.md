# Laboratoriya nusxasi — `lab-v1`

Manba: teg `lab-v1`, commit `113313467adf3db91b2d3fc07000e50014eb1f75` (Merge #66), papka `laboratoriya/`.
«Uy» bo‘limi laboratoriyadan **import qilmaydi** — kerakli kod shu nusxadan olinadi (`docs/LAB_FROZEN.md`, `docs/uy-arxitektura.md`).

- Fayllar ro‘yxati va o‘zgartirilganlari: `nusxa.json`. O‘zgartirilmagan har fayl lab-v1 bilan bayt-bayt bir xil
  (`tests/uy/snapshot.test.mjs`).
- O‘zgartirish faqat uy ehtiyoji uchun, minimal, har biri kodda `UY-PATCH` izohi bilan (pastdagi ro‘yxat).
- Olinmagan: `engine/uch.min.js`, `uch.min.json`, `uch-kirish.js` (uy o‘zi yig‘adi), `view2d.js`, `sahifa.js` (kerak emas).

## UY-PATCH ro‘yxati

| Fayl | O‘zgartirish | Sabab |
|---|---|---|
| `engine/i18n.js` | `lugatQosh()` eksporti | uy matnlarini qo‘shish |
| `engine/state.js` | localStorage kalitlari `uy:lab-natijalar`, `uy:qoralama:<id>` | laboratoriya natijalari/qoralamasiga tegmaslik |
| `engine/view3d.js` | `constructor(root, lab, o)`: eshiklar (`eshiklarQur`, `eshikChiz`, `eshikYangila`), zal progress paneli, `eshik:<xona>` stansiyalari va `fokusNuqta`, bosish (`markazniBos`, sichqoncha), to‘liq `yoqot()` (geometriya/material/tekstura, `forceContextLoss`, DOM) | xonalar orasida o‘tish, xotira sizmasin |
| `engine/view3d.js` (v2) | `o.sahna` (lab `xonaQur` o‘rniga RoomBuilder xonasi), `o.xona`, `o.kamera`, `o.sifat`, `o.avtoMoslash` (avto qurilmalar uy shitiga), `o.eshikJoylar` (janub devori), `o.kadrOldi` (GSAP — bitta render sikli), `o.yoqotishda` | «Uy» v2 xonalari (`uy/src/rooms/`) |
| `engine/vr.js` | `kir({ otish })` / `chiq({ otish })` — VR holati (ekran uyg‘oqligi, to‘liq ekran) yangi xonaga uzatiladi; eshikka nazar (`bosKaliti`); menyuda `amallar.boshqa(k)` | VR da xona almashtirish foydalanuvchi bosishisiz |

`o` berilmasa (`new View3D(root, lab)`), `kir()` / `chiq()` argumentsiz — xulq lab-v1 bilan bir xil.
| `engine/vr.js` (v2/v3) | `bosKaliti`: `tur: 'uy'` nishonlar (`uy:<id>`), panel vidjeti UV dan (`uy:panel:<panel>:<vidjet>`), `dwellYoq`; MENYU ishorasi `uy:` maqsadda bosilmaydi; vidjetning o‘z dwell vaqti (`userData.dwellS`) | «Uy» V2 yurish, V3 VR panellari |
| `engine/view3d.js` (v3) | `o.renderer` — sessiya davomida bitta umumiy WebGLRenderer (yoqot() uni yo‘qotmaydi), canvas hodisalari `AbortController` bilan; PMREM muhit RT va `RoomEnvironment` geometriyalari to‘liq dispose | «Uy» V3 uzluksiz VR sessiya, xotira sizmasin |
