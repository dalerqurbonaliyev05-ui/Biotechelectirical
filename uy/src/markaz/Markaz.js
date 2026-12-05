// «EnergyVibe markazi» (VR hub): talaba markazda (ko‘z 1.60 m). Old egri ekran (bo‘limlar), chap menyu, o‘ng natijalar,
// orqada chiqish, podiumda «VR uy» gologrammasi (4 guruh). Hamma tanlash — qarash (o‘sha Dwell) yoki sichqoncha bosishi.
// VR ichida DOM yo‘q — barcha UI PanelRenderer panellarida.
import * as THREE from 'three';
import { oldSpec, menyuSpec, natijaPanelSpec, orqaSpec, kirishSpec, MENYU, NATIJA, ORQA, KIRISH, KARTA_SAHIFA } from './spec.js';
import { kartalar, guruhlar, tavsiya, GURUHLAR } from './kartalar.js';
import { natijalar } from './natijalar.js';
import { gsapTayyor, tweenlarniOchir } from '../animatsiya.js';
import { matnRang } from '../ui/PanelRenderer.js';

const D2R = Math.PI / 180;
import { MARKAZ_XONA, MARKAZ_KOZ as KOZ } from '../xona-turlari.js';

export { MARKAZ_XONA };
const PODIUM = { masofa: 1.35, bal: 0.95, r: 0.42 };

/** Markaz muhiti (View3D `o.sahna` hook'i): yumaloq xona, pol halqalari, shift nuri, podium, yorug‘lik. */
export function markazSahna(v) {
  const g = new THREE.Group();
  g.name = 'uy-markaz-muhit';
  const R = 4.6, H = MARKAZ_XONA.balandlik;
  v.scene.background = new THREE.Color(0xdde5ee);
  // devor: silindr (ichkaridan), pastdan yuqoriga gradient (vertex rang)
  const dg = new THREE.CylinderGeometry(R, R, H, 48, 4, true);
  const rang = [], c0 = new THREE.Color('#b7c6d4'), c1 = new THREE.Color('#eef3f8'); // och: pastda kulrang-ko‘k, tepada oq
  const p = dg.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = (p.getY(i) + H / 2) / H; const c = c0.clone().lerp(c1, k); rang.push(c.r, c.g, c.b); }
  dg.setAttribute('color', new THREE.Float32BufferAttribute(rang, 3));
  const devor = new THREE.Mesh(dg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }));
  devor.position.set(KOZ.x, H / 2, KOZ.z);
  // pol: och disk + halqa chiziqlari (bitta kanvas)
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#cdd6df'; x.fillRect(0, 0, 512, 512);
  for (let r = 40; r < 256; r += 36) { x.strokeStyle = r < 80 ? 'rgba(24,150,205,0.8)' : 'rgba(70,90,112,0.35)'; x.lineWidth = r < 80 ? 4 : 2; x.beginPath(); x.arc(256, 256, r, 0, Math.PI * 2); x.stroke(); }
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; x.strokeStyle = 'rgba(70,90,112,0.25)'; x.beginPath(); x.moveTo(256 + Math.cos(a) * 80, 256 + Math.sin(a) * 80); x.lineTo(256 + Math.cos(a) * 250, 256 + Math.sin(a) * 250); x.stroke(); }
  const ptx = new THREE.CanvasTexture(c); ptx.colorSpace = THREE.SRGBColorSpace;
  const pol = new THREE.Mesh(new THREE.CircleGeometry(R, 48), new THREE.MeshBasicMaterial({ map: ptx }));
  pol.rotation.x = -Math.PI / 2; pol.position.set(KOZ.x, 0.001, KOZ.z);
  // shift nuri halqasi va ko‘ruvchi atrofidagi halqa (emissiv)
  const nur = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.025, 8, 64), new THREE.MeshBasicMaterial({ color: '#FFB020', toneMapped: false }));
  nur.rotation.x = Math.PI / 2; nur.position.set(KOZ.x, H - 0.2, KOZ.z);
  // podium (gologramma ostida)
  const pod = new THREE.Mesh(new THREE.CylinderGeometry(PODIUM.r, PODIUM.r + 0.06, PODIUM.bal, 32), new THREE.MeshLambertMaterial({ color: '#a9b8c6', emissive: 0x4a5866 }));
  pod.position.set(KOZ.x, PODIUM.bal / 2, KOZ.z - PODIUM.masofa);
  const qir = new THREE.Mesh(new THREE.TorusGeometry(PODIUM.r, 0.012, 6, 48), new THREE.MeshBasicMaterial({ color: '#35C6F4', toneMapped: false }));
  qir.rotation.x = Math.PI / 2; qir.position.set(KOZ.x, PODIUM.bal + 0.002, KOZ.z - PODIUM.masofa);
  g.add(devor, pol, nur, pod, qir);
  for (const m of g.children) { m.userData.uyStatik = true; m.updateMatrix(); }
  v.scene.add(g);
  v.hemi = new THREE.HemisphereLight(0xdfe9ff, 0x8a96a3, 1.1);
  v.ambient = new THREE.AmbientLight(0xffffff, 0);
  v.oldNur = new THREE.DirectionalLight(0xffffff, 1.2);
  v.oldNur.position.set(1.5, 3.2, KOZ.z + 1);
  v.oldNur.target.position.set(0, 1, KOZ.z - 1.5);
  v.quyosh = null;
  v.scene.add(v.hemi, v.oldNur, v.oldNur.target);
  return { guruh: g, yoqot: () => { c.width = c.height = 0; } };
}

