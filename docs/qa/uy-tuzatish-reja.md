# /uy QA topilmalarini tuzatish — reja

Asos: `docs/qa/uy-audit-hisobot.md`. Tarmoq: `claude/epic-planck-uhyy79` (sessiya faqat shu tarmoqqa push qiladi; yangi tarmoq ochilmadi) —
har tuzatish **alohida commit**: `fix(QA-xxx): …`. Merge qilinmaydi. Bu hujjat kod o‘zgartirmasdan yozildi.

## 1. Topilmalar jadvali (21 ta)

| ID | Og‘irlik | Fayl | Yiqiladigan sinov | Hajm | Qatlam | Reja |
|---|---|---|---|---|---|---|
| QA-001 | YUQORI | `uy/src/progress.js`, `main.js:496` | `02-progress` QA-001, QA-001b; e2e QA-001 | M | V1 | Batch 1 |
| QA-002 | O‘RTA | `progress.js:52,70` | (kod asosida; yangi sinov) | S | V1 | Batch 1 |
| QA-003 | O‘RTA | `progress.js:50`, `sozlamalar.js:37` | `02-progress` QA-003; e2e QA-003 | S | V1 | Batch 1 |
| QA-004 | O‘RTA | `progress.js:19–21,62` | `02-progress` QA-004, QA-004b | S | V1 | Batch 1 |
| QA-005 | PAST | `progress.js:119` `idKochir` | `02-progress` QA-005 | S | V1 | Batch 4 |
| QA-010 | PAST | `uy-reja.js:56` | `01-house` QA-010 | S | V1 | Batch 4 |
| QA-011 | PAST | `uy-reja.js:103`, `main.js:505` | `01-house` QA-011 + fuzz; e2e QA-011 | S | V1 | Batch 4 |
| QA-012 | PAST | `rooms/layout.js` | `01-house` QA-012 + fuzz | S | V2 | Batch 4 |
| QA-013 | PAST | `progress.js:81–100` | `02-progress` QA-013 | S | V1 | Batch 4 |
| QA-014 | PAST | `progress.js:81` | `02-progress` QA-014 | S | V1 | Batch 4 |
| QA-020 | O‘RTA | `vr-geometriya.js:78`, `vr.js:680` | `03-nazar-geometriya` QA-020 | M | **VR YADRO** | §6 (keyinga) |
| QA-021 | O‘RTA | `vr.js:97`, `vr-geometriya.js:24–37` | `03-nazar-geometriya` QA-021 | M | **VR YADRO** | §6 (keyinga) |
| QA-030 | PAST | `xona-yuklash.js`, `main.js:154` | e2e QA-030 | M | V1 | keyinga (M, xavfli: RoomLoader tartibi) |
| QA-031 | O‘RTA | `view3d.js:107` (xato xabari) | e2e QA-031 | M | V2/V3 | Batch 2 — `uy/src/main.js` tomonidan (view3d.js ga tegilmaydi, §3 ga qarang) |
| QA-040 | PAST | `vr.js:110`, `vr-konfig.js:92`, zal konfigi | e2e E1 (ogohlantirish) | S | V3 | Batch 4 (agar ma’lumot `uy/` da bo‘lsa) |
| QA-050 | PAST | `vr.js:567–581` | e2e QA-050 | S | **VR YADRO** | §6 |
| QA-051 | PAST | `vr.js:575–580` | e2e QA-051 | S | **VR YADRO** | §6 |
| QA-053 | O‘RTA | `rooms/topshiriq.js:26,49`, `main.js` | e2e QA-053 | M | V3 | Batch 2 |
| QA-061 | PAST | `SessionManager.js` `davomMumkin` | `04-sessiya` QA-061 | S | V3 | Batch 4 |
| QA-062 | O‘RTA | `SessionManager.js:11–36` | `04-sessiya` QA-062 | S | V3 | Batch 3 |
| QA-063 | PAST | `main.js:377,505` | (statik) | S | V1 | Batch 4 |

**Eslatma (promptdagi sonlar bilan farq):** hisobotda O‘RTA — 8 ta. Batch 1–2 da 5 tasi (002, 003, 004, 031, 053) tuzatiladi, **Batch 3 da faqat 3 ta qoladi** (020, 021, 062), shundan 020 va 021 VR YADRO → §6. Shuning uchun Batch 3 da amalda faqat **QA-062** tuzatiladi.

## 2. Qatlamlar va sinovlar (kod bo‘yicha)

- **V1** — `uy/house.json`, `uy-reja.js`, `xona-yuklash.js` (RoomLoader), `zal.js`, `progress.js`: **to‘liq** (birlik sinovlari `tests/uy/uy-reja|progress|xona-yuklash.test.mjs`, brauzer: `uy-oqim`, `xona-xotira`).
- **V2** — `uy/src/rooms/` (RoomBuilder, layout, yurish, topshiriq), GSAP `animatsiya.js`: **to‘liq** (`xonalar-v2.test.mjs`; brauzer `uy-xonalar` — 21 xonaning hammasi).
- **V3** — `markaz/`, `sessiya/`, `ui/`: **to‘liq** (`markaz.test.mjs`, `panel.test.mjs`, `sessiya.test.mjs`; brauzer `markaz-v3` — bitta uzluksiz sessiya, `uy-ikki-koz` — ikki ko‘z piksellari/HUD, `uy-sayqal` — kirish ekrani, ovoz, sifat darajalari).
- **Kalibrovka** — `/uy` ichida alohida modul/sinov **yo‘q** (`uy/src` da topilmadi). VR diagonal/IPD sozlamasi faqat `uy/vendor/lab-v1/engine/vr.js` da (VR YADRO). `docs/` da faqat eslatmalar.
- **Qisman:** `uy-sayqal` brauzer sinovi faqat zal va 1-xonani ko‘radi; `xona-xotira` faqat zal ↔ 1-xona; `uy-oqim` faqat lab-1 → lab-2.

## 3. VR YADRO bilan to‘qnashuv va QA-031 qarori

`view3d.js` (VR YADRO, kalibrovka bilan o‘zgaradi) `webglcontextlost` tinglovchisini va `kontekstYoq` bayrog‘ini boshqaradi. QA-031 ni **`view3d.js` ni o‘zgartirmasdan**, `uy/src/main.js` (xonaQur) da `webglcontextrestored` tinglovchisi bilan hal qilish rejalashtirilgan: three.js renderer kontekstni o‘zi qayta tiklaydi; biz bayroq va xabarni tozalab chizishni davom ettiramiz va tiklanmasa «Qayta yuklash» tugmasini ko‘rsatamiz. Agar shu yo‘l ishlamasa — QA-031 §6 ga ko‘chiriladi.

## 4. 1.5-talab: `unlockAll`

`house.json` yuqori darajasida `"unlockAll": true`; `?ochiq=0|1` URL parametri bilan vaqtincha almashtiriladi. `unlock` maydonlari va validator o‘zgarmaydi.
