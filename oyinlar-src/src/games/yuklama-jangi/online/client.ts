// Xona mijozi: Firestore'dagi action jurnali + deterministik dvigatel = hamma qurilmada bir xil holat.
// Frameworksiz (React'siz) yozilgan, shuning uchun Node'dagi bot-mijozlar sinovida ham ishlatiladi.
import {
  collection, doc, getDoc, onSnapshot as fsOnSnapshot, orderBy, query, runTransaction, setDoc as fsSetDoc, updateDoc as fsUpdateDoc, where,
  deleteDoc as fsDeleteDoc, increment, type Unsubscribe,
} from "firebase/firestore";
import { RULES } from "../engine/config";
import { apply, createGame } from "../engine/game";
import type { Action, GameState, Window } from "../engine/types";
import { rolesFor } from "./roles";
import type { ChatDoc, ClassSettings, LogEntry, MemberDoc, PlanDoc, Proposal, RoleId, RoomDoc } from "./types";
import type { FbHandle } from "./firebase";

/**
 * Firestore xarajati hisobi (Spark: kuniga 50k o'qish / 20k yozish). Yozishlar — setDoc/updateDoc/deleteDoc/tranzaksiya,
 * o'qishlar — tinglovchilarga yetkazilgan hujjat o'zgarishlari. Sinovlar va nosozliklarni tuzatish uchun.
 */
export const stats = { reads: 0, writes: 0 };
/* eslint-disable @typescript-eslint/no-explicit-any */
const setDoc: typeof fsSetDoc = ((...a: any[]) => { stats.writes++; return (fsSetDoc as any)(...a); }) as any;
const updateDoc: typeof fsUpdateDoc = ((...a: any[]) => { stats.writes++; return (fsUpdateDoc as any)(...a); }) as any;
const deleteDoc: typeof fsDeleteDoc = ((...a: any[]) => { stats.writes++; return (fsDeleteDoc as any)(...a); }) as any;
const onSnapshot = ((ref: any, next: (s: any) => void, err?: (e: unknown) => void) =>
  (fsOnSnapshot as any)(ref, (s: any) => { stats.reads += typeof s.docChanges === "function" ? s.docChanges().length : 1; next(s); }, err)) as typeof fsOnSnapshot;
/* eslint-enable @typescript-eslint/no-explicit-any */

export type ClientMode = "host" | "player" | "spectator";

export interface RoomView {
  version: number;
  error: string | null;
  loaded: boolean;
  room: RoomDoc | null;
  members: MemberDoc[];
  me: MemberDoc | null;
  log: LogEntry[];
  plans: PlanDoc[];
  chat: ChatDoc[];
  /** Jurnaldan tiklangan umumiy holat (yopiq rejada rejalar ochilgunga qadar bo'sh) */
  st: GameState | null;
}

export const phaseKeyOf = (st: GameState) => `${st.round}:${st.phase}`;
export const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

class Conflict extends Error {}

/** Onlayn belgisi va «Tayyorman» alohida `presence` hujjatlarida (a'zolik hujjatini har yurak urishida hamma o'qimasligi uchun). */
interface Presence { ping: number; readyKey: string; team: number | null }

/** `ping` serverTimestamp (Timestamp) yoki son bo'lishi mumkin. */
function normPresence(d: unknown): Presence {
  const m = d as { ping?: unknown; readyKey?: string; team?: number | null };
  const p = m.ping as { toMillis?: () => number } | number | null | undefined;
  const ping = typeof p === "number" ? p : p && typeof p.toMillis === "function" ? p.toMillis() : 0;
  return { ping, readyKey: m.readyKey ?? "", team: m.team ?? null };
}
function normMember(d: unknown): MemberDoc {
  return { ...(d as MemberDoc), ping: 0, readyKey: "" };
}

