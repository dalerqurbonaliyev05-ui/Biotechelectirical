// 3D va VR kodining yig‘ish kirish nuqtasi. esbuild uni three.js bilan birga BITTA faylga yig‘adi:
//   laboratoriya/engine/uch.min.js  (yig‘ish: laboratoriya/tools/yig.mjs, qarang laboratoriya/docs/sxema-qoshish.md)
// Brauzer shu yig‘ilgan faylni yuklaydi — importmap kerak emas (iOS 15 Safari importmap'ni qo‘llamaydi).
// i18n.js, ranglar.js va elements/* yig‘ilmaydi (sahifa bilan umumiy modul bo‘lib qoladi: til holati bitta bo‘lsin).
import { ORNATILGAN } from './moslik.js'; // birinchi: eski brauzerlar uchun polyfill'lar
export { View3D, webglBormi } from './view3d.js';
export { VRRejim } from './vr.js';
export const MOSLIK = ORNATILGAN;
