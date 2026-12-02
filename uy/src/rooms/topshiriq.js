// Xona topshirig‘i (3D): HUD paneli (sarlavha, «qadam k/N», qadamlar), 3D «Tekshirish» va «Maslahat (C)» tugmalari
// (nazar 1.2 s — MAVJUD Dwell, `uy:tugma:*`), xato — qizil + 0.4 s silkinish, to‘g‘ri — yashil, xona tugaganda eshik nurlanadi.
// Qadamlar javobni oshkor qilmaydi: 1) sxemani o‘qish, 2) simlar soni k/N, 3) tekshirish.
import * as THREE from 'three';
import { hudChiz } from './RoomBuilder.js';
import { gsapTayyor, tweenlarniOchir } from '../animatsiya.js';

/** Kutilgan simlar soni (har ulanishda nuqtalar − 1). Sof. */
export const kutilganSimlar = (sxema) => (sxema.togri_ulanishlar || []).reduce((a, u) => a + Math.max(1, (u.nuqtalar?.length || 2) - 1), 0);

/** Joriy qadam (0 — o‘qish, 1 — simlar, 2 — tekshirish) va HUD qatorlari. Sof. */
export function qadamHolati(simlar, jami, tugadi) {
  if (tugadi) return 3;
  if (simlar <= 0) return 0;
  return simlar >= jami ? 2 : 1;
}

function tugmaKanvas(matn, rang, holat = '') {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  tugmaChiz(c, matn, rang, holat);
  return c;
}

function tugmaChiz(c, matn, rang, holat) {
  const x = c.getContext('2d');
  const fon = holat === 'xato' ? '#5a1a1d' : holat === 'togri' ? '#14432f' : '#10151b';
  x.clearRect(0, 0, 512, 128);
  x.fillStyle = fon; x.fillRect(0, 0, 512, 128);
  x.strokeStyle = rang; x.lineWidth = 10; x.strokeRect(5, 5, 502, 118);
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = 'bold 50px system-ui, sans-serif';
  x.fillText(matn, 256, 82);
}

