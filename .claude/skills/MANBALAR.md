# Loyihaga qo‘shilgan tashqi skillar

Har biri MIT litsenziyali, asl repodan o‘zgarishsiz nusxa (faqat test papkalari olib tashlangan).
Qo‘shishdan oldin qo‘lda tekshirildi: hook yo‘q, tarmoqqa yashirin yuborish yo‘q, kalit so‘ramaydi.

| Skill | Manba | Commit | Vazifasi |
|---|---|---|---|
| `rust-engineer` | github.com/Jeffallan/claude-skills (`plugin/skills/rust-engineer`) | 06f89ec | Rust dvigateli: xatolar (`Result`/`Option`), testlar, `cargo clippy`/`rustfmt` |
| `wasm` | github.com/TheBeardedBearSAS/claude-craft (`.claude/skills/wasm`) | 3faf6f4 | Rust → WebAssembly, Cloudflare Worker va brauzerga ulash |
| `ui-ux-pro-max` | github.com/nextlevelbuilder/ui-ux-pro-max-skill (`.claude/skills/ui-ux-pro-max`) | d638695 | Sayt, simulyatsiya va sotuv sahifalari dizayni (lokal Python skriptlar) |
| `playwright-skill` | github.com/lackeyjb/playwright-skill (`skills/playwright-skill`) | dd47a6a | Formalar va simulyatsiyani brauzerda avtomatik tekshirish (`npm run setup` bir marta) |

## Qo‘shilmaganlar va sababi

- `dev-browser` — `npm install -g` bilan global dastur o‘rnatadi; `playwright-skill` xuddi shu vazifani bajaradi.
- `planning-with-files` — har bir buyruqda (prompt, har tool chaqiruvi) ishga tushadigan shell hook’lari bor va
  lokal sessiya yozuvlarini o‘qiy oladi. Repoga qo‘yilsa, repo ochgan har kimda avtomatik ishlaydi.
- `superpowers` — skill emas, plagin (SessionStart hook bilan). Kerak bo‘lsa, Claude Code’da o‘zingiz
  `/plugin` orqali o‘rnatasiz; repoga qo‘yilmaydi.
- `agent-scan` (Snyk) — skill emas, buyruq qatori vositasi. Snyk akkaunti va `SNYK_TOKEN` kerak, skill matnlarini
  tahlil uchun Snyk serveriga yuboradi. O‘z kompyuteringizda ishlatish: `uvx snyk-agent-scan@latest`.

`.claude/` papkasi `.vercelignore` da — saytga joylanmaydi.
