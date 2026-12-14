/* Shahar elektr ta'minoti — sahifa: variant, tahrirlash, reja, hisobot modeli (HTML va Word uchun umumiy). */
(function(){
"use strict";
const E=window.SHET, DATA=window.SHET_DATA;
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const N=(x,d=2)=>(x==null||!isFinite(x))?'—':Number(x).toFixed(d).replace('.',',').replace(/^-(0,?0*)$/,'$1');
const pad=n=>String(n).padStart(2,'0');
const COL=['#1f6fb2','#2c7a38','#8e44ad','#d35400','#16a085','#b7950b','#c2185b','#5d4037','#455a64','#7cb342'];
const CUR='shet.cur', KEY=v=>'shet.v'+(v+1);

let vi=0, S=null, R=null;

/* ---------- holat ---------- */
function merge(a,b){ if(b===undefined) return a; if(a===null||typeof a!=='object') return b;
  if(Array.isArray(a)){ if(!Array.isArray(b)) return a; const n=Math.max(a.length,b.length), o=[]; for(let i=0;i<n;i++) o.push(i<a.length?merge(a[i],b[i]):b[i]); return o; }
  if(b===null||typeof b!=='object') return a; const o=Object.assign({},a); for(const k in b) o[k]=(k in a)?merge(a[k],b[k]):b[k]; return o; }
function load(v){ const d=E.defaults(v,DATA); let s=null; try{ s=JSON.parse(localStorage.getItem(KEY(v))||'null'); }catch(e){ s=null; } return s?merge(d,s):d; }
function save(){ try{ localStorage.setItem(KEY(vi),JSON.stringify(S)); }catch(e){} }
function getP(o,p){ return p.split('.').reduce((a,k)=>a==null?undefined:a[k],o); }
function setP(o,p,v){ const ks=p.split('.'); let a=o; for(let i=0;i<ks.length-1;i++){ const k=ks[i]; if(a[k]==null) a[k]=/^\d+$/.test(ks[i+1])?[]:{}; a=a[k]; } a[ks[ks.length-1]]=v; }

/* ---------- hisob ---------- */
function recalc(){ R=E.calc(S); return R; }

/* ---------- reja (SVG) ---------- */
function srcDraw(R){ const fw=S.fw, fh=S.fh, d=Math.min(R.src.x<0?-R.src.x:R.src.x>fw?R.src.x-fw:R.src.y<0?-R.src.y:R.src.y-fh, 1.6);
  const side=S.l10.side; return side==='ong'?{x:fw+d,y:fh/2}:side==='past'?{x:fw/2,y:-d}:side==='yuqori'?{x:fw/2,y:fh+d}:{x:-d,y:fh/2}; }
function planSvg(R,o){ o=o||{}; const k=40, fw=S.fw, fh=S.fh, P=DATA.plans[S.plan], fx=P.fx;
  const sd=srcDraw(R); const vert=S.l10.side==='past'||S.l10.side==='yuqori', hx=vert?0.7:2.2, hy=vert?1.2:0.7;
  const minX=Math.min(0,sd.x-hx)-0.3, maxX=Math.max(fw,sd.x+hx)+0.3, minY=Math.min(0,sd.y-hy)-0.5, maxY=Math.max(fh,sd.y+hy)+0.3;
  const X=x=>((x-minX)*k).toFixed(1), Y=y=>((maxY-y)*k).toFixed(1);
  const W=(maxX-minX)*k, H=(maxY-minY)*k;
  let s=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" width="${W.toFixed(0)}" height="${H.toFixed(0)}" font-family="Arial,Helvetica,sans-serif">`;
  s+=`<rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>`;
  if(o.img!==false){ const iw=fw/(fx[2]-fx[0]), ih=fh/(fx[3]-fx[1]);
    s+=`<image href="${o.imgHref||('sxema/'+pad(S.plan+1)+'.png')}" x="${X(-fx[0]*iw)}" y="${Y(fh+fx[1]*ih)}" width="${(iw*k).toFixed(1)}" height="${(ih*k).toFixed(1)}" preserveAspectRatio="none" opacity="0.55"/>`; }
  s+=`<rect x="${X(0)}" y="${Y(fh)}" width="${(fw*k).toFixed(1)}" height="${(fh*k).toFixed(1)}" fill="none" stroke="#333" stroke-width="1.5"/>`;
  // 0,38 kV
  R.B.forEach(x=>{ const t=R.TP[x.tp]; const c=COL[x.tp%COL.length];
    s+=`<path d="M${X(t.X)} ${Y(t.Y)} H${X(x.b.x)} V${Y(x.b.y)}" fill="none" stroke="${c}" stroke-width="2" opacity=".9"/>`; });
  // 10 kV
  const pts=[{x:sd.x,y:sd.y}].concat(R.order.map(t=>({x:t.X,y:t.Y}))).concat([{x:sd.x,y:sd.y}]);
  for(let i=0;i<pts.length-1;i++){ const a=pts[i], b=pts[i+1], off=(i===pts.length-2)?0.18:0;
    const dash=i===R.openSeg?' stroke-dasharray="10 7"':'';
    s+=`<path d="M${X(a.x)} ${Y(a.y+off)} H${X(b.x)} V${Y(b.y+off)}" fill="none" stroke="#c0392b" stroke-width="3.2"${dash}/>`;
    const mx=(a.x+b.x)/2, my=b.y+off; s+=`<text x="${X(mx)}" y="${(+Y(my)-6).toFixed(1)}" font-size="13" fill="#c0392b" text-anchor="middle" font-weight="bold">${R.segs[i].name}</text>`; }
  // binolar
  R.B.forEach(x=>{ const c=COL[x.tp%COL.length], b=x.b;
    s+=`<circle cx="${X(b.x)}" cy="${Y(b.y)}" r="11" fill="#fff" stroke="${c}" stroke-width="2.4"${b.est?' stroke-dasharray="4 3"':''}/>`;
    s+=`<text x="${X(b.x)}" y="${(+Y(b.y)+4.5).toFixed(1)}" font-size="12.5" font-weight="bold" text-anchor="middle" fill="#111">${b.no}</text>`; });
  // TP
  R.TP.forEach(t=>{ const c=COL[t.j%COL.length];
    s+=`<rect x="${(+X(t.X)-12).toFixed(1)}" y="${(+Y(t.Y)-12).toFixed(1)}" width="24" height="24" fill="${c}" stroke="#111" stroke-width="1.5"/>`;
    s+=`<text x="${(+X(t.X)+15).toFixed(1)}" y="${(+Y(t.Y)-14).toFixed(1)}" font-size="14" font-weight="bold" fill="#111" stroke="#fff" stroke-width="3" paint-order="stroke">${t.name} ${t.ntr}×${t.Sn}</text>`; });
  // manba
  s+=`<circle cx="${X(sd.x)}" cy="${Y(sd.y)}" r="13" fill="#c0392b" stroke="#111" stroke-width="1.5"/>`;
  s+=`<text x="${X(sd.x)}" y="${(+Y(sd.y)+30).toFixed(1)}" font-size="13" font-weight="bold" text-anchor="middle" fill="#111">TM (L₀=${N(S.l10.L0,2)} km)</text>`;
  s+=`<text x="${X(0)}" y="${(+Y(0)+20).toFixed(1)}" font-size="12" fill="#333">M 1:${S.scale} (1 sm = ${S.scale} m), ${N(fw*S.scale,0)} × ${N(fh*S.scale,0)} m</text>`;
  return s+'</svg>'; }

/* sirtmoq bir chiziqli sxemasi */
function loopSvg(R){ const n=R.order.length, step=170, W=step*(n+1)+80, H=230, y=110;
  const xs=[40]; for(let i=1;i<=n;i++) xs.push(40+step*i); xs.push(40+step*(n+1));
  let s=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Arial,Helvetica,sans-serif"><rect width="${W}" height="${H}" fill="#fff"/>`;
  for(let i=0;i<=n;i++){ const a=xs[i], b=xs[i+1], sg=R.segs[i], op=i===R.openSeg;
    s+=`<line x1="${a}" y1="${y}" x2="${b}" y2="${y}" stroke="#111" stroke-width="2.5"${op?' stroke-dasharray="8 6"':''}/>`;
    s+=`<text x="${(a+b)/2}" y="${y-12}" font-size="12" text-anchor="middle" fill="#111">${sg.name}, ${N(sg.len,3)} km</text>`;
    s+=`<text x="${(a+b)/2}" y="${y+22}" font-size="12" text-anchor="middle" fill="#c0392b">${op?'ochiq':N(Math.abs(R.flowC[i]),1)+' kVt'}</text>`;
    if(op) s+=`<g transform="translate(${(a+b)/2},${y})"><line x1="-9" y1="-9" x2="9" y2="9" stroke="#c0392b" stroke-width="2.5"/><line x1="-9" y1="9" x2="9" y2="-9" stroke="#c0392b" stroke-width="2.5"/></g>`; }
  [['A',xs[0]],['B',xs[n+1]]].forEach(([l,x])=>{ s+=`<rect x="${x-14}" y="${y-30}" width="28" height="60" fill="#c0392b"/><text x="${x}" y="${y+50}" font-size="14" font-weight="bold" text-anchor="middle">TM (${l})</text>`; });
  R.order.forEach((t,i)=>{ const x=xs[i+1];
    s+=`<circle cx="${x}" cy="${y}" r="7" fill="#111"/><line x1="${x}" y1="${y}" x2="${x}" y2="${y+50}" stroke="#111" stroke-width="2"/><polygon points="${x-7},${y+50} ${x+7},${y+50} ${x},${y+62}" fill="#111"/>`;
    s+=`<text x="${x}" y="${y+80}" font-size="13" font-weight="bold" text-anchor="middle">${t.name}</text><text x="${x}" y="${y+96}" font-size="12" text-anchor="middle">${N(t.P,1)} kVt</text>`;
    if(i===R.dv) s+=`<text x="${x}" y="${y-36}" font-size="12" text-anchor="middle" fill="#c0392b">▼ bo‘linish nuqtasi</text>`; });
  s+=`<text x="${W/2}" y="22" font-size="13" text-anchor="middle">PA = ${N(R.PA,1)} kVt   ·   PB = ${N(R.PB,1)} kVt   ·   L = ${N(R.Ltot,3)} km</text>`;
  return s+'</svg>'; }

/* ---------- hisobot modeli ---------- */
/* bloklar: {t:'h1',id,s} {t:'h2',s} {t:'p',s} {t:'f',s,n} {t:'tbl',cap,head,rows} {t:'fig',k,cap} {t:'ul',items}
   matnda: _{...} — pastki indeks, ^{...} — yuqori indeks */
const REFS=[
 "Козлов В.А. Электроснабжение городов. Учебник. — Л.: Энергоатомиздат, 1988. — 263 с.",
 "Ополева Г.Н. Схемы и подстанции электроснабжения: Справочник: Учебное пособие. — М.: ФОРУМ: ИНФРА-М, 2006. — 480 с.",
 "Тульчин И.К., Нудлер Г.И. Электрические сети и электрооборудование жилых и общественных зданий. — М.: Энергоатомиздат, 1990.",
 "Qodirov T.M., Alimov X.A., Rafikova G.R. Sanoat korxonalari va fuqaro binolarining elektr ta’minoti. O‘quv qo‘llanma. — Toshkent, 2007. — 190 b.",
 "Qodirov T.M., Alimov X.A. Sanoat korxonalarining elektr ta’minoti. O‘quv qo‘llanma. — T.: ToshDTU, 2006. — 210 b.",
 "Конюхова Е.А. Электроснабжение объектов: Учебное пособие. — М.: Мастерство, 2001.",
 "Козлов В.А. и др. Электроснабжение городов. Справочник. — Л.: Энергоатомиздат, 1999.",
 "Соколова Е.М. Электрическое и электромеханическое оборудование: общепромышленные механизмы и бытовая техника. — М.: Мастерство, 2001.",
 "Электротехнический справочник. Т. 3: Производство, передача и распределение электрической энергии / Под общ. ред. профессоров МЭИ. — М.: Издательство МЭИ, 2004. — 964 с.",
 "«Shahar elektr ta’minoti» fanidan kurs ishini bajarish bo‘yicha uslubiy ko‘rsatma va ilovalar. — Toshkent: ToshDTU, 2021.",
 "www.gov.uz — O‘zbekiston Respublikasi hukumat portali.",
 "www.lex.uz — O‘zbekiston Respublikasi qonun hujjatlari ma’lumotlari milliy bazasi.",
 "www.ziyonet.uz — axborot-ta’lim portali." ];

function report(R){ const B=[], k=S.k, m=R.m;
  const h1=(id,s)=>B.push({t:'h1',id,s}), h2=s=>B.push({t:'h2',s}), p=s=>B.push({t:'p',s}), f=(s,n)=>B.push({t:'f',s,n:n||''});
  const tbl=(cap,head,rows)=>B.push({t:'tbl',cap,head,rows}), fig=(kk,cap)=>B.push({t:'fig',k:kk,cap}), ul=items=>B.push({t:'ul',items});
  const res=R.B.filter(x=>x.b.kind==='tj'), pub=R.B.filter(x=>x.b.kind==='jb');
  const stoveName=E.STOVE[S.stove].toLowerCase();
  let tn=0; const T=(sec)=>`${sec}.${++tn}-jadval.`; const newSec=()=>{ tn=0; };

  /* 1. Kirish */
  h1('s1','1. KIRISH');
  p("Shahar elektr ta’minoti tizimi — shahar hududida va qisman uning atrofida joylashgan kommunal-maishiy, sanoat va transport iste’molchilarini elektr energiyasi bilan ta’minlaydigan elektr stansiyalari, kuchaytiruvchi va pasaytiruvchi podstansiyalar, ta’minlovchi va taqsimlovchi elektr tarmoqlari hamda elektr qabul qiluvchilar majmuidir. Shahar tarmoqlari yuklama zichligining yuqoriligi (shahar markazida 5 dan 15–20 MVt/km² gacha), iste’molchilarning cheklangan hududda zich joylashishi, yer narxining yuqoriligi va elektr energiyasining asosan yer osti kabel liniyalari orqali uzatilishi bilan ajralib turadi.");
  p("Shahar elektr tarmog‘i 35–110–220 kV li ta’minlovchi tarmoq, 6–10 kV li ta’minlovchi va taqsimlovchi tarmoqlar hamda 0,38 kV li taqsimlovchi tarmoqdan iborat. 6–10 kV li taqsimlovchi tarmoqlar odatda sirtmoq (petlevoy) sxema bo‘yicha quriladi va normal rejimda ochiq ishlaydi: tarmoqning bo‘linish nuqtasi quvvat oqimlari taqsimotidan aniqlanadi, avariya rejimida esa ochiq uchastka ulanib, iste’molchilar ikkinchi tomondan ta’minlanadi.");
  p("Shahar elektr ta’minoti tizimini oqilona loyihalashning asosiy masalalari: hisobiy elektr yuklamalarini aniqlash, iste’molchilarni ishonchli ta’minlash, transformator podstansiyalari (TP) soni, joylashuvi va quvvatini tanlash, tarmoq sxemasini qurish, o‘tkazgichlar kesimini tanlash, qisqa tutashuv toklarini hisoblash, kommutatsiya apparatlarini tanlash va elektr energiyasi isroflarini baholashdan iborat.");
  p(`Ushbu kurs ishida ${S.v+1}-variant (sxema №${S.label}) bo‘yicha shahar mikrorayonining elektr ta’minoti loyihalanadi: mikrorayonda ${res.length} ta turar-joy binosi va ${pub.length} ta jamoat binosi joylashgan. Turar-joy binolarida ${stoveName} o‘rnatilgan. Mikrorayon rejasi ${N(S.fw*m,0)} × ${N(S.fh*m,0)} m (M 1:${S.scale}), ta’minot manbai (TM) mikrorayondan ${N(S.l10.L0,2)} km masofada joylashgan.`);
  { const c2=R.B.filter(x=>x.L.cat<=2).map(x=>x.b.no), c3=R.B.filter(x=>x.L.cat>2).map(x=>x.b.no);
    p(`Elektr ta’minoti ishonchliligi bo‘yicha II toifali iste’molchilar: ${c2.length?c2.join(', ')+'-binolar':'yo‘q'}; III toifali iste’molchilar: ${c3.length?c3.join(', ')+'-binolar':'yo‘q'}. Liftli va 6 qavatdan baland turar-joy binolari hamda ta’lim, davolash va ko‘pchilik yig‘iladigan jamoat binolari II toifaga kiritildi.`); }

  /* 2. Yuklamalar */
  newSec(); h1('s2','2. SHAHAR MIKRORAYONI ISTE’MOLCHILARINING HISOBIY YUKLAMALARI');
  h2('2.1. Boshlang‘ich ma’lumotlar');
  tbl(T(2)+' Turar-joy binolari',[['Bino №','Qavatlar soni','Kvartiralar soni n','Liftlar soni','Plita turi','Toifa']],
    res.map(x=>[x.b.no,x.b.floors,x.b.n,x.b.lifts,E.STOVE[S.stove],x.L.cat===2?'II':'III']));
  tbl(T(2)+' Jamoat binolari',[['Bino №','Nomi','O‘lchov birligi','Miqdori','Toifa']],
    pub.map(x=>[x.b.no,x.b.name,x.b.unit,x.b.n,x.L.cat===2?'II':'III']));
  h2('2.2. Turar-joy binolarining hisobiy yuklamasi');
  p("Turar-joy binosining hisobiy aktiv yuklamasi kvartiralar va kuch elektr qabul qiluvchilari (liftlar, sanitariya-texnik qurilmalar dvigatellari) yuklamalari yig‘indisidan aniqlanadi:");
  f("P_{h.tj} = p_{kv.sol}·n + 0,9·(P_{h.l} + P_{h.d}), kVt",'(2.1)');
  p(`bu yerda p_{kv.sol} — bitta kvartiraning solishtirma hisobiy yuklamasi, kVt/kv (4-ilova, ${stoveName}, kvartiralar soni bo‘yicha interpolyatsiya); n — kvartiralar soni; 0,9 — kvartiralar va kuch yuklamalari maksimumlarining to‘g‘ri kelish koeffitsiyenti; P_{h.l} — liftlar yuklamasi; P_{h.d} — sanitariya-texnik qurilmalar dvigatellari yuklamasi (bitta kvartiraga ${N(k.pdv,2)} kVt).`);
  f("P_{h.l} = K_{t}·Σ(P_{n.i}·√ПВ + P_{d.i}), kVt",'(2.2)');
  p(`bu yerda K_{t} — liftlar uchun talab koeffitsiyenti (5-ilova, liftlar soni va qavatlar bo‘yicha); P_{n} — lift dvigatelining nominal quvvati (10 qavatgacha 4,5 kVt, 10 va undan baland binolarda 7 kVt); ПВ = ${N(k.pv,2)} — ulanish davomiyligi; P_{d} — lift eshik yuritmasi va boshqaruv zanjiri quvvati.`);
  p(`Konditsionerlar yuklamasi (2.3) ifoda bo‘yicha qo‘shiladi, bu yerda p_{qo‘sh} — 7-ilova bo‘yicha solishtirma yuklama, K_{o} = ${N(k.ko,2)} — konditsionerlar bilan jihozlanganlik koeffitsiyenti:`);
  f("P_{qo‘sh.h} = p_{qo‘sh}·n·K_{o}, kVt",'(2.3)');
  p(`Reaktiv yuklama kvartiralar uchun cosφ_{kv} = ${N(k.cosKv,2)}, liftlar va dvigatellar uchun cosφ_{l} = ${N(k.cosLift,2)} bo‘yicha aniqlanadi: Q_{h} = (P_{kv} + P_{qo‘sh})·tgφ_{kv} + 0,9·(P_{h.l} + P_{h.d})·tgφ_{l}.`);
  res.forEach(x=>{ const L=x.L, b=x.b;
    B.push({t:'p',s:`${b.no}-bino (${b.floors} qavatli, ${b.n} kvartira, ${L.nl?L.nl+' ta lift':'liftsiz'}):`,b:true});
    f(`p_{kv.sol} = ${N(L.pkv,3)} kVt/kv;  P_{kv} = ${N(L.pkv,3)}·${L.n} = ${N(L.Pkv,2)} kVt`);
    if(L.nl) f(`P_{h.l} = ${N(L.kt,3)}·${L.nl}·(${N(L.pn,1)}·√${N(k.pv,2)} + ${N(L.pd,2)}) = ${N(L.Pl,2)} kVt`);
    f(`P_{h.d} = ${N(k.pdv,2)}·${L.n} = ${N(L.Pdv,2)} kVt;  P_{h.tj} = ${N(L.Pkv,2)} + 0,9·(${N(L.Pl,2)} + ${N(L.Pdv,2)}) = ${N(L.Ptj,2)} kVt`);
    f(`P_{qo‘sh.h} = ${N(L.pk,2)}·${L.n}·${N(k.ko,2)} = ${N(L.Pk,2)} kVt;  P_{h} = ${N(L.Ptj,2)} + ${N(L.Pk,2)} = ${N(L.P,2)} kVt;  Q_{h} = ${N(L.Q,2)} kvar`); });
  tbl(T(2)+' Turar-joy binolarining hisobiy yuklamalari',[['Bino №','n','p_{kv.sol}, kVt/kv','P_{kv}, kVt','P_{h.l}, kVt','P_{h.d}, kVt','P_{h.tj}, kVt','P_{qo‘sh}, kVt','P_{h}, kVt','Q_{h}, kvar','S_{h}, kVA','cosφ']],
    res.map(x=>{ const L=x.L; return [x.b.no,L.n,N(L.pkv,3),N(L.Pkv,1),N(L.Pl,1),N(L.Pdv,1),N(L.Ptj,1),N(L.Pk,1),N(L.P,1),N(L.Q,1),N(L.S,1),N(L.cos,3)]; }));
  h2('2.3. Jamoat binolarining hisobiy yuklamasi');
  p("Jamoat binolarining hisobiy yuklamasi solishtirma yuklama (8-ilova) va binoni tavsiflovchi miqdor (o‘rinlar, maydon, ish o‘rinlari soni) bo‘yicha aniqlanadi:");
  f("P_{h.jb} = p_{sol}·M, kVt;   Q_{h.jb} = P_{h.jb}·tgφ, kvar");
  tbl(T(2)+' Jamoat binolarining hisobiy yuklamalari',[['Bino №','Nomi','M','p_{sol}','P_{h}, kVt','cosφ','Q_{h}, kvar','S_{h}, kVA']],
    pub.map(x=>{ const L=x.L; return [x.b.no,x.b.name,`${x.b.n} (${x.b.unit})`,N(L.ud,3),N(L.P,2),N(L.cos,2),N(L.Q,2),N(L.S,2)]; }));
  h2('2.4. Mikrorayon hududini tashqi yoritish yuklamasi');
  p("Tashqi yoritish uchun hudud maydonidan binolar egallagan maydon ayiriladi:");
  f(`F_{yor.hud} = F_{um.hud} − F_{um.bino} = ${N(R.Fum,0)} − ${N(R.Fb,0)} = ${N(R.Fyor,0)} m^{2}`,'(2.6)');
  p(`bu yerda F_{um.hud} = ${N(S.fw*m,1)}·${N(S.fh*m,1)} = ${N(R.Fum,0)} m^{2} — mikrorayon maydoni; binolar maydoni reja bo‘yicha o‘lchangan (${N(R.Fb/(m*m),2)} sm² · ${m}² ).`);
  f(`P_{h.yor} = p_{sol.yor}·F_{yor.hud} = ${N(k.pYor,2)}·${N(R.Fyor,0)}·10^{−3} = ${N(R.Pyor,2)} kVt;   Q_{h.yor} = ${N(R.Qyor,2)} kvar (cosφ = ${N(k.cosYor,2)})`,'(2.7)');
  h2('2.5. Mikrorayonning umumiy hisobiy yuklamasi');
  p("Turli iste’molchilar guruhlari yuklamasi maksimumlarning to‘g‘ri kelish koeffitsiyentlari orqali qo‘shiladi; bir xil plitali turar-joy binolari bitta guruh sifatida (jami kvartiralar soni bo‘yicha) hisoblanadi:");
  f("P_{h} = P_{m} + K_{1}·P_{1} + K_{2}·P_{2} + … = P_{m} + ΣK_{mi}·P_{h.i}, kVt",'(2.8)');
  { const G=R.D, RR=G.R; if(RR) p(`Turar-joy binolari guruhi: N = ${RR.N} kvartira, p_{kv.sol} = ${N(RR.pkv,3)} kVt/kv, P_{kv} = ${N(RR.Pkv,1)} kVt, P_{h.l} = ${N(RR.Pl,1)} kVt, P_{h.d} = ${N(RR.Pdv,1)} kVt, P_{qo‘sh} = ${N(RR.Pk,1)} kVt, P_{tj} = ${N(RR.P,1)} kVt.`);
    tbl(T(2)+' Mikrorayon yuklamasini aniqlash',[['Iste’molchi','P_{h.i}, kVt','Q_{h.i}, kvar','K_{m}','K_{m}·P, kVt','K_{m}·Q, kvar']],
      G.comp.map(c=>[c.nm,N(c.P,1),N(c.Q,1),c===G.comp[G.im]?'1 (P_{m})':N(c.Ku,2),N(c.Ku*c.P,1),N(c.Ku*c.Q,1)]).concat([['Tashqi yoritish',N(R.Pyor,1),N(R.Qyor,1),'1',N(R.Pyor,1),N(R.Qyor,1)],['Jami','','','',N(G.P,1),N(G.Q,1)]]));
    f(`P_{h} = ${N(G.P,1)} kVt;   Q_{h} = ${N(G.Q,1)} kvar;   S_{h} = √(P^{2} + Q^{2}) = ${N(G.S,1)} kVA;   cosφ = ${N(G.cos,3)}`); }

  /* 3. TP joylashuvi */
  newSec(); h1('s3','3. KOMPLEKT TRANSFORMATOR PODSTANSIYALARINING SONI VA JOYLASHUV O‘RNI');
  p("TP lar soni va quvvati mikrorayon hududidagi elektr yuklama zichligiga qarab tanlanadi:");
  f(`δ = P_{h} / F_{hud} = ${N(R.D.P/1000,3)} / ${N(R.Fkm,4)} = ${N(R.delta,2)} MVt/km^{2}`,'(3.1)');
  p(`Yuklama zichligi bo‘yicha (3.2-jadval) TP ning optimal quvvati P_{tp.opt} = ${N(R.Popt,0)} kVt, unga to‘g‘ri keladigan xizmat ko‘rsatish maydoni F_{opt} = ${N(R.Fopt,0)} ming m². ${R.delta*1000>12000?'Yuklama zichligi jadval chegarasidan (12 MVt/km²) katta bo‘lgani uchun jadvalning chetki qiymati olindi.':''}`);
  f(`N = P_{h} / P_{tp.opt} = ${N(R.D.P,1)} / ${N(R.Popt,0)} = ${N(R.Nraw,2)}  →  N = ${R.N} ta TP`,'(3.2)');
  if(S.tp.N) p(`TP lar soni o‘qituvchi tomonidan N = ${R.N} deb belgilangan (avtomatik hisob: ${R.Nauto}).`);
  else if(R.N>R.Nauto) p(`N = ${R.Nauto} ta TP bo‘lganda ayrim TP larning talab qilingan quvvati eng katta standart transformator quvvatidan (1000 kVA) oshib ketadi, shuning uchun TP lar soni N = ${R.N} ta qabul qilindi.`);
  p("Binolar TP larga yuklamalar markaziga yaqinligi bo‘yicha guruhlanadi (yuklama bilan og‘irlangan eng yaqin markaz usuli), TP o‘rni esa guruh yuklamalarining markazida tanlanadi:");
  f("X_{0} = ΣP_{i}·x_{i} / ΣP_{i};   Y_{0} = ΣP_{i}·y_{i} / ΣP_{i}",'(3.5)');
  tbl(T(3)+' Binolarning koordinatalari va TP larga biriktirilishi',[['Bino №','x, sm','y, sm','Maydon, sm²','P_{h}, kVt','TP']],
    R.B.map(x=>[x.b.no+(x.b.est?'*':''),N(x.b.x,2),N(x.b.y,2),N(x.b.a,2),N(x.L.P,1),R.TP[x.tp].name]));
  if(R.B.some(x=>x.b.est)) p("* — binoning rejadagi o‘rni taxminiy (manba rejada aniq ko‘rsatilmagan); kerak bo‘lsa koordinatalarni tuzating.");
  R.TP.forEach(t=>{ const sp=t.B.reduce((s,x)=>s+x.L.P,0);
    f(`${t.name}: X_{0} = ${N(t.B.reduce((s,x)=>s+x.L.P*x.b.x,0),1)} / ${N(sp,1)} = ${N(t.X0,2)} sm;  Y_{0} = ${N(t.B.reduce((s,x)=>s+x.L.P*x.b.y,0),1)} / ${N(sp,1)} = ${N(t.Y0,2)} sm${(t.X!==t.X0||t.Y!==t.Y0)?`  (qabul qilindi: ${N(t.X,2)}; ${N(t.Y,2)})`:''}`); });
  fig('plan',`3.1-rasm. ${S.v+1}-variant mikrorayon rejasi: TP lar, 0,38 kV va 10 kV kabel liniyalari`);

  /* 4. Transformatorlar */
  newSec(); h1('s4','4. TRANSFORMATOR PODSTANSIYALARIDAGI TRANSFORMATORLAR SONI VA QUVVATINI TANLASH');
  p(`II toifali iste’molchilar ulangan TP lar ikki transformatorli, faqat III toifali iste’molchilarni ta’minlovchi TP lar bir transformatorli qilib qabul qilinadi. Ikki transformatorli TP da bitta transformator uzilganda qolgani ${N(S.tp.over,1)} marta o‘ta yuklanish bilan butun yuklamani ta’minlashi kerak:`);
  f(`S_{tr} ≥ P_{h.tp} / (${N(S.tp.over,1)}·cosφ), kVA`,'(3.3)');
  f("K_{yuk} = P_{h.tp} / (n·S_{nom}·cosφ);   K_{yuk.av} = P_{h.tp} / (S_{nom}·cosφ)",'(3.4)');
  R.TP.forEach(t=>{ const G=t.G;
    B.push({t:'p',s:`${t.name} (binolar: ${t.B.map(x=>x.b.no).join(', ')||'—'}):`,b:true});
    f(`P_{h.tp} = ${G.comp.map((c,i)=>i===G.im?N(c.P,1):N(c.Ku,2)+'·'+N(c.P,1)).join(' + ')} + ${N(t.yor.P,1)} = ${N(t.P,1)} kVt;  Q = ${N(t.Q,1)} kvar`);
    f(t.ntr>=2?`S_{tr} ≥ ${N(t.P,1)} / (${N(S.tp.over,1)}·${N(S.tp.cos,2)}) = ${N(t.Sh,1)} kVA  →  2×${t.Sn} kVA`:`S_{tr} ≥ ${N(t.P,1)} / (${N(S.tp.cos,2)}${+S.tp.kz1!==1?'·'+N(S.tp.kz1,2):''}) = ${N(t.Sh,1)} kVA  →  1×${t.Sn} kVA`);
    f(t.ntr>=2?`K_{yuk} = ${N(t.P,1)} / (2·${t.Sn}·${N(S.tp.cos,2)}) = ${N(t.kyuk,2)};   K_{yuk.av} = ${N(t.P,1)} / (${t.Sn}·${N(S.tp.cos,2)}) = ${N(t.kyukAv,2)} ≤ ${N(S.tp.over,1)}`:`K_{yuk} = ${N(t.P,1)} / (${t.Sn}·${N(S.tp.cos,2)}) = ${N(t.kyuk,2)}`); });
  tbl(T(4)+' Tanlangan transformatorlar',[['TP','P_{h}, kVt','Q_{h}, kvar','S_{h}, kVA','n','S_{nom}, kVA','K_{yuk}','K_{yuk.av}','Transformator']],
    R.TP.map(t=>[t.name,N(t.P,1),N(t.Q,1),N(t.S,1),t.ntr,t.Sn,N(t.kyuk,2),t.kyukAv!=null?N(t.kyukAv,2):'—',`ТМГ-${t.Sn}/10`]));
  tbl(T(4)+' Transformatorlarning texnik ko‘rsatkichlari (14-ilova)',[['S_{nom}, kVA','ΔP_{q.t}, kVt','u_{k}, %','ΔP_{s.yu}, kVt','I_{s.yu}, %']],
    [...new Set(R.TP.map(t=>t.Sn))].map(sn=>{ const r=E.IL14.find(x=>x[0]===sn); return [r[0],N(r[1],2),N(r[2],1),N(r[3],2),N(r[4],1)]; }));

  /* 5. Sxemalar */
  newSec(); h1('s5','5. SHAHAR ELEKTR TA’MINOTI SXEMALARI');
  p("Mikrorayonning 10 kV li taqsimlovchi tarmog‘i TM ning ikki seksiyasidan (A va B) ta’minlanadigan sirtmoq sxemasi bo‘yicha quriladi va normal rejimda ochiq ishlaydi. TP lar sirtmoqqa TM dan boshlab eng qisqa trassa bo‘yicha ketma-ket ulanadi. Kabel trassalari ko‘chalar bo‘ylab (to‘g‘ri burchakli yo‘l bilan) o‘tkaziladi.");
  tbl(T(5)+' 10 kV sirtmoq uchastkalari',[['Uchastka','Boshi – oxiri','Uzunlik l, km']],R.segs.map(s=>[s.name,`${s.a==='A'?'TM (A)':s.a} – ${s.b==='B'?'TM (B)':s.b}`,N(s.len,3)]).concat([['Jami','',N(R.Ltot,3)]]));
  p("Sirtmoq ikki tomondan ta’minlanuvchi liniya sifatida qaralib, A va B manbalardan uzatiladigan quvvatlar yuklama momentlari orqali aniqlanadi:");
  f(`P_{A} = ΣP_{i}·l_{iB} / L = ${N(R.PA,1)} kVt`,'(5.7)'); f(`P_{B} = ΣP_{i}·l_{iA} / L = ${N(R.PB,1)} kVt`,'(5.8)');
  f(`Tekshirish: P_{A} + P_{B} = ${N(R.PA+R.PB,1)} kVt = ΣP_{i} = ${N(R.nodes.reduce((s,x)=>s+x.P,0),1)} kVt`);
  p("Uchastkalardagi quvvat oqimlari Kirxgofning birinchi qonuni bo‘yicha topiladi (5.12):");
  tbl(T(5)+' Normal rejimdagi quvvat taqsimoti',[['Uchastka','Yopiq sirtmoqdagi oqim, kVt','Ochiq sxemada P, kVt','Q, kvar','Ulangan TP soni']],R.segs.map((s,i)=>[s.name,N(R.flowC[i],1),N(s.Pn,1),N(s.Qn,1),s.nn]));
  p(`Quvvatlar bo‘linish nuqtasi — ${R.order[R.dv].name}. Normal rejimda ${R.segs[R.openSeg].name} uchastkasi ochiq (uzgich o‘chirilgan) holatda ishlaydi, avariya rejimida u ulanadi va TP lar ikkinchi tomondan ta’minlanadi.`);
  fig('loop','5.1-rasm. 10 kV taqsimlovchi tarmoqning sirtmoq sxemasi va quvvat taqsimoti');
  p(`Avariya rejimida (har bir bosh uchastka navbat bilan uzilganda) uchastkalar orqali o‘tadigan eng katta quvvat aniqlanadi, avariya rejimi uchun quvvatlarning to‘g‘ri kelish koeffitsiyenti K_{av} = ${N(S.l10.kav,2)} qabul qilinadi.`);
  tbl(T(5)+' Avariya rejimidagi eng katta quvvatlar',[['Uchastka','P_{av}, kVt','Q_{av}, kvar']],R.segs.map(s=>[s.name,N(s.Pav,1),N(s.Qav,1)]));

  /* 6. 10 kV kabellar */
  newSec(); const L10=S.l10; h1('s6','6. 10 kV KUCHLANISHLI KABEL LINIYALARINING KO‘NDALANG KESIM YUZASINI TANLASH');
  p("Uchastkadagi hisobiy tok TP lar maksimumlarining to‘g‘ri kelish koeffitsiyenti K_{0} (10-ilova) hisobga olinib aniqlanadi:");
  f(`I_{m} = P / (√3·U_{n}·η_{tr}·η_{tar}·cosφ)·K_{0}, A   (U_{n} = ${N(L10.U,0)} kV, η_{tr} = ${N(L10.etr,2)}, η_{tar} = ${N(L10.etar,2)}, cosφ = ${N(L10.cos,2)})`,'(5.1)');
  p(`Kesim yuza tokning iqtisodiy zichligi j_{iq} = ${N(L10.jiq,1)} A/mm² bo‘yicha (5.2), avariya rejimidagi uzoq ruxsat etilgan qizish bo‘yicha (5.3) va qisqa tutashuv tokiga termik chidamlilik bo‘yicha (5.4) tanlanadi:`);
  f("F_{iq} = I_{m} / j_{iq}, mm^{2}",'(5.2)');
  f(`I_{av} ≤ I_{rux.h} = I_{n.rux}·K_{a.r}·K_{t}·K_{i}   (K_{a.r} = ${N(L10.kar,2)}, K_{t} = ${N(L10.kt,2)}, K_{i} = ${N(L10.ki,2)})`,'(5.3)');
  f(`F_{q.t} = I_{∞}·√t_{ish} / C = ${N(R.Ik1*1000,0)}·√${N(R.tish,2)} / ${N(L10.C,0)} = ${N(R.Fqt,1)} mm^{2}`,'(5.4)');
  f(`t_{ish} = t_{r.h} + t_{o‘ch} = ${N(L10.trh,2)} + ${N(L10.toch,2)} = ${N(R.tish,2)} s`,'(5.5)');
  p(`bu yerda I_{∞} = ${N(R.Ik1,2)} kA — TM shinasidagi qisqa tutashuv toki (9-bo‘lim), C = ${N(L10.C,0)} — alyumin tomirli kabel uchun koeffitsiyent.`);
  R.segs.forEach(s=>{ f(`${s.name}: I_{m} = ${N(s.Pn,1)}/(√3·${N(L10.U,0)}·${N(L10.etr*L10.etar,4)}·${N(L10.cos,2)})·${N(s.Ko,2)} = ${N(s.Im,2)} A;  F_{iq} = ${N(s.Fiq,1)} → ${s.FiqStd} mm²;  I_{av} = ${N(s.Iav,1)} A → F = ${s.Fheat} mm²`); });
  tbl(T(6)+' 10 kV kabel liniyalarini tanlash',[['Uchastka','l, km','I_{m}, A','F_{iq}, mm²','I_{av}, A','F_{qizish}, mm²','F_{q.t}, mm²','F, mm²','I_{rux.h}, A','Kabel markasi']],
    R.segs.map(s=>[s.name,N(s.len,3),N(s.Im,2),s.FiqStd,N(s.Iav,1),s.Fheat,s.FqtStd,s.F,N(s.IruxH,1),s.mark]));
  if(L10.uniform) p(`Sirtmoqning barcha uchastkalari avariya rejimida bir-birini zaxiralagani uchun butun sirtmoq bo‘yicha bir xil kesim F = ${R.Fall} mm² qabul qilinadi.`);
  p("Kuchlanish yo‘qotilishi har bir uchastka uchun (5.6) va (5.9) ifodalar bo‘yicha tekshiriladi:");
  f("ΔU = √3·I_{m}·(r_{0}·cosφ + x_{0}·sinφ)·l, V;    ΔU% = (P·R + Q·X) / (10·U_{n}^{2}), %",'(5.6), (5.9)');
  tbl(T(6)+' 10 kV tarmoqda kuchlanish yo‘qotilishi',[['Uchastka','r_{0}, Om/km','x_{0}, Om/km','R, Om','X, Om','ΔU, V','ΔU, %']],
    R.segs.map(s=>[s.name,N(s.r0,3),N(s.x0,4),N(s.R,4),N(s.X,4),N(s.dUV,2),N(s.dUp,3)]));
  p(`Eng uzoq TP gacha kuchlanish yo‘qotilishi: normal rejimda ΔU = ${N(R.dUnorm,3)} %, avariya rejimida ΔU_{av} = ${N(R.dUav,3)} % — ruxsat etilgan 5 % dan ${R.dUav<=5?'kichik':'katta'}.`);

  /* 7. 0,4 kV kabellar */
  newSec(); const l4=S.l04; h1('s7','7. 0,4 kV KUCHLANISHLI KABEL LINIYALARINING KO‘NDALANG KESIM YUZASINI TANLASH');
  p(`Har bir bino TP ning 0,4 kV shinasidan radial kabel liniya bilan ta’minlanadi; II toifali binolarga ikkita o‘zaro zaxiralovchi kabel, III toifali binolarga bitta kabel tortiladi. Kabel uzunligi reja bo‘yicha ko‘chalar trassasi bilan aniqlanadi. Kabellar ПН-2 eruvchan saqlagichlar bilan himoyalanadi (11-ilova), saqlagich o‘rnatmasi I_{qur} ≥ I_{h.ish} va I_{qur} ≥ I_{max.ish}/α (α = ${N(l4.alpha,1)}) shartlari bo‘yicha tanlanadi; liftli binolarda I_{max.ish} lift dvigatelining ishga tushirish toki (k_{p} = ${N(l4.kp,1)}) bilan topiladi.`);
  f(`I_{h.ish} = P_{h} / (n_{k}·√3·U_{n}·cosφ), A;   I_{ish.zax} = P_{h} / (1,3·√3·U_{n}·cosφ), A`,'(4.3)');
  f(`K_{t}·I_{rux} ≥ I_{h};  K_{t} = K_{t}′·K_{i} = ${N(l4.kt1,2)}·K_{i};   I_{rux} ≥ ${N(l4.kz,2)}·I_{qur}`,'(4.2)');
  f(`F = P·l / (10·γ·U_{n}^{2}·ΔU%), mm^{2}   (P — kVt, l — km, U_{n} — kV, γ = ${N(l4.gamma,4)} km/(Om·mm²), ΔU = ${N(l4.dU,1)} %)`,'(4.5)');
  f("R_{l} = r_{0}·l;   X_{l} = x_{0}·l, Om",'(4.6)');
  const ex=R.L04.find(c=>c.nk===2)||R.L04[0];
  if(ex){ B.push({t:'p',s:`Namuna sifatida ${ex.no}-bino liniyasi hisobi:`,b:true});
    f(`I_{h.ish} = ${N(ex.P,1)} / (${ex.nc}·√3·${N(l4.U,2)}·${N(ex.cos,3)}) = ${N(ex.Ix,1)} A${ex.nk===2?`;  I_{ish.zax} = ${N(ex.Iav,1)} A`:''}`);
    f(`I_{qur} ≥ ${N(ex.Ireq,1)} A  →  ПН-2-${ex.fz.body}, I_{qur} = ${ex.fz.ins} A;   F_{ΔU} = ${N(ex.P/ex.nc,1)}·${N(ex.l,3)} / (10·${N(l4.gamma,4)}·${N(l4.U,2)}²·${N(l4.dU,1)}) = ${N(ex.Fdu,1)} mm²`);
    f(`Qabul qilindi: ${ex.mark};  I_{rux} = ${ex.Irux} A;  K_{t}·I_{rux} = ${N(ex.Kt*ex.Irux,1)} A ≥ ${N(Math.max(ex.Ix,ex.Iav),1)} A;  ΔU = ${N(ex.dUn,2)} % ≤ ${N(l4.dU,1)} %`); }
  tbl(T(7)+' 0,38 kV kabel liniyalarining hisob natijalari',[['Bino','TP','P_{h}, kVt','l, km','Kabellar soni','I_{h.ish}, A','I_{zax}, A','I_{qur}, A','F_{ΔU}, mm²','Kabel markasi','I_{rux}, A','ΔU, %','ΔU_{av}, %']],
    R.L04.map(c=>[c.no,R.TP[c.tp].name,N(c.P,1),N(c.l,3),c.nc,N(c.Ix,1),c.nk===2?N(c.Iav,1):'—',`${c.fz.ins} (ПН-2-${c.fz.body})`,N(c.Fdu,1),c.mark,c.Irux,N(c.dUn,2),N(c.dUa,2)]));
  { const mx=Math.max(...R.L04.map(c=>c.dUa)); p(`TP dan bino kirishigacha eng katta kuchlanish yo‘qotilishi ${N(mx,2)} % — ruxsat etilgan 3,3–5,5 % ${mx<=5.5?'chegarasida':'dan katta, kesimni oshirish kerak'}.`); }

  /* 8. Isroflar */
  newSec(); h1('s8','8. TRANSFORMATOR VA KABEL LINIYALARIDA ELEKTR ENERGIYASI ISROFINI HISOBLASH');
  f(`τ = (0,124 + T_{max}/10000)^{2}·8760 = (0,124 + ${S.en.Tmax}/10000)^{2}·8760 = ${N(R.tau,0)} soat`,'(5.14)');
  p(`bu yerda T_{max} = ${S.en.Tmax} soat — maksimal yuklamadan foydalanish vaqti. Mikrorayonning yillik elektr iste’moli W = P_{h}·T_{max} = ${N(R.D.P,1)}·${S.en.Tmax}·10^{−3} = ${N(R.W,1)} MVt·soat.`);
  f("ΔW_{tr} = n·ΔP_{s.yu}·8760 + n·ΔP_{q.t}·(S_{h}/(n·S_{nom}))^{2}·τ, kVt·soat;    ΔW_{l} = 3·I^{2}·R·τ·10^{−3}, kVt·soat",'(5.13)');
  tbl(T(8)+' Transformatorlardagi energiya isroflari',[['TP','n×S_{nom}','S_{h}, kVA','ΔP, kVt','ΔW, MVt·soat']],R.TP.map(t=>[t.name,`${t.ntr}×${t.Sn}`,N(t.S,1),N(t.dPtr,2),N(t.dWtr,2)]));
  tbl(T(8)+' 10 kV kabel liniyalaridagi energiya isroflari',[['Uchastka','I_{m}, A','R, Om','ΔW, MVt·soat']],R.segs.map(s=>[s.name,N(s.Im,2),N(s.R,4),N(s.dW,4)]));
  tbl(T(8)+' Energiya isroflari balansi',[['Element','ΔW, MVt·soat','W ga nisbatan, %']],[
    ['Transformatorlar',N(R.dWtr,2),N(R.dWtr/R.W*100,2)],['10 kV kabel liniyalari',N(R.dW10,3),N(R.dW10/R.W*100,3)],['0,38 kV kabel liniyalari',N(R.dW04,2),N(R.dW04/R.W*100,2)],['Jami',N(R.dW,2),N(R.dW/R.W*100,2)]]);

  /* 9. QT */
  newSec(); const KZ=S.kz; h1('s9','9. QISQA TUTASHUV TOKLARINI HISOBLASH');
  p(`Qisqa tutashuv toklari nisbiy birliklarda hisoblanadi. Bazis qiymatlar: S_{b} = ${N(KZ.Sb,0)} MVA, U_{b} = ${N(KZ.Ub,1)} kV; TM shinasigacha bo‘lgan tizim qarshiligi X_{*s} = ${N(KZ.Xs,2)}.`);
  f(`I_{b} = S_{b} / (√3·U_{b}) = ${N(KZ.Sb,0)} / (√3·${N(KZ.Ub,1)}) = ${N(R.Ib10,3)} kA;   I_{b(0,4)} = ${N(R.Ib04,1)} kA`);
  f("x_{*l} = x_{0}·l·S_{b}/U_{b}^{2};   r_{*l} = r_{0}·l·S_{b}/U_{b}^{2};   x_{*tr} = u_{r}%·S_{b}/(100·S_{nom});   r_{*tr} = u_{a}%·S_{b}/(100·S_{nom})",'(6.1), (6.2)');
  f("I_{q.t} = 1,05·I_{b} / Z_{*ekv};   i_{zarb} = 2,55·I_{q.t};   I_{ef} = 1,5·I_{q.t};   S_{q.t} = √3·U_{o‘rt}·I_{q.t}",'(6.3), (6.4)');
  tbl(T(9)+' Kabel uchastkalarining nisbiy qarshiliklari',[['Uchastka','l, km','r_{*}','x_{*}']],R.segs.map(s=>[s.name,N(s.len,3),N(s.rb,4),N(s.xb,4)]));
  const kzRows=[]; R.K.forEach(r=>kzRows.push([r.name,N(r.r,4),N(r.x,4),N(r.Z,4),N(r.I,2),N(r.iz,2),N(r.Ief,2),N(r.Sq,1)]));
  R.order.forEach(t=>{ const c=t.kz.closed; kzRows.push([`${t.name} 10 kV (yopiq sirtmoq)`,N(c.r,4),N(c.x,4),N(c.Z,4),N(c.I,2),N(c.iz,2),N(c.Ief,2),N(c.Sq,1)]); });
  R.order.forEach(t=>{ const c=t.kz.lv; kzRows.push([c.name,N(c.r,4),N(c.x,4),N(c.Z,4),N(c.I,2),N(c.iz,2),N(c.Ief,2),N(c.Sq,2)]); });
  tbl(T(9)+' Qisqa tutashuv toklari',[['QT nuqtasi','r_{*Σ}','x_{*Σ}','Z_{*Σ}','I_{q.t}, kA','i_{zarb}, kA','I_{ef}, kA','S_{q.t}, MVA']],kzRows);
  p("0,4 kV shinadagi QT toki TP transformatorining qarshiligi qo‘shilib, 0,4 kV bazis tokida hisoblandi; ikki transformatorli TP da 0,4 kV seksiyalari alohida ishlaydi deb qabul qilindi.");

  /* 10. Apparatlar */
  newSec(); const A=R.app; h1('s10','10. ELEKTR APPARATLARNI TANLASH');
  p("Elektr apparatlari nominal kuchlanish va tok bo‘yicha tanlanadi hamda qisqa tutashuv toklarining dinamik va termik ta’siriga tekshiriladi (7.1-jadval shartlari). Termik impuls B_{k} = I_{q.t}^{2}·t_{ish}.");
  const ok=b=>b?'bajariladi':'bajarilmaydi';
  const br=A.brk, ds=A.dis, vn=A.vn, dt=A.disTP;
  tbl(T(10)+` TM dagi 10 kV liniya uzgichi: ${br[0]}`,[['Shart','Hisobiy qiymat','Katalog qiymati','Natija']],[
    ['U_{n.a} ≥ U_{n.q}',`${N(L10.U,0)} kV`,`${br[1]} kV`,ok(br[1]>=L10.U)],['I_{n.a} ≥ I_{max}',`${N(A.ImaxTM,1)} A`,`${br[2]} A`,ok(br[2]>=A.ImaxTM)],
    ['I_{o‘ch} ≥ I_{q.t}',`${N(A.K1.I,2)} kA`,`${br[3]} kA`,ok(br[3]>=A.K1.I)],['i_{din} ≥ i_{zarb}',`${N(A.K1.iz,2)} kA`,`${br[4]} kA`,ok(br[4]>=A.K1.iz)],
    ['I_{t}^{2}·t_{t} ≥ B_{k}',`${N(A.Bk,2)} kA²·s`,`${N(br[5]*br[5]*br[6],0)} kA²·s`,ok(br[5]*br[5]*br[6]>=A.Bk)]]);
  tbl(T(10)+` TM dagi ajratgich: ${ds[0]}`,[['Shart','Hisobiy qiymat','Katalog qiymati','Natija']],[
    ['U_{n.a} ≥ U_{n.q}',`${N(L10.U,0)} kV`,`${ds[1]} kV`,ok(ds[1]>=L10.U)],['I_{n.a} ≥ I_{max}',`${N(A.ImaxTM,1)} A`,`${ds[2]} A`,ok(ds[2]>=A.ImaxTM)],
    ['i_{din} ≥ i_{zarb}',`${N(A.K1.iz,2)} kA`,`${ds[3]} kA`,ok(ds[3]>=A.K1.iz)],['I_{t}^{2}·t_{t} ≥ B_{k}',`${N(A.Bk,2)} kA²·s`,`${N(ds[4]*ds[4]*ds[5],0)} kA²·s`,ok(ds[4]*ds[4]*ds[5]>=A.Bk)]]);
  tbl(T(10)+` Tok transformatori ТОЛ-10-${A.tt}/5`,[['Shart','Hisobiy qiymat','Katalog qiymati','Natija']],[
    ['U_{n.a} ≥ U_{n.q}',`${N(L10.U,0)} kV`,'10 kV','bajariladi'],['I_{1n} ≥ I_{max}',`${N(A.ImaxTM,1)} A`,`${A.tt} A`,ok(A.tt>=A.ImaxTM)],
    ['i_{din} ≥ i_{zarb}',`${N(A.K1.iz,2)} kA`,`${E.CAT.ttDyn} kA`,ok(E.CAT.ttDyn>=A.K1.iz)],['I_{t}^{2}·t_{t} ≥ B_{k}',`${N(A.Bk,2)} kA²·s`,`${E.CAT.ttTer[0]*E.CAT.ttTer[0]*E.CAT.ttTer[1]} kA²·s`,ok(E.CAT.ttTer[0]*E.CAT.ttTer[0]*E.CAT.ttTer[1]>=A.Bk)]]);
  p(`TP larning 10 kV tomonidagi apparatlar eng og‘ir QT nuqtasi (${A.worst?A.worst.name:'—'}, yopiq sirtmoq: I_{q.t} = ${N(A.Kw.I,2)} kA, i_{zarb} = ${N(A.Kw.iz,2)} kA) bo‘yicha tekshiriladi.`);
  tbl(T(10)+` TP dagi yuklama uzgichi ${vn[0]} va ajratgich ${dt[0]}`,[['Shart','Hisobiy qiymat','Yuklama uzgichi','Ajratgich','Natija']],[
    ['U_{n.a} ≥ U_{n.q}',`${N(L10.U,0)} kV`,`${vn[1]} kV`,`${dt[1]} kV`,ok(vn[1]>=L10.U&&dt[1]>=L10.U)],['I_{n.a} ≥ I_{max}',`${N(A.ImaxTP,1)} A`,`${vn[2]} A`,`${dt[2]} A`,ok(vn[2]>=A.ImaxTP&&dt[2]>=A.ImaxTP)],
    ['i_{din} ≥ i_{zarb}',`${N(A.Kw.iz,2)} kA`,`${vn[3]} kA`,`${dt[3]} kA`,ok(vn[3]>=A.Kw.iz&&dt[3]>=A.Kw.iz)],
    ['I_{t}^{2}·t_{t} ≥ B_{k}',`${N(A.Bw,2)} kA²·s`,`${N(vn[4]*vn[4]*vn[5],0)} kA²·s`,`${N(dt[4]*dt[4]*dt[5],0)} kA²·s`,ok(vn[4]*vn[4]*vn[5]>=A.Bw&&dt[4]*dt[4]*dt[5]>=A.Bw)]]);
  tbl(T(10)+' Transformatorlarni himoyalovchi 10 kV saqlagichlar va 0,4 kV kirish avtomatlari',[['TP','I_{1n}, A','Saqlagich','I_{n.saql}, A','I_{o‘ch}, kA','I_{q.t}, kA','I_{2max}, A','Avtomat','I_{n}, A','I_{o‘ch}, kA','I_{q.t(0,4)}, kA']],
    R.TP.map(t=>[t.name,N(t.I1,1),t.pkt.m,t.pkt.In,t.pkt.Io,N(t.kz?t.kz.closed.I:0,2),N(t.I2,0),t.ab[0],t.ab[1],t.ab[2],N(t.kz?t.kz.lv.I:0,2)]));
  p("Saqlagich nominal toki transformator magnitlanish tokining sakrashidan yolg‘on ishlamaslik sharti bo‘yicha I_{n.saql} ≈ 2·I_{1n}; 0,4 kV kirish avtomati transformatorning avariyadagi o‘ta yuklanish toki I_{2max} bo‘yicha tanlanadi.");

  /* 11. Xulosa */
  newSec(); h1('s11','11. XULOSA');
  const trs=R.TP.map(t=>`${t.name} — ${t.ntr}×${t.Sn} kVA`).join(', ');
  p(`Kurs ishida ${S.v+1}-variant bo‘yicha shahar mikrorayonining elektr ta’minoti loyihalandi. Turar-joy va jamoat binolarining hisobiy yuklamalari qo‘llanma va ilovalardagi solishtirma yuklamalar bo‘yicha aniqlandi; tashqi yoritish yuklamasi ${N(R.Pyor,1)} kVt, mikrorayonning umumiy hisobiy yuklamasi P_{h} = ${N(R.D.P,1)} kVt, S_{h} = ${N(R.D.S,1)} kVA ni tashkil etdi.`);
  p(`Yuklama zichligi δ = ${N(R.delta,2)} MVt/km² bo‘yicha ${R.N} ta komplekt TP qabul qilindi: ${trs}. TP lar yuklamalar markazida joylashtirildi, transformatorlarning yuklanish koeffitsiyentlari normal rejimda ${N(Math.min(...R.TP.map(t=>t.kyuk)),2)}–${N(Math.max(...R.TP.map(t=>t.kyuk)),2)} oralig‘ida.`);
  p(`10 kV taqsimlovchi tarmoq umumiy uzunligi ${N(R.Ltot,3)} km bo‘lgan sirtmoq sxemasi bo‘yicha qurildi, normal rejimda ${R.segs[R.openSeg].name} uchastkasi ochiq. Kabel kesimi iqtisodiy tok zichligi, avariya rejimidagi qizish va QT ga termik chidamlilik shartlari bo‘yicha tanlanib, ${[...new Set(R.segs.map(x=>x.mark))].join(', ')} kabel${new Set(R.segs.map(x=>x.mark)).size>1?'lari':'i'} qabul qilindi; avariya rejimida kuchlanish yo‘qotilishi ${N(R.dUav,2)} %.`);
  p(`0,38 kV tarmoqda har bir binoga radial kabel liniyalari (II toifali binolarga ikkitadan) АВВГ markali kabellar bilan tanlandi va ПН-2 saqlagichlari bilan himoyalandi. TM shinasidagi QT toki ${N(R.Ik1,2)} kA, zarb toki ${N(R.K[0].iz,2)} kA; shu bo‘yicha ${A.brk[0]} uzgichi, ${A.dis[0]} ajratgichi, TP larda ${A.vn[0]} yuklama uzgichlari, ПКТ saqlagichlari va ${[...new Set(R.TP.map(t=>t.ab[0]))].join(', ')} avtomatlari tanlandi.`);
  p(`Yillik elektr energiyasi isroflari ${N(R.dW,1)} MVt·soat, ya’ni iste’molning ${N(R.dW/R.W*100,2)} % ini tashkil etadi. Loyihalangan tizim iste’molchilarni talab etilgan ishonchlilik va elektr energiyasi sifati bilan ta’minlaydi.`);
  h1('s12','12. FOYDALANILGAN ADABIYOTLAR RO‘YXATI');
  B.push({t:'ol',items:REFS});
  return B; }

/* ---------- HTML render ---------- */
function mk(s){ return esc(s).replace(/_\{([^}]*)\}/g,'<sub>$1</sub>').replace(/\^\{([^}]*)\}/g,'<sup>$1</sup>'); }
function renderReport(blocks){ let h='', toc='';
  blocks.forEach(b=>{
    if(b.t==='h1'){ h+=`<h2 id="${b.id}">${mk(b.s)}</h2>`; toc+=`<a href="#${b.id}">${esc(b.s.replace(/^(\d+)\..*$/,'$1'))}. ${esc(b.s.replace(/^\d+\.\s*/,'').toLowerCase().replace(/^./,c=>c.toUpperCase()).slice(0,34))}</a>`; }
    else if(b.t==='h2') h+=`<h3>${mk(b.s)}</h3>`;
    else if(b.t==='p') h+=`<p>${b.b?'<b>':''}${mk(b.s)}${b.b?'</b>':''}</p>`;
    else if(b.t==='f') h+=`<div class="fm"><span>${mk(b.s)}</span><span class="no">${esc(b.n)}</span></div>`;
    else if(b.t==='tbl'){ h+=`<div class="cap">${mk(b.cap)}</div><div class="tbl"><table><thead>${b.head.map(r=>'<tr>'+r.map(c=>`<th>${mk(c)}</th>`).join('')+'</tr>').join('')}</thead><tbody>${b.rows.map(r=>'<tr>'+r.map(c=>`<td>${mk(c)}</td>`).join('')+'</tr>').join('')}</tbody></table></div>`; }
    else if(b.t==='fig'){ h+=`<div class="fig">${b.k==='plan'?planSvg(R):loopSvg(R)}<div class="figcap">${mk(b.cap)}</div></div>`; }
    else if(b.t==='ul'||b.t==='ol'){ const tg=b.t; h+=`<${tg}>${b.items.map(i=>`<li>${mk(i)}</li>`).join('')}</${tg}>`; } });
  $('#report').innerHTML=h; $('#toc').innerHTML=toc;
  $('#report').querySelectorAll('.fig svg').forEach(s=>{ s.removeAttribute('width'); s.removeAttribute('height'); s.style.maxWidth='100%'; s.style.height='auto'; }); }

