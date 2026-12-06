// Firestore emulyatorida to'liq o'yin: o'qituvchi + 4 bot (2 jamoa × 2 o'quvchi), uzilish/qayta ulanish, qoidalar sinovi.
// Ishga tushirish:  YJ_EMULATOR=1 npx vitest run src/games/yuklama-jangi/online   (emulyator 8080/9099 portlarda ishlab turishi kerak)
import { describe, expect, it } from "vitest";
import { doc, getDoc, getDocs, collection, query, where, updateDoc, setDoc } from "firebase/firestore";
import { ensureUser, openFirebase, type FbHandle } from "../firebase";
import { RoomClient, createRoom, phaseKeyOf, stats } from "../client";
import { HostDriver } from "../driver";
import { aiClosedPlan, aiDraftAction, nextPlanAction } from "../../engine/ai";
import { apply, replay, standings } from "../../engine/game";
import { DEFAULT_CLASS, type ClassSettings } from "../types";
import type { Action, GameState } from "../../engine/types";

const EMU = { host: "127.0.0.1", firestorePort: 8080, authPort: 9099 };
const CFG = { apiKey: "demo-key", projectId: "demo-yuklama", authDomain: "localhost", appId: "demo" };
const on = !!process.env.YJ_EMULATOR;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function until(fn: () => boolean, ms = 60000, what = "shart") {
  const t0 = Date.now();
  while (!fn()) {
    if (Date.now() - t0 > ms) throw new Error(`Kutish tugadi: ${what}`);
    await sleep(60);
  }
}

interface Bot { h: FbHandle; uid: string; c: RoomClient; team: number; busy: boolean; stop: () => void }

/** Bot: o'z rollariga mos harakat qiladi (I — bozor, D — reja va topshirish, hammasi — tayyorman). */
function runBot(b: Bot, level: "easy" | "medium" = "easy") {
  const step = async () => {
    const v = b.c.getView();
    if (b.busy || !v.me || !v.st || !v.room || v.room.status !== "playing") return;
    const st = v.st, me = v.me, t = b.team;
    b.busy = true;
    try {
      if (st.phase === "draft" && me.roles.includes("I") && st.turn === t) {
        await b.c.act(aiDraftAction(st, t, level));
      } else if (st.phase === "plan" && me.roles.includes("D")) {
        const own = b.c.teamState(t)!;
        if (st.settings.planMode === "closed" ? !st.firms[t].submitted : st.turn === t) {
          if (st.settings.planMode === "closed") {
            const plan = aiClosedPlan(own, t, level);
            let cur = own;
            for (let i = 0; i < 80; i++) {
              const a = nextPlanAction(cur, t, plan);
              if (a.t === "pass") break;
              const r = apply(cur, a);
              if (!r.ok) break;
              cur = r.state;
              const e = await b.c.act(a);
              if (e) break;
            }
            await b.c.act({ t: "submitPlan", firm: t });
          } else {
            const a = nextPlanAction(own, t, aiClosedPlan(own, t, level));
            await b.c.act(a.t === "pass" ? { t: "pass", firm: t } : a);
          }
        }
      } else if ((st.phase === "operate" || st.phase === "settle") && v.room.phaseKey === phaseKeyOf(st) && me.readyKey !== v.room.phaseKey) {
        await b.c.setReady(true);
      }
    } finally { b.busy = false; }
  };
  const off = b.c.subscribe(() => { void step(); });
  const iv = setInterval(() => { void step(); }, 400);
  b.stop = () => { off(); clearInterval(iv); };
}

