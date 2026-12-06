export type UnitKind = "ies" | "pgu" | "gtu" | "ges" | "sun" | "wind" | "bess" | "aes";
export type UnitClass = "thermal" | "hydro" | "renewable" | "storage";
export type WindowMode = "run" | "charge" | "discharge" | "curtail";

/** Ish oynasi: [start, start+dur) soatlar, 0..24 oralig'ida (kecha yarmidan o'tmaydi). */
export interface Window {
  start: number;
  dur: number;
  mode: WindowMode;
}

export interface UnitSpec {
  kind: UnitKind;
  label: string;
  short: string;
  cls: UnitClass;
  cap: number; // MVt
  minFrac: number; // minimal chiqish ulushi (cap ga nisbatan)
  mc: number; // chegaraviy xarajat, pul birligi / MVt·soat
  startCost: number;
  minUp: number; // minimal ishlash vaqti, soat
  ramp: number; // MVt/soat
  maxWindows: number; // oynalar soni (BESS uchun har rejim bo'yicha)
  buyPrice: number;
  fixed: number; // raund uchun doimiy xarajat
  energyMWh?: number; // BESS sig'imi
  hydroHours?: number; // GES: kunlik zaxira = cap * hydroHours * fasl koeffitsienti
  blurb: string;
}

export interface Round {
  name: string;
  season: "spring" | "summer" | "autumn" | "winter";
  peak: number; // nominal cho'qqi, MVt (2 firma uchun)
  shape: "winter" | "summer" | "blend";
  heat?: { from: number; to: number; boost: number };
  solarPeak: number; // 0..1 (cap ga nisbatan)
  sunrise: number;
  sunset: number;
  wind: number; // o'rtacha ulush
  hydro: number; // GES suvi koeffitsienti
  n1?: boolean;
  note: string;
}

export interface UnitState {
  id: string;
  kind: UnitKind;
  owner: number;
  boughtRound: number;
  paid: number;
  windows: Window[];
}

export interface Offer {
  id: string;
  kind: UnitKind;
  price: number;
  taken: boolean;
  takenBy?: number;
}

export type Phase = "draft" | "plan" | "operate" | "settle" | "final";
export type PlanMode = "sequential" | "closed";

export interface Settings {
  nFirms: number;
  rounds: number;
  planMode: PlanMode;
  /** O'quv rejimi uchun: qaysi birliklar bilan boshlash (default: ies, gtu, sun) va draft o'chirilgan */
  tutorial?: number;
}

export interface FirmState {
  name: string;
  capital: number;
  draftPassed: boolean;
  planPassed: boolean;
  submitted: boolean;
  ensTotal: number;
  blame: number;
  profitTotal: number;
}

export interface RoundSummary {
  round: number;
  profits: number[];
  ens: number;
  reliability: number;
  collapse: boolean;
  avgPrice: number;
}

export interface GameState {
  v: 1;
  seed: string;
  settings: Settings;
  round: number; // 1..rounds
  phase: Phase;
  firms: FirmState[];
  units: UnitState[];
  offers: Offer[];
  draftOrder: number[];
  turn: number | null; // navbat egasi (draft va ketma-ket rejalashtirish), yopiq rejimda null
  actionsInPlan: number[];
  result: RoundResult | null;
  history: RoundSummary[];
  nextUnitNo: number;
}

export type Action =
  | { t: "buy"; firm: number; offer: string }
  | { t: "pass"; firm: number }
  | { t: "commitWindow"; firm: number; unit: string; window: Window }
  | { t: "editWindow"; firm: number; unit: string; index: number; window: Window | null }
  | { t: "submitPlan"; firm: number }
  | { t: "revealPlans"; plans: Record<string, Window[]> }
  | { t: "advancePhase"; force?: boolean };

export interface Scenario {
  round: number;
  name: string;
  info: Round;
  demandF: number[];
  demandR: number[];
  sunF: number[];
  sunR: number[];
  windF: number[];
  windR: number[];
  sigmaDemand: number[]; // MVt
  sigmaSun: number[]; // cap ulushida
  sigmaWind: number[];
  hydroMWhFactor: number;
  n1: boolean;
}

export type LimitFlag = "" | "ramp" | "cap" | "outage" | "trip" | "energy" | "soc" | "min";

export interface UnitHourly {
  out: number[]; // MVt (BESS: zaryaddan chiqish; zaryad alohida)
  charge: number[];
  limit: LimitFlag[]; // shu soatdagi asosiy cheklov
  headroom: number[]; // mavjud, lekin ishlatilmagan quvvat (zaxira), MVt
  committed: boolean[];
  started: boolean[];
}

export interface UnitResult extends UnitHourly {
  id: string;
  kind: UnitKind;
  owner: number;
  energy: number;
  chargeEnergy: number;
  revenue: number;
  varCost: number;
  startCost: number;
  starts: number;
  fixed: number;
  chargeCost: number;
  surplusPenalty: number;
  curtailed: number; // MVt·soat
  loadFactor: number; // energy / (cap * 24)
  net: number;
  outage: { start: number; dur: number } | null;
  tripped: { start: number; dur: number } | null;
}

export interface HourResult {
  demand: number;
  demandF: number;
  price: number;
  ens: number;
  surplus: number;
  curtail: number;
  charge: number;
  gen: number;
  marginal: string | null;
}

export interface FirmResult {
  revenue: number;
  varCost: number;
  startCost: number;
  fixed: number;
  chargeCost: number;
  surplusPenalty: number;
  ensShare: number;
  profitRaw: number;
  profit: number;
}

export interface GameEvent {
  hour: number;
  kind: "outage" | "n1" | "restore";
  unit: string;
  text: string;
}

export interface RoundResult {
  hours: HourResult[];
  units: Record<string, UnitResult>;
  firms: FirmResult[];
  ensTotal: number;
  demandEnergy: number;
  reliability: number; // %
  collapse: boolean;
  avgPrice: number;
  events: GameEvent[];
  /** ENS uchun "aybdorlik": ENS soatlarida o'chiq turgan quvvatga mutanosib (MVt·soat) */
  ensBlame: number[];
}
