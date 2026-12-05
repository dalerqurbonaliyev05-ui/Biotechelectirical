import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { handleUpdate, type BotEnv } from "../online/bot";
import {
  colorOfUser,
  createRoom,
  isRoomCode,
  joinRoom,
  lastState,
  makeMove,
  newRoomCode,
  normalizeCode,
  resignRoom,
  sanitizeOptions,
  type Room,
} from "../online/room";
import { validateInitData } from "../online/telegram";
import { parseSq } from "../board";

const TOKEN = "123456:TEST-TOKEN";

function sign(fields: Record<string, string>, token = TOKEN): string {
  const check = Object.entries(fields)
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join("\n");
  const secret = createHmac("sha256", "WebAppData").update(token).digest();
  const hash = createHmac("sha256", secret).update(check).digest("hex");
  return new URLSearchParams({ ...fields, hash }).toString();
}

const now = 1_800_000_000;
const user = JSON.stringify({ id: 42, first_name: "Ali", username: "ali" });

describe("Telegram initData", () => {
  it("to'g'ri imzoni qabul qiladi", async () => {
    const d = sign({ auth_date: String(now), user, query_id: "AAA", start_param: "ABC234" });
    const r = await validateInitData(d, TOKEN, { now });
    expect(r?.user.id).toBe(42);
    expect(r?.startParam).toBe("ABC234");
  });
  it("noto'g'ri token yoki o'zgartirilgan ma'lumotni rad etadi", async () => {
    const d = sign({ auth_date: String(now), user });
    expect(await validateInitData(d, "1:BOSHQA", { now })).toBeNull();
    const forged = d.replace("Ali", "Vali");
    expect(await validateInitData(forged, TOKEN, { now })).toBeNull();
    expect(await validateInitData("hash=abc", TOKEN, { now })).toBeNull();
    expect(await validateInitData("", TOKEN, { now })).toBeNull();
  });
  it("eskirgan ma'lumotni rad etadi", async () => {
    const d = sign({ auth_date: String(now - 3 * 24 * 3600), user });
    expect(await validateInitData(d, TOKEN, { now })).toBeNull();
    expect(await validateInitData(d, TOKEN, { now, maxAgeSec: 7 * 24 * 3600 })).not.toBeNull();
  });
});

const sqm = (a: string, b: string) => ({ from: parseSq(a), to: parseSq(b) });

