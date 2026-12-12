// Avto sxema qurilmalarini layout xonasiga joylash (View3D `o.avtoMoslash` hook'i). Sxema mantiqi o‘zgarmaydi — faqat 3D joy:
//   shit   — layout shiti (2.4×2.0) ichida, 2D tartibda, masshtab ×vrMasshtab (1.6) — sig‘maguncha kichraytiriladi;
//   qolgan hammasi (lampa, lyuminestsent, kalit, rozetka, motor…) — STEND: shitning o‘ng yonidagi doska (o‘sha balandlikda):
//   tepada yoritish, o‘rtada kalit/rozetka, pastda polkada motorlar. Talaba bitta joyda turib hammasini ulaydi; menyudan
//   tanlanganda kamera o‘sha qurilmaga yaqinlashadi (joy.fokus). Stend qurilmalari j.tur = 'devor' (sim devor bo‘ylab),
//   modeli j.model (asl joy turi) bo‘yicha.
// DIN reykalar qurilma qatorlariga mos (avto.uyDin) — RoomBuilder ularni chizadi (jami kamida shit.din ta).
// Sof funksiya (DOM/three yo‘q): Node'da sinaladi.

const CHET = { chap: 115, ong: 115, tepa: 120, past: 135 }; // avtoJoylash dagi 2D chetlar (px)

/** 2D chegarasi (avtoJoylash bilan bir xil) */
export function shit2dChegara(shitEl) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const e of shitEl) {
    const [x, y] = e.pozitsiya2d;
    x0 = Math.min(x0, x - CHET.chap); y0 = Math.min(y0, y - CHET.tepa); x1 = Math.max(x1, x + CHET.ong); y1 = Math.max(y1, y + CHET.past);
  }
  if (!shitEl.length) { x0 = 0; y0 = 0; x1 = 200; y1 = 200; }
  return { x0, y0, x1, y1, bw: x1 - x0, bh: y1 - y0 };
}

/** Qiymatlarni yaqinligi bo‘yicha guruhlash (DIN qatorlari): o‘rtachalar, kamayish tartibida. */
export function qatorlar(ys, tol = 0.09) {
  const s = [...ys].sort((a, b) => b - a);
  const g = [];
  for (const y of s) { const o = g.at(-1); if (o && o.oxirgi - y <= tol) { o.yig += y; o.n++; o.oxirgi = y; } else g.push({ yig: y, n: 1, oxirgi: y }); }
  return g.map((o) => +(o.yig / o.n).toFixed(4));
}

/** DIN reykalar: qurilma qatorlari + bo‘sh joylarga teng taqsimlangan qo‘shimchalar (jami ≥ n). */
export function dinReykalar(qatorY, { y0, bal, n = 3 }) {
  const r = [...qatorY];
  const standart = Array.from({ length: n }, (_, i) => y0 + bal - (bal / n) * (i + 0.5));
  for (const y of standart) { if (r.length >= n) break; if (r.every((q) => Math.abs(q - y) > 0.25)) r.push(y); }
  return r.sort((a, b) => b - a);
}

/**
 * avto (avtoJoylash natijasi) → yangi avto: shu layout xonasi uchun. lab — Lab (els: tur, id, pozitsiya2d).
 * joyTuri — avto.joy dagi tur ishlatiladi (lab-v1 qoidasi), shuning uchun joyTuri import qilinmaydi.
 */
export function avtoMoslash(L, avto, lab, { masshtab } = {}) {
  const W = L.olcham.x, H = L.olcham.h, s = L.shit;
  const shX = s.x - W / 2, y0 = s.pol ?? 0.2, cy = y0 + s.bal / 2;
  const tur = (e) => avto.joy.get(e.id)?.tur || 'shit';
  const tartib = (a, b) => a.pozitsiya2d[0] - b.pozitsiya2d[0] || a.pozitsiya2d[1] - b.pozitsiya2d[1];
  const shitEl = lab.els.filter((e) => tur(e) === 'shit');
  const ch = shit2dChegara(shitEl);
  const ichW = s.en - 0.2, ichH = s.bal - 0.22;
  const kMax = avto.K * (masshtab ?? s.vrMasshtab ?? 1.6);
  const K = Math.min(kMax, ichW / ch.bw, ichH / ch.bh);
  const w = ch.bw * K, h = ch.bh * K;
  const map2d = (x, y) => [shX - w / 2 + (x - ch.x0) * K, cy + h / 2 - (y - ch.y0) * K];
  const joy = new Map();
  for (const e of shitEl) joy.set(e.id, { ...avto.joy.get(e.id), tur: 'shit', pos: [...map2d(...e.pozitsiya2d), 0.008], K });
  // Stend: shitdan tashqaridagi barcha qurilmalar (lampa, kalit, rozetka, motor…) — shitning o‘ng yonida, o‘sha devorda
  const stend = stendJoylash(L, avto, lab.els.filter((e) => tur(e) !== 'shit').sort(tartib).map((e) => ({ e, joy: tur(e) })));
  for (const [id, j] of stend.joy) joy.set(id, j);
  const qY = qatorlar(shitEl.map((e) => joy.get(e.id).pos[1]));
  return {
    ...avto,
    K, x0: ch.x0, y0: ch.y0,
    map2d,
    joy,
    shit: { pozitsiya: [shX, cy, 0], olcham: [s.en, s.bal, 0.16] },
    s3: { ...avto.s3, xona: { kenglik: W, balandlik: H, chuqurlik: L.olcham.z }, bezaklar: [] }, // korpus — RoomBuilder da
    uyDin: dinReykalar(qY, { y0, bal: s.bal, n: s.din ?? 3 }),
    uyMasshtab: K / avto.K,
    uyStend: stend.stend,
  };
}

