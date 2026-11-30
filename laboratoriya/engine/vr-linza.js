// VR linza rejimi (?vr_center=lens): har ko‘z uchun parallel o‘qli kamera, principal point — linza o‘qida.
//   to‘g‘ridan-to‘g‘ri yo‘l (k1 = 0 yoki avtomatik o‘chirilgan): off-axis frustum, viewport + scissor = o‘z yarmi;
//   buzilish yo‘li (k1 > 0): ko‘z → RT, so‘ng to‘liq ekranli pass: chiqish pikseli → linza o‘qidan mm ofset d →
//     manba d·g(|d|/f) → manba chegaralari ichida bo‘lsa RT dan bilinear namuna, aks holda qora.
//     yostiq (standart, ?vr_shape=pillow): nosimmetrik frustum [−So, +Si] × [−Sy, +Sy] (chap ko‘z) — butun yarim ekran,
//       chetlari ichkariga egilgan, burchaklari qora (Oculus uslubidagi stereo video kabi); RT to‘rtburchak (So+Si) × 2Sy;
//     doira (?vr_shape=circle): kvadrat RT (±S), R dan tashqarisi qora.
// Shader GLSL ES 1.0 sintaksisida (WebGL1 bilan ham mos; three WebGL2 da o‘zi moslashtiradi).
// Geometriya formulalari — engine/vr-geometriya.js (vr-test.html bilan umumiy).
import * as THREE from 'three';
import { rtYarim, rtKerakli, yostiqRt, kozFrustum, buzilishTeskari, LINZA } from './vr-geometriya.js';