describe("onlayn xona", () => {
  const A = { id: 1, name: "A" };
  const B = { id: 2, name: "B" };
  const C = { id: 3, name: "C" };

  const started = (): Room => {
    const r = createRoom("ABC234", sanitizeOptions({}), A, "w");
    const j = joinRoom(r, B);
    if (!j.ok) throw new Error("join");
    return j.room;
  };

  it("kod formati", () => {
    for (let i = 0; i < 50; i++) expect(isRoomCode(newRoomCode())).toBe(true);
    expect(normalizeCode(" abc234 ")).toBe("ABC234");
    expect(normalizeCode("ABC0O1")).toBeNull();
    expect(normalizeCode(5)).toBeNull();
  });

  it("qo'shilish: bo'sh o'rin, takroriy kirish, to'la xona", () => {
    const r = createRoom("ABC234", sanitizeOptions({}), A, "b");
    expect(r.status).toBe("waiting");
    const j = joinRoom(r, B);
    expect(j.ok && j.room.white?.id).toBe(2);
    expect(j.ok && j.room.status).toBe("playing");
    if (!j.ok) return;
    const again = joinRoom(j.room, A);
    expect(again.ok && again.room.version).toBe(j.room.version);
    expect(joinRoom(j.room, C)).toEqual({ ok: false, error: "full" });
  });

  it("yurishlar dvigatel bilan tekshiriladi", () => {
    let r = started();
    expect(colorOfUser(r, 1)).toBe("w");
    expect(makeMove(r, 2, sqm("e7", "e5"))).toEqual({ ok: false, error: "not-your-turn" });
    expect(makeMove(r, 3, sqm("e2", "e4"))).toEqual({ ok: false, error: "not-a-player" });
    expect(makeMove(r, 1, sqm("e2", "e5"))).toEqual({ ok: false, error: "illegal-move" });
    const m = makeMove(r, 1, sqm("e2", "e4"));
    expect(m.ok).toBe(true);
    if (!m.ok) return;
    r = m.room;
    expect(r.version).toBe(2);
    expect(r.moves).toHaveLength(1);
    expect(lastState(r).turn).toBe("b");
    expect(makeMove(r, 1, sqm("d2", "d4"))).toEqual({ ok: false, error: "not-your-turn" });
  });

  it("kutayotgan xonada yurib bo'lmaydi", () => {
    const r = createRoom("ABC234", sanitizeOptions({}), A, "w");
    expect(makeMove(r, 1, sqm("e2", "e4"))).toEqual({ ok: false, error: "waiting" });
  });

  it("taslim va tugagan o'yin", () => {
    const r = started();
    const s = resignRoom(r, 1);
    expect(s.ok && s.room.result).toEqual({ winner: "b", reason: "resign" });
    if (!s.ok) return;
    expect(s.room.status).toBe("finished");
    expect(makeMove(s.room, 2, sqm("e7", "e5"))).toEqual({ ok: false, error: "finished" });
    expect(resignRoom(s.room, 2)).toEqual({ ok: false, error: "finished" });
  });

  it("o'yin yakuni (Blackout/mat) holatni finished qiladi", () => {
    // Ahmoqlar matni: 1.f3 e5 2.g4 Qh4# — mat = Blackout
    let r = started();
    const line: [number, string, string][] = [
      [1, "f2", "f3"],
      [2, "e7", "e5"],
      [1, "g2", "g4"],
      [2, "d8", "h4"],
    ];
    for (const [uid, a, b] of line) {
      const m = makeMove(r, uid, sqm(a, b));
      expect(m.ok).toBe(true);
      if (m.ok) r = m.room;
    }
    expect(r.status).toBe("finished");
    expect(r.result?.winner).toBe("b");
  });
});

describe("bot", () => {
  const env: BotEnv = { botUsername: "energyvibe_bot", appUrl: "https://example.test/oyinlar/energetika-shaxmati/" };
  const from = { id: 7, first_name: "Vali" };
  const upd = (text: string, type = "private") => ({ message: { chat: { id: 7, type }, from, text } });

  it("/start — web_app tugmasi", async () => {
    const calls = await handleUpdate(upd("/start"), env, { saveRoom: async () => true });
    expect(calls).toHaveLength(1);
    const kb = (calls[0].body.reply_markup as { inline_keyboard: { web_app?: { url: string } }[][] }).inline_keyboard;
    expect(kb[0][0].web_app?.url).toBe(env.appUrl);
  });

  it("/start KOD — xonaga qo'shilish havolasi", async () => {
    const calls = await handleUpdate(upd("/start abc234"), env, { saveRoom: async () => true });
    const kb = (calls[0].body.reply_markup as { inline_keyboard: { web_app?: { url: string } }[][] }).inline_keyboard;
    expect(kb[0][0].web_app?.url).toBe(`${env.appUrl}?room=ABC234`);
  });

  it("/new — xona saqlanadi, kod to'qnashsa qayta urinadi", async () => {
    const saved: Room[] = [];
    let n = 0;
    const calls = await handleUpdate(upd("/new@energyvibe_bot"), env, {
      saveRoom: async (r) => {
        if (n++ === 0) return false; // birinchi kod band
        saved.push(r);
        return true;
      },
    });
    expect(saved).toHaveLength(1);
    expect(saved[0].status).toBe("waiting");
    expect([saved[0].white?.id, saved[0].black?.id]).toContain(7);
    expect(String(calls[0].body.text)).toContain(`https://t.me/energyvibe_bot?start=${saved[0].code}`);
  });

  it("guruh yoki bo'sh xabarlarga javob bermaydi", async () => {
    expect(await handleUpdate(upd("/start", "group"), env, { saveRoom: async () => true })).toEqual([]);
    expect(await handleUpdate({}, env, { saveRoom: async () => true })).toEqual([]);
  });
});
