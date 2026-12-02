// GSAP — faqat «Uy» uchun, dinamik import: alohida chunk (uy/build/chunk-*.js), laboratoriya bundle'iga tegmaydi.
// Bitta sikl: GSAP o‘z requestAnimationFrame'ida yangilanmaydi — gsap.updateRoot(t) ni View3D.kadr() chaqiradi (kadrOldi hook),
// gsap.ticker uxlatiladi; lagSmoothing(0) — VR da kadr uzilsa ham animatsiya vaqtga sodiq qoladi.
let va = null;
let gsap = null;

export function gsapYukla() {
  if (!va) {
    va = import('gsap').then((m) => {
      gsap = m.gsap || m.default;
      gsap.ticker.lagSmoothing(0);
      gsap.ticker.remove(gsap.updateRoot);
      gsap.ticker.sleep();
      return gsap;
    });
  }
  return va;
}

export const gsapTayyor = () => gsap;

/** Har kadr (View3D.kadr ichidan): GSAP vaqtini bitta sikldan yuritadi. t — soniya (performance.now()/1000). */
export function gsapQadam(t) {
  if (!gsap) return;
  gsap.updateRoot(t);
  gsap.ticker.sleep(); // tween yaratilganda ticker o‘zi uyg‘onadi (o‘z rAF'i) — qayta uxlatamiz, sikl bitta qoladi
}

/** Xona almashganda: shu obyektlardagi barcha tween'lar to‘xtatiladi. */
export function tweenlarniOchir(...obj) { if (gsap) for (const o of obj) if (o) gsap.killTweensOf(o); }
