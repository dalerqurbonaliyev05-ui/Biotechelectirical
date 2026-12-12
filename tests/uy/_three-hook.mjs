// Node sinovlari uchun: 'three' → uy/vendor/lab-v1/vendor/three nusxasi (bundler'dagi bilan bir xil).
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';
const ILDIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const THREE = path.join(ILDIZ, 'uy/vendor/lab-v1/vendor/three/three.module.min.js');
export async function resolve(spec, ctx, next) {
  if (spec === 'three') return { url: pathToFileURL(THREE).href, shortCircuit: true };
  return next(spec, ctx);
}
