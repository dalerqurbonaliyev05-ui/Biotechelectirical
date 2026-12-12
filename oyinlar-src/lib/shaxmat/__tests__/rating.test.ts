import { describe, expect, it } from "vitest";
import { parseSq } from "../board";
import {
  AWAY_MS,
  acceptDraw,
  createRoom,
  declineDraw,
  joinRoom,
  makeMove,
  offerDraw,
  resignRoom,
  sanitizeOptions,
  settleClock,
  timeLeft,
  type Room,
} from "../online/room";
import { changeText, nextRating, ratingDelta, ratingEvents, RATING, sanitizeTime } from "../online/rating";
import { handleUpdate } from "../online/bot";

const A = { id: 10, name: "A" };
const B = { id: 20, name: "B" };
const T0 = 1_000_000;
const MIN = 60_000;
const sqm = (a: string, b: string) => ({ from: parseSq(a), to: parseSq(b) });

/** A — Janub (oq), B — Shimol; soat `min` daqiqa, o'yin T0 da boshlangan */
function game(min = 5, rated = true): Room {
  const r = createRoom("ABC234", sanitizeOptions({}), A, "w", min);
  const j = joinRoom(r, B, { now: T0, rated });
  if (!j.ok) throw new Error("join");
  return j.room;
}

function play(room: Room, list: [number, string, string, number][]): Room {
  let r = room;
  for (const [id, a, b, t] of list) {
    const o = makeMove(r, id, sqm(a, b), t);
    if (!o.ok) throw new Error(`${a}${b}: ${o.error}`);
    r = o.room;
  }
  return r;
}

const four = (r: Room) =>
  play(r, [
    [A.id, "e2", "e4", T0 + 1000],
    [B.id, "e7", "e5", T0 + 2000],
    [A.id, "g1", "f3", T0 + 3000],
    [B.id, "b8", "c6", T0 + 4000],
  ]);

describe("reyting jadvali", () => {
  it("1000 dan past: +8 / −7; 1000 va yuqori: +12 / −15", () => {
    expect(ratingDelta(100, "win")).toBe(8);
    expect(ratingDelta(999, "loss")).toBe(-7);
    expect(ratingDelta(1000, "win")).toBe(12);
    expect(ratingDelta(1000, "loss")).toBe(-15);
    expect(ratingDelta(2500, "draw")).toBe(0);
    expect(ratingDelta(500, "draw", 1)).toBe(-1);
  });
  it("chegaralar: 100 dan pastga tushmaydi, 4000 dan oshmaydi", () => {
    expect(nextRating(100, "loss")).toBe(100);
    expect(nextRating(104, "loss")).toBe(100);
    expect(nextRating(3995, "win")).toBe(4000);
    expect(nextRating(100, "draw", 1)).toBe(100);
    expect(nextRating(995, "win")).toBe(1003);
    expect(nextRating(1003, "loss")).toBe(988);
  });
  it("yangi o'yinchi 100 dan boshlaydi; soat faqat 5/10/15", () => {
    expect(RATING.start).toBe(100);
    expect(sanitizeTime(5)).toBe(5);
    expect(sanitizeTime(15)).toBe(15);
    expect(sanitizeTime(7)).toBe(10);
    expect(sanitizeTime("5")).toBe(10);
  });
  it("matn", () => {
    expect(changeText({ before: 1000, after: 1012 })).toBe("+12 (1000 → 1012)");
    expect(changeText({ before: 500, after: 493 })).toBe("−7 (500 → 493)");
  });
});

