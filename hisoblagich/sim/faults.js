// Nosozlik inyektori: turlar ro'yxati va kuchning vaqt bo'yicha asta o'sishi.
import { HOUR } from '../engine/util.js';

export const FAULTS = {
  'fridge.compressorWear': { kind: 'fridge', label: 'Muzlatgich: kompressor yeyilishi', rampHours: 48 },
  'fridge.shortCycling': { kind: 'fridge', label: 'Muzlatgich: qisqa sikl', rampHours: 6 },
  'ac.weakCapacitor': { kind: 'ac', label: 'Konditsioner: zaif kondensator', rampHours: 48 },
  'pump.shortCycling': { kind: 'pump', label: 'Nasos: qisqa sikl', rampHours: 0 },
  'pump.dryRun': { kind: 'pump', label: 'Nasos: quruq ishlash', rampHours: 0 },
  'kettle.scale': { kind: 'kettle', label: 'Choynak: nakip', rampHours: 48 },
  'boiler.scale': { kind: 'boiler', label: 'Boyler: nakip', rampHours: 48 },
  'microwave.powerDrift': { kind: 'microwave', label: 'Mikroto‘lqinli pech: quvvat og‘ishi', rampHours: 48 },
  'house.looseContact': { kind: 'house', label: 'Kirishda bo‘sh kontakt', rampHours: 48 },
  'iron.leftOn': { kind: 'iron', label: 'Dazmol unutildi', rampHours: 0 },
  'voltage.sag': { kind: 'grid', label: 'Tarmoqda kuchlanish pasayishi', rampHours: 0 },
};

/** 0…1: boshlanishdan oldin 0, `rampHours` ichida `strength` gacha o'sadi. */
export function severity(fault, ms) {
  if (ms < fault.startMs) return 0;
  const ramp = (fault.rampHours ?? FAULTS[fault.type]?.rampHours ?? 0) * HOUR;
  return fault.strength * (ramp ? Math.min(1, (ms - fault.startMs) / ramp) : 1);
}

export function severityOf(faults, type, ms) {
  let s = 0;
  for (const f of faults) if (f.type === type) s = Math.max(s, severity(f, ms));
  return s;
}