/* ---------- natija kartalari ---------- */
function renderCards(){ const c=[
  ['Mikrorayon yuklamasi',`${N(R.D.P,1)} kVt`],['S_h',`${N(R.D.S,1)} kVA`],['Yuklama zichligi',`${N(R.delta,2)} MVt/km²`],
  ['TP soni',`${R.N} ta`],['Transformatorlar',R.TP.map(t=>`${t.ntr}×${t.Sn}`).join(', ')],['10 kV sirtmoq',`${N(R.Ltot,3)} km, ${R.segs[0].F} mm²`],
  ['Ochiq uchastka',R.segs[R.openSeg].name],['I_qt TM shinasi',`${N(R.Ik1,2)} kA`],['ΔU 10 kV (avariya)',`${N(R.dUav,2)} %`],
  ['Energiya isrofi',`${N(R.dW,1)} MVt·soat (${N(R.dW/R.W*100,2)} %)`] ];
  $('#cards').innerHTML=c.map(([a,b])=>`<div>${esc(a)}<b>${esc(b)}</b></div>`).join('');
  $('#warns').innerHTML=R.warn.map(w=>'⚠ '+esc(w)).join('<br>');
  $('#plan').innerHTML=planSvg(R); $('#mNote').textContent=S.scale; }

/* ---------- tahrirlash paneli ---------- */
let openSet=new Set(['bld']);
function inp(path,o){ o=o||{}; const v=getP(S,path); const val=v==null?'':String(v).replace('.',o.txt?'.':',');
  return `<input class="${o.txt?'':'num'} ${o.cls||''}" data-k="${path}"${o.nul?' data-nul="1"':''}${o.txt?' data-t="s"':''} value="${esc(o.txt?(v==null?'':v):val)}" placeholder="${esc(o.ph==null?'':o.ph)}" inputmode="${o.txt?'text':'decimal'}">`; }
