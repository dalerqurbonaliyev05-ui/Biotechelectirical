/* Shahar elektr ta'minoti — Word (.docx) kurs ishi: titul (1-ilova), mundarija, hisobot modeli bloklari, rasmlar. */
(function(){
"use strict";
const DOCX_URL='https://cdn.jsdelivr.net/npm/docx@8.5.0/build/index.umd.js';
const WKEY='shet.word';
let docxP=null;
function loadDocx(){
  if(window.docx) return Promise.resolve(window.docx);
  if(!docxP) docxP=new Promise((res,rej)=>{ const s=document.createElement('script'); s.src=DOCX_URL;
    s.onload=()=>window.docx?res(window.docx):rej(new Error('docx kutubxonasi topilmadi'));
    s.onerror=()=>{ docxP=null; rej(new Error("Word kutubxonasini yuklab bo'lmadi (internet aloqasini tekshiring)")); };
    document.head.appendChild(s); });
  return docxP; }

const SZ=28; // 14 pt
function u8(dataUri){ const b=atob(dataUri.split(',')[1]); const a=new Uint8Array(b.length); for(let i=0;i<b.length;i++) a[i]=b.charCodeAt(i); return a; }
/* _{…} va ^{…} belgilari bilan matn → TextRun lar */
function runs(D,s,o){ o=o||{}; const out=[]; const re=/([_^])\{([^}]*)\}/g; let last=0, m;
  const push=(t,extra)=>{ if(t) out.push(new D.TextRun(Object.assign({text:t,size:o.size,bold:o.bold,italics:o.italics},extra||{}))); };
  while((m=re.exec(s))){ push(s.slice(last,m.index)); push(m[2],m[1]==='_'?{subScript:true}:{superScript:true}); last=re.lastIndex; }
  push(s.slice(last)); return out; }
function para(D,children,o){ o=o||{}; return new D.Paragraph({children, alignment:o.align||D.AlignmentType.JUSTIFIED,
  indent:o.first?{firstLine:709}:(o.left?{left:o.left}:undefined), spacing:{before:o.before||0, after:o.after==null?80:o.after, line:o.line||360},
  keepNext:o.keepNext, pageBreakBefore:o.pageBreak, tabStops:o.tabs}); }
function H(D,s,lvl,pb){ return new D.Paragraph({children:runs(D,s), heading:[D.HeadingLevel.HEADING_1,D.HeadingLevel.HEADING_2][lvl-1], pageBreakBefore:!!pb}); }
function mkTable(D,head,rows){ const all=head.concat(rows), nc=Math.max(...all.map(r=>r.length));
  const fs=nc>10?16:nc>7?18:20;
  const plain=c=>String(c).replace(/[_^]\{([^}]*)\}/g,'$1');
  const wt=Array(nc).fill(3);
  all.forEach((r,ri)=>r.forEach((c,ci)=>{ const t=plain(c), lw=Math.max(...t.split(/\s+/).map(w=>w.length));
    wt[ci]=Math.max(wt[ci],Math.min(ri<head.length?12:30,Math.max(lw,Math.sqrt(t.length)*2.2))); }));
  const sum=wt.reduce((a,b)=>a+b,0), cw=wt.map(w=>Math.round(9354*w/sum));
  return new D.Table({rows:all.map((r,ri)=>new D.TableRow({tableHeader:ri<head.length, cantSplit:true, children:r.map((c,ci)=>new D.TableCell({
      width:{size:cw[ci],type:D.WidthType.DXA}, margins:{top:30,bottom:30,left:50,right:50}, verticalAlign:D.VerticalAlign.CENTER,
      shading:ri<head.length?{fill:'E8EEEE'}:undefined,
      children:[new D.Paragraph({children:runs(D,String(c),{size:fs,bold:ri<head.length}),alignment:D.AlignmentType.CENTER,spacing:{after:0,line:240}})]}))})),
    columnWidths:cw, layout:D.TableLayoutType.FIXED, width:{size:9354,type:D.WidthType.DXA}}); }

