// Onlayn rejim sozlamalari. Qiymatlar maxfiy emas (ochiq URL va bot nomi).
// Bot username'i (@siz). `NEXT_PUBLIC_TG_BOT` bilan almashtirish mumkin; bo'sh bo'lsa «bot ulanmagan» deb ko'rsatiladi.
export const API_URL =
  process.env.NEXT_PUBLIC_CHESS_API ?? "https://fpwzxmkgcmkhcnowpehz.supabase.co/functions/v1/chess-api";

export const BOT_USERNAME = (process.env.NEXT_PUBLIC_TG_BOT ?? "energychessbot").replace(/^@/, "");

export const POLL_MS = { waiting: 2000, theirTurn: 1500, myTurn: 4000, hidden: 15000 } as const;
