// Avto sxema qurilmalarini layout xonasiga joylash (View3D `o.avtoMoslash` hook'i). Sxema mantiqi o‘zgarmaydi — faqat 3D joy:
//   shit   — layout shiti (2.4×2.0) ichida, 2D tartibda, masshtab ×vrMasshtab (1.6) — sig‘maguncha kichraytiriladi;
//   devor  — shimol devorining o‘ng qismi (lampa/rozetka/kalit), bitta qator;
//   shift  — shitning o‘ng-old tomonida shiftda (S3 dan ko‘rinadi);
//   pol    — motorlar polda, shimol devorining o‘ng qismi oldida (2 ustun).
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
  // devor: shimol devorining o‘ng qismi
  const devorEl = lab.els.filter((e) => tur(e) === 'devor').sort(tartib);
  const dx0 = shX + s.en / 2 + 0.45, dx1 = W / 2 - 0.3;
  const dq = devorEl.length > 1 ? Math.min(0.42, (dx1 - dx0) / (devorEl.length - 1)) : 0;
  devorEl.forEach((e, i) => { const j = avto.joy.get(e.id); joy.set(e.id, { ...j, pos: [dx0 + i * dq, j.pos[1], 0.002] }); });
  // shift: o‘ng-old tomonda, bitta qator (z 0.85), devorga sig‘adigan qilib
  const shiftEl = lab.els.filter((e) => tur(e) === 'shift').sort(tartib);
  const qadam = (e) => (e.tur === 'lyum_lampa' ? 0.85 : 0.6);
  const jami = shiftEl.reduce((a, e, i) => a + (i ? qadam(e) : 0), 0);
  let sx = Math.max(-W / 2 + 0.6, Math.min(W / 2 - 0.5 - jami, 1.7 - jami / 2));
  shiftEl.forEach((e, i) => {
    if (i) sx += qadam(e);
    const j = avto.joy.get(e.id);
    joy.set(e.id, { ...j, pos: [sx, H, j.pos[2] + 0.35] });
  });
  // pol: motorlar — shimol devorining o‘ng qismi oldida, 2 ustun
  const polEl = lab.els.filter((e) => tur(e) === 'pol').sort(tartib);
  polEl.forEach((e, i) => {
    const j = avto.joy.get(e.id);
    joy.set(e.id, { ...j, pos: [dx0 + 0.15 + (i % 2) * 0.65, 0, 0.75 + Math.floor(i / 2) * 0.7] });
  });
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
  };
}
