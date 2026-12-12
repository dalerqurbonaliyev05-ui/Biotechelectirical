# Dvigatel yadrosi — Rust → WebAssembly

Hisoblagich anomaliyalari dvigatelining eng ko'p takrorlanadigan hisoblari Rust'da:

| Modul | Nima qiladi | JS'dagi juftligi |
|---|---|---|
| `src/events.rs` | Quvvatdagi pog'onali sakrashlar: qurilma yoqildi/o'chdi, ishga tushish cho'qqisi | `hisoblagich/engine/events.js` |
| `src/stat.rs` | Median, MAD, Theil–Sen (chetga chiqishlarga chidamli statistika) | `engine/util.js` |
| `src/risk.rs` | Xavf bali 0–100 va daraja (yashil / sariq / qizil) | `engine/risk.js` |

Natija bitta `hisoblagich/engine/dvigatel.wasm` (≈ 28 KB, tashqi kutubxonasiz). Uni `hisoblagich/engine/wasm.js`
yuklaydi — brauzerda ham, Cloudflare Worker'da ham.

**Holat:** JS dvigateli asosiy bo'lib qoladi. WASM bilan natija aynan bir xil (`tests/hisoblagich/wasm.test.mjs`:
bir sutkalik va nosozlikli ma'lumotda har bir sakrash solishtiriladi). Bir haftalik 5 s ma'lumotda (120 960 o'qish)
sakrashlarni topish: JS ≈ 4.6 ms, WASM ≈ 3.0 ms (shu kompyuterda o'lchangan).

## Yig'ish

```
rustup target add wasm32-unknown-unknown   # bir marta
./yig.sh                                   # cargo test + release WASM + saytga nusxa
```

Sayt build'siz deploy qilinadi, shuning uchun yig'ilgan `.wasm` commit qilinadi.