const errText = (e: unknown): string => {
  const c = (e as { code?: string })?.code ?? "";
  if (c.includes("permission-denied")) return "Ruxsat yo'q (rolingiz bu amalga mos emas yoki xona yopilgan).";
  if (c.includes("unavailable") || c.includes("network")) return "Aloqa yo'q. Internetni tekshiring.";
  return (e as Error)?.message ?? "Noma'lum xatolik";
};

export function randomCode(len = 5): string {
  let s = "";
  for (let i = 0; i < len; i++) s += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
  return s;
}

/** Jamoa a'zolariga rollar va jamoalarni tarqatadi (o'qituvchi tomonidan). Qaytadi: uid -> {team, roles}. */
export function assignTeams(members: MemberDoc[], nTeams: number): Map<string, { team: number | null; roles: RoleId[] }> {
  const sorted = [...members].sort((a, b) => a.joinedAt - b.joinedAt || a.uid.localeCompare(b.uid));
  const teams: MemberDoc[][] = Array.from({ length: nTeams }, () => []);
  const free: MemberDoc[] = [];
  for (const m of sorted) {
    // Allaqachon jamoasi bor (o'quvchi tanlagan yoki o'qituvchi belgilagan) a'zolar joyida qoladi
    if (m.team !== null && m.team < nTeams && teams[m.team].length < 4) teams[m.team].push(m);
    else free.push(m);
  }
  for (const m of free) {
    let best = -1;
    for (let t = 0; t < nTeams; t++) if (teams[t].length < 4 && (best < 0 || teams[t].length < teams[best].length)) best = t;
    if (best >= 0) teams[best].push(m);
  }
  const out = new Map<string, { team: number | null; roles: RoleId[] }>();
  for (const m of members) out.set(m.uid, { team: null, roles: [] });
  teams.forEach((list, t) => list.forEach((m, i) => out.set(m.uid, { team: t, roles: rolesFor(list.length, i) })));
  return out;
}

/** Yangi xona yaratadi (o'qituvchi). Kod to'qnashsa qayta urinadi. */
export async function createRoom(h: FbHandle, uid: string, settings: ClassSettings, teamNames: string[], seed: string): Promise<{ code: string } | { error: string }> {
  for (let i = 0; i < 6; i++) {
    const code = randomCode(5);
    const ref = doc(h.db, "yjRooms", code);
    try {
      if ((await getDoc(ref)).exists()) continue;
      const room: RoomDoc = {
        code, hostUid: uid, status: "lobby", seed, settings, teamNames: teamNames.slice(0, settings.nTeams),
        paused: false, pausedLeft: null, phaseKey: "", phaseDeadline: null, createdAt: Date.now(),
      };
      await setDoc(ref, room);
      return { code };
    } catch (e) {
      if (i === 5) return { error: errText(e) };
    }
  }
  return { error: "Xona yaratib bo'lmadi" };
}

export class RoomClient {
  readonly h: FbHandle;
  readonly code: string;
  readonly uid: string;
  readonly mode: ClientMode;
  view: RoomView;
  /** Server soati bilan farq (ms): server ≈ Date.now() + offset */
  offset = 0;
  private subs: Unsubscribe[] = [];
  private teamSubs: Unsubscribe[] = [];
  private listeners = new Set<() => void>();
  private logMap = new Map<number, LogEntry>();
  private stCache: { key: string; n: number; st: GameState } | null = null;
  private subTeam: number | null | undefined = undefined;
  private pinger: ReturnType<typeof setInterval> | null = null;
  private stopped = false;
  private rawMembers: MemberDoc[] = [];
  private presence = new Map<string, Presence>();
  private myReady = "";
  private pingN = 0;

  constructor(h: FbHandle, code: string, uid: string, mode: ClientMode) {
    this.h = h; this.code = code; this.uid = uid; this.mode = mode;
    this.view = { version: 0, error: null, loaded: false, room: null, members: [], me: null, log: [], plans: [], chat: [], st: null };
  }

  now = () => Date.now() + this.offset;

  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  getView = () => this.view;
  private emit(patch: Partial<RoomView>) {
    this.view = { ...this.view, ...patch, version: this.view.version + 1 };
    for (const l of this.listeners) l();
  }

