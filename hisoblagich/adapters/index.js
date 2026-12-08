// Manba adapterlari. Qaysi manba bo'lishidan qat'i nazar natija bitta: `Reading` (engine/types.js).
// Dvigatel manbani bilmaydi — simulyatorni real hisoblagichga almashtirish faqat adapter almashishi.
//
// Yangi adapter (MQTT, Modbus, ...) interfeysi:
//
/**
 * @typedef {object} SourceAdapter
 * @property {() => AsyncIterable<import('../engine/types.js').Reading[]>} batches
 *   Vaqt bo'yicha tartiblangan portsiyalar (bittasi ko'pi bilan 500 ta o'qish).
 *   `meterId` bo'sh qoldirilsa, server uni API kalitdan aniqlaydi.
 */
// Serverga yuborish: `pushReadings` (http-push.js).

export const ADAPTERS = [
  { id: 'simulator', label: 'Simulyator', status: 'ready', note: 'Demo sahifasidagi sun’iy uy.' },
  { id: 'csv-replay', label: 'CSV fayl', status: 'ready', note: 'Yozib olingan o‘qishlarni brauzerda tahlil qilish yoki serverga qayta yuborish.' },
  { id: 'http-push', label: 'HTTP orqali yuborish', status: 'ready', note: 'Qurilma yoki shlyuz o‘qishlarni /api/ingest ga yuboradi.' },
  { id: 'mqtt', label: 'MQTT', status: 'planned', note: 'Aqlli rozetka va shlyuzlar uchun: oraliq xizmat obuna bo‘lib, HTTP orqali uzatadi.' },
  { id: 'dlms', label: 'DLMS/COSEM', status: 'planned', note: 'Aqlli hisoblagich protokoli. Kirish uchun elektr ta’minotchisining ruxsati kerak.' },
  { id: 'modbus', label: 'Modbus (RS-485 / TCP)', status: 'planned', note: 'Alohida o‘lchagichlar uchun; registrlar xaritasi har modelda har xil.' },
];
