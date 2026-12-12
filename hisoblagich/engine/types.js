// Faqat JSDoc tiplari. Sayt build'siz deploy qilinadi, shuning uchun TypeScript o'rniga JS + JSDoc.

/**
 * Hisoblagichdan bitta o'qish. Simulyator, CSV va HTTP adapterlari ham aynan shuni beradi.
 * @typedef {object} Reading
 * @property {string} meterId
 * @property {string} ts        ISO 8601, UTC
 * @property {number} p_w       aktiv quvvat, Vt (majburiy)
 * @property {number} [q_var]
 * @property {number} [v_v]
 * @property {number} [i_a]
 * @property {number} [f_hz]
 * @property {number} [e_kwh]
 * @property {string} [deviceId]  aqlli rozetka / submeter
 */

/**
 * Egasining qurilmalar ro'yxati (bazadagi `devices` jadvaliga mos).
 * @typedef {object} Device
 * @property {string} id
 * @property {string} kind       catalog.js dagi tur
 * @property {string} [label]
 * @property {number} [nominalW]
 * @property {boolean} [confirmed]
 * @property {number} [ageYears]
 */

/**
 * Bitta ishga tushish → o'chish sikli (`events` jadvali).
 * @typedef {object} Cycle
 * @property {string} deviceId
 * @property {string} kind                 'unknown' bo'lishi mumkin
 * @property {Record<string, number>} probs
 * @property {number} onMs
 * @property {number|null} offMs           null — hali ishlayapti
 * @property {number} powerW               barqaror quvvat
 * @property {number|null} peakW           ishga tushish cho'qqisi
 * @property {number|null} startS          ishga tushish davomiyligi
 * @property {number|null} v               ishlash paytidagi kuchlanish
 * @property {number|null} loadDropRel     ish davomida yuk kamayishi
 * @property {number|null} loadDropMs
 * @property {'edge'|'forced'|'gap'|null} closedBy
 */

/**
 * @typedef {object} Alert
 * @property {string} key        meterId:deviceId:kind (takrorlanmaslik uchun)
 * @property {string} meterId
 * @property {string} deviceId
 * @property {string} deviceKind
 * @property {string} kind
 * @property {'safety'|'device'|'grid'|'profile'} category
 * @property {'yellow'|'red'} level
 * @property {number} risk       0…100
 * @property {'documented'|'heuristic'} confidence
 * @property {string} at         ISO
 * @property {object} reason     sababsiz alert bo'lmaydi
 */

export {};
