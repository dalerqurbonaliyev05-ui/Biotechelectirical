/*
 * svg-to-dxf.js — sxemalarning SVG satrini AutoCAD DXF (R12, AC1009) fayliga o'giradi.
 *
 * Nega DXF, DWG emas: DWG — Autodesk'ning yopiq formati, uni brauzerda (serversiz, statik saytda)
 * yozadigan ochiq kutubxona yo'q. DXF ni AutoCAD, nanoCAD, LibreCAD, Kompas to'g'ridan-to'g'ri ochadi;
 * AutoCAD da «Save As → DWG» bilan DWG qilib saqlash mumkin.
 *
 * Faqat schema-components.js yaratadigan elementlar qo'llab-quvvatlanadi:
 *   line, polyline, polygon, rect, circle, path (M, a — yoylar; q, t — kvadratik egri), text (rotate bilan).
 * Koordinatalar: 1 SVG birligi = 1 mm, Y o'qi teskari (DXF da yuqoriga).
 * Qatlamlar rang bo'yicha: ASOSIY, LINIYA (yashil), ZARYAD (ko'k), ISROF (qizil), IZOH (kulrang), MATN.
 * Kirill, yunon va boshqa ASCII bo'lmagan belgilar \U+XXXX ko'rinishida yoziladi (AutoCAD standarti),
 * shrift — Arial (TrueType), shuning uchun «П/СТ», «ТРДЦН», «Δ», «φ» to'g'ri ko'rinadi.
 *
 * Brauzerda `window.SvgToDxf`, Node'da `module.exports` orqali ishlaydi (testlar uchun).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SvgToDxf = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------------------------------------------------------------- qatlamlar (ACI ranglar)
  const LAYERS = [
    { name: '0', color: 7 },
    { name: 'ASOSIY', color: 7 },
    { name: 'LINIYA', color: 3 },
    { name: 'ZARYAD', color: 5 },
    { name: 'ISROF', color: 1 },
    { name: 'IZOH', color: 8 },
    { name: 'MATN', color: 7 },
    { name: 'MATN_LINIYA', color: 3 },
    { name: 'MATN_ZARYAD', color: 5 },
    { name: 'MATN_ISROF', color: 1 },
    { name: 'MATN_IZOH', color: 8 }
  ];
  const COLOR_LAYER = { '#1a7f37': 'LINIYA', '#1f5fbf': 'ZARYAD', '#8a1c1c': 'ISROF', '#555555': 'IZOH' };
  const layerOf = (color) => COLOR_LAYER[String(color || '').toLowerCase()] || 'ASOSIY';
  const textLayerOf = (color) => { const l = layerOf(color); return l === 'ASOSIY' ? 'MATN' : 'MATN_' + l; };

  // ---------------------------------------------------------------- R12 shablon (HEADER…ENTITIES boshigacha)
  // Qatlamlar va «DASHED» chiziq turi shablon ichida; @W@/@H@ — chizma o'lchami, @SEED@ — $HANDSEED.
  const TEMPLATE = "  0\r\nSECTION\r\n  2\r\nHEADER\r\n  9\r\n$ACADVER\r\n  1\r\nAC1009\r\n  9\r\n$DWGCODEPAGE\r\n  3\r\nANSI_1251\r\n  9\r\n$INSBASE\r\n 10\r\n0.0\r\n 20\r\n0.0\r\n 30\r\n0.0\r\n  9\r\n$EXTMIN\r\n 10\r\n0.0\r\n 20\r\n0.0\r\n 30\r\n0.0\r\n  9\r\n$EXTMAX\r\n 10\r\n@W@\r\n 20\r\n@H@\r\n 30\r\n0.0\r\n  9\r\n$LIMMIN\r\n 10\r\n0.0\r\n 20\r\n0.0\r\n  9\r\n$LIMMAX\r\n 10\r\n@W@\r\n 20\r\n@H@\r\n  9\r\n$ORTHOMODE\r\n 70\r\n0\r\n  9\r\n$REGENMODE\r\n 70\r\n1\r\n  9\r\n$FILLMODE\r\n 70\r\n1\r\n  9\r\n$DRAGMODE\r\n 70\r\n2\r\n  9\r\n$QTEXTMODE\r\n 70\r\n0\r\n  9\r\n$MIRRTEXT\r\n 70\r\n1\r\n  9\r\n$OSMODE\r\n 70\r\n20583\r\n  9\r\n$LTSCALE\r\n 40\r\n1.0\r\n  9\r\n$ATTMODE\r\n 70\r\n1\r\n  9\r\n$TEXTSIZE\r\n 40\r\n2.5\r\n  9\r\n$TRACEWID\r\n 40\r\n1.0\r\n  9\r\n$TEXTSTYLE\r\n  7\r\nARIAL\r\n  9\r\n$CLAYER\r\n  8\r\n0\r\n  9\r\n$CELTYPE\r\n  6\r\nByLayer\r\n  9\r\n$CECOLOR\r\n 62\r\n256\r\n  9\r\n$DIMSCALE\r\n 40\r\n1.0\r\n  9\r\n$DIMASZ\r\n 40\r\n2.5\r\n  9\r\n$DIMEXO\r\n 40\r\n0.625\r\n  9\r\n$DIMDLI\r\n 40\r\n3.75\r\n  9\r\n$DIMRND\r\n 40\r\n0.0\r\n  9\r\n$DIMDLE\r\n 40\r\n0.0\r\n  9\r\n$DIMEXE\r\n 40\r\n1.25\r\n  9\r\n$DIMTP\r\n 40\r\n0.0\r\n  9\r\n$DIMTM\r\n 40\r\n0.0\r\n  9\r\n$DIMTXT\r\n 40\r\n2.5\r\n  9\r\n$DIMCEN\r\n 40\r\n2.5\r\n  9\r\n$DIMTSZ\r\n 40\r\n0.0\r\n  9\r\n$DIMTOL\r\n 70\r\n0\r\n  9\r\n$DIMLIM\r\n 70\r\n0\r\n  9\r\n$DIMTIH\r\n 70\r\n0\r\n  9\r\n$DIMTOH\r\n 70\r\n0\r\n  9\r\n$DIMSE1\r\n 70\r\n0\r\n  9\r\n$DIMSE2\r\n 70\r\n0\r\n  9\r\n$DIMTAD\r\n 70\r\n1\r\n  9\r\n$DIMZIN\r\n 70\r\n8\r\n  9\r\n$DIMBLK\r\n  1\r\n\r\n  9\r\n$DIMASO\r\n 70\r\n1\r\n  9\r\n$DIMSHO\r\n 70\r\n1\r\n  9\r\n$DIMPOST\r\n  1\r\n\r\n  9\r\n$DIMAPOST\r\n  1\r\n\r\n  9\r\n$DIMALT\r\n 70\r\n0\r\n  9\r\n$DIMALTD\r\n 70\r\n3\r\n  9\r\n$DIMALTF\r\n 40\r\n0.03937007874\r\n  9\r\n$DIMLFAC\r\n 40\r\n1.0\r\n  9\r\n$DIMTOFL\r\n 70\r\n1\r\n  9\r\n$DIMTVP\r\n 40\r\n0.0\r\n  9\r\n$DIMTIX\r\n 70\r\n0\r\n  9\r\n$DIMSOXD\r\n 70\r\n0\r\n  9\r\n$DIMSAH\r\n 70\r\n0\r\n  9\r\n$DIMBLK1\r\n  1\r\n\r\n  9\r\n$DIMBLK2\r\n  1\r\n\r\n  9\r\n$DIMSTYLE\r\n  2\r\nISO-25\r\n  9\r\n$DIMCLRD\r\n 70\r\n0\r\n  9\r\n$DIMCLRE\r\n 70\r\n0\r\n  9\r\n$DIMCLRT\r\n 70\r\n0\r\n  9\r\n$DIMTFAC\r\n 40\r\n1.0\r\n  9\r\n$DIMGAP\r\n 40\r\n0.625\r\n  9\r\n$COORDS\r\n 70\r\n1\r\n  9\r\n$ATTDIA\r\n 70\r\n0\r\n  9\r\n$ATTREQ\r\n 70\r\n1\r\n  9\r\n$HANDLING\r\n 70\r\n1\r\n  9\r\n$LUNITS\r\n 70\r\n2\r\n  9\r\n$LUPREC\r\n 70\r\n4\r\n  9\r\n$SKETCHINC\r\n 40\r\n1.0\r\n  9\r\n$FILLETRAD\r\n 40\r\n10.0\r\n  9\r\n$AUNITS\r\n 70\r\n0\r\n  9\r\n$AUPREC\r\n 70\r\n2\r\n  9\r\n$MENU\r\n  1\r\n.\r\n  9\r\n$ELEVATION\r\n 40\r\n0.0\r\n  9\r\n$PELEVATION\r\n 40\r\n0.0\r\n  9\r\n$THICKNESS\r\n 40\r\n0.0\r\n  9\r\n$LIMCHECK\r\n 70\r\n0\r\n  9\r\n$CHAMFERA\r\n 40\r\n0.0\r\n  9\r\n$CHAMFERB\r\n 40\r\n0.0\r\n  9\r\n$SKPOLY\r\n 70\r\n0\r\n  9\r\n$TDCREATE\r\n 40\r\n2461391.526828704\r\n  9\r\n$TDUPDATE\r\n 40\r\n2461391.526828704\r\n  9\r\n$TDINDWG\r\n 40\r\n0.0\r\n  9\r\n$TDUSRTIMER\r\n 40\r\n0.0\r\n  9\r\n$USRTIMER\r\n 70\r\n1\r\n  9\r\n$ANGBASE\r\n 50\r\n0.0\r\n  9\r\n$ANGDIR\r\n 70\r\n0\r\n  9\r\n$PDMODE\r\n 70\r\n0\r\n  9\r\n$PDSIZE\r\n 40\r\n0.0\r\n  9\r\n$PLINEWID\r\n 40\r\n0.0\r\n  9\r\n$SPLFRAME\r\n 70\r\n0\r\n  9\r\n$SPLINETYPE\r\n 70\r\n6\r\n  9\r\n$SPLINESEGS\r\n 70\r\n8\r\n  9\r\n$HANDSEED\r\n  5\r\n@SEED@\r\n  9\r\n$SURFTAB1\r\n 70\r\n6\r\n  9\r\n$SURFTAB2\r\n 70\r\n6\r\n  9\r\n$SURFTYPE\r\n 70\r\n6\r\n  9\r\n$SURFU\r\n 70\r\n6\r\n  9\r\n$SURFV\r\n 70\r\n6\r\n  9\r\n$UCSNAME\r\n  2\r\n\r\n  9\r\n$UCSORG\r\n 10\r\n0.0\r\n 20\r\n0.0\r\n 30\r\n0.0\r\n  9\r\n$UCSXDIR\r\n 10\r\n1.0\r\n 20\r\n0.0\r\n 30\r\n0.0\r\n  9\r\n$UCSYDIR\r\n 10\r\n0.0\r\n 20\r\n1.0\r\n 30\r\n0.0\r\n  9\r\n$PUCSNAME\r\n  2\r\n\r\n  9\r\n$PUCSORG\r\n 10\r\n0.0\r\n 20\r\n0.0\r\n 30\r\n0.0\r\n  9\r\n$PUCSXDIR\r\n 10\r\n1.0\r\n 20\r\n0.0\r\n 30\r\n0.0\r\n  9\r\n$PUCSYDIR\r\n 10\r\n0.0\r\n 20\r\n1.0\r\n 30\r\n0.0\r\n  9\r\n$USERI1\r\n 70\r\n0\r\n  9\r\n$USERI2\r\n 70\r\n0\r\n  9\r\n$USERI3\r\n 70\r\n0\r\n  9\r\n$USERI4\r\n 70\r\n0\r\n  9\r\n$USERI5\r\n 70\r\n0\r\n  9\r\n$USERR1\r\n 40\r\n0.0\r\n  9\r\n$USERR2\r\n 40\r\n0.0\r\n  9\r\n$USERR3\r\n 40\r\n0.0\r\n  9\r\n$USERR4\r\n 40\r\n0.0\r\n  9\r\n$USERR5\r\n 40\r\n0.0\r\n  9\r\n$WORLDVIEW\r\n 70\r\n1\r\n  9\r\n$SHADEDGE\r\n 70\r\n3\r\n  9\r\n$SHADEDIF\r\n 70\r\n70\r\n  9\r\n$TILEMODE\r\n 70\r\n1\r\n  9\r\n$MAXACTVP\r\n 70\r\n64\r\n  9\r\n$PLIMCHECK\r\n 70\r\n0\r\n  9\r\n$PEXTMIN\r\n 10\r\n1e+20\r\n 20\r\n1e+20\r\n 30\r\n1e+20\r\n  9\r\n$PEXTMAX\r\n 10\r\n-1e+20\r\n 20\r\n-1e+20\r\n 30\r\n-1e+20\r\n  9\r\n$PLIMMIN\r\n 10\r\n0.0\r\n 20\r\n0.0\r\n  9\r\n$PLIMMAX\r\n 10\r\n420.0\r\n 20\r\n297.0\r\n  9\r\n$UNITMODE\r\n 70\r\n0\r\n  9\r\n$VISRETAIN\r\n 70\r\n1\r\n  9\r\n$PLINEGEN\r\n 70\r\n0\r\n  9\r\n$PSLTSCALE\r\n 70\r\n1\r\n  0\r\nENDSEC\r\n  0\r\nSECTION\r\n  2\r\nTABLES\r\n  0\r\nTABLE\r\n  2\r\nVPORT\r\n 70\r\n1\r\n  0\r\nVPORT\r\n  5\r\n23\r\n  2\r\n*Active\r\n 70\r\n0\r\n 10\r\n0.0\r\n 20\r\n0.0\r\n 11\r\n1.0\r\n 21\r\n1.0\r\n 12\r\n0.0\r\n 22\r\n0.0\r\n 13\r\n0.0\r\n 23\r\n0.0\r\n 14\r\n0.5\r\n 24\r\n0.5\r\n 15\r\n0.5\r\n 25\r\n0.5\r\n 16\r\n0.0\r\n 26\r\n0.0\r\n 36\r\n1.0\r\n 17\r\n0.0\r\n 27\r\n0.0\r\n 37\r\n0.0\r\n 40\r\n1000.0\r\n 41\r\n1.34\r\n 42\r\n50.0\r\n 43\r\n0.0\r\n 44\r\n0.0\r\n 50\r\n0.0\r\n 51\r\n0.0\r\n 71\r\n0\r\n 72\r\n1000\r\n 73\r\n1\r\n 74\r\n3\r\n 75\r\n0\r\n 76\r\n0\r\n 77\r\n0\r\n 78\r\n0\r\n  0\r\nENDTAB\r\n  0\r\nTABLE\r\n  2\r\nLTYPE\r\n 70\r\n4\r\n  0\r\nLTYPE\r\n  5\r\n24\r\n  2\r\nByBlock\r\n 70\r\n0\r\n  3\r\n\r\n 72\r\n65\r\n 73\r\n0\r\n 40\r\n0.0\r\n  0\r\nLTYPE\r\n  5\r\n25\r\n  2\r\nByLayer\r\n 70\r\n0\r\n  3\r\n\r\n 72\r\n65\r\n 73\r\n0\r\n 40\r\n0.0\r\n  0\r\nLTYPE\r\n  5\r\n26\r\n  2\r\nContinuous\r\n 70\r\n0\r\n  3\r\n\r\n 72\r\n65\r\n 73\r\n0\r\n 40\r\n0.0\r\n  0\r\nLTYPE\r\n  5\r\n2D\r\n  2\r\nDASHED\r\n 70\r\n0\r\n  3\r\n__ __ __\r\n 72\r\n65\r\n 73\r\n2\r\n 40\r\n10.0\r\n 49\r\n6.0\r\n 49\r\n-4.0\r\n  0\r\nENDTAB\r\n  0\r\nTABLE\r\n  2\r\nLAYER\r\n 70\r\n12\r\n  0\r\nLAYER\r\n  5\r\n27\r\n  2\r\n0\r\n 70\r\n0\r\n 62\r\n7\r\n  6\r\nContinuous\r\n  0\r\nLAYER\r\n  5\r\n28\r\n  2\r\nDefpoints\r\n 70\r\n0\r\n 62\r\n7\r\n  6\r\nContinuous\r\n  0\r\nLAYER\r\n  5\r\n2E\r\n  2\r\nASOSIY\r\n 70\r\n0\r\n 62\r\n7\r\n  6\r\nContinuous\r\n  0\r\nLAYER\r\n  5\r\n2F\r\n  2\r\nLINIYA\r\n 70\r\n0\r\n 62\r\n3\r\n  6\r\nContinuous\r\n  0\r\nLAYER\r\n  5\r\n30\r\n  2\r\nZARYAD\r\n 70\r\n0\r\n 62\r\n5\r\n  6\r\nContinuous\r\n  0\r\nLAYER\r\n  5\r\n31\r\n  2\r\nISROF\r\n 70\r\n0\r\n 62\r\n1\r\n  6\r\nContinuous\r\n  0\r\nLAYER\r\n  5\r\n32\r\n  2\r\nIZOH\r\n 70\r\n0\r\n 62\r\n8\r\n  6\r\nContinuous\r\n  0\r\nLAYER\r\n  5\r\n33\r\n  2\r\nMATN\r\n 70\r\n0\r\n 62\r\n7\r\n  6\r\nContinuous\r\n  0\r\nLAYER\r\n  5\r\n34\r\n  2\r\nMATN_LINIYA\r\n 70\r\n0\r\n 62\r\n3\r\n  6\r\nContinuous\r\n  0\r\nLAYER\r\n  5\r\n35\r\n  2\r\nMATN_ZARYAD\r\n 70\r\n0\r\n 62\r\n5\r\n  6\r\nContinuous\r\n  0\r\nLAYER\r\n  5\r\n36\r\n  2\r\nMATN_ISROF\r\n 70\r\n0\r\n 62\r\n1\r\n  6\r\nContinuous\r\n  0\r\nLAYER\r\n  5\r\n37\r\n  2\r\nMATN_IZOH\r\n 70\r\n0\r\n 62\r\n8\r\n  6\r\nContinuous\r\n  0\r\nENDTAB\r\n  0\r\nTABLE\r\n  2\r\nSTYLE\r\n 70\r\n2\r\n  0\r\nSTYLE\r\n  5\r\n29\r\n  2\r\nStandard\r\n 70\r\n0\r\n 40\r\n0.0\r\n 41\r\n1.0\r\n 50\r\n0.0\r\n 71\r\n0\r\n 42\r\n2.5\r\n  3\r\ntxt\r\n  4\r\n\r\n  0\r\nSTYLE\r\n  5\r\n38\r\n  2\r\nARIAL\r\n 70\r\n0\r\n 40\r\n0.0\r\n 41\r\n1.0\r\n 50\r\n0.0\r\n 71\r\n0\r\n 42\r\n2.5\r\n  3\r\narial.ttf\r\n  4\r\n\r\n  0\r\nENDTAB\r\n  0\r\nTABLE\r\n  2\r\nVIEW\r\n 70\r\n0\r\n  0\r\nENDTAB\r\n  0\r\nTABLE\r\n  2\r\nUCS\r\n 70\r\n0\r\n  0\r\nENDTAB\r\n  0\r\nTABLE\r\n  2\r\nAPPID\r\n 70\r\n2\r\n  0\r\nAPPID\r\n  5\r\n2A\r\n  2\r\nACAD\r\n 70\r\n0\r\n  0\r\nAPPID\r\n  5\r\n3A\r\n  2\r\nHATCHBACKGROUNDCOLOR\r\n 70\r\n0\r\n  0\r\nENDTAB\r\n  0\r\nTABLE\r\n  2\r\nDIMSTYLE\r\n 70\r\n1\r\n  0\r\nDIMSTYLE\r\n105\r\n2B\r\n  2\r\nStandard\r\n 70\r\n0\r\n  3\r\n\r\n  4\r\n\r\n  5\r\n\r\n  6\r\n\r\n  7\r\n\r\n 40\r\n1.0\r\n 41\r\n2.5\r\n 42\r\n0.625\r\n 43\r\n3.75\r\n 44\r\n1.25\r\n 45\r\n0.0\r\n 46\r\n0.0\r\n 47\r\n0.0\r\n 48\r\n0.0\r\n140\r\n2.5\r\n141\r\n2.5\r\n142\r\n0.0\r\n143\r\n0.03937007874\r\n144\r\n1.0\r\n145\r\n0.0\r\n146\r\n1.0\r\n147\r\n0.625\r\n 71\r\n0\r\n 72\r\n0\r\n 73\r\n0\r\n 74\r\n0\r\n 75\r\n0\r\n 76\r\n0\r\n 77\r\n1\r\n 78\r\n8\r\n170\r\n0\r\n171\r\n3\r\n172\r\n1\r\n173\r\n0\r\n174\r\n0\r\n175\r\n0\r\n176\r\n0\r\n177\r\n0\r\n178\r\n0\r\n  0\r\nENDTAB\r\n  0\r\nENDSEC\r\n  0\r\nSECTION\r\n  2\r\nBLOCKS\r\n  0\r\nBLOCK\r\n  5\r\n18\r\n  8\r\n0\r\n  2\r\n$Model_Space\r\n 70\r\n0\r\n 10\r\n0.0\r\n 20\r\n0.0\r\n 30\r\n0.0\r\n  3\r\n$Model_Space\r\n  1\r\n\r\n1001\r\nEZDXF\r\n1000\r\nCREATED_BY_EZDXF\r\n1000\r\n1.4.5 @ 2026-12-16T12:38:38.163227+00:00\r\n1000\r\nWRITTEN_BY_EZDXF\r\n1000\r\n1.4.5 @ 2026-12-16T12:38:38.164388+00:00\r\n  0\r\nENDBLK\r\n  5\r\n19\r\n  8\r\n0\r\n  0\r\nBLOCK\r\n  5\r\n1C\r\n  8\r\n0\r\n  2\r\n$Paper_Space\r\n 70\r\n0\r\n 10\r\n0.0\r\n 20\r\n0.0\r\n 30\r\n0.0\r\n  3\r\n$Paper_Space\r\n  1\r\n\r\n  0\r\nENDBLK\r\n  5\r\n1D\r\n  8\r\n0\r\n  0\r\nENDSEC\r\n  0\r\nSECTION\r\n  2\r\nENTITIES";
  const FIRST_HANDLE = 0x100;
  const pad = (code) => String(code).padStart(3, ' ');

  // ---------------------------------------------------------------- yordamchilar
  const num = (v) => {
    const x = Math.round(Number(v) * 1000) / 1000;
    return (Object.is(x, -0) ? 0 : x).toString();
  };
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  const unescapeXml = (s) => String(s)
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&(amp|lt|gt|quot|apos);/g, (_, n) => ENT[n]);
  /** DXF matni: ASCII bo'lmagan belgilar \U+XXXX; DXF uchun maxsus «^» va «\» ham qochiriladi */
  function dxfText(s) {
    let out = '';
    for (const ch of String(s)) {
      const c = ch.codePointAt(0);
      if (ch === '\\') out += '\\\\';
      else if (c >= 32 && c < 127) out += ch;
      else if (c <= 0xffff) out += '\\U+' + c.toString(16).toUpperCase().padStart(4, '0');
      else out += '?';
    }
    return out;
  }
  function attrs(str) {
    const a = {};
    String(str).replace(/([\w:-]+)\s*=\s*"([^"]*)"/g, (_, k, v) => { a[k] = v; return ''; });
    return a;
  }
  const pts = (s) => {
    const n = String(s).trim().split(/[\s,]+/).map(Number);
    const out = [];
    for (let i = 0; i + 1 < n.length; i += 2) out.push([n[i], n[i + 1]]);
    return out;
  };

  // ---------------------------------------------------------------- SVG path → nuqtalar ro'yxatlari
  /** SVG endpoint-yoyini markaz ko'rinishiga o'tkazib, chiziqlarga bo'ladi (rx = ry, burilish 0 deb olinadi) */
  function arcPoints(x1, y1, rx, ry, phiDeg, large, sweep, x2, y2, seg) {
    if (rx === 0 || ry === 0) return [[x2, y2]];
    const phi = phiDeg * Math.PI / 180, cp = Math.cos(phi), sp = Math.sin(phi);
    const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
    const x1p = cp * dx + sp * dy, y1p = -sp * dx + cp * dy;
    rx = Math.abs(rx); ry = Math.abs(ry);
    const lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
    if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); }
    const num1 = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p;
    const den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
    let co = Math.sqrt(Math.max(0, num1 / den));
    if (large === sweep) co = -co;
    const cxp = co * rx * y1p / ry, cyp = -co * ry * x1p / rx;
    const cx = cp * cxp - sp * cyp + (x1 + x2) / 2, cy = sp * cxp + cp * cyp + (y1 + y2) / 2;
    const ang = (ux, uy, vx, vy) => {
      const a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
      return a;
    };
    const t1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
    let dt = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
    if (!sweep && dt > 0) dt -= 2 * Math.PI;
    else if (sweep && dt < 0) dt += 2 * Math.PI;
    const n = Math.max(4, Math.ceil(Math.abs(dt) / (Math.PI / (seg || 12))));
    const out = [];
    for (let i = 1; i <= n; i++) {
      const t = t1 + dt * i / n;
      const xx = rx * Math.cos(t), yy = ry * Math.sin(t);
      out.push([cp * xx - sp * yy + cx, sp * xx + cp * yy + cy]);
    }
    return out;
  }

  /** M/m, L/l, H/h, V/v, A/a, Q/q, T/t, Z/z buyruqlari → bir nechta siniq chiziq */
  function pathToPolylines(d) {
    const tokens = String(d).match(/[a-zA-Z]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) || [];
    const polys = [];
    let cur = null, x = 0, y = 0, sx = 0, sy = 0, cmd = null, lastQ = null, i = 0;
    const next = () => Number(tokens[i++]);
    const start = () => { cur = [[x, y]]; polys.push(cur); sx = x; sy = y; };
    while (i < tokens.length) {
      if (/[a-zA-Z]/.test(tokens[i])) cmd = tokens[i++];
      const rel = cmd === cmd.toLowerCase();
      const C = cmd.toUpperCase();
      if (C === 'M') {
        const nx = next(), ny = next();
        x = rel ? x + nx : nx; y = rel ? y + ny : ny;
        start(); lastQ = null;
        cmd = rel ? 'l' : 'L';
      } else if (C === 'L') {
        const nx = next(), ny = next();
        x = rel ? x + nx : nx; y = rel ? y + ny : ny;
        if (!cur) start(); else cur.push([x, y]);
        lastQ = null;
      } else if (C === 'H') {
        const nx = next(); x = rel ? x + nx : nx; cur.push([x, y]); lastQ = null;
      } else if (C === 'V') {
        const ny = next(); y = rel ? y + ny : ny; cur.push([x, y]); lastQ = null;
      } else if (C === 'A') {
        const rx = next(), ry = next(), rot = next(), la = next(), sw = next();
        let nx = next(), ny = next();
        if (rel) { nx += x; ny += y; }
        if (!cur) start();
        cur.push(...arcPoints(x, y, rx, ry, rot, la ? 1 : 0, sw ? 1 : 0, nx, ny, 12));
        x = nx; y = ny; lastQ = null;
      } else if (C === 'Q' || C === 'T') {
        let qx, qy;
        if (C === 'Q') { qx = next(); qy = next(); if (rel) { qx += x; qy += y; } }
        else if (lastQ) { qx = 2 * x - lastQ[0]; qy = 2 * y - lastQ[1]; }
        else { qx = x; qy = y; }
        let nx = next(), ny = next();
        if (rel) { nx += x; ny += y; }
        if (!cur) start();
        const n = 12;
        for (let k = 1; k <= n; k++) {
          const t = k / n, u = 1 - t;
          cur.push([u * u * x + 2 * u * t * qx + t * t * nx, u * u * y + 2 * u * t * qy + t * t * ny]);
        }
        lastQ = [qx, qy]; x = nx; y = ny;
      } else if (C === 'Z') {
        if (cur) cur.push([sx, sy]);
        x = sx; y = sy; lastQ = null; cur = null;
      } else {
        // qo'llab-quvvatlanmaydigan buyruq (C, S) — sxemalarda ishlatilmaydi; xavfsiz to'xtaymiz
        break;
      }
    }
    return polys.filter((p) => p.length > 1);
  }

  // ---------------------------------------------------------------- DXF yozuvchi
  function convert(svg, opts = {}) {
    const vb = /viewBox="\s*([-\d.]+)[\s,]+([-\d.]+)[\s,]+([-\d.]+)[\s,]+([-\d.]+)\s*"/.exec(svg);
    const H = vb ? Number(vb[4]) : 1000;
    const W = vb ? Number(vb[3]) : 1000;
    const k = opts.scale || 1;
    const X = (x) => num(x * k);
    const Y = (y) => num((H - y) * k);
    const E = [];
    const g = (code, val) => { E.push(String(code), String(val)); };

    const polyline = (points, layer, o = {}) => {
      if (points.length < 2) return;
      if (points.length === 2 && !o.width && !o.closed && !o.ltype) {
        g(0, 'LINE'); g(8, layer);
        g(10, X(points[0][0])); g(20, Y(points[0][1])); g(30, 0);
        g(11, X(points[1][0])); g(21, Y(points[1][1])); g(31, 0);
        return;
      }
      g(0, 'POLYLINE'); g(8, layer);
      if (o.ltype) g(6, o.ltype);
      g(66, 1); g(10, 0); g(20, 0); g(30, 0);
      g(70, o.closed ? 1 : 0);
      if (o.width) { g(40, num(o.width * k)); g(41, num(o.width * k)); }
      points.forEach(([px, py]) => { g(0, 'VERTEX'); g(8, layer); g(10, X(px)); g(20, Y(py)); g(30, 0); });
      g(0, 'SEQEND'); g(8, layer);
    };
    const wideOrNot = (a) => { const w = Number(a['stroke-width'] || 0); return w >= 3 ? w : 0; };
    const strokeOf = (a) => (a.stroke && a.stroke !== 'none' ? a.stroke : null);

    const re = /<(line|polyline|polygon|rect|circle|path|text)\b([^>]*?)(\/>|>([\s\S]*?)<\/\1>)/g;
    let m;
    while ((m = re.exec(svg))) {
      const tag = m[1], a = attrs(m[2]);
      if (tag === 'line') {
        const st = strokeOf(a);
        if (!st) continue;
        polyline([[+a.x1, +a.y1], [+a.x2, +a.y2]], layerOf(st), { width: wideOrNot(a) });
      } else if (tag === 'polyline') {
        const st = strokeOf(a);
        if (!st) continue;
        polyline(pts(a.points), layerOf(st), { width: wideOrNot(a), ltype: a['stroke-dasharray'] ? 'DASHED' : null });
      } else if (tag === 'polygon') {
        const p = pts(a.points);
        const color = a.fill && a.fill !== 'none' ? a.fill : a.stroke;
        if (p.length === 3 && a.fill && a.fill !== 'none') {
          // to'ldirilgan strelka uchi — SOLID (uchburchak: 3- va 4-nuqta bir xil)
          const layer = layerOf(color);
          g(0, 'SOLID'); g(8, layer);
          g(10, X(p[0][0])); g(20, Y(p[0][1])); g(30, 0);
          g(11, X(p[1][0])); g(21, Y(p[1][1])); g(31, 0);
          g(12, X(p[2][0])); g(22, Y(p[2][1])); g(32, 0);
          g(13, X(p[2][0])); g(23, Y(p[2][1])); g(33, 0);
        } else {
          polyline(p, layerOf(color), { closed: true });
        }
      } else if (tag === 'rect') {
        const st = strokeOf(a);
        if (!st) continue;               // fon to'rtburchagi (faqat oq bo'yoq) — chizilmaydi
        const x = +a.x, y = +a.y, w = +a.width, h = +a.height;
        polyline([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], layerOf(st),
          { closed: true, ltype: a['stroke-dasharray'] ? 'DASHED' : null });
      } else if (tag === 'circle') {
        const color = strokeOf(a) || a.fill;
        g(0, 'CIRCLE'); g(8, layerOf(color));
        g(10, X(+a.cx)); g(20, Y(+a.cy)); g(30, 0); g(40, num(+a.r * k));
      } else if (tag === 'path') {
        const st = strokeOf(a);
        if (!st) continue;
        pathToPolylines(a.d).forEach((p) => polyline(p, layerOf(st)));
      } else if (tag === 'text') {
        const raw = unescapeXml(m[4] || '').replace(/\s+/g, ' ');
        if (!raw.trim()) continue;
        const size = Number(a['font-size'] || 11);
        const h = size * 0.72;                       // shriftning bosh harf balandligi ≈ 0.72·font-size
        const anchor = a['text-anchor'] || 'start';
        const just = anchor === 'middle' ? 1 : anchor === 'end' ? 2 : 0;
        let rot = 0;
        const r = /rotate\(\s*([-\d.]+)/.exec(a.transform || '');
        if (r) rot = -Number(r[1]);
        const layer = textLayerOf(a.fill);
        g(0, 'TEXT'); g(8, layer);
        g(10, X(+a.x)); g(20, Y(+a.y)); g(30, 0);
        g(40, num(h * k));
        g(1, dxfText(raw));
        if (rot) g(50, num(rot));
        g(7, 'ARIAL');
        if (a['font-style'] === 'italic') g(51, 12);
        if (just) { g(72, just); g(11, X(+a.x)); g(21, Y(+a.y)); g(31, 0); }
      }
    }

    // ---------------- sarlavha, jadvallar, bloklar (AutoCAD R12 shabloni) + obyektlar
    // Shablon ezdxf ning R12 chiqishidan olingan (AutoCAD bilan tekshirilgan tuzilma): to'liq HEADER,
    // VPORT/LTYPE/LAYER/STYLE/VIEW/UCS/APPID/DIMSTYLE jadvallari, $Model_Space/$Paper_Space bloklari,
    // har bir obyektda handle (5-guruh). Izoh (999) yozilmaydi — ayrim AutoCAD versiyalari uni rad etadi.
    let h = FIRST_HANDLE;
    const body = [];
    for (let i = 0; i < E.length; i += 2) {
      body.push(pad(E[i]), E[i + 1]);
      if (E[i] === '0') body.push(pad(5), (h++).toString(16).toUpperCase());
    }
    const head = TEMPLATE
      .replace(/@W@/g, num(W * k)).replace(/@H@/g, num(H * k))
      .replace('@SEED@', h.toString(16).toUpperCase());
    return head + '\r\n' + body.join('\r\n') + '\r\n  0\r\nENDSEC\r\n  0\r\nEOF\r\n';
  }

  return { convert, pathToPolylines, dxfText };
});
