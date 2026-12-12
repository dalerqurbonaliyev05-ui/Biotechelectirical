/**
 * EnergyVibe do'kon buyurtmalari -> Google Sheets (Excel sifatida yuklab olish mumkin).
 *
 * O'rnatish (bir marta, README "Do'kon" bo'limi):
 *  1. Google Drive'da yangi Google Sheets jadval oching, masalan "EnergyVibe buyurtmalar".
 *  2. Kengaytmalar -> Apps Script. Shu faylni to'liq ko'chirib qo'ying va saqlang.
 *  3. Loyiha sozlamalari -> Skript xususiyatlari -> "SECRET" nomli xususiyat qo'shing,
 *     qiymati uzun tasodifiy satr (Worker'dagi SHEETS_SECRET bilan bir xil). Sirni kodga yozmang.
 *  4. Joylashtirish -> Yangi joylashtirish -> Turi: Veb-ilova.
 *     "Kim nomidan bajariladi": Men. "Kimga ruxsat": Hamma (Anyone).
 *  5. Bergan /exec manzilini Worker'ga: `npx wrangler secret put SHEETS_WEBHOOK_URL`.
 *
 * Xavfsizlik: manzil ochiq bo'lsa ham, SECRET mos kelmasa hech narsa yozilmaydi.
 * Jadvalning o'zi faqat sizga ko'rinadi (Drive'da ulashmang).
 */
var HEADERS = ['ID', 'Vaqt', 'Mahsulot', 'Narx (so‘m)', 'Soni', 'Ism', 'Telefon', 'Telegram', 'Email', 'Izoh'];
var KEYS = ['id', 'vaqt', 'mahsulot', 'narx', 'soni', 'ism', 'telefon', 'telegram', 'email', 'izoh'];

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var body = JSON.parse(e.postData.contents);
    var secret = PropertiesService.getScriptProperties().getProperty('SECRET');
    if (!secret || body.secret !== secret) return reply({ ok: false, error: 'ruxsat yo‘q' });

    lock.waitLock(10000);
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Buyurtmalar')
      || SpreadsheetApp.getActiveSpreadsheet().insertSheet('Buyurtmalar');
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(HEADERS);
      sheet.setFrozenRows(1);
    }
    var order = body.order || {};
    // Formula sifatida o'qilmasin: =, +, -, @ bilan boshlangan matnga ' qo'shiladi.
    sheet.appendRow(KEYS.map(function (k) {
      var v = order[k] === undefined || order[k] === null ? '' : order[k];
      return typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v;
    }));
    return reply({ ok: true });
  } catch (err) {
    return reply({ ok: false, error: String(err && err.message || err) });
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
