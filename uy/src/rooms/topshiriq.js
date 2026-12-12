// Xona vazifasi (VR, DOM yo‘q): eskizdagi «Vazifa» uslubida PanelRenderer paneli — sarlavha, «k/3», checklist (javob oshkor
// qilinmaydi: o‘qish → simlar k/N → tekshirish), «Holat», imtihon rejimida taymer, «Tekshirish» va «Maslahat (C)» tugmalari
// (o‘sha Dwell). Xato — qizil + 0.4 s silkinish, to‘g‘ri — yashil, xona tugaganda eshik nurlanadi.
import * as THREE from 'three';
import { gsapTayyor, tweenlarniOchir } from '../animatsiya.js';
import { kutilganSimlar, qadamHolati, vazifaSpec } from './qadamlar.js';
import { Taymer } from './taymer.js';

export { kutilganSimlar, qadamHolati, vazifaSpec };

export class Topshiriq {
  /**
   * v — View3D, L — layout, xona3d — RoomBuilder natijasi, lab — Lab,
   * o: { t, tx, panellar, rejim: 'mashq'|'imtihon', tekshir() → {togri}, maslahat() }.
   */
  constructor(v, L, xona3d, lab, o) {
    this.v = v; this.L = L; this.x3 = xona3d; this.lab = lab; this.o = o;
    this.jami = Math.max(1, kutilganSimlar(lab.sxema));
    this.tugadi = false;
    this.holat = 'tayyor';
    this.rejim = o.rejim || 'mashq';
    const hud = xona3d.hud.mesh;
    hud.visible = false; hud.layers.set(2); // V2 kanvas HUD o‘rniga — panel
    this.w = xona3d.hud.w;
    if (this.rejim === 'imtihon') {
      this.limit = Math.max(60, (lab.sxema.vaqt_min || 10) * 60);
      // QA-053: faol vaqt yig‘iladi — tab ko‘rinmasa, sessiya pauzada yoki «Davom etish» kutilayotgan bo‘lsa vaqt ketmaydi
      this.taymer = new Taymer(this.limit, { pauzada: typeof document !== 'undefined' && document.hidden ? ['korinmas'] : [] });
      this._vis = () => { if (document.hidden) this.taymer.pauza('korinmas'); else this.taymer.davom('korinmas'); this.chiz(); };
      document.addEventListener('visibilitychange', this._vis);
    }
    this.panel = o.panellar.qosh(this.spec());
    const h = this.panel.spec.h;
    // «Shit oldi» (S3) stansiyasiga qarab 35° burilgan (devordan chiqadigan qirrasi devorga kirmaydi)
    const s3 = L.stansiyalar.find((s) => s.id === 'S3') || L.stansiyalar[0];
    const s3x = s3.x - L.olcham.x / 2;
    const a = Math.sign(s3x - hud.position.x) * Math.min(35 * Math.PI / 180, Math.abs(Math.atan2(s3x - hud.position.x, s3.z)));
    this.panel.mesh.rotation.y = a;
    this.panel.mesh.position.set(hud.position.x, Math.min(hud.position.y + xona3d.hud.h / 2, (L.shit.pol ?? 0.2) + L.shit.bal) - h / 2, 0.03 + (this.w / 2) * Math.abs(Math.sin(a)));
    this.panel.mesh.updateMatrixWorld(true);
    this.x0 = this.panel.mesh.position.x;
    if (this.limit) this._tm = setInterval(() => this.chiz(), 1000);
    this.ochir = lab.on((tur, d) => {
      if (tur !== 'ozgardi') return;
      if (d.sabab === 'qayta') { this.tugadi = false; this.holat = 'tayyor'; }
      if (['sim', 'javob', 'qayta'].includes(d.sabab)) this.chiz();
      if (d.sabab === 'tekshiruv' && lab.ball.tugadi && !this.tugadi) this.natija(true); // to‘g‘ri — har qanday yo‘ldan
    });
    this.nurlar = [];
    this.chiz();
  }

  qolgan() { return this.taymer ? this.taymer.qolgan() : null; }

  /** Sessiya pauzasi / «Davom etish» (SessionManager → main.js): imtihon vaqti to‘xtaydi / davom etadi. */
  pauza(sabab = 'sessiya') { this.taymer?.pauza(sabab); this.chiz(); }
  davom(sabab = 'sessiya') { this.taymer?.davom(sabab); this.chiz(); }

  qadamlar() {
    const { t } = this.o;
    return [t('uy.q.oqi'), t('uy.q.sim', { a: Math.min(this.lab.simlar.length, this.jami), b: this.jami }), t('uy.q.tekshir')];
  }

  spec() {
    const q = this.qolgan();
    let holat = this.tugadi ? 'togri' : this.holat;
    if (q != null && q <= 0 && !this.tugadi) holat = 'vaqt';
    return vazifaSpec({
      t: this.o.t, w: this.w, sarlavha: this.o.tx(this.lab.sxema.topshiriq), qadam: qadamHolati(this.lab.simlar.length, this.jami, this.tugadi),
      qadamlar: this.qadamlar(), holat, rejim: this.rejim, qolgan: q,
    });
  }

  chiz() {
    if (!this.panel) return;
    this.panel.yangila(this.spec());
    this.x3.aksent.material.color.set(this.tugadi ? this.L.palitra.togri : this.L.palitra.aksent);
  }

  tilYangila() { this.chiz(); }

  /** Panel vidjeti (Panellar dan). */
  bosildi(pid, w) {
    if (pid !== 'vazifa') return false;
    if (w === 'maslahat' && this.rejim !== 'imtihon') this.o.maslahat();
    if (w === 'tekshir') {
      const r = this.o.tekshir(); // to‘g‘ri bo‘lsa natija(true) — lab «tekshiruv» hodisasidan
      if (!r.togri) this.natija(false);
    }
    return true;
  }

  natija(togri) {
    if (togri) { this.tugadi = true; this.holat = 'togri'; } else this.holat = 'xato';
    this.chiz();
    const g = gsapTayyor();
    const m = this.panel.mesh;
    if (!togri && g) {
      tweenlarniOchir(m.position);
      g.fromTo(m.position, { x: this.x0 - 0.03 }, { x: this.x0, duration: 0.4, ease: 'elastic.out(1.2, 0.25)', onUpdate: () => m.updateMatrixWorld() });
    }
    clearTimeout(this._t);
    if (!togri) this._t = setTimeout(() => { if (!this.tugadi) { this.holat = 'tayyor'; this.chiz(); } }, 1600);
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
      this.nurlar.push({ to: e.to, m });
      if (g) g.to(m.material, { opacity: 0.3, duration: 0.7, repeat: -1, yoyo: true, ease: 'sine.inOut' });
    }
  }

  yoqot() {
    clearTimeout(this._t);
    clearInterval(this._tm);
    if (this._vis) document.removeEventListener('visibilitychange', this._vis);
    this.ochir?.();
    tweenlarniOchir(this.panel?.mesh.position, ...this.nurlar.map((n) => n.m.material));
  }
}
