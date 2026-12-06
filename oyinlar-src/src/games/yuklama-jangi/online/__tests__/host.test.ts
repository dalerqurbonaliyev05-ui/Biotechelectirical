import { describe, expect, it } from "vitest";
import { createGame, apply } from "../../engine/game";
import { assignTeams, phaseKeyOf } from "../client";
import { hostStep, teamsReady } from "../host";
import { rolesFor } from "../roles";
import { DEFAULT_CLASS, type MemberDoc, type RoomDoc } from "../types";

const member = (i: number, team: number | null = null, ping = 1000): MemberDoc => ({ uid: `u${i}`, name: `S${i}`, team, roles: [], readyKey: "", joinedAt: i, ping });
const room = (over: Partial<RoomDoc> = {}): RoomDoc => ({
  code: "ABCDE", hostUid: "h", status: "playing", seed: "s", settings: { ...DEFAULT_CLASS, nTeams: 2 }, teamNames: ["A", "B"],
  paused: false, pausedLeft: null, phaseKey: "", phaseDeadline: null, createdAt: 0, ...over,
});

describe("rollar", () => {
  it("jamoa o'lchamiga qarab rollar birlashadi va hamma rol qoplanadi", () => {
    for (let size = 1; size <= 4; size++) {
      const all = new Set<string>();
      for (let i = 0; i < size; i++) rolesFor(size, i).forEach((r) => all.add(r));
      expect([...all].sort().join("")).toBe("DIPS");
    }
    expect(rolesFor(4, 2)).toEqual(["P"]);
    expect(rolesFor(2, 1)).toEqual(["P", "I"]);
  });
  it("avtomatik taqsimlash: muvozanatli, ko'pi bilan 4 kishi, ortig'i kuzatuvchi", () => {
    const ms = Array.from({ length: 7 }, (_, i) => member(i));
    const m = assignTeams(ms, 2, "auto");
    const sizes = [0, 1].map((t) => [...m.values()].filter((x) => x.team === t).length);
    expect(sizes).toEqual([4, 3]);
    const big = assignTeams(Array.from({ length: 10 }, (_, i) => member(i)), 2, "auto");
    expect([...big.values()].filter((x) => x.team === null)).toHaveLength(2);
  });
  it("qo'lda rejim: tanlangan jamoa saqlanadi", () => {
    const ms = [member(0, 1), member(1, 1), member(2, null)];
    const m = assignTeams(ms, 2, "manual");
    expect(m.get("u0")!.team).toBe(1);
    expect(m.get("u2")!.team).toBe(0);
  });
});

describe("hostStep", () => {
  const st0 = createGame("s", { nFirms: 2, rounds: 2, planMode: "closed" });
  it("yangi faza uchun muddat qo'yadi", () => {
    const s = hostStep({ room: room(), st: st0, members: [], now: 5000, turnSince: 0 });
    expect(s).toEqual({ kind: "setPhase", phaseKey: phaseKeyOf(st0), deadline: 5000 + DEFAULT_CLASS.draftSec * 1000 });
  });
  it("pauzada hech narsa qilmaydi", () => {
    expect(hostStep({ room: room({ paused: true }), st: st0, members: [], now: 5000, turnSince: 0 }).kind).toBe("none");
  });
  it("bozor muddati tugasa majburan keyingi fazaga o'tadi", () => {
    const r = room({ phaseKey: phaseKeyOf(st0), phaseDeadline: 1000 });
    expect(hostStep({ room: r, st: st0, members: [], now: 2000, turnSince: 1900 })).toEqual({ kind: "act", action: { t: "advancePhase", force: true } });
  });
  it("navbat vaqti tugasa — o'tkazib yuboradi", () => {
    const r = room({ phaseKey: phaseKeyOf(st0), phaseDeadline: null, settings: { ...DEFAULT_CLASS, nFirms: 2, nTeams: 2, turnSec: 5 } as never });
    const s = hostStep({ room: r, st: st0, members: [], now: 10_000, turnSince: 1000 });
    expect(s).toEqual({ kind: "act", action: { t: "pass", firm: st0.turn! } });
  });
  it("yopiq reja: hamma topshirgach ochadi", () => {
    let st = st0;
    for (const f of [0, 1]) st = (apply(st, { t: "pass", firm: st.turn! }) as { state: typeof st }).state;
    // bozor tugadi → rejalashtirish
    let p = (apply(st, { t: "advancePhase", force: true }) as { state: typeof st }).state;
    expect(p.phase).toBe("plan");
    const r = room({ phaseKey: phaseKeyOf(p), phaseDeadline: null });
    expect(hostStep({ room: r, st: p, members: [], now: 1, turnSince: 0 }).kind).toBe("none");
    for (const f of [0, 1]) p = (apply(p, { t: "submitPlan", firm: f }) as { state: typeof st }).state;
    expect(hostStep({ room: r, st: p, members: [], now: 1, turnSince: 0 }).kind).toBe("reveal");
  });
  it("'tayyorman': onlayn a'zolar hammasi bosgan bo'lsa o'tadi; hech kim onlayn bo'lmasa kutmaydi", () => {
    const r = room({ phaseKey: "1:settle" });
    const ms = [member(0, 0, 100_000), member(1, 1, 100_000)];
    expect(teamsReady(r, ms, 100_500)).toBe(false);
    ms[0].readyKey = "1:settle"; ms[1].readyKey = "1:settle";
    expect(teamsReady(r, ms, 100_500)).toBe(true);
    expect(teamsReady(r, [member(0, 0, 1)], 100_500)).toBe(false);
  });
});