/* SVG → PNG (rasm ichidagi reja PNG si data-URI qilib joylanadi) */
async function toDataUrl(url){ const r=await fetch(url); const b=await r.blob(); return await new Promise((res,rej)=>{ const fr=new FileReader(); fr.onload=()=>res(fr.result); fr.onerror=rej; fr.readAsDataURL(b); }); }
async function svgPng(svg,scale){ scale=scale||2; const m=svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/); const W=+m[1], H=+m[2];
  const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
  try{ const img=await new Promise((res,rej)=>{ const i=new Image(); i.onload=()=>res(i); i.onerror=()=>rej(new Error('rasm chizilmadi')); i.src=url; });
    const c=document.createElement('canvas'); c.width=Math.round(W*scale); c.height=Math.round(H*scale); const g=c.getContext('2d');
    g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height); g.drawImage(img,0,0,c.width,c.height); return {data:c.toDataURL('image/png'),W,H}; }
  finally{ URL.revokeObjectURL(url); } }

async function figures(){ const A=window.SHET_APP, S=A.S, out={};
  try{ const href=await toDataUrl('sxema/'+String(S.plan+1).padStart(2,'0')+'.png'); out.plan=await svgPng(A.planSvg({imgHref:href}),1.6); }
  catch(e){ console.warn('reja rasmi',e); try{ out.plan=await svgPng(A.planSvg({img:false}),1.6); }catch(e2){} }
  try{ out.loop=await svgPng(A.loopSvg(),2); }catch(e){ console.warn('sirtmoq rasmi',e); }
  return out; }

async function buildDocument(D,info){ const A=window.SHET_APP, S=A.S, AL=D.AlignmentType, body=[], year=new Date().getFullYear();
  const blocks=A.report(), figs=await figures();
  const tl=(s,o)=>para(D,[new D.TextRun({text:s,bold:o&&o.bold,size:o&&o.size,italics:o&&o.italics})],{align:AL.CENTER,after:o&&o.after!=null?o.after:60});
  // titul (1-ilova)
  body.push(tl("O‘ZBEKISTON RESPUBLIKASI OLIY TA’LIM, FAN VA INNOVATSIYALAR VAZIRLIGI",{bold:true}));
  body.push(tl("TOSHKENT DAVLAT TEXNIKA UNIVERSITETI",{bold:true}));
  body.push(tl("Elektr energetikasi fakulteti"));
  body.push(tl("«Elektr ta’minoti» kafedrasi",{after:1500}));
  body.push(tl("«SHAHAR ELEKTR TA’MINOTI»",{bold:true,size:32}));
  body.push(tl("fanidan",{after:200}));
  body.push(tl("KURS ISHI",{bold:true,size:40,after:300}));
  body.push(tl("«Shahar kichik hududi elektr ta’minoti masalasi» mavzusida kurs ishining tushuntirish bayoni",{italics:true,after:200}));
  body.push(tl(`${S.v+1}-variant (sxema №${S.label})`,{after:1500}));
  body.push(para(D,[new D.TextRun({text:'Kurs ishi rahbari:  ',bold:true}),new D.TextRun(info.teacher||'______________________')],{align:AL.RIGHT}));
  body.push(para(D,[new D.TextRun({text:'Bajaruvchi talaba:  ',bold:true}),new D.TextRun(info.student||'______________________')],{align:AL.RIGHT}));
  body.push(para(D,[new D.TextRun({text:'Guruh:  ',bold:true}),new D.TextRun(info.group||'____________')],{align:AL.RIGHT,after:2400}));
  body.push(tl(`Toshkent — ${year}`,{bold:true}));
  // mundarija
  body.push(new D.Paragraph({children:[new D.TextRun({text:'MUNDARIJA',bold:true})],alignment:AL.CENTER,pageBreakBefore:true,spacing:{after:200}}));
  body.push(new D.TableOfContents('Mundarija',{hyperlink:true,headingStyleRange:'1-2'}));
  body.push(para(D,[new D.TextRun({text:"(Mundarija Word faylini ochganda «Maydonlarni yangilash» so‘roviga «Ha» deb javob berilganda to‘ladi.)",italics:true,size:20,color:'666666'})],{align:AL.CENTER}));
  const tabs=[{type:D.TabStopType.RIGHT,position:9354}];
  blocks.forEach(b=>{
    if(b.t==='h1') body.push(H(D,b.s,1,true));
    else if(b.t==='h2') body.push(H(D,b.s,2));
    else if(b.t==='p') body.push(para(D,runs(D,b.s,{bold:b.b}),{first:!b.b,keepNext:b.b}));
    else if(b.t==='f'){ const r=runs(D,b.s,{size:24}); if(b.n) r.push(new D.TextRun({text:'\t'+b.n,size:24}));
      body.push(para(D,r,{align:AL.LEFT,left:567,tabs,after:60,line:300})); }
    else if(b.t==='tbl'){ body.push(para(D,runs(D,b.cap,{bold:true,size:24}),{align:AL.CENTER,after:80,before:120,keepNext:true})); body.push(mkTable(D,b.head,b.rows)); body.push(para(D,[],{after:80})); }
    else if(b.t==='fig'){ const im=figs[b.k]; if(im){ const w=b.k==='plan'?600:620, h=Math.round(w*im.H/im.W);
        body.push(new D.Paragraph({children:[new D.ImageRun({data:u8(im.data),transformation:{width:w,height:Math.min(h,820)}})],alignment:AL.CENTER,spacing:{before:120,after:60},keepNext:true})); }
      body.push(para(D,runs(D,b.cap,{italics:true,size:24}),{align:AL.CENTER,after:160})); }
    else if(b.t==='ul'||b.t==='ol') b.items.forEach((it,i)=>body.push(para(D,runs(D,(b.t==='ol'?(i+1)+'. ':'– ')+it),{align:AL.LEFT,after:60}))); });
  const hs=(id,name,size,align)=>({id,name,basedOn:'Normal',next:'Normal',quickFormat:true,run:{font:'Times New Roman',size,bold:true,color:'000000'},paragraph:{alignment:align,spacing:{before:240,after:160},keepNext:true}});
  return new D.Document({ creator:info.student||'Talaba', title:'Shahar elektr ta’minoti — kurs ishi', features:{updateFields:true},
    styles:{ default:{document:{run:{font:'Times New Roman',size:SZ}}}, paragraphStyles:[hs('Heading1','Heading 1',30,AL.CENTER),hs('Heading2','Heading 2',28,AL.CENTER)] },
    sections:[{ properties:{page:{size:{width:11906,height:16838},margin:{top:1134,bottom:1134,left:1701,right:851}}},
      footers:{default:new D.Footer({children:[new D.Paragraph({alignment:AL.CENTER,children:[new D.TextRun({children:[D.PageNumber.CURRENT],size:24})]})]})},
      children:body }] }); }

