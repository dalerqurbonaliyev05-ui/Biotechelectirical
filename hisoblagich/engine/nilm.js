// 3-bosqich: ON/OFF sakrashlarni sikllarga juftlash va qurilmani taxmin qilish (NILM-light).
import { CONFIG } from './config.js';
import { CATALOG } from './catalog.js';

/** Bitta bo'shliqsiz bo'lakning sakrashlaridan sikllar yasaydi. */
export function pairSteps(steps, config = CONFIG) {
  const p = config.pairing;
  const open = [];
  const done = [];
  const recent = []; // oxirgi sutkaning barqaror darajalari — uyning fon yuki shulardan

  const close = (cycle, ms, by) => {
    cycle.offMs = ms;
    cycle.closedBy = by;
    open.splice(open.indexOf(cycle), 1);
    done.push(cycle);
  };

  for (const step of steps) {
    if (step.delta > 0) {
      const dI = step.vAfter ? step.delta / step.vAfter : null;
      open.push({
        onMs: step.ms,
        offMs: null,
        powerW: step.delta,
        peakW: step.peakW,
        startS: step.startS,
        v: step.vAfter,
        // Yuk ulanganda kuchlanish pasayishi / tok o'sishi (bo'sh kontakt gipotezasi uchun).
        rEst: dI && step.vBefore ? (step.vBefore - step.vAfter) / dI : null,
        loadDropRel: null,
        loadDropMs: null,
        closedBy: null,
        // extract.js qo'shadigan ixtiyoriy belgilar (sakrash PF'i, uch fazali sakrash).
        pf: step.pf ?? null,
        threePhase: Boolean(step.threePhase),
      });
    } else {
      const drop = -step.delta;
      let best = null;
      let bestErr = Infinity;
      for (const c of open) {
        const err = Math.abs(drop - c.powerW);
        if (err <= Math.max(p.tolAbsW, p.tolRel * c.powerW) && err / c.powerW < bestErr) {
          best = c;
          bestErr = err / c.powerW;
        }
      }
      if (best) {
        close(best, step.ms, 'edge');
      } else {
        // Ishlayotgan yirik yukning qisman kamayishi (masalan, nasos quruq ishlay boshladi).
        const partial = [...open].reverse().find((c) =>
          c.powerW >= 300 &&
          drop / c.powerW >= p.loadDropMinRel && drop / c.powerW <= p.loadDropMaxRel &&
          (step.ms - c.onMs) / 1000 <= p.loadDropWithinS);
        const pair = partial ? null : findPair(open, drop, p.comboTolRel);
        if (partial) {
          partial.loadDropRel = drop / partial.powerW;
          partial.loadDropMs = step.ms;
          partial.fullPowerW = partial.powerW;
          partial.powerW -= drop;
        } else if (pair) {
          for (const c of pair) close(c, step.ms, 'edge');
        }
      }
    }
    // Muvofiqlik: umumiy quvvat "fon + ochiq yuklar"dan past bo'lsa, kimdir allaqachon o'chgan
    // (o'chish sakrashi boshqa hodisa bilan qo'shilib yo'qolgan).
    recent.push({ ms: step.ms, level: Math.min(step.before, step.after) });
    while (recent[0].ms < step.ms - 24 * 3600000) recent.shift();
    const floor = recent.reduce((m, r) => Math.min(m, r.level), Infinity);
    // Katta yuk asosan rezistiv: kuchlanish pasaysa quvvati ham kamayadi, bu o'chish emas.
    const expected = (c) => (c.powerW >= 900 && c.v && step.vAfter ? c.powerW * (step.vAfter / c.v) ** 2 : c.powerW);
    let sum = open.reduce((s, c) => s + expected(c), 0);
    while (open.length && step.after < floor + sum - Math.max(p.tolAbsW, p.consistencyRel * sum)) {
      const excess = floor + sum - step.after;
      const victim = open.reduce((a, c) => (Math.abs(c.powerW - excess) < Math.abs(a.powerW - excess) ? c : a));
      sum -= expected(victim);
      close(victim, step.ms, 'forced');
    }
  }
  return done.concat(open).sort((a, b) => a.onMs - b.onMs);
}

function findPair(open, drop, tolRel) {
  for (let i = 0; i < open.length; i++) {
    for (let j = i + 1; j < open.length; j++) {
      if (Math.abs(open[i].powerW + open[j].powerW - drop) <= tolRel * drop) return [open[i], open[j]];
    }
  }
  return null;
}

