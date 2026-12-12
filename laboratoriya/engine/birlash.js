// Statik mesh'larni birlashtirish (draw call kamaytirish). Faqat chizishga ta’sir qiladi, sahna mantig‘iga emas.
// Bir xil (material, soya bayroqlari, renderOrder) li mesh'lar jahon koordinatasida bitta geometriyaga yig‘iladi.
// rangli: true bo‘lsa — teksturasiz, nur chiqarmaydigan MeshStandardMaterial'lar RANGI farq qilsa ham birlashadi: rang
// vertex color'ga «pishiriladi», roughness/metalness yaqin qiymatlarga (0.05 / 0.25) yaxlitlanadi. Rangi holatga qarab
// o‘zgaradigan mesh'lar (rangIstisno) bu yo‘ldan chetda — ular faqat material bo‘yicha (eski usul) birlashadi.
// Birlashtirilmaydi: shaffof materiallar (tartiblash buzilmasin), ko‘p materialli, instansli, userData.tur bor
// (bosiladigan/hit), boshqa qatlamdagi, ko‘rinmas, vertex rangli yoki morfli mesh'lar.

function mumkin(m) {
  if (!m.isMesh || m.isInstancedMesh || m.isSkinnedMesh) return false;
  const mat = m.material, g = m.geometry;
  if (!mat || Array.isArray(mat) || mat.transparent || mat.vertexColors || !m.visible) return false;
  if (m.userData.tur || m.layers.mask !== 1) return false;
  if (!g.attributes.position || !g.attributes.normal || g.morphAttributes?.position) return false;
  if (Number.isFinite(g.drawRange.count)) return false;
  return true;
}

/**
 * meshlar: Mesh ro‘yxati (matrixWorld yangilangan bo‘lishi shart). ota: birlashgan mesh'lar qo‘shiladigan obyekt (sahna).
 * istisno: birlashtirilmasligi kerak mesh'lar to‘plami (Set). Qaytaradi: { oldin, keyin }.
 */
export function rangliMumkin(mat) {
  if (!mat || mat.type !== 'MeshStandardMaterial' || mat.transparent || mat.opacity < 1 || mat.vertexColors) return false;
  for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap', 'bumpMap', 'lightMap', 'envMap', 'displacementMap']) if (mat[k]) return false;
  if (mat.emissive && mat.emissive.getHex() !== 0 && mat.emissiveIntensity > 0) return false;
  return true;
}

/** Vertex color guruhi kaliti (material xususiyatlari yaxlitlangan). */
export function rangliKalit(mat) {
  const r = Math.round(mat.roughness * 20) / 20, mt = Math.round(mat.metalness * 4) / 4;
  return `v|${r}|${mt}|${mat.envMapIntensity}|${mat.side}|${+mat.flatShading}`;
}

export function statikBirlashtir(THREE, meshlar, ota, istisno = new Set(), o = {}) {
  const guruhlar = new Map();
  const vMat = new Map(); // rangli guruhlar uchun umumiy vertexColors material
  let oldin = 0;
  for (const m of meshlar) {
    if (istisno.has(m) || !mumkin(m)) continue;
    const rangli = o.rangli && !o.rangIstisno?.has(m) && rangliMumkin(m.material);
    const asos = rangli ? rangliKalit(m.material) : m.material.id;
    if (rangli && !vMat.has(asos)) {
      const a = m.material;
      vMat.set(asos, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: Math.round(a.roughness * 20) / 20, metalness: Math.round(a.metalness * 4) / 4, envMapIntensity: a.envMapIntensity, side: a.side, flatShading: a.flatShading }));
    }
    const kalit = `${asos}|${+m.castShadow}${+m.receiveShadow}|${m.renderOrder}`;
    if (!guruhlar.has(kalit)) guruhlar.set(kalit, []);
    guruhlar.get(kalit).push(m);
    oldin++;
  }
  let keyin = 0;
  const nm = new THREE.Matrix3();
  const v = new THREE.Vector3();
  for (const royxat of guruhlar.values()) {
    if (royxat.length < 2) continue; // yolg‘iz mesh'ni birlashtirishdan foyda yo‘q
    let n = 0;
    const geos = royxat.map((m) => (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry));
    for (const g of geos) n += g.attributes.position.count;
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2);
    const rangMat = vMat.get(rangliKalit(royxat[0].material));
    const vKalit = o.rangli && !o.rangIstisno?.has(royxat[0]) && rangliMumkin(royxat[0].material);
    const C = vKalit ? new Float32Array(n * 3) : null;
    let o2 = 0;
    royxat.forEach((m, i) => {
      const g = geos[i];
      const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
      nm.getNormalMatrix(m.matrixWorld);
      const teskari = m.matrixWorld.determinant() < 0; // ko‘zgu: uchburchak yo‘nalishini almashtirish kerak
      const cnt = pos.count;
      for (let k = 0; k < cnt; k++) {
        // teskari bo‘lsa har uchburchakda 2- va 3-uchlar o‘rin almashadi
        const src = teskari ? (k % 3 === 1 ? k + 1 : k % 3 === 2 ? k - 1 : k) : k;
        v.fromBufferAttribute(pos, src).applyMatrix4(m.matrixWorld);
        P.set([v.x, v.y, v.z], (o2 + k) * 3);
        v.fromBufferAttribute(nor, src).applyMatrix3(nm).normalize();
        N.set([v.x, v.y, v.z], (o2 + k) * 3);
        if (uv) U.set([uv.getX(src), uv.getY(src)], (o2 + k) * 2);
        if (C) C.set([m.material.color.r, m.material.color.g, m.material.color.b], (o2 + k) * 3); // chiziqli (linear) rang
      }
      o2 += cnt;
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    if (C) geo.setAttribute('color', new THREE.BufferAttribute(C, 3));
    geo.computeBoundingSphere();
    const bosh = royxat[0];
    const mesh = new THREE.Mesh(geo, C ? rangMat : bosh.material);
    mesh.castShadow = bosh.castShadow;
    mesh.receiveShadow = bosh.receiveShadow;
    mesh.renderOrder = bosh.renderOrder;
    mesh.userData.birlashgan = royxat.length;
    ota.add(mesh);
    for (const m of royxat) m.parent?.remove(m);
    keyin++;
  }
  return { oldin, keyin };
}
