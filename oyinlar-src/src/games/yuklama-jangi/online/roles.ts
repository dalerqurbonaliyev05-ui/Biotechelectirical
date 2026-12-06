// Jamoa rollari: 4 ta rol, jamoa kichik bo'lsa rollar birlashadi.
import { UNITS } from "../engine/config";
import type { Action, UnitKind } from "../engine/types";
import type { RoleId } from "./types";

export const ROLE_NAME: Record<RoleId, string> = {
  D: "Dispetcher",
  S: "Stansiya muhandisi",
  P: "Prognoz va qayta tiklanuvchi muhandisi",
  I: "Iqtisodchi",
};

export const ROLE_SHORT: Record<RoleId, string> = { D: "Dispetcher", S: "Stansiya", P: "Prognoz", I: "Iqtisodchi" };

export const ROLE_DUTY: Record<RoleId, string> = {
  D: "Rejani yakuniy topshiradi; akkumulyator (BESS), GES va qayta tiklanuvchi (Quyosh/Shamol) oynalarini boshqaradi.",
  S: "Issiqlik stansiyalari (IES, PGU, GTU, AES) oynalarini qo'yadi: qachon yoqish, qachon o'chirish.",
  P: "Talab prognozining noaniqligini (± chegara) ko'radi; Quyosh/Shamol xavfini baholab jamoaga maslahat beradi.",
  I: "Bozorda sotib oladi; byudjet, narx tarixi va raqiblarning avvalgi natijalarini kuzatadi.",
};

/** Jamoadagi o'rin (0 dan) va jamoa o'lchamiga qarab rollar. */
export function rolesFor(size: number, index: number): RoleId[] {
  if (size <= 1) return ["D", "S", "P", "I"];
  if (size === 2) return index === 0 ? ["D", "S"] : ["P", "I"];
  if (size === 3) return index === 0 ? ["D"] : index === 1 ? ["S"] : ["P", "I"];
  return (["D", "S", "P", "I"] as RoleId[]).slice(index % 4, (index % 4) + 1);
}

export const hasRole = (roles: RoleId[] | undefined, r: RoleId) => !!roles && roles.includes(r);

/** Qaysi rol qurilmaning oynalarini tahrirlaydi. */
export const unitRole = (kind: UnitKind): RoleId => (UNITS[kind].cls === "thermal" ? "S" : "D");

export const rolesLabel = (roles: RoleId[]) => (roles.length ? roles.map((r) => ROLE_SHORT[r]).join(" + ") : "Kuzatuvchi");

/** Harakatni qaysi rol bajara oladi (klient tomoni; server qoidalari qo'pol tekshiradi). */
export function actionAllowed(roles: RoleId[], a: Action, unitKind?: UnitKind, phase?: string): boolean {
  switch (a.t) {
    case "buy": return hasRole(roles, "I");
    case "pass": return phase === "draft" ? hasRole(roles, "I") : hasRole(roles, "D");
    case "submitPlan": return hasRole(roles, "D");
    case "commitWindow":
    case "editWindow": return unitKind ? hasRole(roles, unitRole(unitKind)) : hasRole(roles, "S") || hasRole(roles, "D");
    default: return false;
  }
}