function sel(path,opts,o){ o=o||{}; const v=getP(S,path); return `<select data-k="${path}"${o.nul?' data-nul="1"':''}${o.cls?` class="${o.cls}"`:''}>${opts.map(([val,lab])=>`<option value="${esc(val)}"${String(v==null?'':v)===String(val)?' selected':''}>${esc(lab)}</option>`).join('')}</select>`; }
function kf(lab,path,o){ return `<label class="f">${lab}${inp(path,o)}</label>`; }
function det(id,title,body){ return `<details class="ed" data-id="${id}"${openSet.has(id)?' open':''}><summary>${title}</summary>${body}</details>`; }
function renderEdit(){ const tpOpts=[['','auto']].concat(R.TP.map((t,j)=>[j+1,t.name])), catOpts=[['','auto'],[1,'I'],[2,'II'],[3,'III']];
  let h='';
  h+=det('plan','Reja, masshtab va ta’minot manbai',`<div class="kgrid">${kf('Masshtab: 1 sm = … m','scale')}${kf('Reja eni, sm','fw')}${kf('Reja bo‘yi, sm','fh')}${kf('TM gacha masofa L₀, km','l10.L0')}<label class="f">TM joylashuvi${sel('l10.side',[['chap','chapda'],['ong','o‘ngda'],['past','pastda'],['yuqori','yuqorida']])}</label></div>
    <p class="note">Masshtab topshiriq varag‘idagi «M 1:${DATA.plans[S.plan].m}» yozuvidan olingan (1 sm rejada = ${DATA.plans[S.plan].m} m deb qabul qilindi).</p>`);
  h+=det('bld','Turar-joy binolari',`<div class="tbl"><table><thead><tr><th>№</th><th>Qavat</th><th>Kvartira</th><th>Lift</th><th>Lift P<sub>n</sub>, kVt</th><th>Toifa</th><th>TP</th><th>l, km</th><th>x, sm</th><th>y, sm</th><th>Maydon, sm²</th></tr></thead><tbody>${
    S.bld.map((b,i)=>b.kind!=='tj'?'':`<tr><td>${b.no}${b.est?'*':''}</td><td>${inp(`bld.${i}.floors`)}</td><td>${inp(`bld.${i}.n`)}</td><td>${inp(`bld.${i}.lifts`)}</td><td>${inp(`bld.${i}.pn`,{nul:1,ph:N(R.B[i].L.pn,1)})}</td><td>${sel(`bld.${i}.cat`,catOpts,{nul:1})}</td><td>${sel(`bld.${i}.tp`,tpOpts.map(o=>o[0]===''?[0,'auto ('+(R.B[i].tpA+1)+')']:o))}</td><td>${inp(`bld.${i}.l`,{nul:1,ph:N(R.L04[i].dist,3)})}</td><td>${inp(`bld.${i}.x`)}</td><td>${inp(`bld.${i}.y`)}</td><td>${inp(`bld.${i}.a`)}</td></tr>`).join('')}</tbody></table></div>
    ${S.bld.some(b=>b.est)?'<p class="note">* — bino rejada aniq ko‘rsatilmagan, o‘rni taxminiy; koordinatani tuzating.</p>':''}`);
  const typeOpts=E.IL8.map((r,t)=>[t,`${t+1}. ${r[0]}`]);
  h+=det('pub','Jamoat binolari',`<div class="tbl"><table><thead><tr><th>№</th><th>Nomi</th><th>8-ilova turi</th><th>Miqdori</th><th>Birlik</th><th>Toifa</th><th>TP</th><th>l, km</th><th>x, sm</th><th>y, sm</th><th>Maydon, sm²</th></tr></thead><tbody>${
    S.bld.map((b,i)=>b.kind!=='jb'?'':`<tr><td>${b.no}${b.est?'*':''}</td><td>${inp(`bld.${i}.name`,{txt:1,cls:'w2'})}</td><td>${sel(`bld.${i}.type`,typeOpts,{cls:'w3'})}</td><td>${inp(`bld.${i}.n`)}</td><td>${inp(`bld.${i}.unit`,{txt:1})}</td><td>${sel(`bld.${i}.cat`,catOpts,{nul:1})}</td><td>${sel(`bld.${i}.tp`,tpOpts.map(o=>o[0]===''?[0,'auto ('+(R.B[i].tpA+1)+')']:o))}</td><td>${inp(`bld.${i}.l`,{nul:1,ph:N(R.L04[i].dist,3)})}</td><td>${inp(`bld.${i}.x`)}</td><td>${inp(`bld.${i}.y`)}</td><td>${inp(`bld.${i}.a`)}</td></tr>`).join('')}</tbody></table></div>`);
  h+=det('k','Yuklama koeffitsiyentlari (2-bo‘lim)',`<div class="kgrid">${kf('cosφ kvartiralar','k.cosKv')}${kf('cosφ liftlar, dvigatellar','k.cosLift')}${kf('Lift ПВ','k.pv')}${kf('Lift P<sub>d</sub>, kVt (bo‘sh — auto)','k.pd',{nul:1,ph:'auto'})}${kf('Sanitar-texnik dvig., kVt/kv','k.pdv')}${kf('Konditsioner K<sub>o</sub>','k.ko')}${kf('Yoritish p<sub>sol</sub>, Vt/m²','k.pYor')}${kf('cosφ yoritish','k.cosYor')}${kf('K<sub>m</sub> turar-joy guruhi','k.kRes')}</div>`);
  h+=det('il8','8-ilova: jamoat binolari solishtirma yuklamalari, K<sub>m</sub> va toifa',`<div class="tbl"><table><thead><tr><th>Tur</th><th>Birlik</th><th>p<sub>sol</sub></th><th>cosφ</th><th>K<sub>m</sub> (2.8)</th><th>Toifa</th></tr></thead><tbody>${
    E.IL8.map((r,t)=>`<tr><td>${t+1}. ${esc(r[0])}</td><td>${esc(r[1])}</td><td>${inp(`k.ud.${t}`)}</td><td>${inp(`k.cos.${t}`)}</td><td>${inp(`k.km.${t}`)}</td><td>${sel(`k.cat.${t}`,[[2,'II'],[3,'III'],[1,'I']])}</td></tr>`).join('')}</tbody></table></div>
    <p class="note">K<sub>m</sub> — maksimumlarning to‘g‘ri kelish koeffitsiyenti; qo‘llanmada jadval berilmagan, namuna asosida (maktab 0,6; bog‘cha 0,7; boshqalar 0,8) qabul qilingan.</p>`);
  h+=det('tp','Transformator podstansiyalari (3–4-bo‘lim)',`<div class="kgrid">${kf('TP soni (bo‘sh — auto)','tp.N',{nul:1,ph:String(R.Nman?R.Nauto:R.N)})}${kf('cosφ (TP)','tp.cos')}${kf('Avariyada o‘ta yuklanish','tp.over')}${kf('1 transformatorli K<sub>z</sub>','tp.kz1')}</div>
    <div class="tbl" style="margin-top:8px"><table><thead><tr><th>TP</th><th>Transformatorlar soni</th><th>X, sm</th><th>Y, sm</th><th>Natija</th></tr></thead><tbody>${
    R.TP.map((t,j)=>`<tr><td>${t.name}</td><td>${sel(`tp.ntr.${j}`,[['','auto ('+(t.cat2?2:1)+')'],[1,'1'],[2,'2']],{nul:1})}</td><td>${inp(`tp.pos.${j}.x`,{nul:1,ph:N(t.X0,2)})}</td><td>${inp(`tp.pos.${j}.y`,{nul:1,ph:N(t.Y0,2)})}</td><td>${t.ntr}×${t.Sn} kVA, K<sub>yuk</sub> = ${N(t.kyuk,2)}</td></tr>`).join('')}</tbody></table></div>`);
  h+=det('l04','0,38 kV tarmoq (4-bo‘lim)',`<div class="kgrid">${kf('U<sub>n</sub>, kV','l04.U')}${kf('Ruxsat ΔU, %','l04.dU')}${kf('γ, km/(Om·mm²)','l04.gamma')}${kf('K<sub>t</sub>′ (harorat)','l04.kt1')}${kf('α (ishga tushish)','l04.alpha')}${kf('Lift ishga tushish karraligi','l04.kp')}${kf('I<sub>rux</sub> ≥ K·I<sub>qur</sub>, K','l04.kz')}${kf('Trassa koeffitsiyenti','l04.trassa')}</div>`);
  h+=det('l10','10 kV tarmoq (5-bo‘lim)',`<div class="kgrid">${kf('U<sub>n</sub>, kV','l10.U')}${kf('cosφ','l10.cos')}${kf('η<sub>tr</sub>','l10.etr')}${kf('η<sub>tar</sub>','l10.etar')}${kf('K<sub>0</sub> (bo‘sh — 10-ilova)','l10.ko',{nul:1,ph:'auto'})}${kf('j<sub>iq</sub>, A/mm²','l10.jiq')}${kf('K<sub>a.r</sub>','l10.kar')}${kf('K<sub>t</sub>','l10.kt')}${kf('K<sub>i</sub>','l10.ki')}${kf('C (termik)','l10.C')}${kf('t<sub>r.h</sub>, s','l10.trh')}${kf('t<sub>o‘ch</sub>, s','l10.toch')}${kf('K<sub>av</sub>','l10.kav')}${kf('Trassa koeffitsiyenti','l10.trassa')}<label class="f">Kesim${sel('l10.uniform',[['true','butun sirtmoqda bir xil'],['false','har uchastkada alohida']])}</label></div>`);
  h+=det('kz','Qisqa tutashuv va isroflar (6, 8-bo‘lim)',`<div class="kgrid">${kf('S<sub>b</sub>, MVA','kz.Sb')}${kf('U<sub>b</sub>, kV','kz.Ub')}${kf('X<sub>*s</sub> (tizim)','kz.Xs')}${kf('T<sub>max</sub>, soat','en.Tmax')}</div>`);
  $('#edBody').innerHTML=h; }

