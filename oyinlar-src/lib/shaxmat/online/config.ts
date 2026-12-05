// Onlayn rejim sozlamalari. Qiymatlar maxfiy emas (ochiq URL va bot nomi).
// Bot nomini `NEXT_PUBLIC_TG_BOT` orqali yoki shu yerda bering; bo'sh bo'lsa onlayn rejim
// «bot ulanmagan» deb ko'rsatiladi va o'yinning qolgan qismlari odatdagidek ishlaydi.
export const API_URL =
  process.env.NEXT_PUBLIC_CHESS_API ?? "https://fpwzxmkgcmkhcnowpehz.supabase.co/functions/v1/chess-api";

export const BOT_USERNAME = (process.env.NEXT_PUBLIC_TG_BOT ?? "").replace(/^@/, "");

export const POLL_MS = { waiting: 2000, theirTurn: 1500, myTurn: 4000, hidden: 15000 } as const;
