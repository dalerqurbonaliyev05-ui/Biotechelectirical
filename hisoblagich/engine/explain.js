// 8-bosqich: `reason` dan tushunarli o'zbekcha matn. UI va Telegram shu funksiyadan foydalanadi.
// Hech qachon "aniq buziladi" deyilmaydi — faqat ehtimol va belgi.
import { CATALOG, kindLabel } from './catalog.js';
import { FEATURE_INFO } from './features.js';

export const DISCLAIMER = 'Bu tashxis emas, ehtiyot choralari uchun signal. Qurilmani malakali usta ko‘rishi kerak.';

const duration = (s) => (s >= 90 ? `${Math.round(s / 60)} daqiqa` : `${Math.round(s)} s`);
const value = (feature, x) => {
  if (feature === 'duty') return `${Math.round(x * 100)} %`;
  if (feature === 'powerW') return `${Math.round(x)} Vt`;
  return duration(x);
};

function featureLine(f) {
  const arrow = f.changePct >= 0 ? `+${f.changePct}` : `${f.changePct}`;
  return `${FEATURE_INFO[f.feature].label}: ${value(f.feature, f.baseline)} → ${value(f.feature, f.current)} (${arrow} %)`;
}

/**
 * @param {import('./types.js').Alert} alert
 * @param {string} [label] egasi bergan qurilma nomi
 */
export function explain(alert, label) {
  const entry = CATALOG[alert.deviceKind];
  const name = label ?? entry?.label ?? kindLabel(alert.deviceKind);
  const r = alert.reason;
  const base = { disclaimer: DISCLAIMER };
  switch (alert.kind) {
    case 'run_warning':
      return {
        ...base,
        title: `${name}: ehtiyot bo‘ling`,
        observed: `${name} ${r.currentMin} daqiqadan beri to‘xtamay ishlayapti.`,
        why: 'Yana shunday davom etsa qizish xavfi oshadi.',
        advice: entry?.advice ?? 'Qurilmani tekshiring.',
      };
    case 'run_too_long':
      return {
        ...base,
        title: `Uzoq ishlash xavfi: ${name.toLowerCase()}`,
        observed: `${name} ${r.currentMin} daqiqadan beri to‘xtovsiz yoniq.`,
        why: 'Yong‘in va shikastlanish xavfi mavjud.',
        advice: entry?.advice || 'Qurilmani o‘chiring va elektrik chaqiring.',
      };
    case 'short_cycling':
      return {
        ...base,
        title: `${name}: tez-tez yoqilib-o‘chmoqda`,
        observed: `Oxirgi 1 soatda ${r.startsLastHour} marta ishga tushdi, har safar taxminan ${duration(r.typicalOnS)}.`,
        why: entry.why,
        advice: entry.advice,
      };
    case 'dry_run':
      return {
        ...base,
        title: `${name}: quruq ishlash belgisi`,
        observed: `Yuk ${r.dropPct} % kamaydi, nasos ${r.currentMin} daqiqadan beri ishlayapti.`,
        why: 'Suvsiz ishlash nasos motorini qizdirib shikastlashi mumkin.',
        advice: entry.advice,
      };
    case 'voltage_low':
    case 'voltage_high':
    case 'frequency_low':
    case 'frequency_high': {
      const what = (alert.kind.startsWith('voltage') ? 'Kuchlanish' : 'Chastota') + (r.phase ? ` (${r.phase} faza)` : '');
      return {
        ...base,
        title: `Tarmoq sifati: ${what.toLowerCase()} me’yordan chiqdi`,
        observed: `${what} ${r.extreme} ${r.unit} gacha ${alert.kind.endsWith('low') ? 'pasaydi' : 'ko‘tarildi'} ${r.ongoing === false
          ? `va ${r.currentMin} daqiqa me’yordan tashqarida bo‘ldi (hozir tiklangan).`
          : `va ${r.currentMin} daqiqadan beri me’yordan tashqarida.`}`,
        why: 'Bu qurilma aybi emas, lekin motorli va sezgir qurilmalarga zarar yetkazishi mumkin.',
        advice: 'Sezgir qurilmalarni vaqtincha o‘chiring va hududiy elektr tarmog‘i korxonasiga murojaat qiling.',
      };
    }
    case 'phase_loss':
      return {
        ...base,
        title: `${r.phase ?? 'Bir'} faza yo‘qoldi`,
        observed: r.ongoing === false
          ? `${r.phase ?? 'Bir'} fazada kuchlanish ${r.currentMin} daqiqa bo‘lmadi (hozir tiklangan).`
          : `${r.phase ?? 'Bir'} fazada ${r.currentMin} daqiqadan beri kuchlanish yo‘q, qolgan fazalar ishlayapti.`,
        why: 'Uch fazali motor ikki fazada ishlasa tez qiziydi va kuyishi mumkin.',
        advice: 'Uch fazali motorlarni darhol o‘chiring va elektrikka kirish avtomati, saqlagichlar va klemmalarni tekshirtiring.',
      };
    case 'phase_imbalance':
      return {
        ...base,
        title: 'Fazalar kuchlanishi teng emas',
        observed: `Fazalar orasidagi farq ${r.extreme} % gacha yetdi${r.ongoing === false
          ? ` va ${r.currentMin} daqiqa davom etdi (hozir tiklangan).`
          : `, ${r.currentMin} daqiqadan beri davom etmoqda.`}`,
        why: 'Nosimmetriya uch fazali motorlarda qo‘shimcha qizish beradi; sabab — fazalarga yuk notekis taqsimlangani yoki tarmoq.',
        advice: 'Bir fazali kuchli yuklarni fazalarga tengroq taqsimlang; davom etsa, elektr tarmog‘i korxonasiga murojaat qiling.',
      };
    case 'loose_contact':
      return {
        ...base,
        title: 'Kirish zanjirida bo‘sh kontakt ehtimoli (gipoteza)',
        observed: `Yuk ulanganda kuchlanish pasayishi oshdi: ${r.baselineOhm} Om → ${r.currentOhm} Om (+${r.changePct} %).`,
        why: 'Bo‘sh kontakt qizib, yong‘inga sabab bo‘lishi mumkin. Tarmoq tomonidagi o‘zgarish ham shunday ko‘rinishi mumkin.',
        advice: 'Kuchli yuklarni vaqtincha o‘chiring va elektrikka shit klemmalarini tekshirtiring.',
      };
    case 'daily_energy_up':
    case 'night_load_up':
      return {
        ...base,
        title: alert.kind === 'night_load_up' ? 'Tungi sarf oshgan' : 'Sutkalik sarf oshgan',
        observed: `${r.current} ${r.unit}, odatda ${r.baseline} ${r.unit} (+${r.changePct} %).`,
        why: 'Biror qurilma uzoq yoniq qolgan yoki ko‘p sarflayotgan bo‘lishi mumkin.',
        advice: 'Yoniq qolgan qurilmalarni tekshiring.',
      };
    default: {
      const since = r.days >= 1 ? `Oxirgi ${Math.round(r.days)} kunda` : 'Oxirgi soatlarda';
      return {
        ...base,
        title: `${name}: ehtiyot bo‘ling`,
        observed: `${since} odatdagidan og‘ish kuzatildi — ${r.features.map(featureLine).join('; ')}.`,
        why: entry.why,
        advice: entry.advice,
      };
    }
  }
}