describe("soat", () => {
  it("o'yin boshlanganda Janub soati yuradi, yurishda vaqt ayriladi", () => {
    const r = game(5);
    expect(r.clock).toEqual({ limitMs: 5 * MIN, w: 5 * MIN, b: 5 * MIN, since: T0 });
    expect(timeLeft(r, "w", T0 + 10_000)).toBe(5 * MIN - 10_000);
    expect(timeLeft(r, "b", T0 + 10_000)).toBe(5 * MIN);
    const m = play(r, [[A.id, "e2", "e4", T0 + 7000]]);
    expect(m.clock).toEqual({ limitMs: 5 * MIN, w: 5 * MIN - 7000, b: 5 * MIN, since: T0 + 7000 });
  });

  it("vaqt tugaguncha hech narsa o'zgarmaydi", () => {
    const r = game(5);
    expect(settleClock(r, T0 + 5 * MIN - 1, { w: T0, b: T0 })).toBe(r);
  });

  it("ilovada turgan o'yinchining vaqti tugasa — oddiy mag'lubiyat", () => {
    const r = four(game(5));
    const flagAt = T0 + 4000 + 5 * MIN - 2000; // Janub 2 s sarflagan
    const s = settleClock(r, flagAt + 500, { w: flagAt - 5000, b: flagAt });
    expect(s.status).toBe("finished");
    expect(s.result).toEqual({ winner: "b", reason: "timeout" });
    expect(s.abandoned).toBeNull();
    expect(s.clock?.w).toBe(0);
    const ev = ratingEvents(s);
    expect(ev).toEqual([
      { color: "w", id: A.id, name: "A", result: "loss", penalty: 0 },
      { color: "b", id: B.id, name: "B", result: "win", penalty: 0 },
    ]);
  });

  it("chiqib ketgan (ilovada ko'rinmagan) o'yinchi: mag'lubiyat + yana −1", () => {
    const r = four(game(5));
    const flagAt = T0 + 4000 + 5 * MIN - 2000;
    const s = settleClock(r, flagAt + 60_000, { w: flagAt - AWAY_MS - 1, b: flagAt });
    expect(s.abandoned).toBe("w");
    const ev = ratingEvents(s);
    expect(Array.isArray(ev) && ev.find((e) => e.color === "w")).toMatchObject({ result: "loss", penalty: 1 });
    expect(Array.isArray(ev) && ev.find((e) => e.color === "b")).toMatchObject({ result: "win", penalty: 0 });
  });

  it("vaqti tugagan tomon yura olmaydi", () => {
    const r = four(game(5));
    const s = settleClock(r, T0 + 20 * MIN, { w: null, b: null });
    const o = makeMove(s, A.id, sqm("f1", "c4"), T0 + 20 * MIN);
    expect(o).toEqual({ ok: false, error: "finished" });
  });

  it("soatsiz eski xona — vaqt tugamaydi", () => {
    const r = createRoom("ABC234", sanitizeOptions({}), A, "w");
    const j = joinRoom(r, B);
    if (!j.ok) throw new Error();
    expect(j.room.clock).toBeNull();
    expect(settleClock(j.room, T0 + 999 * MIN, { w: null, b: null })).toBe(j.room);
  });
});

describe("durang taklifi", () => {
  it("taklif qilgan −1, qabul qilganniki o'zgarmaydi", () => {
    const r = four(game(10));
    const o = offerDraw(r, B.id, T0 + 5000);
    if (!o.ok) throw new Error(o.error);
    expect(o.room.draw.offer).toBe("b");
    const a = acceptDraw(o.room, A.id, T0 + 6000);
    if (!a.ok) throw new Error(a.error);
    expect(a.room.status).toBe("finished");
    expect(a.room.result).toEqual({ winner: null, reason: "agreement" });
    expect(a.room.clock?.since).toBeNull();
    const ev = ratingEvents(a.room);
    expect(ev).toEqual([
      { color: "w", id: A.id, name: "A", result: "draw", penalty: 0 },
      { color: "b", id: B.id, name: "B", result: "draw", penalty: 1 },
    ]);
  });

  it("o'z taklifini o'zi qabul qila olmaydi; bir yurishda ikki marta taklif yo'q", () => {
    const r = four(game(10));
    const o = offerDraw(r, A.id);
    if (!o.ok) throw new Error();
    expect(acceptDraw(o.room, A.id)).toEqual({ ok: false, error: "no-draw-offer" });
    expect(offerDraw(o.room, A.id)).toEqual({ ok: false, error: "draw-not-allowed" });
    const d = declineDraw(o.room, B.id);
    if (!d.ok) throw new Error();
    expect(d.room.draw.offer).toBeNull();
    expect(offerDraw(d.room, A.id)).toEqual({ ok: false, error: "draw-not-allowed" });
  });

  it("raqib javob o'rniga yursa — taklif bekor", () => {
    const r = play(four(game(10)), [[A.id, "f1", "c4", T0 + 5000]]);
    const o = offerDraw(r, A.id);
    if (!o.ok) throw new Error();
    const m = makeMove(o.room, B.id, sqm("g8", "f6"), T0 + 7000);
    if (!m.ok) throw new Error();
    expect(m.room.draw.offer).toBeNull();
    expect(acceptDraw(m.room, B.id)).toEqual({ ok: false, error: "no-draw-offer" });
  });

  it("ikkalasi ham taklif qilsa — ikkinchi taklif qabul qilish hisoblanadi", () => {
    const o = offerDraw(four(game(10)), A.id);
    if (!o.ok) throw new Error();
    const b = offerDraw(o.room, B.id);
    if (!b.ok) throw new Error();
    expect(b.room.result?.reason).toBe("agreement");
    expect(b.room.draw.offer).toBe("w");
  });
});