/** «VR uy» gologrammasi: izometrik, 4 blok (guruhlar) — har biri nazar nishoni (`uy:guruh:<id>`). */
function gologrammaQur(v, t) {
  const g = new THREE.Group();
  g.name = 'uy-gologramma';
  g.position.set(KOZ.x, PODIUM.bal + 0.015, KOZ.z - PODIUM.masofa);
  g.rotation.y = Math.PI / 4;
  const asos = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.012, 0.72), new THREE.MeshBasicMaterial({ color: '#35C6F4', transparent: true, opacity: 0.35, toneMapped: false }));
  g.add(asos);
  const BAL = [0.13, 0.17, 0.11, 0.15];
  const bloklar = new Map();
  GURUHLAR.forEach((gr, i) => {
    const bx = (i % 2 ? 0.17 : -0.17), bz = (i < 2 ? -0.17 : 0.17), h = BAL[i];
    const mat = new THREE.MeshBasicMaterial({ color: gr.rang, transparent: true, opacity: 0.78, toneMapped: false });
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.3, h, 0.3), mat);
    b.position.set(bx, h / 2 + 0.006, bz);
    b.userData = { tur: 'uy', id: `guruh:${gr.id}` };
    const tom = new THREE.Mesh(new THREE.ConeGeometry(0.23, 0.09, 4), mat);
    tom.rotation.y = Math.PI / 4;
    tom.position.set(0, h / 2 + 0.045, 0);
    tom.userData = b.userData;
    b.add(tom);
    // nom yozuvi (blok ustida, ko‘ruvchiga qaraydi)
    const c = document.createElement('canvas'); c.width = 320; c.height = 72;
    const x = c.getContext('2d');
    x.fillStyle = 'rgba(244,247,250,0.92)'; x.fillRect(0, 0, 320, 72);
    x.fillStyle = matnRang(gr.rang); x.font = 'bold 32px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    let f = 32; while (f > 18 && x.measureText(t(`uy.mk.g.${gr.id}`)).width > 304) { f -= 2; x.font = `bold ${f}px system-ui, sans-serif`; }
    x.fillText(t(`uy.mk.g.${gr.id}`), 160, 38);
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
    const yoz = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.0765), new THREE.MeshBasicMaterial({ map: tx, transparent: true, toneMapped: false, depthTest: false }));
    yoz.position.set(0, h / 2 + 0.14, 0);
    yoz.renderOrder = 6;
    b.add(yoz);
    g.add(b);
    v.bosiladigan.push(b, tom);
    bloklar.set(gr.id, { b, tom, yoz, mat, rang: gr.rang, c });
  });
  v.scene.add(g);
  return { g, bloklar };
}

