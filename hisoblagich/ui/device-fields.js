// "Uyingizdagi qurilmalar" maydonlari: kabinet va CSV tahlili uchun bitta.
import { h } from './dom.js';
import { CATALOG } from '../engine/catalog.js';

export function deviceFields(selected = [], legend = 'Uyingizdagi qurilmalar va quvvati (Vt)') {
  const rows = Object.entries(CATALOG).map(([kind, info]) => {
    const current = selected.find((d) => d.kind === kind);
    return h('div', { class: 'kb-device' },
      h('label', { class: 'kb-check' }, h('input', { type: 'checkbox', name: 'kind', value: kind, checked: Boolean(current) }), info.label),
      h('input', { type: 'number', name: `w-${kind}`, min: 1, max: 20000, value: current?.nominal_w ?? info.nominalW, 'aria-label': `${info.label}: quvvati, Vt` }));
  });
  return h('fieldset', { class: 'kb-devices' }, h('legend', { text: legend }), rows);
}

/** @param {HTMLFormElement} form */
export const readDevices = (form) => [...form.querySelectorAll('input[name="kind"]:checked')].map((box) => ({
  kind: box.value,
  nominalW: form.elements[`w-${box.value}`].value,
}));