describe("reytingsiz holatlar", () => {
  it("4 yurishdan oldin taslim / vaqt / durang — reyting o'zgarmaydi", () => {
    const r = play(game(5), [[A.id, "e2", "e4", T0 + 1000]]);
    const res = resignRoom(r, B.id, T0 + 2000);
    if (!res.ok) throw new Error();
    expect(ratingEvents(res.room)).toEqual({ skip: "early" });
    const t = settleClock(r, T0 + 99 * MIN, { w: null, b: null });
    expect(ratingEvents(t)).toEqual({ skip: "early" });
  });

  it("4 yurishdan keyin taslim — reytingli", () => {
    const res = resignRoom(four(game(5)), B.id, T0 + 9000);
    if (!res.ok) throw new Error();
    expect(res.room.clock?.since).toBeNull();
    expect(Array.isArray(ratingEvents(res.room))).toBe(true);
  });

  it("juftlik limiti oshgan (rated = false) yoki o'yin tugamagan", () => {
    const res = resignRoom(four(game(5, false)), B.id);
    if (!res.ok) throw new Error();
    expect(ratingEvents(res.room)).toEqual({ skip: "unrated" });
    expect(ratingEvents(four(game(5)))).toEqual({ skip: "not-finished" });
  });

  it("mat — har doim reytingli (bolalar mati: 4 yurish, klassik qoidalar)", () => {
    const r0 = createRoom("ABC234", sanitizeOptions({ powerRules: false }), A, "w", 5);
    const j = joinRoom(r0, B, { now: T0, rated: true });
    if (!j.ok) throw new Error();
    const r = play(j.room, [
      [A.id, "f2", "f3", T0 + 1],
      [B.id, "e7", "e5", T0 + 2],
      [A.id, "g2", "g4", T0 + 3],
      [B.id, "d8", "h4", T0 + 4],
    ]);
    expect(r.result?.reason).toBe("mate");
    expect(ratingEvents(r)).toEqual([
      { color: "w", id: A.id, name: "A", result: "loss", penalty: 0 },
      { color: "b", id: B.id, name: "B", result: "win", penalty: 0 },
    ]);
  });
});

describe("bot /reyting", () => {
  const env = { botUsername: "energychessbot", appUrl: "https://x/" };
  const msg = (text: string) => ({ message: { chat: { id: 1, type: "private" }, from: { id: 10, first_name: "Ali" }, text } });
  it("reyting va top ro'yxatini yuboradi", async () => {
    const calls = await handleUpdate(msg("/reyting"), env, {
      saveRoom: async () => true,
      player: async () => ({ id: 10, name: "Ali", rating: 1012, games: 5, wins: 3, losses: 1, draws: 1 }),
      top: async () => [
        { id: 30, name: "Vali", rating: 1500, games: 9, wins: 9, losses: 0, draws: 0 },
        { id: 10, name: "Ali", rating: 1012, games: 5, wins: 3, losses: 1, draws: 1 },
      ],
      rank: async () => 2,
    });
    const text = String(calls[0].body.text);
    expect(text).toContain("1012 (2-o'rin)");
    expect(text).toContain("1. Vali — 1500");
  });
  it("/new xonasi 10 daqiqalik soat bilan", async () => {
    let saved: Room | null = null;
    await handleUpdate(msg("/new"), env, { saveRoom: async (r) => ((saved = r), true), rand: () => 0.1 });
    expect((saved as Room | null)?.clock?.limitMs).toBe(10 * MIN);
  });
});