export class Markaz {
  /** o: { v, panellar, uy, progress, sozlama, t, tx, nazariya, ovozYoqmi(), eshikka(id), markazla(), chiqish(), xabar(m), ovozAlmashtir() } */
  constructor(o) {
    this.o = o;
    this.bolim = 'bosh'; this.tab = 'hammasi'; this.sahifa = 0; this.tanlangan = null;
    this.ntab = 'maruza'; this.savol = 0; this.javob = {};
    const { v, panellar, t } = o;
    this.markaz = new THREE.Vector3(KOZ.x, 0, KOZ.z);
    const sc = this.scale();
    this.p = {
      old: panellar.qosh(oldSpec(t, 'bosh', this.malumot(), sc)),
      menyu: panellar.qosh(menyuSpec(t, 'bosh', sc)),
      natija: panellar.qosh(natijaPanelSpec(t, this.natija(), sc)),
      orqa: panellar.qosh(orqaSpec(t, sc)),
      kirish: panellar.qosh(kirishSpec(t, null, sc)),
    };
    this.p.old.joyla(this.markaz, 0, oldSpec(t, 'bosh', this.malumot()).y);
    this.p.menyu.joyla(this.markaz, MENYU.yaw * D2R, MENYU.y);
    this.p.natija.joyla(this.markaz, NATIJA.yaw * D2R, NATIJA.y);
    this.p.orqa.joyla(this.markaz, ORQA.yaw * D2R, ORQA.y);
    this.p.kirish.joyla(this.markaz, KIRISH.yaw * D2R, KIRISH.y);
    this.holo = gologrammaQur(v, t);
    this.yangila();
  }

  scale() { return this.o.sozlama.get().uiScale; }

  natija() {
    const jami = this.o.uy.rooms.filter((r) => r.type === 'scheme').length;
    return natijalar(this.o.progress.get(), jami);
  }

  malumot() {
    const { uy, progress, tx } = this.o;
    const p = progress.get();
    const k = kartalar(uy, p, { tx });
    const tv = tavsiya(uy, p);
    const nat = this.natija();
    return {
      testRejim: uy.unlockAll === true, kartalar: k, guruhlar: guruhlar(uy, p, { tx }), natija: nat, sozlama: this.o.sozlama.get(), ovoz: this.o.ovozYoqmi?.() ?? true,
      tavsiyaNom: tv ? k.find((x) => x.id === tv)?.sarlavha : null, umumiy: { tugagan: nat.tugagan, jami: nat.jami },
      tab: this.tab, sahifa: this.sahifa, nazariya: this.o.nazariya ? this.nazariyaTil() : null, ntab: this.ntab, savol: this.savol,
      tanlangan: this.javob[this.savol], togriSoni: Object.entries(this.javob).filter(([i, j]) => this.o.nazariya?.savollar[i]?.togri === j).length,
    };
  }

  nazariyaTil() {
    const n = this.o.nazariya, tx = this.o.tx;
    return { sarlavha: tx(n.sarlavha), maruza: tx(n.maruza), savollar: n.savollar.map((s) => ({ savol: tx(s.savol), javoblar: s.javoblar.map(tx), togri: s.togri })) };
  }

