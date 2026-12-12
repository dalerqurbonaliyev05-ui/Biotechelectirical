// Telegram Mini App `initData` imzosini tekshirish (Web Crypto: Node 20+, Deno va brauzerda ishlaydi).
// Hujjat: https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app

export interface TgUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
}

export interface InitInfo {
  user: TgUser;
  /** `?startapp=` yoki bot havolasidagi parametr */
  startParam: string | null;
  authDate: number;
}

const enc = new TextEncoder();

async function hmac(key: Uint8Array, data: string): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey("raw", key as BufferSource, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(data)));
}

const toHex = (b: Uint8Array): string => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** Imzo to'g'ri va eskirmagan bo'lsa — foydalanuvchi ma'lumoti, aks holda null. */
export async function validateInitData(
  initData: string,
  botToken: string,
  opts: { maxAgeSec?: number; now?: number } = {},
): Promise<InitInfo | null> {
  if (!initData || !botToken) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) return null;
  params.delete("hash");
  const check = [...params.entries()]
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join("\n");
  const secret = await hmac(enc.encode("WebAppData"), botToken);
  const sig = toHex(await hmac(secret, check));
  if (!safeEqual(sig, hash.toLowerCase())) return null;

  const authDate = Number(params.get("auth_date"));
  const now = opts.now ?? Math.floor(Date.now() / 1000);
  if (!Number.isFinite(authDate) || now - authDate > (opts.maxAgeSec ?? 24 * 3600)) return null;

  try {
    const user = JSON.parse(params.get("user") ?? "") as TgUser;
    if (!user || typeof user.id !== "number") return null;
    return { user, startParam: params.get("start_param"), authDate };
  } catch {
    return null;
  }
}

export function displayName(u: TgUser): string {
  const n = [u.first_name, u.last_name].filter(Boolean).join(" ").trim();
  return (n || u.username || `Foydalanuvchi ${u.id}`).slice(0, 40);
}