async function deliver(blob,name){ let dl=null;
  try{ if(window.claude&&typeof window.claude.use==='function') dl=await window.claude.use('downloads'); }catch(e){ dl=null; }
  if(dl){ try{ await dl.save({filename:name,data:blob}); return 'saved'; } catch(e){ if(e&&e.code==='declined') return 'declined'; if(e&&e.code==='rate_limited') return 'busy'; } }
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=name; document.body.appendChild(a); a.click();
  setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); },3000); return 'fallback'; }

const $w=id=>document.getElementById(id);
let saved={}; try{ saved=JSON.parse(localStorage.getItem(WKEY)||'{}')||{}; }catch(e){ saved={}; }
['wStudent','wGroup','wTeacher'].forEach(id=>{ const el=$w(id); if(!el) return; el.value=saved[id]||'';
  el.addEventListener('input',()=>{ saved[id]=el.value; try{ localStorage.setItem(WKEY,JSON.stringify(saved)); }catch(e){} }); });
const btn=$w('btnWord'), status=$w('wordStatus');
if(btn) btn.addEventListener('click',async()=>{ btn.disabled=true; status.textContent='Word fayli tayyorlanmoqda…';
  try{ const D=await loadDocx(); const info={student:$w('wStudent').value.trim(),group:$w('wGroup').value.trim(),teacher:$w('wTeacher').value.trim()};
    const doc=await buildDocument(D,info); const blob=await D.Packer.toBlob(doc);
    const nm=`Shahar_elektr_taminoti_${window.SHET_APP.S.v+1}-variant${info.student?'_'+info.student.replace(/\s+/g,'_'):''}.docx`.replace(/[^\w.\-ЀӿʻʼO‘’]+/g,'_');
    const r=await deliver(blob,nm);
    status.textContent=r==='declined'?'Saqlash bekor qilindi.':r==='busy'?'Oldingi saqlash oynasi hali ochiq — uni yoping va qayta bosing.':`Tayyor: ${nm}`; }
  catch(e){ console.error(e); status.textContent='Xato: '+(e&&e.message||e); }
  finally{ btn.disabled=false; } });
window.__shetWordBuild=buildDocument; window.__shetLoadDocx=loadDocx;
})();
