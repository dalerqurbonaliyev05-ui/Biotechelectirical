// "Uyingizdagi qurilmalar" maydonlari: kabinet va CSV tahlili uchun bitta.
import { h } from './dom.js';
import { CATALOG } from '../engine/catalog.js';

export function deviceFields(selected = [], legend = 'Uyingizdagi qurilmalar va quvvati (Vt)') {
  const rows = Object.entries(CATALOG).map(([kind, info]) => {
    const current = selected.find((d) => d.kind === kind);
    return h('div', { class: 'kb-device' },
      h('label', { class: 'kb-check' }, h('input', { type: 'checkbox', name: 'kind', value: kind, checked: Boolean(current) }), info.label),
      h('input', { type: 'number', name: `w-${kind}`, min: 1, max: 20000, value: current?.nominal_w ?? info.nominalW, 'aria-label': `${info.label}: quvvati, Vt` }),
      h('details', { class: 'kb-pasport' },
        h('summary', { text: 'Pasport (ixtiyoriy)' }),
        h('label', null, 'Model',
          h('input', { type: 'text', name: `m-${kind}`, maxlength: 60, value: current?.model ?? '', placeholder: 'masalan, Kärcher K5' })),
        h('label', null, 'Quvvat koeffitsienti (cos φ)',
          h('input', { type: 'number', name: `pf-${kind}`, min: 0.3, max: 1, step: 0.01, value: current?.rated_pf ?? '', placeholder: 'yorliqda bo‘lsa' }))));
  });
  return h('fieldset', { class: 'kb-devices' }, h('legend', { text: legend }), rows);
}

/** @param {HTMLFormElement} form */
export const readDevices = (form) => [...form.querySelectorAll('input[name="kind"]:checked')].map((box) => ({
  kind: box.value,
  nominalW: form.elements[`w-${box.value}`].value,
  model: form.elements[`m-${box.value}`]?.value.trim() || undefined,
  ratedPf: form.elements[`pf-${box.value}`]?.value || undefined,
}));