const gauss = (x, sigma) => Math.exp(-0.5 * (x / sigma) ** 2);

function candidates(registry) {
  if (registry?.length) {
    return registry.map((d) => ({
      id: d.id, kind: d.kind, nominalW: d.nominalW ?? CATALOG[d.kind]?.nominalW, ratedPf: d.ratedPf ?? null,
    }));
  }
  return Object.keys(CATALOG).map((kind) => ({ id: kind, kind, nominalW: null, ratedPf: null }));
}

/** Rezistiv yuk quvvatini nominal kuchlanishga keltirish. */
export function normalizedPower(cycle, load, config = CONFIG) {
  const power = cycle.fullPowerW ?? cycle.powerW;
  if (load !== 'resistive' || !cycle.v) return power;
  return power * (config.grid.nominalV / cycle.v) ** 2;
}

/**
 * Siklni nomzod qurilmalarga solishtiradi. Ro'yxat (registry) bo'lsa nominal quvvatiga,
 * bo'lmasa katalog diapazoniga qarab.
 * @returns {{deviceId:string, kind:string, probs:Record<string,number>}}
 */
export function classify(cycle, registry = null, config = CONFIG, hasNeighbour = null) {
  const n = config.nilm;
  const durationS = cycle.offMs == null ? null : (cycle.offMs - cycle.onMs) / 1000;
  const scored = candidates(registry).map((c) => {
    const entry = CATALOG[c.kind];
    if (!entry) return { ...c, score: 0 };
    // Uch fazali motor faqat uchala fazada bir vaqtdagi sakrashdan taniladi.
    if (entry.threePhase && !cycle.threePhase) return { ...c, score: 0 };
    const power = normalizedPower(cycle, entry.load, config);
    let score;
    if (c.nominalW) {
      score = gauss(Math.log(power / c.nominalW), n.sigmaPowerRegistry);
    } else {
      const [lo, hi] = entry.match.powerW;
      const outside = power < lo ? Math.log(lo / power) : power > hi ? Math.log(power / hi) : 0;
      // Diapazon ichida ham tipik nominalga yaqinlik biroz ustunlik beradi.
      score = gauss(outside, 0.1) * gauss(Math.log(power / entry.nominalW), 0.5);
    }
    if (durationS != null) {
      // Termostatli va motorli yuklarda davomiylik keng tarqaladi, lekin tartibi saqlanadi.
      const ratio = Math.log(Math.max(durationS, 1) / entry.match.onS);
      const fit = gauss(ratio, n.sigmaDuration);
      // Nosozlik ishni UZAYTIRADI: odatdagidan uzun sikl qurilmani "tanib bo'lmaydigan" qilmasin.
      // Faqat ro'yxatdagi qurilmaga (quvvati aniq ma'lum) qo'llanadi.
      score *= c.nominalW && ratio > 0 ? Math.max(fit, n.longRunFloor) : fit;
    }
    if (cycle.pf != null) {
      // Pasportdagi PF bo'lsa — unga, bo'lmasa yuk turiga xos qiymatga solishtiriladi.
      const [center, sigma] = c.ratedPf ? [c.ratedPf, n.sigmaPfRegistry] : n.pfByLoad[entry.load] ?? [0.9, 0.2];
      score *= Math.max(gauss(cycle.pf - center, sigma), n.pfFloor);
    }
    if (cycle.threePhase && !entry.threePhase) score *= n.singleOnThreePhase;
    // Termostatli qurilma (dazmol, isitgich) impulslar seriyasi bilan ishlaydi; yakka impuls — boshqa narsa.
    if (durationS != null && entry.pulsed && hasNeighbour && !hasNeighbour(cycle, entry.limits.sessionGapS)) {
      score *= n.loneP;
    }
    return { ...c, score };
  });
  const total = scored.reduce((s, c) => s + c.score, n.unknownScore);
  const probs = {};
  let best = null;
  for (const c of scored) {
    const pr = c.score / total;
    if (pr >= 0.05) probs[c.id] = Math.round(pr * 100) / 100;
    if (!best || c.score > best.score) best = c;
  }
  if (!best || best.score / total < n.minProbability) return { deviceId: 'unknown', kind: 'unknown', probs };
  return { deviceId: best.id, kind: best.kind, probs };
}