  private col(name: string) { return collection(this.h.db, "yjRooms", this.code, name); }
  private roomRef() { return doc(this.h.db, "yjRooms", this.code); }
  private memberRef(uid = this.uid) { return doc(this.h.db, "yjRooms", this.code, "members", uid); }

  // ---------------------------------------------------------------- obuna
  start() {
    this.stopped = false;
    const onErr = (e: unknown) => this.emit({ error: errText(e) });
    this.subs.push(onSnapshot(this.roomRef(), (s) => {
      const room = s.exists() ? (s.data() as RoomDoc) : null;
      this.emit({ room, loaded: true, error: room ? null : "Bunday xona topilmadi" });
      this.rebuild();
    }, onErr));
    this.subs.push(onSnapshot(query(this.col("actions"), orderBy("seq")), (s) => {
      this.logMap.clear();
      s.forEach((d) => { const x = d.data() as LogEntry; this.logMap.set(x.seq, x); });
      this.rebuild();
    }, onErr));
    if (this.mode === "host") this.attachMembers();
    if (this.mode !== "spectator") {
      // O'z a'zolik hujjati hammaga ochiq; a'zo bo'lgach butun ro'yxatga obuna bo'lamiz (qoida shuni talab qiladi)
      this.subs.push(onSnapshot(this.memberRef(), (s) => {
        if (s.exists()) {
          const prevTeam = this.view.me?.team;
          const me = normMember(s.data());
          this.rawMe = me;
          this.emit({ me: this.withPresence(me) });
          this.attachMembers();
          this.resubTeam();
          // Jamoa o'zgardi — presence hujjati ham yangi jamoa bilan yangilansin (jamoadoshlar so'rovi shunga tayanadi)
          if (this.mode === "player" && prevTeam !== undefined && prevTeam !== me.team) void this.ping();
        } else if (this.view.me) {
          this.emit({ me: null, members: [], plans: [], chat: [] });
          this.resubTeam();
        }
      }, () => undefined));
    }
    if (this.mode === "host") this.resubTeam();
  }

  private rawMe: MemberDoc | null = null;
  private withPresence(m: MemberDoc): MemberDoc {
    const p = this.presence.get(m.uid);
    return p ? { ...m, ping: p.ping, readyKey: p.readyKey } : m;
  }
  private mergeMembers() {
    const members = this.rawMembers.map((m) => this.withPresence(m));
    const base = this.rawMe ?? this.rawMembers.find((m) => m.uid === this.uid) ?? null;
    this.emit({ members, me: base ? this.withPresence(base) : this.view.me });
  }

  private membersOn = false;
  private attachMembers() {
    if (this.membersOn) return;
    this.membersOn = true;
    this.subs.push(onSnapshot(this.col("members"), (s) => {
      const members: MemberDoc[] = [];
      s.forEach((d) => members.push(normMember(d.data())));
      this.rawMembers = members;
      this.mergeMembers();
      this.resubTeam();
    }, () => { this.membersOn = false; }));
  }

  private attachPresence(q: ReturnType<RoomClient["col"]> | ReturnType<typeof query>) {
    this.teamSubs.push(onSnapshot(q, (s) => {
      const map = new Map<string, Presence>();
      s.forEach((d) => map.set(d.id, normPresence(d.data())));
      this.presence = map;
      this.mergeMembers();
    }, () => undefined));
  }

