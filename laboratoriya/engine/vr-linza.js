// VR linza rejimi (?vr_center=lens): har ko‘z uchun parallel o‘qli kamera, principal point — linza o‘qida.
//   to‘g‘ridan-to‘g‘ri yo‘l (k1 = 0 yoki avtomatik o‘chirilgan): off-axis frustum, viewport + scissor = o‘z yarmi;
//   buzilish yo‘li (k1 > 0): ko‘z → kvadrat RT (simmetrik frustum, yarim o‘lchami S mm), so‘ng to‘liq ekranli pass:
//     chiqish pikseli → linza o‘qidan mm ofset d → manba d·g(|d|/f) → RT dan namuna; R dan tashqarisi qora.
// Shader GLSL ES 1.0 sintaksisida (WebGL1 bilan ham mos; three WebGL2 da o‘zi moslashtiradi).
// Geometriya formulalari — engine/vr-geometriya.js (vr-test.html bilan umumiy).
import * as THREE from 'three';
import { rtYarim, rtKerakli, kozFrustum, buzilishTeskari, LINZA } from './vr-geometriya.js';

const VERT = 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }';
const FRAG = `
uniform sampler2D tMap;
uniform vec2 uOq;      // linza o‘qi (drawing buffer px, pastdan)
uniform float uPpm;    // drawing buffer px / mm
uniform float uF, uK1, uK2, uS, uR, uMask, uCa;
void main() {
  vec2 d = (gl_FragCoord.xy - uOq) / uPpm;
  float dl = length(d);
  if (uMask > 0.5 && dl > uR) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  float r2 = (dl / uF) * (dl / uF);
  float g = 1.0 + uK1 * r2 + uK2 * r2 * r2;
  vec2 s = d * g;
  vec2 uv = s / (2.0 * uS) + 0.5;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  vec3 c;
  if (uCa > 0.0) {
    float k = 0.012 * uCa * r2;
    c.r = texture2D(tMap, s * (1.0 + k) / (2.0 * uS) + 0.5).r;
    c.g = texture2D(tMap, uv).g;
    c.b = texture2D(tMap, s * (1.0 - k) / (2.0 * uS) + 0.5).b;
  } else c = texture2D(tMap, uv).rgb;
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class LinzaRender {
  constructor(renderer) {
    this.r = renderer;
    this.kozlar = [new THREE.PerspectiveCamera(), new THREE.PerspectiveCamera()];
    this.kozlar.forEach((c) => { c.matrixAutoUpdate = true; });
    this.rt = null;
    // HDR RT (WebGL2 + float rang buferi): tone mapping va sRGB — pass'da (to‘g‘ridan-to‘g‘ri yo‘l bilan bir xil natija).
    // Aks holda RGBA8: tone mapping RT ga yoziladi (XR RT kabi), pass faqat sRGB ga o‘giradi.
    const r = renderer;
    this.hdr = !!(r.capabilities.isWebGL2 && (r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float')));
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false, toneMapped: this.hdr,
      uniforms: {
        tMap: { value: null }, uOq: { value: new THREE.Vector2() }, uPpm: { value: 1 }, uF: { value: LINZA.f },
        uK1: { value: 0 }, uK2: { value: 0 }, uS: { value: 1 }, uR: { value: LINZA.R }, uMask: { value: 1 }, uCa: { value: 0 },
      },
    });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    q.frustumCulled = false;
    this.quadSahna = new THREE.Scene();
    this.quadSahna.add(q);
    this.quadKam = new THREE.Camera();
    this._o = new THREE.Vector3();
    this._p = new THREE.Vector3();
    this._q = new THREE.Quaternion();
  }

  rtTayyorla(N) {
    if (this.rt && this.rt.width === N) return this.rt;
    this.rt?.dispose();
    const r = this.r;
    this.rt = new THREE.WebGLRenderTarget(N, N, {
      type: this.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType,
      samples: r.capabilities.isWebGL2 ? 4 : 0, // WebGL2: RT da MSAA; WebGL1 — yo‘q (o‘rniga 1.25× supersampling, FPS yetsa)
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, // pass'da bitta bilinear namuna
    });
    this.rt.texture.generateMipmaps = false;
    if (!this.hdr) { this.rt.isXRRenderTarget = true; this.rt.texture.colorSpace = THREE.LinearSRGBColorSpace; } // tone mapping RT ga
    return this.rt;
  }

  /**
   * Bitta kadr. g — geometriya (vr.js geom()), bosh — bosh kamerasi, b — kameralar orasi (m), buzilish — RT yo‘li.
   * vp — ko‘z viewport'lari (CSS px), yarimlar. Qaytaradi: { yol, N }.
   */
  chiz(sahna, bosh, g, b, buzilish) {
    const r = this.r;
    const n = bosh.near, fr = bosh.far;
    const ong = this._o.set(1, 0, 0).applyQuaternion(bosh.quaternion);
    const k2 = LINZA.k2k1 * g.k1;
    const S = buzilish ? rtYarim(g.R, g.f, g.k1, k2) : 0;
    // RT: markazda texel = ekran fizik pikseli (dpr — qurilmaniki, renderer pixelRatio emas); vrRes — ?vr_res / FPS moslashuvi
    const N = buzilish ? rtKerakli(S, g.ppm, g.dpr, g.vrRes, Math.min(2048, r.capabilities.maxTextureSize)) : 0;
    const rt = buzilish ? this.rtTayyorla(N) : null;
    this.S = S;
    for (let i = 0; i < 2; i++) {
      const c = this.kozlar[i];
      c.position.copy(bosh.position).addScaledVector(ong, (i ? 0.5 : -0.5) * b);
      c.quaternion.copy(bosh.quaternion);
      c.near = n; c.far = fr;
      if (buzilish) {
        const t = S / g.f;
        c.projectionMatrix.makePerspective(-t * n, t * n, t * n, -t * n, n, fr);
      } else {
        const f = kozFrustum(g.hw, g.vh, g.ndc[i], g.ppm, g.f);
        c.projectionMatrix.makePerspective(f.chap * n, f.ong * n, f.tepa * n, f.past * n, n, fr);
      }
      c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
      c.updateMatrixWorld();
      const vp = g.vp[i];
      if (buzilish) {
        // RT ning o‘z viewport'i (0, 0, N, N) ishlatiladi — renderer.setViewport CSS px × pixelRatio beradi, RT uchun noto‘g‘ri
        r.setRenderTarget(rt);
        r.render(sahna, c);
        r.setRenderTarget(null);
        r.setScissorTest(true);
        r.setScissor(...vp); r.setViewport(...vp);
        const pr = r.getPixelRatio();
        const u = this.mat.uniforms;
        u.tMap.value = rt.texture;
        u.uOq.value.set((vp[0] + g.ox[i]) * pr, (g.H - g.cy) * pr);
        u.uPpm.value = g.ppm * pr;
        u.uF.value = g.f; u.uK1.value = g.k1; u.uK2.value = k2; u.uS.value = S; u.uR.value = g.R;
        u.uMask.value = g.mask ? 1 : 0; u.uCa.value = g.ca;
        r.render(this.quadSahna, this.quadKam);
      } else {
        r.setScissorTest(true);
        r.setScissor(...vp); r.setViewport(...vp);
        r.render(sahna, c);
      }
    }
    r.setScissorTest(false);
    return { yol: buzilish ? 'rt' : 'togri', N };
  }

  /**
   * Jahondagi YO‘NALISH (cheksizlikda — nol disparitet) i-ko‘z ekranida qayerda: { x, y } ko‘z viewport'i ichida (CSS px)
   * yoki null (orqada / linza doirasidan tashqarida).
   */
  ekranda(dir, i, g, buzilish) {
    const c = this.kozlar[i];
    // Cheksizlikdagi nuqta: yo‘nalishni (w = 0) projection'ga ko‘paytirish — near/far ga bog‘liq emas, ikkala ko‘zda nol disparitet
    const v = this._p.copy(dir).applyQuaternion(this._q.copy(c.quaternion).invert());
    if (v.z >= -1e-6) return null; // orqada
    const e = c.projectionMatrix.elements, w = -v.z;
    const p = { x: (e[0] * v.x + e[4] * v.y + e[8] * v.z) / w, y: (e[1] * v.x + e[5] * v.y + e[9] * v.z) / w };
    if (!buzilish) {
      const x = ((p.x + 1) / 2) * g.hw, y = ((1 - p.y) / 2) * g.vh;
      if (g.mask && Math.hypot((x - g.ox[i]) / g.ppm, (y - g.cy) / g.ppm) > g.R) return null;
      if (x < -40 || x > g.hw + 40 || y < -40 || y > g.vh + 40) return null;
      return { x, y };
    }
    const sx = p.x * this.S, sy = p.y * this.S; // buzilmagan fazo, mm
    const rs = Math.hypot(sx, sy);
    const rd = rs > 0 ? buzilishTeskari(rs, g.f, g.k1) : 0;
    if (g.mask && rd > g.R) return null;
    const k = rs > 0 ? rd / rs : 1;
    return { x: g.ox[i] + sx * k * g.ppm, y: g.cy - sy * k * g.ppm };
  }

  /** Tekshiruv: kameraning «oldinga» yo‘nalishi i-ko‘zda qayerga tushadi (principal point). */
  oldingaEkranda(bosh, i, g, buzilish) {
    return this.ekranda(this._o.set(0, 0, -1).applyQuaternion(bosh.quaternion).clone(), i, g, buzilish);
  }

  yoqot() { this.rt?.dispose(); this.mat.dispose(); }
}
