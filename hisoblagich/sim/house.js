// Namunaviy uy va qurilmalarning kun tartibi (ish kuni / dam olish kuni farqi bilan).
import { HOUR } from '../engine/util.js';
import { severityOf } from './faults.js';

const MIN = 60000;

export const SAMPLE_HOUSE = {
  meterId: 'demo-uy-1',
  baseW: 55, // router, zaryadlagichlar, kutish rejimi
  devices: [
    { id: 'fridge', kind: 'fridge', nominalW: 130 },
    { id: 'pump', kind: 'pump', nominalW: 600 },
    { id: 'kettle', kind: 'kettle', nominalW: 2200 },
    { id: 'boiler', kind: 'boiler', nominalW: 1500 },
    { id: 'microwave', kind: 'microwave', nominalW: 1200 },
    { id: 'washer', kind: 'washer', nominalW: 1900 },
    { id: 'stove', kind: 'stove', nominalW: 2800 },
    { id: 'iron', kind: 'iron', nominalW: 1750 },
    { id: 'tv', kind: 'tv', nominalW: 95 },
  ],
};

export const SUMMER_HOUSE = {
  ...SAMPLE_HOUSE,
  meterId: 'demo-uy-2',
  devices: [...SAMPLE_HOUSE.devices, { id: 'ac', kind: 'ac', nominalW: 950 }],
};

const lerp = (a, b, s) => a + (b - a) * s;
const spread = (random, rel) => 1 + rel * (2 * random() - 1);

export function fridgeCycle(device, startMs, random, faults) {
  const wear = severityOf(faults, 'fridge.compressorWear', startMs);
  const short = severityOf(faults, 'fridge.shortCycling', startMs);
  const hour = Math.floor((((startMs / HOUR + 5) % 24) + 24) % 24);
  const daytime = hour >= 7 && hour < 23 ? 1.07 : 0.95; // eshik ochilishi, xona harorati
  const onMin = lerp(14, 2, short) * (1 + 0.9 * wear) * daytime * spread(random, 0.07);
  const offMin = lerp(24, 2.5, short) * (1 - 0.3 * wear) * spread(random, 0.07);
  const watts = device.nominalW * (1 + 0.15 * wear);
  return {
    activation: {
      deviceId: device.id, startMs, endMs: startMs + onMin * MIN, watts, load: 'motor',
      surgeW: watts * 4.5, surgeS: 1.2 + 3 * wear,
    },
    offMs: offMin * MIN,
  };
}

/** Bitta qurilmaning bitta sutkadagi ishlashlari. */
export function dayPlan(device, { day, midnight, random, faults }) {
  const out = [];
  const weekday = (day + 4) % 7; // 1970-01-01 payshanba; 0 = yakshanba
  const weekend = weekday === 0 || weekday === 6;
  const at = (hour, jitterMin = 0) => midnight + hour * HOUR + jitterMin * MIN * (2 * random() - 1);
  const add = (startMs, durationS, extra = {}) => {
    out.push({ deviceId: device.id, startMs, endMs: startMs + durationS * 1000, watts: device.nominalW, load: 'resistive', ...extra });
  };
  const sev = (type, ms) => severityOf(faults, type, ms);

  switch (device.kind) {
    case 'kettle': {
      const hours = weekend ? [8.6, 11.2, 13.3, 16.4, 21.1] : [7.05, 8.05, 18.4, 21.2];
      for (const h of hours) {
        const t = at(h, 12);
        add(t, 205 * spread(random, 0.13) * (1 + 0.5 * sev('kettle.scale', t)));
      }
      break;
    }
    case 'microwave': {
      const hours = weekend ? [9.2, 13.6, 19.6] : [7.35, 19.3, 20.4];
      for (const h of hours) {
        const t = at(h, 10);
        add(t, 60 + 100 * random(), { load: 'electronic', watts: device.nominalW * (1 + 0.3 * sev('microwave.powerDrift', t)) });
      }
      break;
    }
    case 'boiler': {
      for (const [h, minutesOn] of [[6.15, 34], [12.1, 9], [16.9, 10], [22.45, 30]]) {
        const t = at(h, 8);
        add(t, minutesOn * 60 * spread(random, 0.12) * (1 + 0.5 * sev('boiler.scale', t)));
      }
      break;
    }
    case 'pump': {
      let busyUntil = 0; // bitta nasos ishlab turganda ikkinchi marta yonmaydi
      for (const h of [6.9, 7.75, 12.55, 18.1, 21.65]) {
        const t = Math.max(at(h, 6), busyUntil);
        const motor = { load: 'motor', surgeW: device.nominalW * 4, surgeS: 1.5 };
        const shortS = sev('pump.shortCycling', t);
        const dryS = sev('pump.dryRun', t);
        if (shortS > 0) {
          const bursts = Math.round(lerp(6, 24, shortS));
          for (let i = 0, s = t; i < bursts; i++) {
            const on = 35 * spread(random, 0.2);
            add(s, on, motor);
            s += (on + 45 * spread(random, 0.2)) * 1000;
          }
        } else if (dryS > 0) {
          add(t, lerp(8, 45, dryS) * 60, { ...motor, dropAfterS: 90, dropTo: 0.6 });
        } else {
          add(t, 240 * spread(random, 0.25), motor);
        }
        busyUntil = out.at(-1).endMs + 2 * MIN;
      }
      break;
    }
    case 'stove': {
      if (weekend) add(at(12.2, 15), 42 * 60 * spread(random, 0.2));
      add(at(18.8, 15), 33 * 60 * spread(random, 0.2));
      break;
    }
    case 'washer': {
      if (weekday === 2 || weekday === 6) {
        const t = at(10.2, 20);
        const heat = 14 * 60 * spread(random, 0.1);
        add(t, heat);
        add(t + (heat + 20) * 1000, 33 * 60, { watts: 260, load: 'motor' });
      }
      break;
    }
    case 'iron': {
      if (weekday === 1 || weekday === 4 || weekday === 0) {
        let t = at(7.6, 5);
        const end = t + 12 * MIN;
        while (t < end) {
          const on = 40 * spread(random, 0.15);
          add(t, on);
          t += (on + 50 * spread(random, 0.15)) * 1000;
        }
      }
      break;
    }
    case 'tv': {
      add(at(19.0, 20), (3.6 + random()) * 3600, { load: 'electronic' });
      break;
    }
    case 'ac': {
      const wear = (t) => sev('ac.weakCapacitor', t);
      for (const [from, to] of [[13.9, 17.2], [20.9, 23.3]]) {
        let t = at(from, 10);
        const end = at(to, 10);
        while (t < end) {
          const s = wear(t);
          const on = lerp(12, 4.5, s) * 60 * spread(random, 0.1);
          const watts = device.nominalW * (1 + 0.3 * s);
          add(t, on, { watts, load: 'motor', surgeW: watts * 3, surgeS: 1.2 + 7 * s });
          t += (on + lerp(9, 4, s) * 60 * spread(random, 0.1)) * 1000;
        }
      }
      break;
    }
    default:
      break;
  }
  return out;
}