  /** Barcha panellarni joriy holatga keltirish (faqat spetsifikatsiya — chizish dirty bilan bir marta). */
  yangila() {
    const { t } = this.o, sc = this.scale();
    const d = this.malumot();
    this.p.old.yangila(oldSpec(t, this.bolim, d, sc));
    this.p.menyu.yangila(menyuSpec(t, this.bolim, sc));
    this.p.natija.yangila(natijaPanelSpec(t, d.natija, sc));
    this.p.orqa.yangila(orqaSpec(t, sc));
    const g = this.tanlangan ? d.guruhlar.find((x) => x.id === this.tanlangan) : null;
    this.p.kirish.yangila(kirishSpec(t, g, sc));
    for (const [id, b] of this.holo.bloklar) {
      const on = id === this.tanlangan;
      b.mat.opacity = this.tanlangan ? (on ? 0.95 : 0.35) : 0.78;
      tweenlarniOchir(b.b.scale);
      const gs = gsapTayyor();
      if (on && gs) gs.fromTo(b.b.scale, { x: 1, y: 1, z: 1 }, { x: 1.12, y: 1.12, z: 1.12, duration: 0.35, yoyo: true, repeat: 1, ease: 'sine.inOut' });
      else b.b.scale.set(1, 1, 1);
    }
  }

  /** Gologramma bloki (nazar yoki bosish). */
  uyBosildi(u) {
    if (!u?.id?.startsWith('guruh:')) return false;
    this.tanla(u.id.slice(6));
    return true;
  }

  tanla(gid) { this.tanlangan = gid; this.o.ovozTanla?.(); this.yangila(); }

  kir(xonaId) { if (xonaId) this.o.eshikka(xonaId); }

  bosildi(pid, w) {
    const { o } = this;
    if (pid === 'menyu' && w.startsWith('bolim:')) { this.bolim = w.slice(6); this.sahifa = 0; this.yangila(); return; }
    if (pid === 'orqa') { if (w === 'markazla') o.markazla(); if (w === 'chiqish') o.chiqish(); return; }
    if (pid === 'kirish' && w === 'kir') { const g = guruhlar(o.uy, o.progress.get()).find((x) => x.id === this.tanlangan); this.kir(g?.kirish); return; }
    if (pid !== 'old') return;
    if (w === 'boshlash') { this.kir(tavsiya(o.uy, o.progress.get())); return; }
    if (w.startsWith('karta:')) { this.kir(w.slice(6)); return; }
    if (w.startsWith('tab:')) { this.tab = w.slice(4); this.sahifa = 0; }
    else if (w === 'oldingi') this.sahifa = Math.max(0, this.sahifa - 1);
    else if (w === 'keyingi') this.sahifa += 1;
    else if (w.startsWith('guruh:')) { this.tanlangan = w.slice(6); }
    else if (w.startsWith('ntab:')) this.ntab = w.slice(5);
    else if (w.startsWith('javob:')) this.javob[this.savol] = Number(w.slice(6));
    else if (w === 'n_oldingi') this.savol = Math.max(0, this.savol - 1);
    else if (w === 'n_keyingi') this.savol = Math.min((o.nazariya?.savollar.length || 1) - 1, this.savol + 1);
    else if (w.startsWith('s:')) this.sozlamaAlmash(w.slice(2));
    this.yangila();
  }

  /** Sozlamalar — qiymatlar navbat bilan almashadi (qarash bilan, pultsiz). */
  sozlamaAlmash(k) {
    const s = this.o.sozlama, q = s.get();
    const nav = (ro, v) => ro[(ro.indexOf(v) + 1) % ro.length];
    if (k === 'glide') s.set('glide', nav(['sekin', 'oddiy', 'tez'], q.glide));
    if (k === 'scale') s.set('uiScale', nav([0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4], q.uiScale));
    if (k === 'dwell') s.set('dwell', nav([0.8, 1.0, 1.2, 1.5, 2.0], q.dwell));
    if (k === 'rejim') s.set('rejim', q.rejim === 'mashq' ? 'imtihon' : 'mashq');
    if (k === 'vinyetka') s.set('vinyetka', !q.vinyetka);
    if (k === 'tanaffus') s.set('tanaffus', !q.tanaffus);
    if (k === 'ovoz') this.o.ovozAlmashtir?.();
  }

  yoqot() {
    for (const b of this.holo.bloklar.values()) { tweenlarniOchir(b.b.scale); b.c.width = b.c.height = 0; }
  }
}

export { KARTA_SAHIFA };
