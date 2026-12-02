// Uy xonasi sahnasi: View3D ga `o.sahna` hook'i orqali (lab xonaQur o‘rniga). RoomBuilder geometriyasini sahnaga qo‘shadi,
// View3D kutgan yorug‘lik maydonlarini (hemi, ambient, oldNur) o‘rnatadi va xona holati API sini qaytaradi.
import * as THREE from 'three';
import { xonaQur, hudChiz } from './RoomBuilder.js';
import { sahnaX, eshikJoylari } from './layout.js';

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
    sahna: (v) => {
      xona = xonaQur(v, L);
      v.scene.background = new THREE.Color(L.palitra.grafit);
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
