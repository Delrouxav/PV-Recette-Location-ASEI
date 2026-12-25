/* A4 local, modèle ASEI. Pagination automatique, aucun fichier client embarqué. */
(function(G){
'use strict';
const W=595.28,H=841.89,M=18,R=W-M,U=W-2*M,S=3,END=H-24;
const money=x=>(x/100).toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2})+' €';
function priceCents(x){if(x===null||x===undefined||String(x).trim()==='')throw Error('Tarif manquant : complète le prix avant de générer la demande.');const n=Number(String(x).replace(',','.'));if(!Number.isFinite(n)||n<0||n>1000000||Math.abs(n*100-Math.round(n*100))>.00001)throw Error('Tarif invalide (maximum deux décimales).');return Math.round(n*100);}
function qty(x){const n=Number(x);if(!Number.isSafeInteger(n)||n<1||n>5000)throw Error('Quantité invalide : '+x);return n;}
function total(lines){return lines.reduce((s,l)=>s+qty(l.qty)*priceCents(l.price),0);}
const ttc=x=>Math.round(x*120/100);
const date=x=>/^\d{4}-\d{2}-\d{2}$/.test(x||'')?x.split('-').reverse().join('/'):x||'';
// Logos intégrés : mêmes octets JPEG, aucune lecture file:// ni requête réseau.
const LOGOS=Object.freeze({asei:'data:image/jpeg;base64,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',spie:'data:image/jpeg;base64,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'});
function oneImage(url,label){return new Promise((ok,no)=>{
 if(typeof url!=='string'||!/^data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(url)){no(Error(label+' : format image local invalide. Aucun PDF créé.'));return;}
 const im=new Image();im.onload=()=>ok(im);im.onerror=()=>no(Error(label+' : image illisible. Aucun PDF créé.'));im.src=url;
});}
async function render(doc,kind){
 const rental=kind==='location', [asei,spie]=await Promise.all([oneImage(LOGOS.asei,'Logo ASEI'),oneImage(LOGOS.spie,'Logo SPIE')]);
 const items=doc.items||{},groups=['materiels','logiciels','prestations'].map(k=>items[k]||[]);
 const signatures=await Promise.all((rental?[['direction',1]]:[['spie',0],['direction',1]]).map(async ([key,i])=>{const s=doc.signatures?.[key];return {i,s,img:s?.image?await oneImage(s.image,'Signature '+(key==='spie'?'SPIE':'établissement')):null}}));
 // Calculer une seule fois les prix ; aucun tarif n'est demandé pour un PV.
 const subtotals=rental?groups.map(total):[0,0,0];
 const OVERFLOW=Symbol('one page does not fit');
 function layout(compact,multi){
  const pages=[];let c,y,font=compact?7.4:8.1;
  const lh=font+(compact?1.1:2),pad=compact?2.3:4,gap=compact?4:8,titleH=compact?10:12;
  const heading=rental?'FICHE DE DEMANDE DE LOCATION':'PROCES VERBAL DE RECETTE';
  function f(size=font,bold=false,italic=false,serif=false){c.font=(italic?'italic ':'')+(bold?'bold ':'')+size+'px '+(serif?'Georgia, "Times New Roman", serif':'Arial, sans-serif');}
  function txt(text,x,yy,size=font,bold=false,color='#111',align='left',italic=false,serif=false){f(size,bold,italic,serif);c.fillStyle=color;c.textAlign=align;c.fillText(String(text??''),x,yy);}
  function line(x1,y1,x2,y2){c.strokeStyle='#262626';c.lineWidth=.48;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();}
  function box(x,yy,w,h,fill){if(fill){c.fillStyle=fill;c.fillRect(x,yy,w,h)}c.strokeStyle='#303030';c.lineWidth=.48;c.strokeRect(x,yy,w,h)}
  function wrap(text,w,size=font,bold=false){f(size,bold);let lines=[];for(let par of String(text??'').split('\n')){let words=par.split(/\s+/),cur='';for(let word of words){if(!word)continue;if(c.measureText(word).width>w){if(cur){lines.push(cur);cur=''}let p='';for(let ch of word){if(c.measureText(p+ch).width>w&&p){lines.push(p);p=ch}else p+=ch}cur=p;continue}let n=cur?cur+' '+word:word;if(c.measureText(n).width>w&&cur){lines.push(cur);cur=word}else cur=n}lines.push(cur)}return lines;}
  function textLines(ls,x,yy,size=font,bold=false,color='#111',align='left',lineH=lh){ls.forEach((s,i)=>txt(s,x,yy+i*lineH,size,bold,color,align));}
  function fitText(t,x,yy,w,size,bold=false,color='#111',align='left',serif=false){f(size,bold,false,serif);let m=c.measureText(String(t??'')).width;if(m>w&&m>0)size*=w/m;txt(t,x,yy,size,bold,color,align,false,serif);}
  function fitImage(im,x,yy,w,h){const k=Math.min(w/im.width,h/im.height);c.drawImage(im,x+(w-im.width*k)/2,yy+(h-im.height*k)/2,im.width*k,im.height*k)}
  function title(s){txt(s,M,y,7.3,true,'#111','left',true);y+=titleH-3;line(M,y,R,y);y+=3}
  function checks(checked,x,yy){box(x,yy+.4,6,6);if(checked){c.strokeStyle='#0000a6';c.lineWidth=.9;c.beginPath();c.moveTo(x+1.1,yy+3);c.lineTo(x+2.7,yy+5);c.lineTo(x+6.6,yy-.6);c.stroke()}}
  function header(continued){
   y=continued?14:rental?14:compact?16:28;
   fitImage(asei,M,y,64,28);fitImage(spie,R-65,y,65,28);const x=M+(rental?105:82),w=rental?U-200:U*.47;
   box(x,y,w,rental?28:27);
   fitText(heading,x+w/2,y+4,w-8,rental?12:12.4,true,'#111','center',true);
   if(rental)fitText('Contrat d’application au marché de référence : AO-2021-DIQPI – 01',x+w/2,y+18,w-8,8.5,true,'#111','center',true);
   y+=31;line(M,y,R,y);y+=continued?8:compact?8:rental?15:16;
   if(continued){
    txt('Référence SPIE :',M,y,9,true);fitText(doc.order,M+100,y,U-105,10,true,'#0000a6');
    y+=13;fitText((doc.site?.code?doc.site.code+' — ':'')+(doc.site?.name||''),M,y,U-8,8.2,false,'#0000a6');
    y+=15;line(M,y,R,y);y+=8;
   }
  }
  function page(continued=false){
   const can=document.createElement('canvas');can.width=Math.round(W*S);can.height=Math.round(H*S);
   c=can.getContext('2d',{alpha:false});c.scale(S,S);c.fillStyle='#fff';c.fillRect(0,0,W,H);c.textBaseline='top';
   pages.push(can);header(continued);
  }
  function nextPage(){if(!multi)throw OVERFLOW;page(true);}
  function room(h){if(y+h>END+.01)nextPage();}
  function roomTitle(name,h){if(y+h>END+.01){nextPage();title(name+' (suite)');}}
  // Les champs d'identification sont également répartis s'ils sont très longs.
  function fields(fs){
   const arr=fs.map(v=>({...v,size:v.size||font,ls:wrap(v.val,v.w-v.lw-4,v.size||font)}));
   let n=Math.max(...arr.map(v=>v.ls.length)),p=0,step=Math.max(lh,...arr.map(v=>v.size+(compact?1.1:2)));
   while(p<n){
    room(step+2);let take=Math.min(n-p,Math.max(1,Math.floor((END-y-2)/step))),h=take*step;
    for(let v of arr){if(v.ls.length<=p)continue;txt(v.label+(p?' (suite)':''),v.x,y,v.size);textLines(v.ls.slice(p,p+take),v.x+v.lw,y,v.size,false,'#0000a6','left',step);line(v.x+v.lw,y+h-1,v.x+v.w,y+h-1);}
    y+=h+2;p+=take;if(p<n)nextPage();
   }
  }
  function needsBlock(){
   let ls=wrap(doc.needs||'',U-14,font,true),p=0,overhead=compact?13:15;
   while(p<ls.length){
    room(overhead+lh+gap);let n=Math.min(ls.length-p,Math.max(1,Math.floor((END-y-overhead-gap)/lh))),h=Math.max(compact?20:22,n*lh+overhead);
    box(M,y,U,h);txt('Expression des besoins'+(p?' (suite)':'')+' :',M+5,y+2,7.2,false,'#111','left',true);
    textLines(ls.slice(p,p+n),M+U/2,y+11,font,true,'#111','center',lh);y+=h+gap;p+=n;if(p<ls.length)nextPage();
   }
  }
  function group(name,list,isMat,sum){
   let cols,head;
   if(rental){cols=isMat?[.51,.125,.10,.10,.055,.11]:[.635,.10,.10,.055,.11];head=isMat?['Désignation','Référence\ncatalogue','maintenance','Coût unitaire\ntrimestriel sur\n48 Mois € HT','Qté','Coût total\ntrimestriel sur\n48 Mois € HT']:['Désignation','Référence','Coût unitaire\ntrimestriel sur\n48 Mois € HT','Qté','Coût total\ntrimestriel sur\n48 Mois € HT'];}
   else{cols=[.80,.11,.09];head=['Désignation',isMat?'Référence\ncatalogue':'Référence','Qté'];}
   let widths=cols.map(x=>U*x),hh=rental?(compact?21:23):isMat?16:12;
   const minRow=Math.max(lh+pad,rental?11:(compact?12:16));
   function tableHead(suite=false){
    title(name+(suite?' (suite)':''));let x=M;
    head.forEach((h,i)=>{const w=widths[i];box(x,y,w,hh,'#d0e8ee');const ls=h.split('\n'),hs=compact?6.3:6.6,step=compact?6.6:7;textLines(ls,x+w/2,y+(hh-ls.length*step)/2,hs,false,'#111','center',step);x+=w});y+=hh;
   }
   function nextTable(){nextPage();tableHead(true);}
   room(titleH+hh+minRow);tableHead();
   for(let l of (list.length?list:[null])){
    let cells=l?(rental?(isMat?[l.designation,l.ref,l.maintenance,money(priceCents(l.price)),qty(l.qty),money(priceCents(l.price)*qty(l.qty))]:[l.designation,l.ref,money(priceCents(l.price)),qty(l.qty),money(priceCents(l.price)*qty(l.qty))]):[l.designation,l.ref,qty(l.qty)]):widths.map(()=> '');
    let ll=cells.map((a,i)=>wrap(a,widths[i]-6,font)),n=Math.max(...ll.map(a=>a.length)),p=0;
    let fullH=Math.max(minRow,n*lh+pad);
    // Garder normalement une ligne entière ; seules les désignations dépassant une page sont fractionnées.
    if(fullH>END-y&&fullH<=END-120-titleH-hh)nextTable();
    while(p<n){
     if(y+minRow>END)nextTable();
     let take=Math.min(n-p,Math.max(1,Math.floor((END-y-pad)/lh))),hr=Math.max(minRow,take*lh+pad);
     if(y+hr>END+.01){nextTable();continue;}
     let x=M;
     ll.forEach((ls,i)=>{let w=widths[i],segment=ls.slice(p,p+take);box(x,y,w,hr);let align=i===0?'left':(rental&&((isMat&&[3,5].includes(i))||(!isMat&&[2,4].includes(i))))?'right':'center';textLines(segment,align==='left'?x+3:align==='right'?x+w-3:x+w/2,y+(hr-segment.length*lh)/2,font,false,'#111',align,lh);x+=w});
     y+=hr;p+=take;if(p<n)nextTable();
    }
   }
   if(rental){
    roomTitle(name,22);y+=2;let start=M+U*.51,w=U*.49;
    for(const [lab,num] of [['HT',sum],['TTC',ttc(sum)]]){box(start,y,w,10);line(R-67,y,R-67,y+10);fitText('Total redevance trimestrielle (location 48 mois) € '+lab,start+3,y+1,w-73,7.1,true);fitText(money(num),R-3,y+1,61,7.1,true,'#111','right');y+=10;}
   }
   y+=rental?gap:compact?7:17;
  }
  function summary(){
   const sum=subtotals.reduce((a,b)=>a+b,0);
   room(titleH+28+gap);title('Récapitulatif des coûts pour la commande (Financement sur 48 mois)');
   box(M,y,U*.51,28,'#d0e8ee');txt('Total commande',M+4,y+3,10,true);txt('(Matériels, logiciels et prestations)',M+4,y+15,9,true);
   for(const [i,t,n] of [[0,'HT',sum],[1,'TTC',ttc(sum)]]){box(M+U*.51,y+14*i,U*.49,14);line(R-65,y+14*i,R-65,y+14*(i+1));fitText('Total redevance trimestrielle (location 48 mois) € '+t,M+U*.51+3,y+14*i+3,U*.49-71,7,true);fitText(money(n),R-3,y+14*i+3,59,8,true,'#111','right');}
   y+=28+gap;
  }
  function funding(){
   const explanations=wrap(doc.fundingText||'',U-35,7),step=compact?7.4:8.5;
   let p=0,first=true;
   while(p<explanations.length){
    const fixed=first?(compact?48:55):15;
    room(fixed+step+gap);
    const n=Math.min(explanations.length-p,Math.max(1,Math.floor((END-y-fixed-gap)/step))),h=Math.max(first?(compact?55:64):22,fixed+n*step);
    if(y+h+gap>END+.01){nextPage();continue;}
    box(M,y,U,h);txt('Cadre réservé à l’A.S.E.I'+(first?'':' (suite)'),M+5,y+3,7.4,true);
    if(first){
     txt('A compléter obligatoirement par l’établissement',M+U*.55,y+3,8,true,'#c40000','center');txt('Pour valider cette commande, merci de préciser les éléments ci-dessous :',M+5,y+13,7.2);
     checks(doc.funding==='covered',M+6,y+(compact?23:25));txt('Le montant de cette location est couvert par la ligne budgétaire dédiée à la location informatique de mon établissement.',M+21,y+(compact?23:25),6.7);
     checks(doc.funding==='over',M+6,y+(compact?32:37));txt('Cette location dépasse le montant budgétaire alloué aux locations informatiques de mon établissement.',M+21,y+(compact?32:37),6.7);
     txt('Expliquez comment vous comptez la financer :',M+21,y+(compact?40:45),6.7);
    }
    textLines(explanations.slice(p,p+n),M+21,y+fixed-2,7,false,'#111','left',step);y+=h+gap;p+=n;first=false;if(p<explanations.length)nextPage();
   }
  }
  function validation(){
   const terms='Ce contrat, établi pour une durée de 4 ans, est payable au trimestre civil, à terme d’avance par virement à 45 jours, prorogeable par période d’une année, conditions marché ASEI.\nPas de loyers intercalaires, mise en place le premier de chaque trimestre suivant, à partir de la date du PV d’installation.\nDans le cadre d’un déploiement, le délai entre le début du projet et le début du contrat ne pourra excéder deux trimestres.';
   const tl=rental?wrap(terms,U,5.7):[],sigInfo=signatures.map(o=>({...o,ls:o.s?wrap([date(o.s.date),o.s.name].filter(Boolean).join('   '),U/2-14,7.8):[]}));
   const extra=Math.max(0,...sigInfo.map(o=>(o.ls.length-1)*9)),boxH=(rental?64:90)+extra,block=titleH+boxH+(rental?2+tl.length*6.3:0);
   // Une seule page : même position que le formulaire original quand elle tient.
   const target=pages.length===1?Math.max(y+gap,rental?715:560):y+gap;
   if(target+block<=END)y=target;
   else if(y+gap+block<=END)y+=gap;
   else{nextPage();y+=gap;}
   if(y+block>END)throw Error('Zone de signature trop longue : vérifie les noms des signataires.');
   title('Validation (Date, nom et Visa)');
   const boxY=y;box(M,boxY,U,boxH);line(M+U/2,boxY,M+U/2,boxY+boxH);line(M,boxY+(rental?17:21),R,boxY+(rental?17:21));
   if(rental){textLines(['Pour valider votre commande, merci de nous retourner toutes les pages jointes datées et signées par','courrier à l’adresse suivante :'],M+U/4,boxY+2,5.3,false,'#111','center',6);textLines(['SPIE ICS','Mr MENDONCA Jacques','Direction des Activités Grand Atlantique','8, rue Jules Védrines','31405 Toulouse','Tél : 05 61 71 04 94'],M+U/4,boxY+18,6.8,true,'#111','center',7.4);fitText('Bon pour accord Direction de l’établissement ASEI',M+U*.75,boxY+4,U*.5-8,7.3,true,'#111','center');txt('Cachet, Date, nom et Visa',M+U/2+5,boxY+20,7,false,'#111','left',true);}
   else{for(const [i,lab] of [[0,'Intervenant SPIE ICS'],[1,'Direction de l’établissement']]){textLines(['Bon pour validation de fin d’installation',lab],M+U*(.25+i*.5),boxY+2,7.4,true,'#111','center',8);txt('Date, nom et Visa',M+i*U/2+5,boxY+24,7,false,'#111','left',true);}}
   for(const {i,s,img,ls} of sigInfo){if(!s)continue;let px=M+i*U/2+7;textLines(ls,px,boxY+31,7.8,false,'#111','left',9);if(img)fitImage(img,px,boxY+42+extra,U/2-14,boxH-45-extra);}
   if(rental)textLines(tl,W/2,boxY+boxH+2,5.7,false,'#111','center',6.3);
   y=boxY+boxH+(rental?2+tl.length*6.3:0);
   if(y>END+.01)throw Error('Erreur de mise en page.');
  }

  page();
  const d=doc.site||{};
  fields([{label:rental?'Référence SPIE :':'Référence SPIE (commande d’origine) :',val:doc.order,x:M,w:U,lw:rental?115:245,size:10.1}]);
  fields([{label:rental?'Date de la demande :':'Date de fin d’installation :',val:date(rental?doc.date:doc.installDate),x:M,w:U,lw:rental?110:245,size:7.8}]);
  fields([{label:'Demandeur :',val:d.demandeur,x:M,w:U*.49,lw:70},{label:'Téléphone :',val:d.tel,x:M+U*.50,w:U*.26,lw:52},{label:'Fax :',val:d.fax,x:M+U*.77,w:U*.23,lw:25}]);
  fields([{label:'Etablissement :',val:d.name,x:M,w:U*.76,lw:70},{label:'Code établissement :',val:d.code,x:M+U*.77,w:U*.23,lw:93,size:7.6}]);
  fields([{label:'Adresse :',val:[d.address,d.cp,d.city].filter(Boolean).join('     '),x:M,w:U,lw:48}]);
  fields([{label:'Directeur d’établissement :',val:d.directeur,x:M,w:U,lw:121}]);y+=compact?3:10;
  room(titleH+33+gap);title('Nature de la demande');['Nouveau matériel :','Remplacement d’un matériel en fin de location :','Remplacement d’un matériel hors location :'].forEach((a,i)=>{txt(a,M+4,y,8);checks(!!doc.nature?.[i],M+198,y);txt('Oui',M+207,y,8);checks(!doc.nature?.[i],M+241,y);txt('Non',M+250,y,8);y+=compact?9:11});y+=3;
  needsBlock();
  group(rental?'Synthèse des coûts matériels (Financement sur 48 mois)':'Synthèse des matériels installés',groups[0],true,subtotals[0]);
  group(rental?'Synthèse des coûts logiciels (Financement sur 48 mois)':'Synthèse des logiciels installés',groups[1],false,subtotals[1]);
  group(rental?'Synthèse des Prestations (Financement sur 48 mois)':'Synthèse des Prestations réalisées',groups[2],false,subtotals[2]);
  if(rental){summary();funding();}
  validation();
  // Numérotation réelle, indépendante du nombre de pages et sans superposition.
  pages.forEach((can,i)=>{c=can.getContext('2d',{alpha:false});txt('Page '+(i+1)+' sur '+pages.length,M,H-16,6.5);txt(rental?'Fiche de demande de location V.2026-06':'Procès-verbal de recette',R,H-16,6.5,false,'#111','right');});
  return pages;
 }
 for(const compact of [false,true]){try{return layout(compact,false)}catch(e){if(e!==OVERFLOW)throw e;}}
 return layout(false,true);
}
function pdfBytes(input){
 const pages=Array.isArray(input)?input:[input];if(!pages.length)throw Error('Aucune page PDF.');
 const encoder=new TextEncoder(),chunks=[],offset=[0];let n=0;
 const push=x=>{let b=typeof x==='string'?encoder.encode(x):x;chunks.push(b);n+=b.length};
 const obj=(i,start,bytes,end='')=>{offset[i]=n;push(i+' 0 obj\n'+start);if(bytes)push(bytes);if(end)push(end);push('\nendobj\n')};
 push('%PDF-1.4\n%ASEI\n');
 obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
 obj(2,'<< /Type /Pages /Kids ['+pages.map((_,i)=>(3+3*i)+' 0 R').join(' ')+'] /Count '+pages.length+' >>');
 pages.forEach((canvas,i)=>{
  const k=3+i*3;let encoded;try{encoded=canvas.toDataURL('image/jpeg',.97)}catch(e){if(e.name==='SecurityError'||/tainted canvas/i.test(e.message||''))throw Error('Export PDF bloqué par le WebView : image non autorisée. Les signatures et données restent enregistrées. Aucun PDF créé.');throw e;}
  if(!encoded.startsWith('data:image/jpeg;base64,'))throw Error('Conversion de la page '+(i+1)+' en JPEG impossible. Aucun PDF créé.');
  const jpg=Uint8Array.from(atob(encoded.split(',')[1]),x=>x.charCodeAt(0));
  obj(k,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /XObject << /Im0 '+(k+1)+' 0 R >> >> /Contents '+(k+2)+' 0 R >>');
  obj(k+1,'<< /Type /XObject /Subtype /Image /Width '+canvas.width+' /Height '+canvas.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpg.length+' >>\nstream\n',jpg,'\nendstream');
  let stream='q\n'+W+' 0 0 '+H+' 0 0 cm\n/Im0 Do\nQ\n';obj(k+2,'<< /Length '+encoder.encode(stream).length+' >>\nstream\n'+stream+'endstream');
 });
 const count=3+3*pages.length,start=n;push('xref\n0 '+count+'\n0000000000 65535 f \n'+offset.slice(1).map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+count+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n');let output=new Uint8Array(n),pos=0;for(let ch of chunks){output.set(ch,pos);pos+=ch.length}return output;
}
G.RecettePDF={render,pdfBytes,priceCents,total,ttc,money,qty};
})(globalThis);