const VERT = 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }';
const FRAG = `
uniform sampler2D tMap;
uniform vec2 uOq;      // linza o‘qi (drawing buffer px, pastdan)
uniform float uPpm;    // drawing buffer px / mm
uniform float uF, uK1, uK2, uR, uMask, uCa;
uniform vec2 uMin, uMax; // manba (buzilmagan) chegaralari, mm: yostiq — [−So, Si] × [−Sy, Sy], doira — [−S, S]²
void main() {
  vec2 d = (gl_FragCoord.xy - uOq) / uPpm;
  float dl = length(d);
  if (uMask > 0.5 && dl > uR) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  float r2 = (dl / uF) * (dl / uF);
  float g = 1.0 + uK1 * r2 + uK2 * r2 * r2;
  vec2 s = d * g;
  vec2 uv = (s - uMin) / (uMax - uMin);
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; } // yostiq burchaklari
  vec3 c;
  if (uCa > 0.0) {
    float k = 0.012 * uCa * r2;
    c.r = texture2D(tMap, (s * (1.0 + k) - uMin) / (uMax - uMin)).r;
    c.g = texture2D(tMap, uv).g;
    c.b = texture2D(tMap, (s * (1.0 - k) - uMin) / (uMax - uMin)).b;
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
        uK1: { value: 0 }, uK2: { value: 0 }, uR: { value: LINZA.R }, uMask: { value: 1 }, uCa: { value: 0 },
        uMin: { value: new THREE.Vector2() }, uMax: { value: new THREE.Vector2() },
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

  rtTayyorla(w, h = w) {
    if (this.rt && this.rt.width === w && this.rt.height === h) return this.rt;
    this.rt?.dispose();
    const r = this.r;
    this.rt = new THREE.WebGLRenderTarget(w, h, {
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
    const chegara = Math.min(2048, r.capabilities.maxTextureSize);
    // RT: markazda texel = ekran fizik pikseli (dpr — qurilmaniki, renderer pixelRatio emas); vrRes — ?vr_res / FPS moslashuvi
    const yostiq = g.shape === 'pillow';
    const S = buzilish && !yostiq ? rtYarim(g.R, g.f, g.k1, k2) : 0;
    let RW = 0, RH = 0;
    if (buzilish && yostiq) ({ w: RW, h: RH } = yostiqRt(g.yostiq, g.ppm, g.dpr, g.vrRes, chegara));
    else if (buzilish) RW = RH = rtKerakli(S, g.ppm, g.dpr, g.vrRes, chegara);
    const rt = buzilish ? this.rtTayyorla(RW, RH) : null;
    this.S = S;
    for (let i = 0; i < 2; i++) {
      const c = this.kozlar[i];
      c.position.copy(bosh.position).addScaledVector(ong, (i ? 0.5 : -0.5) * b);
      c.quaternion.copy(bosh.quaternion);
      c.near = n; c.far = fr;
      const ch = this.manbaChegara(i, g, S, buzilish);
      if (buzilish) {
        // manba chegaralari (mm) / f = tan: yostiqda nosimmetrik — linza o‘qiga surish frustumning o‘zida
        c.projectionMatrix.makePerspective((ch.x0 / g.f) * n, (ch.x1 / g.f) * n, (ch.y1 / g.f) * n, (ch.y0 / g.f) * n, n, fr);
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
        u.uF.value = g.f; u.uK1.value = g.k1; u.uK2.value = k2; u.uR.value = g.R;
        u.uMin.value.set(ch.x0, ch.y0); u.uMax.value.set(ch.x1, ch.y1);
        u.uMask.value = g.mask && !yostiq ? 1 : 0; u.uCa.value = g.ca;
        r.render(this.quadSahna, this.quadKam);
      } else {
        r.setScissorTest(true);
        r.setScissor(...vp); r.setViewport(...vp);
        r.render(sahna, c);
      }
    }
    r.setScissorTest(false);
    return { yol: buzilish ? 'rt' : 'togri', N: RW, RW, RH };
  }

  /** i-ko‘z manba (buzilmagan) chegaralari, mm, linza o‘qiga nisbatan: yostiq — nosimmetrik, doira — ±S. x0 — chap (ekranda). */
  manbaChegara(i, g, S = this.S, buzilish = true) {
    if (!buzilish) return null;
    if (g.shape === 'pillow') {
      const c = g.yostiq;
      return i === 0 ? { x0: -c.So, x1: c.Si, y0: -c.Sy, y1: c.Sy } : { x0: -c.Si, x1: c.So, y0: -c.Sy, y1: c.Sy };
    }
    return { x0: -S, x1: S, y0: -S, y1: S };
  }

  /**
   * Jahondagi YO‘NALISH (cheksizlikda — nol disparitet) i-ko‘z ekranida qayerda: { x, y } ko‘z viewport'i ichida (CSS px)
   * yoki null (orqada / linza doirasidan tashqarida).
   */
  ekranda(dir, i, g, buzilish) {
    const c = this.kozlar[i];
    // Cheksizlikdagi nuqta: kamera fazosidagi yo‘nalish → tan (near/far ga bog‘liq emas, ikkala ko‘zda nol disparitet).
    // Bu modelda ekranda linza o‘qidan mm = tan · f (to‘g‘ridan-to‘g‘ri yo‘l), buzilish yo‘lida esa d·g(d/f) = tan · f.
    const v = this._p.copy(dir).applyQuaternion(this._q.copy(c.quaternion).invert());
    if (v.z >= -1e-6) return null; // orqada
    const sx = (v.x / -v.z) * g.f, sy = (v.y / -v.z) * g.f; // buzilmagan fazo, mm
    if (!buzilish) {
      const x = g.ox[i] + sx * g.ppm, y = g.cy - sy * g.ppm;
      if (g.mask && g.shape !== 'pillow' && Math.hypot(sx, sy) > g.R) return null;
      if (x < -40 || x > g.hw + 40 || y < -40 || y > g.vh + 40) return null;
      return { x, y };
    }
    const ch = this.manbaChegara(i, g);
    if (sx < ch.x0 || sx > ch.x1 || sy < ch.y0 || sy > ch.y1) return null; // manba chegarasidan tashqarida — qora hudud
    const rs = Math.hypot(sx, sy);
    const rd = rs > 0 ? buzilishTeskari(rs, g.f, g.k1) : 0;
    if (g.mask && g.shape !== 'pillow' && rd > g.R) return null;
    const k = rs > 0 ? rd / rs : 1;
    return { x: g.ox[i] + sx * k * g.ppm, y: g.cy - sy * k * g.ppm };
  }

  /** Tekshiruv: kameraning «oldinga» yo‘nalishi i-ko‘zda qayerga tushadi (principal point). */
  oldingaEkranda(bosh, i, g, buzilish) {
    return this.ekranda(this._o.set(0, 0, -1).applyQuaternion(bosh.quaternion).clone(), i, g, buzilish);
  }

  yoqot() { this.rt?.dispose(); this.mat.dispose(); }
}
