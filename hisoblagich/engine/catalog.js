// Qurilmalar katalogi (topshiriqdagi `devices.catalog.ts` ning JS ko'rinishi).
//
// Ishonchlilik qoidasi: 'documented' — kamida bitta manba blog/forum EMAS (maqola, patent, universitet,
// me'yoriy ma'lumot). Faqat blog/forumga tayanadigan yoki manbasiz bo'lsa — 'heuristic'.
// Quvvat diapazonlari — boshlang'ich qiymat; har bir uy o'z bazasini o'rganadi.
// DIQQAT: URL'lar topshiriq ro'yxatidan olingan, sahifalar mazmuni hali birma-bir tekshirilmagan.

export const SOURCES = {
  nilmAnomaly: { url: 'https://strathprints.strath.ac.uk/id/eprint/66609', type: 'paper', title: 'NILM bilan qurilma anomaliyasi (Rashid va boshq., Applied Energy 2019)' },
  signatureThesis: { url: 'https://etheses.whiterose.ac.uk/id/eprint/35110/', type: 'paper', title: 'Qurilma imzosi anomaliyasi (tezis)' },
  hnilmBlog: { url: 'https://dev.to/asquare8/how-i-built-an-ai-that-detects-when-your-appliances-are-about-to-break-using-only-a-smart-meter-ohp', type: 'blog', title: 'Faqat hisoblagich bilan qurilma sog‘ligi (blog)' },
  nilmLimits: { url: 'https://stax.strath.ac.uk/downloads/df65v831k?locale=en', type: 'paper', title: 'NILM va past chastotali ma’lumot cheklovlari' },
  looseContact: { url: 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12197274/', type: 'paper', title: 'Smart-hisoblagichda bo‘sh kontakt diagnostikasi' },
  loosePatent: { url: 'https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/12013422', type: 'patent', title: 'Bo‘sh simni garmonikalardan aniqlash (patent)' },
  motorThesis: { url: 'https://webthesis.biblio.polito.it/41189/1/tesi.pdf', type: 'paper', title: 'Motor tokidan nosozlik aniqlash (tezis)' },
  fridgeBlog: { url: 'https://www.homeserve.com/blog/home-improvement/refrigerator-compressor-replacement', type: 'blog', title: 'Muzlatgich kompressori belgilari (blog)' },
  compressorAmps: { url: 'https://inspectapedia.com/aircond/Seized_AC_Compressor_Motor.php', type: 'forum', title: 'Kompressor toki: FLA/RLA/LRA' },
  capacitorEhow: { url: 'https://www.ehow.com/how_5096906_fix-ac-compressor.html', type: 'blog', title: 'Zaif ish kondensatori (blog)' },
  capacitorSupply: { url: 'https://blog.supplyhouse.com/?p=226680', type: 'blog', title: 'Kondensator va start toki (blog)' },
  pumpDriller: { url: 'https://www.thedriller.com/articles/89003-pump-motor-protection-single-phase', type: 'blog', title: 'Nasos motori himoyasi (soha maqolasi)' },
  motorHeat: { url: 'https://inspectapedia.com/electric/Electric-Motor-Overheating.php', type: 'forum', title: 'Elektr motor qizishi' },
  scalePatentA: { url: 'https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/11060759', type: 'patent', title: 'Nakip: isitish sekinlashishi (patent)' },
  scalePatentB: { url: 'https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/7373080', type: 'patent', title: 'Nakip va energiya sarfi (patent)' },
  psuPower: { url: 'https://courses.ems.psu.edu/egee102/node/1915', type: 'course', title: 'Maishiy qurilmalar quvvati (Penn State)' },
  neaPower: { url: 'https://www.nea.org.uk/wp-content/uploads/2023/06/How-much-do-my-appliances-cost-to-use-2022.pdf', type: 'reference', title: 'Qurilmalar sarfi (NEA)' },
  bluettiPower: { url: 'https://bluettipower.com/blogs/news/power-energy-consumption-of-household-appliances', type: 'blog', title: 'Qurilmalar quvvati (ishlab chiqaruvchi blogi)' },
  voltageNorm: { url: 'https://www.mrsk-1.ru/en/press-center/news/branches/18270/', type: 'reference', title: 'Kuchlanish me’yori ±10 % (GOST 32144-2013)' },
};

const WEAK = new Set(['blog', 'forum']);

const fact = (text, ...sourceKeys) => ({
  text,
  sources: sourceKeys.map((k) => SOURCES[k].url),
  confidence: sourceKeys.some((k) => !WEAK.has(SOURCES[k].type)) ? 'documented' : 'heuristic',
});

// Umumiy fizik qoidalar:
// * Motorli yuklarda (kompressor, nasos) ishga tushish toki ish tokidan bir necha barobar katta
//   (kompressor jadvallarida LRA ≈ 5×RLA tartibida). Cho'qqining balandligi va davomiyligi oshishi — "qiyin start".
// * Qizdirish elementida quvvat deyarli o'zgarmaydi, nakipda ISITISH VAQTI uzayadi.
// * Rezistiv yuk quvvati ~V² ga proporsional, shuning uchun taqqoslashdan oldin 220 V ga keltiriladi.

/**
 * match.onS — bitta siklning odatiy davomiyligi (s), NILM uchun.
 * limits.sessionGapS — termostatli qurilmada shundan qisqa tanaffuslar bitta "ishlash seansi".
 * monitors — statistik kuzatiladigan xususiyatlar: dir=+1 o'sishi xavfli, -1 kamayishi.
 */
export const CATALOG = {
  fridge: {
    label: 'Muzlatgich', load: 'motor', typicalW: [100, 600], nominalW: 130,
    match: { powerW: [80, 350], onS: 900 },
    limits: { maxContinuousRunMin: 180, maxStartsPerHour: 6, shortOnS: 360, sessionGapS: 0 },
    alertKind: 'load_up',
    monitors: [
      { feature: 'onS', dir: 1, minRel: 0.2 },
      { feature: 'duty', dir: 1, minRel: 0.2 },
      { feature: 'powerW', dir: 1, minRel: 0.12 },
    ],
    why: 'Bu kompressor yeyilishi yoki sovutish tizimidagi muammoning belgisi bo‘lishi mumkin.',
    advice: 'Eshik zichlagichi va orqa panjara changini tekshiring, bir-ikki kun ichida sovutgich ustasiga ko‘rsating.',
    facts: [
      fact('Qisqa sikl va energiya sarfining oshishi nosozlik belgisi bo‘lishi mumkin.', 'nilmAnomaly', 'fridgeBlog'),
      fact('Odatiy quvvat 100–600 Vt.', 'psuPower', 'neaPower'),
    ],
  },
  ac: {
    label: 'Konditsioner', load: 'motor', typicalW: [700, 2500], nominalW: 950,
    match: { powerW: [700, 2500], onS: 720 },
    limits: { maxContinuousRunMin: 720, maxStartsPerHour: 6, shortOnS: 360, sessionGapS: 0 },
    alertKind: 'load_up',
    monitors: [
      { feature: 'powerW', dir: 1, minRel: 0.15 },
      { feature: 'onS', dir: -1, minRel: 0.35 },
      { feature: 'startS', dir: 1, minRel: 0.8 },
    ],
    why: 'Zaif ish kondensatori yoki kompressor zo‘riqishi ehtimoli bor; start toki kontaktlarni qizdirishi mumkin.',
    advice: 'Filtrni tozalang va konditsioner ustasiga kondensator hamda kontaktlarni tekshirtiring.',
    facts: [
      fact('Zaif ish kondensatori tokni oshiradi, start toki bo‘sh kontaktlarni kuydirishi mumkin.', 'capacitorEhow', 'capacitorSupply'),
      fact('Ishga tushish toki ish tokidan bir necha barobar katta.', 'compressorAmps'),
      fact('Konditsioner anomaliyasini umumiy hisoblagichdan sezish mumkinligi o‘rganilgan.', 'nilmAnomaly'),
    ],
  },
  pump: {
    label: 'Suv nasosi', load: 'motor', typicalW: [200, 1100], nominalW: 600,
    match: { powerW: [300, 1100], onS: 240 },
    limits: { maxContinuousRunMin: 30, maxStartsPerHour: 10, shortOnS: 120, sessionGapS: 0 },
    alertKind: 'load_up',
    monitors: [
      { feature: 'onS', dir: 1, minRel: 0.4 },
      { feature: 'powerW', dir: 1, minRel: 0.15 },
    ],
    why: 'Tez-tez yoqilish, uzoq yoki quruq ishlash motorni qizdirishi mumkin.',
    advice: 'Nasosni o‘chiring, suv sathi, bosim relesi va sizib chiqishni santexnik yoki elektrikka tekshirtiring.',
    facts: [
      fact('Qisqa sikl, quruq ishlash va kuchlanish og‘ishi nasos motorini qizdiradi.', 'pumpDriller', 'motorHeat'),
      fact('Motor tokidan nosozlikni aniqlash mumkin (faqat sog‘lom ma’lumotda o‘qitish).', 'motorThesis'),
    ],
  },
  kettle: {
    label: 'Choynak', load: 'resistive', typicalW: [1500, 3000], nominalW: 2200,
    match: { powerW: [1500, 3000], onS: 210 },
    limits: { maxContinuousRunMin: 10, sessionGapS: 0 },
    alertKind: 'heat_time_up',
    monitors: [{ feature: 'heatS', dir: 1, minRel: 0.2 }],
    why: 'Nakip (qatlam) isitishni sekinlashtiradi va elementning kuyishiga olib kelishi mumkin.',
    advice: 'Choynakni nakipdan tozalang; tozalashdan keyin ham davom etsa, ustaga ko‘rsating.',
    facts: [fact('Nakip isitish vaqtini va energiya sarfini oshiradi.', 'scalePatentA', 'scalePatentB')],
  },
  boiler: {
    label: 'Boyler', load: 'resistive', typicalW: [1200, 3000], nominalW: 1500,
    match: { powerW: [1200, 3000], onS: 1200 },
    limits: { maxContinuousRunMin: 240, sessionGapS: 0 },
    alertKind: 'heat_time_up',
    monitors: [{ feature: 'heatS', dir: 1, minRel: 0.2 }],
    why: 'Nakip isitish davrini uzaytiradi; element qizib kuyishi mumkin.',
    advice: 'Boyler elementi va magniy anodini santexnikka tekshirtiring. Suvsiz yoqmang.',
    facts: [fact('Nakip isitish davrini uzaytiradi.', 'scalePatentA', 'scalePatentB')],
  },
  washer: {
    label: 'Kir yuvish mashinasi', load: 'resistive', typicalW: [500, 2400], nominalW: 1900,
    match: { powerW: [1600, 2400], onS: 900 },
    limits: { maxContinuousRunMin: 60, sessionGapS: 0 },
    alertKind: 'load_up',
    monitors: [],
    why: 'Isitish elementi bosqichdan keyin ham o‘chmayotgan bo‘lishi mumkin.',
    advice: 'Mashinani o‘chiring va ustaga termorele bilan elementni tekshirtiring.',
    facts: [fact('Dvigatel bosqichida tok oshishi yoki element o‘chmasligi nosozlik belgisi (taxmin).')],
  },
  microwave: {
    label: 'Mikroto‘lqinli pech', load: 'electronic', typicalW: [600, 1500], nominalW: 1200,
    match: { powerW: [700, 1500], onS: 100 },
    limits: { maxContinuousRunMin: 20, sessionGapS: 0 },
    alertKind: 'power_up',
    monitors: [{ feature: 'powerW', dir: 1, minRel: 0.18 }],
    why: 'Odatdagidan ancha ko‘p quvvat olish nosozlik belgisi bo‘lishi mumkin.',
    advice: 'Pechni bo‘sh holda yoqmang va maishiy texnika ustasiga ko‘rsating.',
    facts: [fact('Odatdagidan ~20 % ko‘p quvvat — nosozlik alomati sifatida taklif qilingan.', 'hnilmBlog')],
  },
  iron: {
    label: 'Dazmol', load: 'resistive', pulsed: true, typicalW: [1000, 3000], nominalW: 1750,
    match: { powerW: [1000, 2500], onS: 45 },
    limits: { maxContinuousRunMin: 40, sessionGapS: 180 },
    alertKind: 'load_up',
    monitors: [],
    why: 'Yong‘in xavfi mavjud.',
    advice: 'Dazmolni darhol o‘chiring va rozetkadan sug‘uring.',
    facts: [fact('Nosozlik emas, uzoq nazoratsiz ishlash bo‘yicha xavfsizlik qoidasi.')],
  },
  heater: {
    label: 'Elektr isitgich', load: 'resistive', pulsed: true, typicalW: [1000, 3000], nominalW: 2000,
    match: { powerW: [1000, 3000], onS: 600 },
    limits: { maxContinuousRunMin: 240, sessionGapS: 600 },
    alertKind: 'load_up',
    monitors: [],
    why: 'Uzoq nazoratsiz ishlash yong‘in xavfini oshiradi.',
    advice: 'Isitgichni o‘chiring, rozetka va vilka qizimaganini tekshiring.',
    facts: [fact('Uzoq ishlash bo‘yicha xavfsizlik qoidasi (taxmin).')],
  },
  stove: {
    label: 'Elektr plita', load: 'resistive', typicalW: [1000, 5000], nominalW: 2800,
    match: { powerW: [2500, 5000], onS: 2100 },
    limits: { maxContinuousRunMin: 150, sessionGapS: 600 },
    alertKind: 'load_up',
    monitors: [],
    why: 'Uzoq nazoratsiz ishlash yong‘in xavfini oshiradi.',
    advice: 'Plitani o‘chiring va ustida nazoratsiz narsa qolmaganini tekshiring.',
    facts: [fact('Uzoq ishlash bo‘yicha xavfsizlik qoidasi (taxmin).')],
  },
  hairdryer: {
    label: 'Fen (soch quritgich)', load: 'resistive', typicalW: [800, 2400], nominalW: 1800,
    match: { powerW: [800, 2400], onS: 300 },
    limits: { maxContinuousRunMin: 30, sessionGapS: 120 },
    alertKind: 'load_up',
    monitors: [],
    why: 'Uzoq to‘xtovsiz ishlash fen ichidagi spiral va motorni qizdiradi.',
    advice: 'Fenni o‘chiring, rozetkadan sug‘uring va havo kirish to‘rini changdan tozalang.',
    facts: [fact('Uzoq ishlash bo‘yicha xavfsizlik qoidasi (taxmin).')],
  },
  karcher: {
    label: 'Yuqori bosimli yuvgich (karcher)', load: 'motor', typicalW: [1300, 3000], nominalW: 1800,
    match: { powerW: [1300, 3000], onS: 60 },
    limits: { maxContinuousRunMin: 45, sessionGapS: 300 },
    alertKind: 'power_up',
    monitors: [{ feature: 'powerW', dir: 1, minRel: 0.18 }],
    why: 'Odatdagidan ko‘p quvvat nasos yoki motor zo‘riqishi (masalan, suv yetmasligi) belgisi bo‘lishi mumkin.',
    advice: 'Suv kirishi va filtrni tekshiring; davom etsa, apparatni ustaga ko‘rsating.',
    facts: [fact('Tepki qo‘yib yuborilganda motor to‘xtaydi, shuning uchun tez-tez yoqilish odatiy (taxmin).')],
  },
  motor3: {
    label: 'Uch fazali motor', load: 'motor', threePhase: true, typicalW: [750, 30000], nominalW: 4000,
    match: { powerW: [750, 30000], onS: 1800 },
    limits: { maxStartsPerHour: 10, shortOnS: 60, sessionGapS: 0 },
    alertKind: 'load_up',
    monitors: [
      { feature: 'powerW', dir: 1, minRel: 0.15 },
      { feature: 'startS', dir: 1, minRel: 0.8 },
    ],
    why: 'Quvvat yoki ishga tushish vaqtining oshishi mexanik zo‘riqish, podshipnik yoki faza muammosi belgisi bo‘lishi mumkin.',
    advice: 'Motorni elektrikka ko‘rsating: fazalar toki, klemmalar va podshipnikni tekshirtiring.',
    facts: [
      fact('Motorni soatiga ko‘p marta ishga tushirish uni qizdiradi; ruxsat etilgan son quvvatga bog‘liq (taxmin, pasportdan aniqlash kerak).'),
      fact('Bitta faza yo‘qolganda motor ikki fazada ishlab qiziydi va kuyishi mumkin (taxmin).'),
    ],
  },
  tv: {
    label: 'Televizor va elektronika', load: 'electronic', typicalW: [3, 150], nominalW: 90,
    match: { powerW: [30, 150], onS: 10800 },
    limits: { sessionGapS: 0 },
    alertKind: 'load_up',
    monitors: [],
    why: '',
    advice: '',
    facts: [fact('Fon (bazaviy) yuk; anomaliya qidirilmaydi.', 'psuPower', 'neaPower')],
  },
};

/** Uy darajasidagi (qurilmaga bog'liq bo'lmagan) qoidalar. */
export const HOUSE_FACTS = {
  voltage: [fact('220 V tarmoqda me’yor ±10 % (198–242 V).', 'voltageNorm')],
  phase: [fact('Faza yo‘qolishi yoki kuchli nosimmetriya uch fazali motorlarni qizdiradi (taxmin).')],
  looseContact: [
    fact('GIPOTEZA: yuk ulanganda kuchlanish pasayishining vaqt o‘tishi bilan o‘sishi bo‘sh kontaktga ishora qilishi mumkin; tarmoq impedansidan farqlash qiyin.', 'looseContact', 'loosePatent'),
  ],
  dataQuality: [fact('Past chastotali ma’lumotda qurilmani ajratish imkoniyati cheklangan.', 'nilmLimits')],
};

export const kindLabel = (kind) => CATALOG[kind]?.label ?? 'Noma’lum yuk';