describe.skipIf(!on)("Sinf rejimi: Firestore emulyatori", () => {
  it.each(["closed", "sequential"] as const)("to'liq o'yin (%s), uzilish/qayta ulanish va qoidalar", async (planMode) => {
    const mk = async (name: string) => {
      const h = openFirebase(CFG, EMU, name);
      const u = await ensureUser(h);
      return { h, uid: u.uid };
    };
    const host = await mk("host");
    const settings: ClassSettings = { ...DEFAULT_CLASS, rounds: 2, nTeams: 2, draftSec: 12, planSec: 20, operateSec: 3, settleSec: 3, planMode, turnSec: 10 };
    const made = await createRoom(host.h, host.uid, settings, ["Qizil", "Ko'k"], `emu-${planMode}`);
    if ("error" in made) throw new Error(made.error);
    const code = made.code;

    const hc = new RoomClient(host.h, code, host.uid, "host");
    hc.start();
    await until(() => hc.getView().loaded, 5000, "xona yuklanishi");

    // 4 o'quvchi qo'shiladi
    const bots: Bot[] = [];
    for (let i = 0; i < 4; i++) {
      const p = await mk(`p${i}`);
      const c = new RoomClient(p.h, code, p.uid, "player");
      expect(await c.join(`Bot${i}`)).toBeNull();
      c.start();
      bots.push({ ...p, c, team: -1, busy: false, stop: () => undefined });
    }
    await until(() => hc.getView().members.length === 4, 8000, "a'zolar");

    // qoida: o'quvchi xona hujjatini o'zgartira olmaydi, jamoani o'zi tanlay olmaydi (auto rejim)
    await expect(updateDoc(doc(bots[0].h.db, "yjRooms", code), { status: "playing" })).rejects.toThrow();
    await expect(updateDoc(doc(bots[0].h.db, "yjRooms", code, "members", bots[0].uid), { team: 0 })).rejects.toThrow();
    // qoida: o'yin boshlanmagan — action yozib bo'lmaydi
    await expect(setDoc(doc(bots[0].h.db, "yjRooms", code, "actions", "0"), { seq: 0, by: bots[0].uid, at: 1, a: { t: "advancePhase" } })).rejects.toThrow();

    expect(await hc.hostStart()).toBeNull();
    await until(() => hc.getView().room?.status === "playing", 5000, "boshlanish");
    await until(() => bots.every((b) => b.c.getView().me?.team !== null && b.c.getView().st), 8000, "jamoalar");
    for (const b of bots) b.team = b.c.getView().me!.team!;
    const teamsOf = bots.map((b) => b.team);
    expect(teamsOf.filter((x) => x === 0)).toHaveLength(2);
    expect(teamsOf.filter((x) => x === 1)).toHaveLength(2);
    // 2 kishilik jamoa: [Dispetcher+Stansiya], [Prognoz+Iqtisodchi]
    for (const b of bots) {
      const r = b.c.getView().me!.roles;
      expect(r.length).toBe(2);
    }

    const driver = new HostDriver(hc, 300);
    driver.start();
    for (const b of bots) runBot(b);

    // o'yin o'rtasida bitta botni uzib, qayta ulaymiz
    await until(() => (hc.getView().st?.round ?? 0) >= 1 && hc.getView().st?.phase === "plan", 60000, "1-raund rejalashtirish");
    const victim = bots[0];
    victim.stop();
    victim.c.stop();
    const logBefore = hc.getView().log.length;
    await sleep(500);
    const again = new RoomClient(victim.h, code, victim.uid, "player");
    again.start();
    await until(() => !!again.getView().me && !!again.getView().st && again.getView().log.length >= logBefore, 8000, "qayta ulanish");
    expect(again.getView().me!.team).toBe(victim.team);
    expect(again.getView().me!.roles.length).toBe(2);
    victim.c = again;
    runBot(victim);

    // yopiq rejim sirri: boshqa jamoa rejasini o'qib bo'lmaydi, boshqa jamoa nomidan yozib bo'lmaydi
    const other = 1 - victim.team;
    await expect(getDocs(query(collection(victim.h.db, "yjRooms", code, "plans"), where("team", "==", other)))).rejects.toThrow();
    await expect(getDocs(collection(victim.h.db, "yjRooms", code, "plans"))).rejects.toThrow();
    const st0 = hc.getView().st!;
    await expect(setDoc(doc(victim.h.db, "yjRooms", code, "plans", `${st0.round}_${other}`), { round: st0.round, team: other, windows: {}, submitted: false, rev: 0, by: victim.uid })).rejects.toThrow();
    await expect(getDocs(collection(victim.h.db, "yjRooms", code, "chat"))).rejects.toThrow();
    await expect(setDoc(doc(victim.h.db, "yjRooms", code, "actions", String(hc.getView().log.length)), { seq: hc.getView().log.length, by: victim.uid, at: 1, a: { t: "advancePhase" } })).rejects.toThrow();

    // presence: boshqa jamoaning onlayn holatini o'qib bo'lmaydi; o'z hujjatiga faqat ruxsat etilgan maydonlar yoziladi
    await expect(getDocs(collection(victim.h.db, "yjRooms", code, "presence"))).rejects.toThrow();
    await expect(getDocs(query(collection(victim.h.db, "yjRooms", code, "presence"), where("team", "==", other)))).rejects.toThrow();
    await expect(getDocs(query(collection(victim.h.db, "yjRooms", code, "presence"), where("team", "==", victim.team)))).resolves.toBeTruthy();
    const otherBot = bots.find((b) => b.team === other)!;
    await expect(setDoc(doc(victim.h.db, "yjRooms", code, "presence", otherBot.uid), { uid: otherBot.uid, team: other, readyKey: "", ping: 1 })).rejects.toThrow();
    await expect(setDoc(doc(victim.h.db, "yjRooms", code, "presence", victim.uid), { uid: victim.uid, team: victim.team, readyKey: "", ping: 1, admin: true })).rejects.toThrow();
    // a'zolik hujjatida o'quvchi roli/jamoasini (o'yin boshlangach) o'zgartira olmaydi, ommaviy chatga uzun matn yoza olmaydi
    await expect(updateDoc(doc(victim.h.db, "yjRooms", code, "members", victim.uid), { roles: ["D", "S", "P", "I"] })).rejects.toThrow();
    await expect(updateDoc(doc(victim.h.db, "yjRooms", code, "members", victim.uid), { team: other })).rejects.toThrow();
    await expect(setDoc(doc(collection(victim.h.db, "yjRooms", code, "chat")), { team: victim.team, by: victim.uid, name: "x", role: "D", text: "a".repeat(401), kind: "msg", at: 1 })).rejects.toThrow();
    // o'qituvchi ham xona sozlamalari va urug'ini o'zgartira olmaydi; o'quvchi xonani yangilay olmaydi
    await expect(updateDoc(doc(host.h.db, "yjRooms", code), { seed: "boshqa" })).rejects.toThrow();
    await expect(updateDoc(doc(host.h.db, "yjRooms", code), { "settings.rounds": 99 })).rejects.toThrow();
    await expect(updateDoc(doc(victim.h.db, "yjRooms", code), { paused: true })).rejects.toThrow();
    // ruxsatsiz yo'llar yopiq
    await expect(setDoc(doc(victim.h.db, "boshqa", "hujjat"), { x: 1 })).rejects.toThrow();
    await expect(getDocs(collection(victim.h.db, "yjRooms"))).rejects.toThrow();

    // o'yin oxirigacha
    await until(() => hc.getView().room?.status === "finished", 150000, "o'yin tugashi");
    driver.stop();
    for (const b of bots) b.stop();
    await sleep(500);

    // hamma mijozda holat bir xil va jurnaldan qayta tiklanadi
    const final = hc.getView().st as GameState;
    expect(final.phase).toBe("final");
    const actions: Action[] = hc.getView().log.map((e) => e.a);
    const again2 = replay(`emu-${planMode}`, { nFirms: 2, rounds: 2, planMode }, actions, { names: ["Qizil", "Ko'k"] });
    expect(JSON.stringify(again2)).toBe(JSON.stringify(final));
    for (const b of bots) {
      await until(() => b.c.getView().log.length === hc.getView().log.length, 5000, "jurnal sinxron");
      expect(JSON.stringify(b.c.getView().st)).toBe(JSON.stringify(final));
    }
    expect(final.history.flatMap((h) => h.profits).some((p) => Math.abs(p) > 1)).toBe(true);
    if (planMode === "closed") {
      // yopiq reja jurnalda faqat reveal orqali; commitWindow jurnalga tushmagan
      expect(actions.some((a) => a.t === "commitWindow" || a.t === "editWindow")).toBe(false);
      expect(actions.filter((a) => a.t === "revealPlans")).toHaveLength(2);
      // o'qituvchi barcha rejalarni ko'radi
      const all = await getDocs(collection(host.h.db, "yjRooms", code, "plans"));
      expect(all.size).toBe(4);
    } else {
      expect(actions.some((a) => a.t === "commitWindow")).toBe(true);
      expect(actions.some((a) => a.t === "revealPlans")).toBe(false);
    }
    expect(standings(final)).toHaveLength(2);
    expect((await getDoc(doc(host.h.db, "yjRooms", code))).data()?.status).toBe("finished");

    // yakunlangan xonaga yangi action yozib bo'lmaydi
    await expect(setDoc(doc(host.h.db, "yjRooms", code, "actions", String(actions.length)), { seq: actions.length, by: host.uid, at: 1, a: { t: "advancePhase" } })).rejects.toThrow();
    hc.stop(); for (const b of bots) b.c.stop();
    // Spark xarajati: 2 raund, 5 mijoz (o'qituvchi + 4 o'quvchi). Chegara 6 raundga ko'paytirilsa ham kunlik limitdan ancha past.
    const actionsN = actions.length;
    console.log(`[${planMode}] Firestore: ${stats.reads} o'qish, ${stats.writes} yozish; jurnal ${actionsN} harakat`);
    expect(stats.reads).toBeLessThan(6000);
    expect(stats.writes).toBeLessThan(1500);
  }, 240000);
});