  private resubTeam() {
    const team = this.mode === "host" ? -1 : (this.view.me?.team ?? null);
    if (team === this.subTeam) return;
    this.subTeam = team;
    for (const u of this.teamSubs) u();
    this.teamSubs = [];
    if (team === null) { this.emit({ plans: [], chat: [] }); return; }
    this.attachPresence(team === -1 ? this.col("presence") : query(this.col("presence"), where("team", "==", team)));
    const onErr = (e: unknown) => this.emit({ error: errText(e) });
    const plansQ = team === -1 ? this.col("plans") : query(this.col("plans"), where("team", "==", team));
    const chatQ = team === -1 ? this.col("chat") : query(this.col("chat"), where("team", "==", team));
    this.teamSubs.push(onSnapshot(plansQ, (s) => {
      const plans: PlanDoc[] = [];
      s.forEach((d) => plans.push(d.data() as PlanDoc));
      this.emit({ plans });
    }, onErr));
    this.teamSubs.push(onSnapshot(chatQ, (s) => {
      const chat: ChatDoc[] = [];
      s.forEach((d) => chat.push({ ...(d.data() as ChatDoc), id: d.id }));
      chat.sort((a, b) => a.at - b.at);
      this.emit({ chat });
    }, onErr));
  }

  stop() {
    this.stopped = true;
    for (const u of this.subs) u();
    for (const u of this.teamSubs) u();
    this.subs = []; this.teamSubs = []; this.subTeam = undefined; this.membersOn = false;
    this.presence = new Map(); this.rawMembers = []; this.rawMe = null;
    if (this.pinger) clearInterval(this.pinger);
    this.pinger = null;
  }

  /** Jamoaning o'z a'zolari ko'rinib turishi uchun yurak urishi (onlayn belgisi + soat farqi). */
  startPing(everyMs = 30000) {
    if (this.pinger || this.mode !== "player") return;
    const tick = () => { if (!this.stopped) void this.ping(); };
    tick();
    this.pinger = setInterval(tick, everyMs);
  }
  /**
   * Yurak urishi: faqat o'z `presence` hujjatiga yoziladi (o'qituvchi va jamoadoshlar o'qiydi).
   * Soat farqi birinchi marta va har ~10 urishda serverTimestamp bilan o'lchanadi (qo'shimcha 1 o'qish), qolganlarida son yoziladi.
   */
  async ping() {
    try {
      const calibrate = this.pingN++ % 10 === 0;
      if (calibrate) await getDocPing(this);
      else await setDoc(this.presenceRef(), { uid: this.uid, team: this.view.me?.team ?? null, readyKey: this.myReady, ping: Date.now() + this.offset });
    } catch { /* tarmoq yo'q */ }
  }
  private presenceRef() { return doc(this.h.db, "yjRooms", this.code, "presence", this.uid); }
  /** `getDocPing` uchun */
  presenceDoc(extra: Record<string, unknown>) {
    return setDoc(this.presenceRef(), { uid: this.uid, team: this.view.me?.team ?? null, readyKey: this.myReady, ...extra });
  }
  presenceGet() { return getDoc(this.presenceRef()); }

  // ---------------------------------------------------------------- holat
  private rebuild() {
    const room = this.view.room;
    const log: LogEntry[] = [];
    for (let i = 0; this.logMap.has(i); i++) log.push(this.logMap.get(i)!);
    let st: GameState | null = null;
    if (room && room.status !== "lobby" && room.seed) {
      const key = `${room.seed}|${JSON.stringify(room.settings)}|${room.teamNames.join("\u0001")}`;
      let cache = this.stCache && this.stCache.key === key && this.stCache.n <= log.length ? this.stCache : null;
      if (!cache) {
        const g = createGame(room.seed, { nFirms: room.settings.nTeams, rounds: room.settings.rounds, planMode: room.settings.planMode }, { names: room.teamNames });
        cache = { key, n: 0, st: g };
      }
      let cur = cache.st;
      for (let i = cache.n; i < log.length; i++) {
        const r = apply(cur, log[i].a);
        if (r.ok) cur = r.state;
      }
      this.stCache = { key, n: log.length, st: cur };
      st = cur;
    } else this.stCache = null;
    this.emit({ log, st });
  }

