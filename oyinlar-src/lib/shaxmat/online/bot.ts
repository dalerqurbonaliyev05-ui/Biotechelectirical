// Telegram bot: buyruqlarga javob mazmuni (sof mantiq). Haqiqiy so'rovlarni Edge Function yuboradi.
import { displayName, type TgUser } from "./telegram";
import { createRoom, newRoomCode, normalizeCode, sanitizeOptions, type Room } from "./room";
import { DEFAULT_TIME, RATING } from "./rating";
import type { Color } from "../types";

/** Reyting jadvalidagi o'yinchi */
export interface PlayerStats {
  id: number;
  name: string;
  rating: number;
  games: number;
  wins: number;
  losses: number;
  draws: number;
}

export interface TgUpdate {
  message?: {
    chat: { id: number; type: string };
    from?: TgUser;
    text?: string;
  };
}

/** Telegram Bot API chaqiruvi */
export interface TgCall {
  method: "sendMessage";
  body: Record<string, unknown>;
}

export interface BotEnv {
  /** @ belgisisiz */
  botUsername: string;
  /** Mini App sahifasi, masalan https://www.energyvibe.uz/oyinlar/energetika-shaxmati/ */
  appUrl: string;
}

export interface BotIo {
  /** Yangi xonani saqlaydi (kod to'qnashsa — qayta urinadi) */
  saveRoom(room: Room): Promise<boolean>;
  /** O'yinchi statistikasi (hali o'ynamagan bo'lsa null) */
  player?(id: number): Promise<PlayerStats | null>;
  /** Eng yuqori reytingli o'yinchilar va o'yinchining o'rni */
  top?(limit: number): Promise<PlayerStats[]>;
  rank?(rating: number): Promise<number>;
  rand?: () => number;
}

const RULES_TEXT =
  "⚡ Energetika shaxmati — klassik shaxmat, lekin figuralar energetika tarmog'ida.\n\n" +
  "• Figura faqat generatorga (IES/AES, Quyosh/Shamol) ulangan bo'lsagina yuradi.\n" +
  "• Raqib Dispetcherini o'chiring (Blackout) yoki 40 yurishdan keyin ko'proq iste'molchini ta'minlang.\n\n" +
  "To'liq qoidalar o'yin ichidagi «Qoidalar» tugmasida.";

const HELP_TEXT =
  "Buyruqlar:\n" +
  "/new — do'st bilan onlayn o'yin (xona yaratiladi)\n" +
  "/oyin — o'yinni ochish\n" +
  "/reyting — reytingingiz va eng kuchli o'yinchilar\n" +
  "/qoidalar — qisqa qoidalar";

const RATING_RULES =
  `Reyting ${RATING.start} dan boshlanadi (${RATING.min}–${RATING.max}). Onlayn g'alaba +${RATING.win.low}, mag'lubiyat −${RATING.loss.low}; ` +
  `${RATING.highFrom} va undan yuqorida: +${RATING.win.high} / −${RATING.loss.high}. ` +
  `Durang taklif qilgan −${RATING.drawOfferPenalty}, o'yindan chiqib ketib vaqti tugagan — mag'lubiyat va yana −${RATING.leftPenalty}.`;

const webAppButton = (text: string, url: string) => ({ text, web_app: { url } });

export function appLink(env: BotEnv, code?: string): string {
  return code ? `${env.appUrl}?room=${encodeURIComponent(code)}` : env.appUrl;
}

export function inviteLink(env: BotEnv, code: string): string {
  return `https://t.me/${env.botUsername}?start=${code}`;
}

function parseCommand(text: string): { cmd: string; arg: string } {
  const m = /^\/([a-zA-Z_]+)(?:@\w+)?(?:\s+(.*))?$/.exec(text.trim());
  if (!m) return { cmd: "", arg: "" };
  return { cmd: m[1].toLowerCase(), arg: (m[2] ?? "").trim() };
}

