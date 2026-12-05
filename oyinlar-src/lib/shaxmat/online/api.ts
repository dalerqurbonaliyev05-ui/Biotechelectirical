// chess-api (Supabase Edge Function) mijozi. Har so'rovga Telegram initData qo'shiladi;
// server uni bot tokeni bilan tekshiradi. fetch inyeksiya qilinadi — sinov uchun.
import type { Color } from "../types";
import type { Room, RoomError } from "./room";

export type ApiError = RoomError | "unauthorized" | "conflict" | "network" | "server-error" | "server-not-configured" | "no-code";

export type Reply<T> = ({ ok: true } & T) | { ok: false; error: ApiError };
export type RoomReply = Reply<{ room: Room; me: Color | null }>;
export type MineReply = Reply<{ rooms: (Room & { me: Color | null })[] }>;

export interface ChessApi {
  create(options: { powerRules: boolean; extended: boolean }, color?: Color): Promise<RoomReply>;
  join(code: string): Promise<RoomReply>;
  get(code: string): Promise<RoomReply>;
  move(code: string, mv: { from: number; to: number; promo?: number }): Promise<RoomReply>;
  resign(code: string): Promise<RoomReply>;
  mine(): Promise<MineReply>;
}

export function createApi(cfg: { url: string; initData: () => string; fetch?: typeof fetch }): ChessApi {
  const f = cfg.fetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  async function call<T>(action: string, body: Record<string, unknown> = {}): Promise<Reply<T>> {
    try {
      const r = await f(cfg.url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, initData: cfg.initData(), ...body }),
      });
      const j = (await r.json()) as Reply<T>;
      if (j && typeof j === "object" && "ok" in j) return j;
      return { ok: false, error: "server-error" };
    } catch {
      return { ok: false, error: "network" };
    }
  }
  return {
    create: (options, color) => call("create", { options, ...(color ? { color } : {}) }),
    join: (code) => call("join", { code }),
    get: (code) => call("get", { code }),
    move: (code, move) => call("move", { code, move }),
    resign: (code) => call("resign", { code }),
    mine: () => call("mine"),
  };
}

const MESSAGES: Record<ApiError, string> = {
  "no-room": "Bunday xona topilmadi. Kodni tekshiring.",
  full: "Bu xonada ikkala o'yinchi bor.",
  "not-a-player": "Siz bu xonaning o'yinchisi emassiz.",
  waiting: "Raqib hali qo'shilmagan.",
  finished: "O'yin tugagan.",
  "not-your-turn": "Hozir sizning navbatingiz emas.",
  "illegal-move": "Bu yurish qoidaga to'g'ri kelmaydi.",
  "bad-request": "So'rov noto'g'ri.",
  unauthorized: "Telegram orqali tasdiqlanmadi. Mini App'ni qayta oching.",
  conflict: "Server band, qayta urinib ko'ring.",
  network: "Aloqa yo'q. Internetni tekshiring.",
  "server-error": "Serverda xatolik. Birozdan keyin urinib ko'ring.",
  "server-not-configured": "Onlayn server hali sozlanmagan.",
  "no-code": "Xona yaratib bo'lmadi, qayta urinib ko'ring.",
};

export const errorText = (e: ApiError): string => MESSAGES[e] ?? MESSAGES["server-error"];