function onEdit(e){ const el=e.target.closest('[data-k]'); if(!el) return; const p=el.dataset.k; let v=el.value;
  if(el.dataset.t==='s'){ /* matn */ }
  else if(v===''&&el.dataset.nul) v=null;
  else if(v==='true'||v==='false') v=v==='true';
  else if(el.tagName==='SELECT'&&p==='l10.side') v=v;
  else if(p==='stove') v=v;
  else { v=parseFloat(String(v).replace(',','.')); if(!isFinite(v)) return; }
  if(p==='stove'){ S.stove=v; }
  else setP(S,p,v);
  if(/^bld\.\d+\.name$/.test(p)){ const i=+p.split('.')[1]; const t=E.typeOf(v); /* nom o'zgarsa turini taklif qilish */ if(e.type==='change'){ S.bld[i].type=t; const se=document.querySelector(`select[data-k="bld.${i}.type"]`); if(se) se.value=String(t); } }
  if(/^bld\.\d+\.cat$/.test(p)||/^tp\.ntr/.test(p)){ /* ok */ }
  if(el.tagName==='INPUT'&&el.dataset.nul) el.classList.toggle('ov',v!=null);
  save(); const n0=R.N; recalc(); refresh(R.N!==n0); }
function updatePh(){ document.querySelectorAll('#edBody input[data-nul]').forEach(el=>{ const p=el.dataset.k.split('.'); let ph=null;
    if(p[0]==='bld'&&p[2]==='l') ph=N(R.L04[+p[1]].dist,3); else if(p[0]==='bld'&&p[2]==='pn') ph=N(R.B[+p[1]].L.pn,1);
    else if(p[0]==='tp'&&p[1]==='N') ph=String(R.Nman?R.Nauto:R.N); else if(p[0]==='tp'&&p[1]==='pos'){ const t=R.TP[+p[2]]; if(t) ph=N(p[3]==='x'?t.X0:t.Y0,2); }
    if(ph!=null) el.placeholder=ph; }); }