export async function handleUpdate(update: TgUpdate, env: BotEnv, io: BotIo): Promise<TgCall[]> {
  const msg = update.message;
  if (!msg || !msg.text || !msg.from || msg.chat.type !== "private") return [];
  const chatId = msg.chat.id;
  const reply = (text: string, keyboard?: unknown[][]): TgCall => ({
    method: "sendMessage",
    body: {
      chat_id: chatId,
      text,
      ...(keyboard ? { reply_markup: { inline_keyboard: keyboard } } : {}),
      link_preview_options: { is_disabled: true },
    },
  });

  const { cmd, arg } = parseCommand(msg.text);

  if (cmd === "start") {
    const code = normalizeCode(arg);
    if (code) {
      return [
        reply(`Siz ${code} xonasiga taklif qilindingiz. O'yinni ochish uchun tugmani bosing.`, [
          [webAppButton("♟ O'yinga qo'shilish", appLink(env, code))],
        ]),
      ];
    }
    return [
      reply(`Salom, ${displayName(msg.from)}!\n\n${RULES_TEXT}\n\n${HELP_TEXT}`, [
        [webAppButton("⚡ O'yinni ochish", appLink(env))],
      ]),
    ];
  }

  if (cmd === "new") {
    const rand = io.rand ?? Math.random;
    const color: Color = rand() < 0.5 ? "w" : "b";
    let room: Room | null = null;
    for (let i = 0; i < 5 && !room; i++) {
      const candidate = createRoom(
        newRoomCode(rand),
        sanitizeOptions({ powerRules: true, extended: false }),
        { id: msg.from.id, name: displayName(msg.from) },
        color,
        DEFAULT_TIME,
      );
      if (await io.saveRoom(candidate)) room = candidate;
    }
    if (!room) return [reply("Xona yaratib bo'lmadi, birozdan keyin qayta urinib ko'ring.")];
    const link = inviteLink(env, room.code);
    const side = color === "w" ? "Janub (birinchi yuradi)" : "Shimol";
    return [
      reply(
        `Xona ${room.code} tayyor. Siz — ${side} tarmog'i, soat ${DEFAULT_TIME} daqiqa.\n\nDo'stingizga havolani yuboring: ${link}`,
        [
          [webAppButton("♟ O'yinni ochish", appLink(env, room.code))],
          [
            {
              text: "📨 Do'stga yuborish",
              url: `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent("Energetika shaxmatida o'ynaymizmi? ⚡")}`,
            },
          ],
        ],
      ),
    ];
  }

  if (cmd === "oyin" || cmd === "play") {
    return [reply("O'yinni ochish:", [[webAppButton("⚡ Energetika shaxmati", appLink(env))]])];
  }
  if (cmd === "qoidalar" || cmd === "rules") return [reply(`${RULES_TEXT}\n\n🏆 ${RATING_RULES}`)];
  if (cmd === "reyting" || cmd === "rating" || cmd === "top") {
    if (!io.player || !io.top) return [reply("Reyting hozircha mavjud emas.")];
    const [me, top] = await Promise.all([io.player(msg.from.id), io.top(10)]);
    const lines = top.map((p, i) => `${i + 1}. ${p.name} — ${p.rating}`);
    let mine: string;
    if (me && me.games > 0) {
      const place = io.rank ? await io.rank(me.rating) : null;
      mine =
        `Sizning reytingingiz: ${me.rating}${place ? ` (${place}-o'rin)` : ""}\n` +
        `O'yinlar: ${me.games} · g'alaba ${me.wins} · mag'lubiyat ${me.losses} · durang ${me.draws}`;
    } else mine = `Sizning reytingingiz: ${RATING.start} (hali reytingli o'yin yo'q)`;
    return [
      reply(`🏆 ${mine}\n\n${lines.length ? `Eng kuchli o'yinchilar:\n${lines.join("\n")}` : "Hali reytingli o'yinlar yo'q."}\n\n${RATING_RULES}`, [
        [webAppButton("⚡ O'ynash", appLink(env))],
      ]),
    ];
  }
  return [reply(HELP_TEXT)];
}
