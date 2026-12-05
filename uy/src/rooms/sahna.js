// Uy xonasi sahnasi: View3D ga `o.sahna` hook'i orqali (lab xonaQur o‘rniga). RoomBuilder geometriyasini sahnaga qo‘shadi,
// View3D kutgan yorug‘lik maydonlarini (hemi, ambient, oldNur) o‘rnatadi va xona holati API sini qaytaradi.
import * as THREE from 'three';
import { xonaQur, hudChiz } from './RoomBuilder.js';
import { sahnaX, eshikJoylari } from './layout.js';
import { avtoMoslash } from './shit-joylash.js';
import { realModel } from './real-qurilma.js';

/** Klemma ushlash radiusi: 9–13 mm (standart 11), ?klemma_r=9..13 (mm). */
export function klemmaRadius(qs = typeof location !== 'undefined' ? location.search : '') {
  const v = Number(new URLSearchParams(qs).get('klemma_r'));
  return (v >= 9 && v <= 13 ? v : 11) / 1000;
}

/** Uy xonalari uchun sifat sozlamasi: soya faqat «yuqori» da (yumshoq), past/orta — soyasiz (draw call va GPU tejaladi). */
export function uySifat(s) {
  const yuqori = s.nom === 'yuqori';
  return { ...s, soya: yuqori, soyaNurlar: yuqori ? 1 : 0, soyaTur: 'pcfsoft', lampaSoya: false };
}

/** View3D opsiyalari (layout bo‘yicha): xona o‘lchami, boshlang‘ich kamera (S1 → shitga qarab), eshik joylari, sahna. */
export function layoutOpsiyalar(L, { hudMatn } = {}) {
  const S = L.stansiyalar.find((a) => a.id === L.boshlangich) || L.stansiyalar[0];
  const koz = L.koz ?? 1.6;
  let xona = null;
  const o = {
    xona: { kenglik: L.olcham.x, balandlik: L.olcham.h, chuqurlik: L.olcham.z },
    kamera: { pozitsiya: [sahnaX(L, S.x), koz, S.z], nishon: [sahnaX(L, L.shit.x), (L.shit.pol ?? 0.2) + L.shit.bal * 0.55, 0.25] },
    sifat: uySifat,
    eshikJoylar: eshikJoylari(L),
    avtoMoslash: (avto, lab) => avtoMoslash(L, avto, lab),
    // Real (hajmli) qurilmalar; ?real=0 — eski naqsh (rasm) modellari (A/B taqqoslash)
    realModel: new URLSearchParams(globalThis.location?.search || '').get('real') === '0' ? null : realModel,
    klemmaR: klemmaRadius(),
    sahna: (v) => {
      xona = xonaQur(v, L);
      v.scene.background = new THREE.Color(L.palitra.devorOch); // och fon (xona tashqarisi deyarli ko‘rinmaydi)
      v.scene.add(xona.qobiq, xona.nur, xona.aksent, xona.hud.mesh);
      for (const m of [xona.qobiq, xona.nur, xona.aksent, xona.hud.mesh]) m.updateMatrix();
      const { hemi, nur } = xona.yorugliklar;
      v.hemi = hemi;
      v.ambient = new THREE.AmbientLight(0xffffff, 0);
      v.oldNur = nur;
      v.quyosh = null;
      v.scene.add(hemi, nur, nur.target);
      hudChiz(xona.hud, L, hudMatn?.() || {});
      o.xona3d = xona;
      return { xona, yoqot: () => { xona.atlas.c.width = xona.atlas.c.height = 0; xona.hud.c.width = xona.hud.c.height = 0; } };
    },
  };
  return o;
}

/** Sxemaga moslangan layout: qo‘lda sozlangan sahna3d (masalan yoritish-01) — o‘z joylari, shift balandligi sahna3d dan,
 *  katta shit korpusi chizilmaydi (sxemaning o‘z shiti bor). Avto sxema — layout o‘zgarmaydi. */
export function sxemaLayout(L, sxema) {
  const s3 = sxema?.sahna3d;
  if (!s3) return L;
  return { ...L, olcham: { ...L.olcham, h: s3.xona?.balandlik ?? L.olcham.h }, shit: { ...L.shit, korpus: false } };
}
