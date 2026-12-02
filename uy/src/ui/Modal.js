// VR modal (DOM yo‘q): ko‘ruvchini o‘rab turgan qorong‘i shar (nur orqadagi sahnaga — klemma, eshik, halqaga — tegmaydi) va
// qarash yo‘nalishi oldidagi panel (markazlash, chiqish tasdig‘i, seans natijasi, pauza, tanaffus, usta). Vidjetlar — Panellar orqali
// (o‘sha Dwell); bosilgan vidjet — ochi() ga berilgan amallar.
import * as THREE from 'three';

export class Modal {
  /** v — View3D, panellar — Panellar (xona). */
  constructor(v, panellar) {
    this.v = v; this.panellar = panellar;
    this.shar = new THREE.Mesh(new THREE.SphereGeometry(1.7, 24, 16), new THREE.MeshBasicMaterial({ color: 0x05070a, transparent: true, opacity: 0.86, side: THREE.BackSide, depthWrite: false, depthTest: false, toneMapped: false }));
    this.shar.renderOrder = 8; // barcha panellar va gologrammadan keyin, chuqurlik testisiz — butun sahna qoraytiriladi
    this.shar.userData = { tur: 'uy', id: 'modal-fon', dwellYoq: true };
    this.shar.name = 'uy-modal-fon';
    this.shar.visible = false;
    this.shar.layers.set(2);
    v.scene.add(this.shar);
    v.bosiladigan.push(this.shar);
    this.panel = null;
    this.amallar = {};
    this.ochiq = false;
  }

  /**
   * Modalni ochish: spec — panel spetsifikatsiyasi (id 'modal' qo‘yiladi), amallar — { vidjetId: () => … }.
   * Panel ko‘ruvchidan 1.5 m oldinda, joriy qarash yo‘nalishida (yaw), ko‘z balandligida.
   */
  ochi(spec, amallar = {}) {
    const s = { ...spec, id: 'modal', R: spec.R ?? 1.5 };
    if (!this.panel) this.panel = this.panellar.qosh(s); else this.panel.yangila(s);
    this.amallar = amallar;
    const cam = this.v.camera;
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const yaw = Math.atan2(-f.x, -f.z);
    this.panel.mesh.renderOrder = 9; // qora shardan keyin, eng ustida
    this.panel.mesh.material.depthTest = false;
    this.panel.kontur.renderOrder = 10;
    this.panel.kontur.material.depthTest = false;
    this.panel.joyla(cam.position, yaw, cam.position.y);
    this.panel.korinsin(true);
    this.shar.position.copy(cam.position);
    this.shar.visible = true;
    this.shar.layers.set(0);
    this.ochiq = true;
    this.id = spec.id;
    // Modal ataylab nigoh oldida ochiladi: avvalgi teleport qulfi (keyinginiQulfla) uning nishonini bloklamasin.
    // Markazdagi vidjet faqat markazlash halqasi (boshqalarda markazda matn) — tasodifiy tanlov bo‘lmaydi.
    const vr = this.v.vr;
    if (vr) { vr.dwell?.tozala(); vr.keyinginiQulfla = false; }
  }

  /** Bosilgan vidjet (Panellar dan). Qaytaradi: true — modalniki. */
  bosildi(panelId, vidjetId) {
    if (panelId !== 'modal' || !this.ochiq) return false;
    const f = this.amallar[vidjetId];
    if (f) f();
    return true;
  }

  yop() {
    if (!this.ochiq) return;
    this.ochiq = false;
    this.panel?.korinsin(false);
    this.shar.visible = false;
    this.shar.layers.set(2);
    this.amallar = {};
    this.id = null;
  }

  /** Kamera siljisa (glide) — modal ko‘ruvchi bilan qoladi. */
  kadr() {
    if (!this.ochiq) return;
    this.shar.position.copy(this.v.camera.position);
  }
}