  /** Yopiq rejada jamoaning yashirin rejasi ustiga qo'yilgan holat (faqat o'z jamoa uchun). */
  teamState(team: number): GameState | null {
    const st = this.view.st;
    if (!st) return null;
    if (st.phase !== "plan" || st.settings.planMode !== "closed") return st;
    const plan = this.view.plans.find((p) => p.round === st.round && p.team === team);
    const out = JSON.parse(JSON.stringify(st)) as GameState;
    for (const u of out.units) if (u.owner === team) u.windows = (plan?.windows[u.id] ?? []).map((w) => ({ ...w }));
    out.actionsInPlan[team] = plan?.rev ?? 0;
    return out;
  }

  // ---------------------------------------------------------------- amallar
  private waitForLog(n: number, ms: number): Promise<void> {
    return new Promise((resolve) => {
      if (this.view.log.length >= n) return resolve();
      const t = setTimeout(() => { off(); resolve(); }, ms);
      const off = this.subscribe(() => { if (this.view.log.length >= n) { clearTimeout(t); off(); resolve(); } });
    });
  }

  private async append(a: Action): Promise<string | null> {
    for (let attempt = 0; attempt < 8; attempt++) {
      const st = this.view.st;
      if (!st) return "O'yin hali boshlanmagan";
      const r = apply(st, a);
      if (!r.ok) return r.error;
      const seq = this.view.log.length;
      try {
        await runTransaction(this.h.db, async (tx) => {
          const ref = doc(this.col("actions"), String(seq));
          const snap = await tx.get(ref);
          if (snap.exists()) throw new Conflict();
          stats.writes++;
          tx.set(ref, { seq, by: this.uid, at: this.now(), a });
        });
        return null;
      } catch (e) {
        if (e instanceof Conflict || (e as { code?: string })?.code === "aborted") {
          await this.waitForLog(seq + 1, 2500);
          continue;
        }
        return errText(e);
      }
    }
    return "Server band, qayta urinib ko'ring";
  }

  /** O'yinchi/o'qituvchi harakati. Xato bo'lsa matn qaytaradi. */
  async act(a: Action): Promise<string | null> {
    const st = this.view.st;
    if (!st) return "O'yin hali boshlanmagan";
    const room = this.view.room;
    if (!room || room.status !== "playing") return "O'yin hozir ketmayapti";
    if (room.paused && this.mode !== "host") return "O'qituvchi o'yinni to'xtatgan";
    const closedPlan = st.phase === "plan" && st.settings.planMode === "closed";
    if (closedPlan && (a.t === "commitWindow" || a.t === "editWindow")) return this.planEdit(a);
    if (closedPlan && a.t === "submitPlan") {
      const e = await this.writePlan(a.firm, { submitted: true });
      if (e) return e;
    }
    return this.append(a);
  }

  private async planEdit(a: Extract<Action, { t: "commitWindow" | "editWindow" }>): Promise<string | null> {
    const ov = this.teamState(a.firm);
    if (!ov) return "O'yin hali boshlanmagan";
    const r = apply(ov, a);
    if (!r.ok) return r.error;
    const u = r.state.units.find((x) => x.id === a.unit);
    if (!u) return "Bunday birlik yo'q";
    const e = await this.writePlan(a.firm, { unit: u.id, windows: u.windows });
    if (e) return e;
    if (r.state.firms[a.firm].submitted) return this.act({ t: "submitPlan", firm: a.firm });
    return null;
  }

  private async writePlan(team: number, patch: { unit?: string; windows?: Window[]; submitted?: boolean }): Promise<string | null> {
    const st = this.view.st;
    if (!st) return "O'yin hali boshlanmagan";
    const cur = this.view.plans.find((p) => p.round === st.round && p.team === team);
    if (cur?.submitted && !patch.submitted && this.mode !== "host") return "Reja allaqachon topshirilgan";
    const ref = doc(this.h.db, "yjRooms", this.code, "plans", `${st.round}_${team}`);
    const data: Record<string, unknown> = { round: st.round, team, by: this.uid };
    if (patch.unit) { data.windows = { [patch.unit]: patch.windows ?? [] }; data.rev = increment(1); }
    else if (!cur) data.windows = {};
    data.submitted = patch.submitted ? true : (cur?.submitted ?? false);
    if (!cur && data.rev === undefined) data.rev = 0;
    try {
      await setDoc(ref, data, { merge: true });
      return null;
    } catch (e) {
      return errText(e);
    }
  }

