# «Uy» V3 — VR Markaz va bitta uzluksiz VR sessiya (shox `uy/rooms-v2`, PR #68)

V2 ustiga qo‘shimcha. Qoidalar o‘zgarmaydi: `lab-v1` muzlatilgan (faqat `uy/vendor/lab-v1` nusxasida `UY-PATCH`), sxema JSON lari —
faqat o‘qish nusxasi, iyuu.uz/SmartEdu yo‘q, progress — faqat localStorage, tashqi 3D model/CDN yo‘q. MERGE QILINMAYDI.

## 1. Audit (V2 holati, 10 qator)

1. `/uy/` — 2D sahifa (header, yon panel) + bitta `View3D`; har xona — yangi `View3D` **va yangi WebGL renderer** (eskisi `forceContextLoss`).
2. VR — `VRRejim` har xonada yangi; xonalar orasida `kir({ otish: { uygoq, fsHaqiqiy } })` bilan VR holati uzatiladi (qayta kirish so‘ralmaydi),
   `otish` yo‘lida ruxsat/fullscreen qayta so‘ralmaydi — V3 kirish oqimi shundan foydalanadi (ruxsatlar bitta bosishda, VR 8 s dan keyin).
3. Dwell — `nazar.js` `Dwell` (1.2 s, qulf); sahna nishoni `userData.tur === 'uy'` → kalit `uy:<id>` (V2 patch); MENYU ishorasi `uy:` maqsadda bosilmaydi.
4. Nur — `View3D.tanlaNdc` `{ ...userData, uv }` qaytaradi: panel vidjeti UV dan topiladi (yangi `UY-PATCH`: `userData.vidjet(uv)`).
5. Dwell vaqti global (`vr.dwellVaqt`) — «Chiqish» tasdig‘i uchun 2 s kerak: `userData.dwellS(uv)` patch.
6. Zal — 21 eshikli xona (`type: hall`); V3 da `type: markaz` (sahna — panellar, gologramma), id `hall` saqlanadi (eshiklar/ochilish grafi o‘zgarmaydi).
7. `house.json` — 21 sxema xonasi (`lab-1…21`, layout bilan); kartalar uchun ma’lumot yo‘q → `ui` bloki.
8. Progress (`uy:progress:v1`) — xona: tugadi/ball/vaqt/xato/urinish; faoliyat (kunlar), yo‘nalish, maslahat, imtihon, sessiya yo‘q → kengaytiriladi.
9. Ovoz (`ovoz.js`, WebAudio) — eshik/xato/tugadi bor; hover/tanlash/to‘g‘ri qo‘shiladi.
10. Bundle: `uy/build/` (esbuild splitting): umumiy chunk ~1020 KB, GSAP 69.5 KB alohida.

## 2. Qarorlar

- **Bitta renderer** (`UY-PATCH o.renderer`): `/uy` da bitta `WebGLRenderer` (canvas) butun sessiya davomida; har xona o‘z sahnasini quradi,
  eski xona tozalanadi (geometriya/material/tekstura), renderer va kontekst qoladi. Canvas hodisalari `AbortController` bilan yechiladi.
- **VR ichida DOM yo‘q:** yangi UI — `uy/src/ui/PanelRenderer.js`: JSON spetsifikatsiya → Canvas 2D → `CanvasTexture` → egri panel (silindr bo‘lagi).
  Vidjet UV dan topiladi (sof `ui/vidjetlar.js`), dwell — o‘sha `Dwell` (kalit `uy:panel:<panel>:<vidjet>`), kontur — 3D chiziq, drawRange bilan.
- **Modal** (tasdiq, seans natijasi, pauza, tanaffus, usta): kamerani o‘rab turgan qora shar (nur boshqa narsaga tegmaydi) + markaziy panel.
- **SessionManager** (`uy/src/sessiya/`): kirish ekrani → ruxsatlar (bitta bosishda) → yuklash → «Telefonni qutiga soling» 8 s →
  VR → markazlash halqasi → markaz; pauza (`visibilitychange`), Android «orqaga» (`popstate`), 5 s autosave, tanaffus (15 daqiqa), chiqish.
- **Markaz** (`uy/src/markaz/`): old egri ekran (R = 2 m, ~110°), chap menyu (−55°), o‘ng natijalar (+55°), orqada «Chiqish», podiumda gologramma (4 guruh).
- **Kartalar** — `house.json` `ui` blokidan; `soon` — sxemasiz karta (`type: soon`, kirilmaydi).
- **Natijalar** — faqat `ProgressStore` (haqiqiy): backend talab qiladiganlar ko‘rsatilmaydi.

## 3. Eskiz nomlari ↔ haqiqiy sxemalar

| Eskiz nomi | Holat | Haqiqiy sxema (nom JSON dan) | Izoh |
|---|---|---|---|
| Shit yig‘ish | open | `uy-shiti-01` — «Uy shiti 1: hisoblagich, difavtomat, rozetka, yoritish va ventilyator» | nom to‘liq mos emas: uy shiti yig‘ish |
| Matorni potensiometr orqali ulash | soon | — | potensiometrli sxema yo‘q (`motor-13` — chastota o‘zgartirgich, boshqa) |
| Matorni avtomatik uzgich orqali ulash | open | `motor-01` — «Motor 1: to‘g‘ridan-to‘g‘ri ishga tushirish (DOL)» | avtomat + kontaktor; nom qisman mos |
| Elektr taqsimlash qutisi | open | `yoritish-01` — «Yoritish 1: bir klavishali kalit orqali lampani boshqarish» | taqsimlash qutisi bor; nom qisman mos |
| Transformator ulanishi | soon | — | sxema yo‘q |
| Oddiy zanjirlar | open | `yoritish-02` — «Yoritish 2: kuch avtomati (MCCB) va kalit orqali lampa» | eng oddiy zanjir (lab-1) |
| Quyosh elektr stansiyasi | soon | — | sxema yo‘q |

Karta sarlavhasi — har doim sxema JSON dagi nom (to‘qilmaydi). Gologramma guruhlari: Montaj xonasi (`yoritish`, `uy_shiti`),
Motor laboratoriyasi (`motorlar`, `olchash` — motor zanjirida o‘lchash), Rele himoyasi (`avtomatika` — taymerli rele boshqaruvi; to‘liq
«rele himoyasi» sxemasi yo‘q), Energiya manbalari (sxema yo‘q — faqat «Tez orada»: transformator, quyosh).

## 4. Qadamlar (har biri alohida commit)

1 audit · 2 PanelRenderer + vidjetlar + raycast/dwell · 3 SessionManager + kirish ekrani · 4 markaz sahnasi · 5 `ui` bloki, kartalar ·
6 xonalar ↔ markaz (fade, HUD, «Markazga qaytish») · 7 natijalar + seans yakuni · 8 Mashq/Imtihon, usta, ovozlar, tanaffus ·
9 `/uy/markaz-testi`, Playwright, PWA (`/uy/` doirasi), hujjat.
