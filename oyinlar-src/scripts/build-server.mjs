// Onlayn rejim server mantig'ini (dvigatel + xona + bot) bitta faylga yig'adi.
// Supabase Edge Functions (Deno) shu faylni import qiladi. Natija commit qilinadi.
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
await build({
  entryPoints: [path.join(root, "lib/shaxmat/online/server-entry.ts")],
  outfile: path.join(root, "../shaxmat-server/supabase/functions/_shared/shaxmat-core.js"),
  bundle: true,
  format: "esm",
  platform: "neutral",
  target: "es2022",
  minify: false,
  legalComments: "none",
  banner: { js: "// AVTOMATIK YIG'ILGAN — qo'lda tahrirlamang: cd oyinlar-src && npm run build:server" },
});
console.log("shaxmat-core.js yig'ildi");