  // ---------------------------------------------------------------- a'zolik / xona
  async join(name: string): Promise<string | null> {
    try {
      const room = await getDoc(this.roomRef());
      if (!room.exists()) return "Bunday xona topilmadi";
      const mine = await getDoc(this.memberRef());
      if (mine.exists()) {
        await updateDoc(this.memberRef(), { name });
        return null;
      }
      const m = { uid: this.uid, name, team: null, roles: [] as RoleId[], joinedAt: Date.now() };
      await setDoc(this.memberRef(), m);
      return null;
    } catch (e) {
      return errText(e);
    }
  }
  async leave() { try { await deleteDoc(this.memberRef()); } catch { /* */ } }

  async setReady(on: boolean) {
    const key = this.view.room?.phaseKey ?? "";
    this.myReady = on ? key : "";
    // Mahalliy ko'rinish darhol yangilansin
    this.presence.set(this.uid, { ping: Date.now() + this.offset, readyKey: this.myReady, team: this.view.me?.team ?? null });
    this.mergeMembers();
    try { await this.presenceDoc({ ping: Date.now() + this.offset }); } catch { /* */ }
  }
  async pickTeam(team: number | null): Promise<string | null> {
    try { await updateDoc(this.memberRef(), { team }); return null; } catch (e) { return errText(e); }
  }

  // ---------------------------------------------------------------- chat
  async say(text: string, role: string): Promise<string | null> {
    const me = this.view.me;
    if (!me || me.team === null) return "Jamoa yo'q";
    const t = text.trim().slice(0, 400);
    if (!t) return null;
    try {
      await setDoc(doc(this.col("chat")), { team: me.team, by: this.uid, name: me.name, role, text: t, kind: "msg", at: this.now() } satisfies Omit<ChatDoc, "id">);
      return null;
    } catch (e) { return errText(e); }
  }
  async propose(p: Proposal, text: string, role: string): Promise<string | null> {
    const me = this.view.me;
    if (!me || me.team === null) return "Jamoa yo'q";
    try {
      await setDoc(doc(this.col("chat")), { team: me.team, by: this.uid, name: me.name, role, text: text.slice(0, 400), kind: "proposal", proposal: p, status: "open", at: this.now() } satisfies Omit<ChatDoc, "id">);
      return null;
    } catch (e) { return errText(e); }
  }
  async markProposal(id: string, status: "done" | "dismissed") {
    try { await updateDoc(doc(this.col("chat"), id), { status }); } catch { /* */ }
  }

  // ---------------------------------------------------------------- o'qituvchi
  async hostUpdateRoom(patch: Partial<RoomDoc>): Promise<string | null> {
    try { await updateDoc(this.roomRef(), patch as Record<string, unknown>); return null; } catch (e) { return errText(e); }
  }
  async hostUpdateMember(uid: string, patch: Partial<MemberDoc>): Promise<string | null> {
    try { await updateDoc(this.memberRef(uid), patch as Record<string, unknown>); return null; } catch (e) { return errText(e); }
  }
  async hostKick(uid: string) { try { await deleteDoc(this.memberRef(uid)); } catch { /* */ } }

  /** Jamoalarni qayta hisoblab a'zolarga yozadi (lobbi: avtomatik/qo'lda). */
  async hostAssign(): Promise<string | null> {
    const room = this.view.room;
    if (!room) return "Xona yo'q";
    const map = assignTeams(this.view.members, room.settings.nTeams);
    for (const m of this.view.members) {
      const x = map.get(m.uid)!;
      if (x.team !== m.team || x.roles.join() !== m.roles.join()) {
        const e = await this.hostUpdateMember(m.uid, { team: x.team, roles: x.roles });
        if (e) return e;
      }
    }
    return null;
  }

