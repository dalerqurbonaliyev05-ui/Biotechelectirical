// O'qituvchi mijozidagi avtomatika sikli: hostStep() ni davriy chaqirib, natijani Firestore'ga yozadi.
import { hostStep, type HostStep } from "./host";
import type { RoomClient } from "./client";

export class HostDriver {
  private timer: ReturnType<typeof setInterval> | null = null;
  private busy = false;
  private turnKey = "";
  private turnSince = 0;
  steps: HostStep[] = [];
  lastError: string | null = null;

  constructor(private c: RoomClient, private everyMs = 700) {}

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => { void this.tick(); }, this.everyMs);
  }
  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async tick(): Promise<HostStep> {
    const v = this.c.getView();
    const { room, st } = v;
    if (this.busy || !room || !st || room.status !== "playing") return { kind: "none" };
    const now = this.c.now();
    const key = `${v.log.length}|${room.phaseKey}|${st.turn}`;
    if (key !== this.turnKey) { this.turnKey = key; this.turnSince = now; }
    const step = hostStep({ room, st, members: v.members, now, turnSince: this.turnSince });
    if (step.kind === "none") return step;
    this.busy = true;
    try {
      let err: string | null = null;
      if (step.kind === "setPhase") err = await this.c.hostUpdateRoom({ phaseKey: step.phaseKey, phaseDeadline: step.deadline });
      else if (step.kind === "act") err = await this.c.act(step.action);
      else if (step.kind === "reveal") err = await this.c.hostReveal();
      else if (step.kind === "finish") err = await this.c.hostUpdateRoom({ status: "finished", phaseDeadline: null });
      this.lastError = err;
      this.steps.push(step);
    } finally {
      this.busy = false;
    }
    return step;
  }
}