let tmr=null;
function refresh(full){ renderCards(); if(!full) updatePh(); clearTimeout(tmr); tmr=setTimeout(()=>{ renderReport(report(R)); },120); if(full) renderEdit(); }

/* ---------- variant ---------- */
function setVariant(v,keep){ vi=v; try{ localStorage.setItem(CUR,String(v)); }catch(e){}
  S=keep?S:load(v); recalc(); $('#vSel').value=String(v); $('#stove').value=S.stove;
  const P=DATA.plans[S.plan], V=DATA.variants[v];
  $('#vNote').innerHTML=`Sxema №${esc(V.s)} · reja ${N(P.fw,2)}×${N(P.fh,2)} sm, M 1:${P.m} · ${S.bld.filter(b=>b.kind==='tj').length} turar-joy va ${S.bld.filter(b=>b.kind==='jb').length} jamoat binosi${P.b.some(b=>b[5])?' · <b>diqqat:</b> ayrim bino o‘rni rejada aniq emas (taxminiy)':''}.`;
  renderEdit(); renderCards(); renderReport(report(R)); }

function init(){ const vs=$('#vSel'); vs.innerHTML=DATA.variants.map((V,i)=>`<option value="${i}">${i+1}-variant (sxema №${esc(V.s)})</option>`).join('');
  $('#stove').innerHTML=Object.entries(E.STOVE).map(([k,v])=>`<option value="${k}">${esc(v)}</option>`).join('');
  vs.addEventListener('change',()=>setVariant(+vs.value));
  $('#stove').addEventListener('change',e=>{ S.stove=e.target.value; save(); recalc(); refresh(true); });
  $('#btnReset').addEventListener('click',()=>{ try{ localStorage.removeItem(KEY(vi)); }catch(e){} setVariant(vi); });
  const ed=$('#edBody'); ed.addEventListener('input',e=>{ if(e.target.tagName==='INPUT') onEdit(e); }); ed.addEventListener('change',onEdit);
  ed.addEventListener('toggle',e=>{ const d=e.target; if(d.dataset&&d.dataset.id){ if(d.open) openSet.add(d.dataset.id); else openSet.delete(d.dataset.id); } },true);
  let v=0; try{ const c=parseInt(localStorage.getItem(CUR),10); if(c>=0&&c<DATA.variants.length) v=c; }catch(e){}
  const q=new URLSearchParams(location.search).get('v'); if(q&&+q>=1&&+q<=DATA.variants.length) v=+q-1;
  setVariant(v); }

window.SHET_APP={ get S(){return S;}, get R(){return R;}, report:()=>report(R), planSvg:(o)=>planSvg(R,o), loopSvg:()=>loopSvg(R), N, REFS, setVariant };
init();
})();