export class Topshiriq {
  /**
   * v — View3D, L — layout, xona3d — RoomBuilder natijasi, lab — Lab, o: { t, tx, tekshir() → {togri, matn}, maslahat() }.
   */
  constructor(v, L, xona3d, lab, o) {
    this.v = v; this.L = L; this.x3 = xona3d; this.lab = lab; this.o = o;
    this.jami = Math.max(1, kutilganSimlar(lab.sxema));
    this.tugadi = false;
    const P = L.palitra, hud = xona3d.hud.mesh;
    this.tugmalar = new Map();
    const tw = Math.min(0.7, xona3d.hud.w * 0.48), th = tw / 4;
    const qur = (id, matn, rang, dx) => {
      const c = tugmaKanvas(matn, rang);
      const tx = new THREE.CanvasTexture(c);
      tx.colorSpace = THREE.SRGBColorSpace; tx.generateMipmaps = false; tx.minFilter = THREE.LinearFilter;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(tw, th), new THREE.MeshBasicMaterial({ map: tx, toneMapped: false }));
      m.position.set(hud.position.x + dx, hud.position.y - xona3d.hud.h / 2 - th / 2 - 0.06, hud.position.z);
      m.userData = { tur: 'uy', id: `tugma:${id}` };
      m.name = `uy-tugma-${id}`;
      v.scene.add(m);
      v.bosiladigan.push(m);
      const t = { id, m, c, tx, matn, rang, x0: m.position.x };
      this.tugmalar.set(id, t);
      return t;
    };
    qur('tekshir', o.t('uy.b.tekshir'), P.togri, (xona3d.hud.w - tw) / 2);
    qur('maslahat', o.t('uy.b.maslahat'), P.hud, -(xona3d.hud.w - tw) / 2);
    this.hudX0 = hud.position.x;
    this.ochir = lab.on((tur, d) => {
      if (tur !== 'ozgardi') return;
      if (d.sabab === 'qayta') this.tugadi = false;
      if (['sim', 'javob', 'qayta'].includes(d.sabab)) this.chiz();
      if (d.sabab === 'tekshiruv' && lab.ball.tugadi && !this.tugadi) this.natija(true); // to‘g‘ri — har qanday yo‘ldan (3D tugma, VR menyusi, sahifa)
    });
    this.nurlar = [];
    this.chiz();
  }

  qadamlar() {
    const { t } = this.o;
    return [t('uy.q.oqi'), t('uy.q.sim', { a: Math.min(this.lab.simlar.length, this.jami), b: this.jami }), t('uy.q.tekshir')];
  }

  chiz(holat = '') {
    const k = qadamHolati(this.lab.simlar.length, this.jami, this.tugadi);
    hudChiz(this.x3.hud, this.L, { sarlavha: this.o.tx(this.lab.sxema.topshiriq), qadam: k, jami: 3, qadamlar: this.qadamlar(), holat: holat || (this.tugadi ? 'togri' : '') });
    this.x3.aksent.material.color.set(this.tugadi ? this.L.palitra.togri : this.L.palitra.aksent);
  }

  /** Til almashganda: tugma va HUD yozuvlari. */
  tilYangila() {
    for (const [id, b] of this.tugmalar) { b.matn = this.o.t(id === 'tekshir' ? 'uy.b.tekshir' : 'uy.b.maslahat'); tugmaChiz(b.c, b.matn, b.rang, ''); b.tx.needsUpdate = true; }
    this.chiz();
  }

  /** 3D tugma (nazar yoki bosish). */
  bosildi(id) {
    if (id === 'tugma:maslahat') { this.o.maslahat(); return true; }
    if (id !== 'tugma:tekshir') return false;
    const r = this.o.tekshir(); // to‘g‘ri bo‘lsa natija(true) — lab «tekshiruv» hodisasidan
    if (!r.togri) this.natija(false);
    return true;
  }

  natija(togri) {
    const b = this.tugmalar.get('tekshir');
    tugmaChiz(b.c, b.matn, togri ? this.L.palitra.togri : this.L.palitra.xato, togri ? 'togri' : 'xato');
    b.tx.needsUpdate = true;
    if (togri) this.tugadi = true;
    this.chiz(togri ? 'togri' : 'xato');
    const g = gsapTayyor();
    const hud = this.x3.hud.mesh;
    if (!togri && g) {
      // 0.4 s silkinish (x bo‘ylab), so‘ng joyiga
      tweenlarniOchir(hud.position, b.m.position);
      g.fromTo(hud.position, { x: this.hudX0 - 0.025 }, { x: this.hudX0, duration: 0.4, ease: 'elastic.out(1.2, 0.25)' });
      g.fromTo(b.m.position, { x: b.x0 + 0.025 }, { x: b.x0, duration: 0.4, ease: 'elastic.out(1.2, 0.25)' });
    }
    clearTimeout(this._t);
    if (!togri) this._t = setTimeout(() => { tugmaChiz(b.c, b.matn, b.rang, ''); b.tx.needsUpdate = true; this.chiz(); }, 1600);
  }

  /** Xona tugadi: shu eshik(lar) nurlanadi (pulsatsiya). */
  eshikNurla(tolar) {
    const g = gsapTayyor();
    for (const e of this.v.eshiklar.filter((x) => tolar.includes(x.to))) {
      if (this.nurlar.some((n) => n.to === e.to)) continue;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.95 + 0.18, 2.1 + 0.12), new THREE.MeshBasicMaterial({ color: this.L.palitra.togri, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      m.position.copy(e.mesh.position).addScaledVector(e.normal, -0.004);
      m.position.y += 0.02;
      m.rotation.copy(e.mesh.rotation);
      m.name = `uy-eshik-nur-${e.to}`;
      this.v.scene.add(m);
      const n = { to: e.to, m, o: { a: 0.35 } };
      this.nurlar.push(n);
      if (g) g.to(m.material, { opacity: 0.3, duration: 0.7, repeat: -1, yoyo: true, ease: 'sine.inOut' });
    }
  }

  yoqot() {
    clearTimeout(this._t);
    this.ochir?.();
    tweenlarniOchir(this.x3.hud.mesh.position, ...[...this.tugmalar.values()].map((b) => b.m.position), ...this.nurlar.map((n) => n.m.material));
    for (const b of this.tugmalar.values()) b.c.width = b.c.height = 0;
  }
}
