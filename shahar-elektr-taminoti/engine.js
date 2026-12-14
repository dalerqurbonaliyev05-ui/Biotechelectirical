/* Shahar elektr ta'minoti — kurs ishi hisob dvigateli.
   Qo'llanma: «Shahar elektr ta'minoti» kurs ishi (2.1–6.4 formulalar, 7-bo'lim) va 4–14-ilovalar.
   Sof funksiyalar: brauzerda window.SHET, Node'da module.exports. */
(function(root){
"use strict";

/* ---------- Ilovalar (qo'llanma jadvallari) ---------- */
const IL4={ n:[1,3,6,9,12,15,18,24,40,60,100,140,180],
  gaz:[3.5,2.9,2,1.8,1.5,1.3,1.2,1.0,0.9,0.79,0.59,0.38,0.3],
  qattiq:[4.5,4.4,3.6,2.75,2.65,2.55,2.4,2.3,2.0,1.6,1.2,1.1,1.0],
  elektr:[5.5,5.3,4.6,3.2,3.1,3.0,2.8,2.7,2.4,2.2,1.6,1.4,1.2] };
const STOVE={gaz:"Tabiiy gaz plitali",qattiq:"Qattiq yoqilg'i plitali",elektr:"5,5 kVt gacha elektr plitali"};
const IL5={ n:[1,2,3,4,5,6,10,12], rows:[
  {f:'6–7',v:[1,0.85,0.7,0.6,0.55,0.5,0.38,0.35]},
  {f:'8–9',v:[1,0.9,0.75,0.65,0.6,0.55,0.4,0.37]},
  {f:'10–12',v:[1,0.85,0.8,0.7,0.63,0.56,0.42,0.4]} ] };
const IL7=[[3,1.3],[24,1.0],[100,0.8],[200,0.7],[1e9,0.6]];
/* 8-ilova: [nomi, birlik, solishtirma yuklama, cosφ] */
const IL8=[
  ["Oziq-ovqat blokli oshxona","kVt/joy",0.9,0.95],
  ["Gaz plitali oshxona","kVt/joy",0.7,0.95],
  ["Oziq-ovqat do‘koni","kVt/m² savdo zali",0.11,0.75],
  ["Konditsionerli oziq-ovqat do‘koni","kVt/m² savdo zali",0.08,0.8],
  ["Sanoat mollari do‘koni","kVt/m² savdo zali",0.07,0.9],
  ["Oziq-ovqat blokli kasalxona","kVt/joy",0.8,0.9],
  ["Oziq-ovqat bloksiz kasalxona","kVt/joy",0.5,0.9],
  ["Shifoxona","kVt/smenadagi keluvchi",0.07,0.9],
  ["Bolalar bog‘chasi","kVt/joy",0.3,0.9],
  ["Maktab","kVt/joy",0.14,0.9],
  ["Oliy va o‘rta maxsus o‘quv yurtlari","kVt/joy",0.16,0.9],
  ["Kinoteatr","kVt/joy",0.13,0.9],
  ["Teatr va sirk","kVt/joy",0.25,0.85],
  ["Stadion","kVt/joy",0.02,0.9],
  ["Masjid","kVt/joy",0.6,0.9],
  ["Mexmonxona","kVt/joy",0.3,0.9],
  ["Yotoqxona","kVt/joy",0.1,0.9],
  ["Boshqaruv binosi","kVt/m² maydon",1.0,0.9],
  ["Sartaroshxona","kVt/ish o‘rni",1.3,0.85],
  ["Maishiy xizmat kombinati","kVt/ish o‘rni",0.5,0.9],
  ["Ximchistka","kVt/smenadagi soni",12.0,0.8] ];
/* (2.8) maksimumlar to'g'ri kelish koeffitsiyenti — qo'llanmada jadval yo'q (9-ilova cosφ),
   qiymatlar qo'llanma misolidan (maktab 0,6; bog'cha 0,7; maishiy xizmat 0,8), qolganlari 0,8; o'qituvchi o'zgartira oladi */
const KMAX_DEF=[0.8,0.8,0.8,0.8,0.8,0.8,0.8,0.8,0.7,0.6,0.6,0.8,0.8,0.8,0.8,0.8,0.8,0.6,0.8,0.8,0.8];
/* Jamoat binolari toifasi (ishonchlilik): 2 — kasalxona, ta'lim, ko'ngilochar, boshqaruv; 3 — qolganlari */
const CAT_DEF=[3,3,3,3,3,2,2,2,2,2,2,2,2,2,3,2,2,2,3,3,3];
const T32={d:[2000,4000,6000,8000,10000,12000],P:[250,350,430,490,560,610],F:[60,83,102,116,132,144]};
const T31=[["4","1×400","8,5–9","–"],["5","1×630","11–12,5","–"],["9–12","2×400","8–9","6–7"],["12–17","2×630","9–13","8–11"]];
const T33=[["0,8–1","1×160"],["1–2","1×250"],["2–5","1×400"]];
const T51={d:[3,5,8,10,15],P:[8,11,14,16,18]};
const IL10=[[5,0.85,0.78],[10,0.75,0.7],[20,0.73,0.65]];
const IL11=[[100,[30,40,50,60,80,100],50],[250,[80,100,120,150,200,250],40],[400,[200,250,300,350,400],25],[600,[300,400,500,600],25],[1000,[500,600,750,800,1000],10]];
const IL12=[[10,3.16,0.073,59],[16,1.98,0.0675,77],[25,1.28,0.0662,102],[35,0.92,0.0637,123],[50,0.64,0.0625,143],[70,0.46,0.0612,231],[95,0.34,0.0602,279],[120,0.27,0.0602,317],[150,0.21,0.0596,358],[185,0.17,0.0596,405],[240,0.132,0.0587,471]];
const IL13=[[16,3.14,0.1073,78],[25,1.92,0.0975,90],[35,1.22,0.0962,115],[50,0.62,0.0925,156],[70,0.44,0.0912,193],[95,0.32,0.0902,233],[120,0.26,0.0902,265],[150,0.20,0.0896,300],[185,0.16,0.0896,338],[240,0.128,0.0887,392]];
const NEUT04={10:6,16:10,25:16,35:16,50:25,70:35,95:50,120:70,150:70,185:95,240:120};
/* 14-ilova (+ salt yurish toki Is.y, % — ma'lumotnoma qiymatlari) */
const IL14=[[100,1.97,4.5,0.27,2.6],[160,2.7,4.5,0.4,2.4],[250,3.9,4.5,0.54,2.3],[400,5.4,4.5,0.77,2.1],[630,7.6,5.5,1.05,2.0],[1000,10.8,5.5,1.6,1.4]];
/* 7-bo'lim katalog ma'lumotlari (ma'lumotnoma) */
const CAT={
  brk:[["ВММ-10А-400-10У3",10,400,10,25,10,4],["ВВ/TEL-10-12,5/630У2",10,630,12.5,32,12.5,3],["ВВ/TEL-10-20/1000У2",10,1000,20,51,20,3],["ВВЭ-10-31,5/1600У3",10,1600,31.5,80,31.5,3]],
  dis:[["РВ-10/400У3",10,400,41,16,4],["РВ-10/630У3",10,630,52,20,4],["РВ-10/1000У3",10,1000,81,31.5,4]],
  vn:[["ВНПу-10/400-10зпУ3",10,400,25,10,1],["ВНПу-10/630-20зпУ3",10,630,51,20,1]],
  pkt:[["ПКТ101-10",[2,3.2,5,8,10,16,20,31.5],12.5],["ПКТ102-10",[40,50,80],31.5],["ПКТ103-10",[100,160],20]],
  tt:[10,15,20,30,40,50,75,100,150,200,300,400,600,800,1000,1500],
  ttDyn:52, ttTer:[20,3],
  ab:[["ВА88-35",250,35],["ВА88-37",400,35],["ВА88-40",800,35],["ВА88-43",1600,50],["ВА50-45",2500,65],["ВА53-45",4000,80]] };

/* ---------- yordamchilar ---------- */
const sq=x=>x*x, R2=Math.SQRT2, S3=Math.sqrt(3);
const tg=c=>Math.sqrt(Math.max(0,1-c*c))/c;
function interp(xs,ys,x){ if(x<=xs[0]) return ys[0]; for(let i=1;i<xs.length;i++) if(x<=xs[i]) return ys[i-1]+(ys[i]-ys[i-1])*(x-xs[i-1])/(xs[i]-xs[i-1]); return ys[ys.length-1]; }
function pkvSol(n,stove){ return interp(IL4.n,IL4[stove]||IL4.gaz,n); }
function pKond(n){ for(const [m,v] of IL7) if(n<=m) return v; return 0.6; }
function ktLift(floors,nl){ if(nl<=0) return 0; const r=floors>=10?IL5.rows[2]:floors>=8?IL5.rows[1]:IL5.rows[0]; return interp(IL5.n,r.v,nl); }
function ktRow(floors){ return floors>=10?IL5.rows[2].f:floors>=8?IL5.rows[1].f:IL5.rows[0].f; }
function liftPn(floors){ return floors>=10?7:4.5; }
function liftPd(pn){ return Math.min(2.5,Math.max(1.5,1.5+(pn-4.5)*0.4)); }
function koTP(n){ if(n<=1) return 1; for(const [m,a,b] of IL10){ if(n<=m){ const lo=m===5?1:(m===10?6:11); return a-(a-b)*(Math.max(0,n-lo))/(m-lo); } } return 0.65; }
function stdUp(list,v){ for(const x of list) if(x>=v-1e-9) return x; return null; }

/* Jamoat binosi nomidan 8-ilova turini topish */
function typeOf(name){ const s=String(name).toLowerCase().replace(/[‘’`ʻʼ']/g,"'");
  if(/blokli oshxona/.test(s)) return 0; if(/oshxona/.test(s)) return 1;
  if(/konditsion/.test(s)) return 3; if(/oziq-ovqat do/.test(s)) return 2; if(/sanoat mollari/.test(s)) return 4;
  if(/bloksiz kasal/.test(s)) return 6; if(/kasal/.test(s)) return 5; if(/shifo/.test(s)) return 7;
  if(/bog/.test(s)) return 8; if(/maktab/.test(s)) return 9; if(/o'quv|oliy|maxsus/.test(s)) return 10;
  if(/kinoteatr/.test(s)) return 11; if(/teatr|sirk/.test(s)) return 12; if(/stadion/.test(s)) return 13;
  if(/masjid/.test(s)) return 14; if(/mexmon|mehmon/.test(s)) return 15; if(/yotoq/.test(s)) return 16;
  if(/boshqaruv/.test(s)) return 17; if(/sart/.test(s)) return 18; if(/maishiy/.test(s)) return 19; if(/ximchist|kimyoviy/.test(s)) return 20;
  return 19; }

/* ---------- boshlang'ich holat ---------- */
function defaults(vi, data){
  const V=data.variants[vi], P=data.plans[V.p];
  const bld=[];
  V.r.forEach((r,i)=>{ const g=P.b[i]; bld.push({no:i+1,kind:'tj',floors:r[0],n:r[1],lifts:r[2],pn:null,x:g[0],y:g[1],a:g[2],px:g[3],py:g[4],est:!!g[5],cat:null,tp:0,l:null}); });
  V.j.forEach((r,i)=>{ const g=P.b[10+i]; bld.push({no:11+i,kind:'jb',name:r[0],unit:r[1],n:r[2],type:typeOf(r[0]),x:g[0],y:g[1],a:g[2],px:g[3],py:g[4],est:!!g[5],cat:null,tp:0,l:null}); });
  return { v:vi, plan:V.p, label:V.s, scale:P.m, fw:P.fw, fh:P.fh, stove:'gaz', bld,
    k:{ cosKv:0.96, cosLift:0.7, pv:0.6, pd:null, pdv:0.05, ko:0.3, pYor:0.23, cosYor:0.7, kRes:0.9,
        ud:IL8.map(r=>r[2]), cos:IL8.map(r=>r[3]), km:KMAX_DEF.slice(), cat:CAT_DEF.slice() },
    tp:{ N:null, cos:0.9, over:1.4, kz1:1.0, ntr:[], pos:[] },
    l04:{ U:0.38, dU:2.5, gamma:0.0317, kt1:1.08, alpha:2.5, kp:5, kz:0.33, trassa:1.0 },
    l10:{ U:10, L0:0.5, side:'chap', cos:0.9, etr:0.98, etar:0.97, ko:null, jiq:1.4, kar:1.3, kt:1.12, ki:1.0, C:95, trh:0.6, toch:0.1, kav:0.7, uniform:true, trassa:1.0 },
    kz:{ Sb:100, Ub:10.5, Xs:1.2 },
    en:{ Tmax:3500 } };
}

/* ---------- 2-bo'lim: binolar yuklamasi ---------- */
function bldLoad(b,S){ const k=S.k;
  if(b.kind==='tj'){
    const n=+b.n||0, nl=+b.lifts||0, fl=+b.floors||0;
    const pkv=pkvSol(n,S.stove), Pkv=pkv*n;
    const pn=b.pn!=null?+b.pn:liftPn(fl), pd=k.pd!=null?+k.pd:liftPd(pn);
    const kt=ktLift(fl,nl), Pl=kt*nl*(pn*Math.sqrt(k.pv)+pd);
    const Pdv=k.pdv*n, Ptj=Pkv+0.9*(Pl+Pdv);
    const pk=pKond(n), Pk=pk*n*k.ko;
    const P=Ptj+Pk;
    const Q=(Pkv+Pk)*tg(k.cosKv)+0.9*(Pl+Pdv)*tg(k.cosLift);
    const cat=b.cat!=null?+b.cat:(nl>0||fl>=6?2:3);
    return {P,Q,S:Math.hypot(P,Q),cos:P/Math.hypot(P,Q),pkv,Pkv,pn,pd,kt,Pl,Pdv,Ptj,pk,Pk,cat,n,nl,fl,Iln:nl>0?pn/(S3*0.38*k.cosLift*0.85):0};
  }
  const t=b.type, ud=+k.ud[t], c=+k.cos[t], P=ud*(+b.n||0), Q=P*tg(c);
  return {P,Q,S:Math.hypot(P,Q),cos:c,ud,t,cat:b.cat!=null?+b.cat:+k.cat[t],Iln:0};
}

/* (2.8) guruh yuklamasi: bir xil plitali turar-joylar bitta obyekt (kvartiralar yig'indisi bo'yicha) */
function group(list,S,yor){ const k=S.k; const res=list.filter(x=>x.b.kind==='tj'), pub=list.filter(x=>x.b.kind==='jb');
  const comp=[];
  let R=null;
  if(res.length){ const N=res.reduce((s,x)=>s+x.L.n,0), pkv=pkvSol(N,S.stove), Pkv=pkv*N;
    const Pl=res.reduce((s,x)=>s+x.L.Pl,0), Pdv=res.reduce((s,x)=>s+x.L.Pdv,0), pk=pKond(N), Pk=pk*N*k.ko;
    const Ptj=Pkv+0.9*(Pl+Pdv), P=Ptj+Pk, Q=(Pkv+Pk)*tg(k.cosKv)+0.9*(Pl+Pdv)*tg(k.cosLift);
    R={N,pkv,Pkv,Pl,Pdv,pk,Pk,Ptj,P,Q,nos:res.map(x=>x.b.no)};
    comp.push({nm:'Turar-joy binolari ('+R.nos.join(', ')+')',P,Q,K:k.kRes,res:true}); }
  pub.forEach(x=>comp.push({nm:x.b.no+'. '+IL8[x.b.type][0],P:x.L.P,Q:x.L.Q,K:+k.km[x.b.type],no:x.b.no}));
  let im=-1; comp.forEach((c,i)=>{ if(im<0||c.P>comp[im].P) im=i; });
  let P=0,Q=0; comp.forEach((c,i)=>{ c.Ku=i===im?1:c.K; P+=c.Ku*c.P; Q+=c.Ku*c.Q; });
  if(yor){ P+=yor.P; Q+=yor.Q; }
  return {comp,im,R,P,Q,S:Math.hypot(P,Q),cos:P/(Math.hypot(P,Q)||1),yor}; }

/* ---------- TP larga ajratish (yuklama bo'yicha og'irlangan k-o'rtacha) ---------- */
function cluster(pts,N){ const n=pts.length; if(N>=n) return pts.map((_,i)=>i);
  const c=[]; let i0=0; pts.forEach((p,i)=>{ if(p.w>pts[i0].w) i0=i; }); c.push({x:pts[i0].x,y:pts[i0].y});
  while(c.length<N){ let bi=0,bd=-1; pts.forEach((p,i)=>{ const d=Math.min(...c.map(q=>sq(p.x-q.x)+sq(p.y-q.y)))*Math.sqrt(p.w); if(d>bd){bd=d;bi=i;} }); c.push({x:pts[bi].x,y:pts[bi].y}); }
  let as=new Array(n).fill(0);
  for(let it=0;it<40;it++){ let ch=false;
    pts.forEach((p,i)=>{ let bj=0,bd=1e18; c.forEach((q,j)=>{ const d=sq(p.x-q.x)+sq(p.y-q.y); if(d<bd){bd=d;bj=j;} }); if(as[i]!==bj){as[i]=bj;ch=true;} });
    c.forEach((q,j)=>{ let sw=0,sx=0,sy=0; pts.forEach((p,i)=>{ if(as[i]===j){ sw+=p.w; sx+=p.w*p.x; sy+=p.w*p.y; } }); if(sw>0){ q.x=sx/sw; q.y=sy/sw; } });
    if(!ch&&it>0) break; }
  // bo'sh klasterlar bo'lmasin
  for(let j=0;j<N;j++) if(!as.includes(j)){ let bi=0,bd=-1; pts.forEach((p,i)=>{ const cnt=as.filter(a=>a===as[i]).length; const d=sq(p.x-c[as[i]].x)+sq(p.y-c[as[i]].y); if(cnt>1&&d>bd){bd=d;bi=i;} }); as[bi]=j; }
  // TP raqamlash: chapdan o'ngga, yuqoridan pastga
  const cen=c.map((q,j)=>({j,x:q.x,y:q.y})); cen.sort((a,b)=>(a.x+(-a.y)*0.6)-(b.x+(-b.y)*0.6));
  const map={}; cen.forEach((q,i)=>map[q.j]=i); return as.map(a=>map[a]); }

/* ---------- asosiy hisob ---------- */
function calc(S){
  const warn=[]; const k=S.k, m=+S.scale;            // m: 1 sm rejada = m metr
  const B=S.bld.map(b=>({b,L:bldLoad(b,S)}));
  /* yoritish (2.6)-(2.7) */
  const Fum=S.fw*S.fh*m*m, Fb=B.reduce((s,x)=>s+(+x.b.a||0),0)*m*m, Fyor=Math.max(0,Fum-Fb);
  const Pyor=k.pYor*Fyor/1000, Qyor=Pyor*tg(k.cosYor);
  const sumBP=B.reduce((s,x)=>s+x.L.P,0);
  /* nohiya yuklamasi (2.8) */
  const D=group(B,S,{P:Pyor,Q:Qyor});
  const Fkm=Fum/1e6, delta=D.P/1000/Fkm;          // MVt/km²
  /* 3-bo'lim: TP soni */
  const Popt=interp(T32.d,T32.P,delta*1000), Fopt=interp(T32.d,T32.F,delta*1000);
  const Nraw=D.P/Popt, Nauto=Math.max(1,Math.ceil(Nraw-0.1));
  const Nman=S.tp.N?Math.max(1,Math.min(20,Math.round(S.tp.N))):0;
  const pts=B.map(x=>({x:+x.b.x,y:+x.b.y,w:Math.max(x.L.P,1)}));
  /* avtomatik rejimda: biror TP 1000 kVA dan oshsa, TP sonini bittaga oshirib qayta ajratiladi */
  let N=Nman||Nauto;
  if(!Nman){ for(;N<Math.min(20,B.length);N++){ const as=cluster(pts,N); let ok=true;
      for(let j=0;j<N&&ok;j++){ const L=B.filter((x,i)=>as[i]===j), sp=L.reduce((s,x)=>s+x.L.P,0);
        const yr={P:Pyor*sp/(sumBP||1),Q:Qyor*sp/(sumBP||1)}, G=group(L,S,yr), c2=L.some(x=>x.L.cat<=2);
        const Sh=c2?G.P/(S.tp.over*S.tp.cos):G.P/(S.tp.cos*S.tp.kz1); if(Sh>IL14[IL14.length-1][0]+1e-6) ok=false; }
      if(ok) break; } }
  const auto=cluster(pts,N);
  B.forEach((x,i)=>{ x.tpA=auto[i]; x.tp=(x.b.tp>0&&x.b.tp<=N)?x.b.tp-1:auto[i]; });
  const TP=[];
  for(let j=0;j<N;j++){ const L=B.filter(x=>x.tp===j); TP.push({j,name:'TP-'+(j+1),B:L}); }
  TP.forEach(t=>{ const sp=t.B.reduce((s,x)=>s+x.L.P,0); t.yor={P:Pyor*sp/(sumBP||1),Q:Qyor*sp/(sumBP||1)};
    t.G=group(t.B,S,t.yor); t.P=t.G.P; t.Q=t.G.Q; t.S=t.G.S;
    const w=t.B.reduce((s,x)=>s+x.L.P,0)||1;
    t.X0=t.B.reduce((s,x)=>s+x.L.P*x.b.x,0)/w; t.Y0=t.B.reduce((s,x)=>s+x.L.P*x.b.y,0)/w;
    const ov=S.tp.pos[t.j]; t.X=ov&&ov.x!=null&&ov.x!==''?+ov.x:t.X0; t.Y=ov&&ov.y!=null&&ov.y!==''?+ov.y:t.Y0;
    const cat2=t.B.some(x=>x.L.cat<=2); const no=S.tp.ntr[t.j]; t.ntr=no?+no:(cat2?2:1); t.cat2=cat2;
    const c=S.tp.cos; t.Sh=t.ntr>=2?t.P/(S.tp.over*c):t.P/(c*S.tp.kz1);
    let tr=IL14.find(r=>r[0]>=t.Sh-1e-6&&(t.ntr<2||t.P/(r[0]*c)<=S.tp.over+1e-9));
    if(!tr){ tr=IL14[IL14.length-1]; warn.push(`${t.name}: talab qilingan quvvat ${f1(t.Sh)} kVA 1000 kVA dan katta — TP sonini oshiring.`); }
    t.tr=tr; t.Sn=tr[0];
    t.kyuk=t.P/(t.ntr*t.Sn*c); t.kyukAv=t.ntr>=2?t.P/(t.Sn*c):null;
    if(t.ntr<2&&t.kyuk>1.0+1e-9) warn.push(`${t.name}: bir transformatorli TP yuklanishi ${f2(t.kyuk)} > 1.`);
    if(!t.B.length) warn.push(`${t.name}: unga bino biriktirilmagan.`); });
  /* 4-bo'lim: 0,38 kV liniyalar */
  const l04=S.l04, U4=l04.U, kiOf=c=>({1:1,2:0.92,3:0.87,4:0.84}[c]||0.8);
  const L04=[];
  B.forEach(x=>{ const t=TP[x.tp], b=x.b, Lb=x.L;
    const dist=(Math.abs(b.x-t.X)+Math.abs(b.y-t.Y))*m/1000*l04.trassa;  // km
    const l=b.l!=null&&b.l!==''?+b.l:Math.max(dist,0.005);
    const nk=Lb.cat<=2?2:1;
    const cos=Lb.cos;
    const Ih=Lb.P/(S3*U4*cos);                 // butun bino toki
    let res=null;
    for(let mp=1;mp<=4&&!res;mp++){ const nc=nk*mp;
      const Ix=Ih/nc, Iav=nk===2?Lb.P/(1.3*S3*U4*cos)/mp:Ix;
      const Imax=Ix+(Lb.nl>0?(l04.kp)*Lb.Iln:0);
      const Ireq=Math.max(Ix,Iav,Imax/l04.alpha, nk===2?Ih/mp:0);   // zaxira rejimida saqlagich kuymasligi
      let fz=null; for(const [body,ins,ka] of IL11){ const v=stdUp(ins,Ireq); if(v){ fz={body,ins:v,ka}; break; } }
      if(!fz) continue;
      const Kt=l04.kt1*kiOf(nc);
      const Fdu=100*(Lb.P/nc)*l/(l04.gamma*U4*U4*l04.dU)*1e-3*1e3/1000; // mm²  (P kVt, l km, U kV)
      /* tok, himoya va ΔU (reaktiv qarshilik bilan birga) shartlarini qanoatlantiruvchi eng kichik kesim */
      const dUof=(r,pp,qq)=>(pp*r[1]*l+qq*r[2]*l)/(10*U4*U4);
      const cab=IL12.find(r=>Kt*r[3]>=Math.max(Ix,Iav)-1e-9&&r[3]>=l04.kz*fz.ins-1e-9&&r[0]>=Fdu-1e-9&&dUof(r,Lb.P/nc,Lb.Q/nc)<=l04.dU+1e-9);
      if(!cab) continue;
      const R=cab[1]*l, X=cab[2]*l;
      const dUn=dUof(cab,Lb.P/nc,Lb.Q/nc), dUa=nk===2?dUof(cab,Lb.P/mp,Lb.Q/mp):dUn;
      const Fi=IL12.find(r=>Kt*r[3]>=Math.max(Ix,Iav)-1e-9);
      res={nk,mp,nc,Ix,Iav,Imax,Ireq,fz,Kt,Ki:kiOf(nc),Fdu,FI:Fi?Fi[0]:null,F:cab[0],r0:cab[1],x0:cab[2],Irux:cab[3],R,X,dUn,dUa,
           mark:`${nc>1?nc+'×':''}АВВГ-(3×${cab[0]}+1×${NEUT04[cab[0]]})`};
    }
    if(!res){ warn.push(`${b.no}-bino: 0,38 kV kabel tanlab bo'lmadi (yuklama juda katta).`); res={nk,mp:4,nc:nk*4,Ix:Ih/(nk*4),Iav:0,Imax:0,fz:{body:'-',ins:'-',ka:0},Kt:1,Fdu:0,F:240,r0:0.132,x0:0.0587,Irux:471,R:0.132*l,X:0.0587*l,dUn:0,dUa:0,mark:'—'}; }
    L04.push(Object.assign({no:b.no,tp:x.tp,l,dist,P:Lb.P,Q:Lb.Q,cos,Ih,cat:Lb.cat},res)); });
  /* 5-bo'lim: 10 kV sirtmoq */
  const L10=S.l10; const srcCm=L10.L0*1000/m;
  const src= L10.side==='ong'?{x:S.fw+srcCm,y:S.fh/2}: L10.side==='past'?{x:S.fw/2,y:-srcCm}: L10.side==='yuqori'?{x:S.fw/2,y:S.fh+srcCm}:{x:-srcCm,y:S.fh/2};
  const dkm=(a,b)=>(Math.abs(a.x-b.x)+Math.abs(a.y-b.y))*m/1000*L10.trassa;
  const order=[]; { const left=TP.slice(); let cur=src; while(left.length){ let bi=0; left.forEach((t,i)=>{ if(dkm(cur,{x:t.X,y:t.Y})<dkm(cur,{x:left[bi].X,y:left[bi].Y})) bi=i; }); const t=left.splice(bi,1)[0]; order.push(t); cur={x:t.X,y:t.Y}; } }
  const nodes=order.map(t=>({t,P:t.P,Q:t.Q}));
  const segs=[]; let prev={x:src.x,y:src.y,name:'A'};
  order.forEach((t,i)=>{ segs.push({a:prev.name,b:t.name,len:Math.max(0.01,dkm(prev,{x:t.X,y:t.Y}))}); prev={x:t.X,y:t.Y,name:t.name}; });
  segs.push({a:prev.name,b:'B',len:Math.max(0.01,dkm(prev,src))});
  segs.forEach((s,i)=>s.name='KL-'+(i+1));
  const Ltot=segs.reduce((s,x)=>s+x.len,0);
  const cumA=[]; { let c=0; for(let i=0;i<nodes.length;i++){ c+=segs[i].len; cumA.push(c); } }
  const PA=nodes.reduce((s,nd,i)=>s+nd.P*(Ltot-cumA[i]),0)/Ltot, PB=nodes.reduce((s,nd,i)=>s+nd.P*cumA[i],0)/Ltot;
  const QA=nodes.reduce((s,nd,i)=>s+nd.Q*(Ltot-cumA[i]),0)/Ltot;
  const flowC=[]; { let f=PA; segs.forEach((s,i)=>{ flowC.push(f); if(i<nodes.length) f-=nodes[i].P; }); }
  // bo'linish nuqtasi: oqim ishorasi o'zgaradigan TP
  let dv=nodes.length-1; for(let i=0;i<nodes.length;i++){ if(flowC[i]>=0&&flowC[i+1]<=0){ dv=i; break; } }
  // normal rejimda ochiq uchastka: bo'linish nuqtasiga kichik oqim kiradigan tomoni
  const openSeg=Math.abs(flowC[dv])<=Math.abs(flowC[dv+1])?dv:dv+1;
  const radial=(cut,kf)=>segs.map((s,i)=>{ if(i===cut) return {P:0,Q:0,n:0};
      if(i<cut){ const ns=nodes.slice(i,cut); return {P:kf*ns.reduce((a,b)=>a+b.P,0),Q:kf*ns.reduce((a,b)=>a+b.Q,0),n:ns.length}; }
      const ns=nodes.slice(cut,i); return {P:kf*ns.reduce((a,b)=>a+b.P,0),Q:kf*ns.reduce((a,b)=>a+b.Q,0),n:ns.length}; });
  const normal=radial(openSeg,1);
  const emerg=segs.map((_,c)=>radial(c,L10.kav));
  const U10=L10.U, eta=L10.etr*L10.etar;
  const Iof=(P,n)=>P/(S3*U10*eta*L10.cos)*(L10.ko!=null&&L10.ko!==''?+L10.ko:koTP(n));
  /* 6-bo'lim avval: manba shinasidagi QT (K1) — kabel termik chidamliligi uchun */
  const KZ=S.kz, Ib10=KZ.Sb/(S3*KZ.Ub);
  const Ik1=1.05*Ib10/KZ.Xs;               // kA
  const tish=L10.trh+L10.toch, Fqt=Ik1*1000*Math.sqrt(tish)/L10.C;
  segs.forEach((s,i)=>{ const nr=normal[i]; s.Pn=nr.P; s.Qn=nr.Q; s.nn=nr.n; s.Ko=L10.ko!=null&&L10.ko!==''?+L10.ko:koTP(nr.n); s.Im=Iof(nr.P,nr.n);
    let pa=0,qa=0,na=0; emerg.forEach(e=>{ if(e[i].P>pa){ pa=e[i].P; qa=e[i].Q; na=e[i].n; } }); s.Pav=pa; s.Qav=qa; s.Iav=Iof(pa,na);
    s.Fiq=s.Im/L10.jiq; let best=IL13[0][0],bd=1e9; IL13.forEach(r=>{ const d=Math.abs(r[0]-s.Fiq); if(d<bd-1e-9||(Math.abs(d-bd)<1e-9&&r[0]>best)){bd=d;best=r[0];} }); s.FiqStd=best;
    const heat=IL13.find(r=>r[3]*L10.kar*L10.kt*L10.ki>=s.Iav-1e-9); s.Fheat=heat?heat[0]:240;
    s.Fqt=Fqt; s.FqtStd=stdUp(IL13.map(r=>r[0]),Fqt)||240;
    s.Freq=Math.max(s.FiqStd,s.Fheat,s.FqtStd); });
  const Fall=Math.max(...segs.map(s=>s.Freq));
  segs.forEach(s=>{ const F=L10.uniform?Fall:s.Freq; const r=IL13.find(x=>x[0]===F)||IL13[IL13.length-1];
    s.F=r[0]; s.r0=r[1]; s.x0=r[2]; s.Irux=r[3]; s.IruxH=r[3]*L10.kar*L10.kt*L10.ki; s.R=s.r0*s.len; s.X=s.x0*s.len;
    s.mark=`АПвПуг-(3×${s.F}+1×${s.F>=150?25:16})`;
    const sn=Math.sqrt(1-L10.cos*L10.cos);
    s.dUV=S3*s.Im*(s.r0*L10.cos+s.x0*sn)*s.len;           // (5.6)
    s.dUp=(s.Pn*s.R+s.Qn*s.X)/(10*U10*U10);               // (5.9) %
    if(s.Iav>s.IruxH+1e-9) warn.push(`${s.name}: avariya toki ${f1(s.Iav)} A > ${f1(s.IruxH)} A.`); });
  // normal va avariya rejimida eng katta kuchlanish yo'qotilishi
  const pathDU=(cut,flows)=>{ let mx=0; let acc=0; for(let i=0;i<cut;i++){ acc+=(flows[i].P*segs[i].R+flows[i].Q*segs[i].X)/(10*U10*U10); mx=Math.max(mx,acc); }
      acc=0; for(let i=segs.length-1;i>cut;i--){ acc+=(flows[i].P*segs[i].R+flows[i].Q*segs[i].X)/(10*U10*U10); mx=Math.max(mx,acc); } return mx; };
  const dUnorm=pathDU(openSeg,normal), dUav=Math.max(...emerg.map((e,c)=>pathDU(c,e)));
  /* 6-bo'lim: qisqa tutashuv */
  const Sb=KZ.Sb, Ub=KZ.Ub;
  const rx=(s)=>({r:s.r0*s.len*Sb/(Ub*Ub),x:s.x0*s.len*Sb/(Ub*Ub)});
  segs.forEach(s=>{ const z=rx(s); s.rb=z.r; s.xb=z.x; });
  const kzRow=(name,U,r,x,Ibz)=>{ const Z=Math.hypot(r,x), I=1.05*Ibz/Z; return {name,U,r,x,Z,Ib:Ibz,I,iz:2.55*I,Ief:1.5*I,Sq:S3*U*I}; };
  const K=[kzRow('K-1 (TM 10 kV shinasi)',Ub,0,KZ.Xs,Ib10)];
  const Ib04=Sb/(S3*0.4);
  nodes.forEach((nd,i)=>{ // ochiq sirtmoq: normal ta'minot tomoni bo'yicha
    let r=0,x=KZ.Xs; if(i<openSeg){ for(let s=0;s<=i;s++){ r+=segs[s].rb; x+=segs[s].xb; } } else { for(let s=segs.length-1;s>i;s--){ r+=segs[s].rb; x+=segs[s].xb; } }
    // yopiq sirtmoq: ikki yo'l parallel
    let ra=0,xa=0; for(let s=0;s<=i;s++){ ra+=segs[s].rb; xa+=segs[s].xb; } let rb=0,xb=0; for(let s=segs.length-1;s>i;s--){ rb+=segs[s].rb; xb+=segs[s].xb; }
    const den=sq(ra+rb)+sq(xa+xb), pr=((ra*rb-xa*xb)*(ra+rb)+(ra*xb+xa*rb)*(xa+xb))/den, px=((ra*xb+xa*rb)*(ra+rb)-(ra*rb-xa*xb)*(xa+xb))/den;
    const open=kzRow(`K-${i+2} (${nd.t.name} 10 kV)`,Ub,r,x,Ib10), closed=kzRow('',Ub,pr,KZ.Xs+px,Ib10);
    const tr=nd.t.tr, Ua=tr[1]/tr[0]*100, Ur=Math.sqrt(Math.max(0,sq(tr[2])-sq(Ua))), xt=Ur*Sb/(100*tr[0]/1000), rt=Ua*Sb/(100*tr[0]/1000);
    const lv=kzRow(`K-${i+2}′ (${nd.t.name} 0,4 kV)`,0.4,r+rt,x+xt,Ib04);
    nd.t.kz={open,closed,lv,Ua,Ur,xt,rt,ord:i+2};
    K.push(Object.assign(open,{closed}));
  });
  /* 7-bo'lim: apparatlar */
  const head=[segs[0],segs[segs.length-1]];
  const ImaxTM=Math.max(...head.map(s=>s.Iav)), K1=K[0];
  const chk=(cat,fn)=>cat.find(fn)||cat[cat.length-1];
  const Bk=K1.I*K1.I*tish;
  const brk=chk(CAT.brk,r=>r[2]>=ImaxTM&&r[3]>=K1.I&&r[4]>=K1.iz&&r[5]*r[5]*r[6]>=Bk);
  const dis=chk(CAT.dis,r=>r[2]>=ImaxTM&&r[3]>=K1.iz&&r[4]*r[4]*r[5]>=Bk);
  const IttReq=Math.max(...head.map(s=>s.Irux)), tt=stdUp(CAT.tt,IttReq)||1500;
  let worst=null; TP.forEach(t=>{ if(t.kz&&(!worst||t.kz.closed.I>worst.kz.closed.I)) worst=t; });
  const Kw=worst?worst.kz.closed:K1; const Bw=Kw.I*Kw.I*tish;
  const ImaxTP=Math.max(...segs.map(s=>s.Iav));
  const vn=chk(CAT.vn,r=>r[2]>=ImaxTP&&r[3]>=Kw.iz&&r[4]*r[4]*r[5]>=Bw);
  const disTP=chk(CAT.dis,r=>r[2]>=ImaxTP&&r[3]>=Kw.iz&&r[4]*r[4]*r[5]>=Bw);
  TP.forEach(t=>{ const I1=t.Sn/(S3*10); t.I1=I1; const need=2*I1; let pk=null; for(const p of CAT.pkt){ const v=stdUp(p[1],need); if(v){ pk={m:p[0],In:v,Io:p[2]}; break; } } t.pkt=pk||{m:'ПКТ103-10',In:160,Io:20};
    const I2=(t.ntr>=2?S.tp.over:1)*t.Sn/(S3*0.4); t.I2=I2; const lvI=t.kz?t.kz.lv.I:0; t.ab=chk(CAT.ab,r=>r[1]>=I2&&r[2]>=lvI); });
  const app={ImaxTM,K1,brk,dis,IttReq,tt,worst,Kw,vn,disTP,tish,Bk,Bw,ImaxTP};
  /* 8-bo'lim: isroflar */
  const tau=sq(0.124+S.en.Tmax/10000)*8760;
  const W=D.P*S.en.Tmax/1000;   // MVt·soat
  segs.forEach(s=>{ s.dW=3*s.Im*s.Im*s.R*tau/1e6; });     // MVt·soat
  TP.forEach(t=>{ const Sx=t.S/(t.ntr), tr=t.tr; t.dWtr=(t.ntr*tr[3]*8760+t.ntr*tr[1]*sq(Sx/tr[0])*tau)/1000; t.dPtr=t.ntr*(tr[3]+tr[1]*sq(Sx/tr[0])); });
  L04.forEach(c=>{ c.dW=3*c.Ix*c.Ix*c.R*c.nc*tau/1e6; });
  const dW10=segs.reduce((s,x)=>s+x.dW,0), dWtr=TP.reduce((s,t)=>s+t.dWtr,0), dW04=L04.reduce((s,c)=>s+c.dW,0), dW=dW10+dWtr+dW04;
  const TQ={P:interp(T51.d,T51.P,delta)};
  return {S,B,Fum,Fb,Fyor,Pyor,Qyor,D,Fkm,delta,Popt,Fopt,Nraw,Nauto,Nman,N,TP,L04,src,order,nodes,segs,Ltot,PA,PB,QA,flowC,dv,openSeg,normal,emerg,
    Ik1,tish,Fqt,Fall,dUnorm,dUav,K,Ib10,Ib04,app,tau,W,dW10,dWtr,dW04,dW,TQ,warn,m}; }

function f1(x){ return (Math.round(x*10)/10).toString().replace('.',','); }
function f2(x){ return (Math.round(x*100)/100).toString().replace('.',','); }

const API={IL4,STOVE,IL5,IL7,IL8,KMAX_DEF,CAT_DEF,T31,T32,T33,T51,IL10,IL11,IL12,IL13,IL14,CAT,NEUT04,
  interp,pkvSol,pKond,ktLift,ktRow,liftPn,liftPd,koTP,typeOf,defaults,bldLoad,group,calc,tg};
if(typeof module!=='undefined'&&module.exports) module.exports=API; else root.SHET=API;
})(typeof window!=='undefined'?window:globalThis);