// Stend qurilmalarining o‘lchami (m, model masshtabi bilan): [eni, bo‘yi]. tur — lab-v1 qurilma turi; qolganlari — naqsh (2D rasm).
const STEND_OLCHAM = {
  lampochka: [0.16, 0.3], lampa_patron: [0.16, 0.3], lyum_lampa: [0.78, 0.1],
  kalit_1: [0.13, 0.13], motor_3f: [0.48, 0.3], motor_6: [0.48, 0.3], motor_1f: [0.48, 0.3],
};
const NAQSH_OLCHAM = [0.12, 0.16]; // naqsh (×U) — taxminiy katak
const GURUH = { shift: 0, devor: 1, pol: 2 }; // tepadan pastga: yoritish, devor qurilmalari, motorlar

/**
 * Stend joyi va qurilmalari. items: [{ e, joy }] (joy — asl joy turi). Qaytaradi { stend, joy: Map }:
 *   stend — { x0, x1, y0, y1, polkalar: [y], kronshteynlar: [[x, y, z]] } (RoomBuilder chizadi) yoki null (qurilma yo‘q);
 *   joy   — id → { tur: 'devor', model, pos, K, masshtab, aylanY, fokus }.
 */
export function stendJoylash(L, avto, items) {
  const joy = new Map();
  if (!items.length) return { stend: null, joy };
  const W = L.olcham.x, s = L.shit;
  const shX = s.x - W / 2, y0 = s.pol ?? 0.2, y1 = y0 + s.bal;
  const x0 = shX + s.en / 2 + 0.16, x1 = Math.min(W / 2 - 0.25, x0 + 1.6);
  const U = s.vrMasshtab ?? 1.6;
  const olcham = (e) => STEND_OLCHAM[e.tur] || NAQSH_OLCHAM.map((q) => q * (U / 1.6));
  const gx = 0.04, gy = 0.07, en = x1 - x0;
  // qatorlar: guruh ichida chapdan o‘ngga, sig‘masa yangi qator
  const qatorlar = [];
  for (const it of [...items].sort((a, b) => GURUH[a.joy] - GURUH[b.joy])) {
    const [w, h] = olcham(it.e);
    const q = qatorlar.at(-1);
    if (q && q.guruh === GURUH[it.joy] && q.w + gx + w <= en) { q.el.push({ ...it, w, h }); q.w += gx + w; q.h = Math.max(q.h, h); }
    else qatorlar.push({ guruh: GURUH[it.joy], el: [{ ...it, w, h }], w, h });
  }
  const jamiH = qatorlar.reduce((a, q) => a + q.h, 0);
  const oraliq = Math.max(gy, Math.min(0.3, (s.bal - jamiH) / (qatorlar.length + 1)));
  const polkalar = [], kronshteynlar = [];
  let y = y1 - oraliq;
  for (const q of qatorlar) {
    const bosh = (en - q.el.reduce((a, it) => a + it.w, 0)) / (q.el.length + 1);
    let x = x0 + bosh;
    const past = y - q.h;
    if (q.guruh === GURUH.pol) polkalar.push(past);
    for (const it of q.el) {
      const cx = x + it.w / 2, j0 = avto.joy.get(it.e.id) || {};
      const lampa = it.e.tur === 'lampochka' || it.e.tur === 'lampa_patron', lyum = it.e.tur === 'lyum_lampa';
      let j;
      if (it.joy === 'pol') { // motor — polka ustida (model boshi — tagi)
        j = { pos: [cx, past, 0.15], fokus: { nishon: [0, 0.16, 0], pos: [0.18, 0.3, 0.62] } };
      } else if (lampa || lyum) { // kronshteynga osilgan (model boshi — tepasi); lampa klemmalari oldga qaraydi
        const z = lampa ? 0.12 : 0.1;
        kronshteynlar.push([cx, y, z]);
        j = { pos: [cx, y - 0.02, z], aylanY: lampa ? Math.PI : 0, fokus: { nishon: [0, lampa ? -0.07 : -0.04, 0.02], pos: [0.06, 0.12, lampa ? 0.5 : 0.62] } };
      } else { // naqsh / kalit — doskaga mahkamlangan (model boshi — markazi)
        const K = it.e.tur === 'kalit_1' ? j0.K : (j0.K ?? 0.0006) * U;
        j = { pos: [cx, y - q.h / 2, 0.004], K, fokus: { nishon: [0, 0, 0.04], pos: [0.06, 0.03, 0.46] } };
      }
      joy.set(it.e.id, { ...j0, tur: 'devor', model: it.joy, ...j });
      x += it.w + bosh;
    }
    y = past - oraliq;
  }
  return { stend: { x0, x1, y0, y1, polkalar, kronshteynlar }, joy };
}