  /** O'quvchini boshqa jamoaga o'tkazadi (yoki jamoadan chiqaradi) va rollarni qayta hisoblaydi. */
  async hostMove(uid: string, team: number | null): Promise<string | null> {
    const e = await this.hostUpdateMember(uid, { team, roles: [] });
    if (e) return e;
    this.view = { ...this.view, members: this.view.members.map((m) => (m.uid === uid ? { ...m, team } : m)) };
    return this.hostAssign();
  }

  /** Hamma o'quvchini qaytadan aralashtirib taqsimlaydi. */
  async hostReshuffle(): Promise<string | null> {
    for (const m of this.view.members) {
      if (m.team !== null) { const e = await this.hostUpdateMember(m.uid, { team: null, roles: [] }); if (e) return e; }
    }
    this.view = { ...this.view, members: this.view.members.map((m) => ({ ...m, team: null })) };
    return this.hostAssign();
  }

  async hostPause(on: boolean): Promise<string | null> {
    const room = this.view.room;
    if (!room) return "Xona yo'q";
    if (on) {
      const left = room.phaseDeadline === null ? null : Math.max(0, room.phaseDeadline - this.now());
      return this.hostUpdateRoom({ paused: true, pausedLeft: left });
    }
    return this.hostUpdateRoom({ paused: false, phaseDeadline: room.pausedLeft === null ? null : this.now() + room.pausedLeft, pausedLeft: null });
  }

  /** Joriy fazani majburan tugatadi (yopiq rejada avval rejalar ochiladi). */
  async hostSkipPhase(): Promise<string | null> {
    const st = this.view.st;
    if (!st) return "O'yin hali boshlanmagan";
    if (st.phase === "plan" && st.settings.planMode === "closed") return this.hostReveal();
    return this.append({ t: "advancePhase", force: true });
  }

  async hostStart(): Promise<string | null> {
    const room = this.view.room;
    if (!room || room.status !== "lobby") return "O'yin allaqachon boshlangan";
    const e = await this.hostAssign();
    if (e) return e;
    const n = room.settings.nTeams;
    const map = assignTeams(this.view.members, n);
    const sizes = Array.from({ length: n }, (_, t) => [...map.values()].filter((x) => x.team === t).length);
    if (sizes.some((s) => s === 0)) return "Har bir jamoada kamida 1 o'quvchi bo'lishi kerak.";
    return this.hostUpdateRoom({ status: "playing", phaseKey: "", phaseDeadline: null, paused: false, pausedLeft: null });
  }

  /** Yopiq rejalarni ochish: barcha jamoa rejalarini jurnalga yozadi. */
  async hostReveal(): Promise<string | null> {
    const st = this.view.st;
    if (!st || st.phase !== "plan") return null;
    const plans: Record<string, Window[]> = {};
    for (const p of this.view.plans) if (p.round === st.round) for (const [u, ws] of Object.entries(p.windows)) plans[u] = ws;
    const n = this.view.log.length;
    const e = await this.append({ t: "revealPlans", plans });
    if (e) return e;
    await this.waitForLog(n + 1, 3000);
    return this.append({ t: "advancePhase", force: true });
  }
}

/** Soat farqini o'lchash: presence hujjatiga serverTimestamp yoziladi va qaytib o'qiladi. */
async function getDocPing(c: RoomClient) {
  const { serverTimestamp, Timestamp } = await import("firebase/firestore");
  const before = Date.now();
  await c.presenceDoc({ ping: serverTimestamp() });
  const s = await c.presenceGet();
  const p = s.data()?.ping;
  const ms = p instanceof Timestamp ? p.toMillis() : typeof p === "number" ? p : null;
  if (ms !== null) c.offset = ms - Math.round((before + Date.now()) / 2);
  return ms;
}

export { RULES };
export type { ClassSettings };
