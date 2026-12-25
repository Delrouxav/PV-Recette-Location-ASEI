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
function oneImage(url){return new Promise((ok,no)=>{const im=new Image();im.onload=()=>ok(im);im.onerror=()=>no(Error('Image illisible.'));im.src=url;});}
async function render(doc,kind){
 const rental=kind==='location', [asei,spie]=await Promise.all([oneImage('asei.jpeg'),oneImage('spie.jpeg')]);
 const items=doc.items||{},groups=['materiels','logiciels','prestations'].map(k=>items[k]||[]);
 const signatures=await Promise.all((rental?[['direction',1]]:[['spie',0],['direction',1]]).map(async ([key,i])=>{const s=doc.signatures?.[key];return {i,s,img:s?.image?await oneImage(s.image):null}}));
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
  const k=3+i*3,jpg=Uint8Array.from(atob(canvas.toDataURL('image/jpeg',.97).split(',')[1]),x=>x.charCodeAt(0));
  obj(k,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /XObject << /Im0 '+(k+1)+' 0 R >> >> /Contents '+(k+2)+' 0 R >>');
  obj(k+1,'<< /Type /XObject /Subtype /Image /Width '+canvas.width+' /Height '+canvas.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpg.length+' >>\nstream\n',jpg,'\nendstream');
  let stream='q\n'+W+' 0 0 '+H+' 0 0 cm\n/Im0 Do\nQ\n';obj(k+2,'<< /Length '+encoder.encode(stream).length+' >>\nstream\n'+stream+'endstream');
 });
 const count=3+3*pages.length,start=n;push('xref\n0 '+count+'\n0000000000 65535 f \n'+offset.slice(1).map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+count+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n');let output=new Uint8Array(n),pos=0;for(let ch of chunks){output.set(ch,pos);pos+=ch.length}return output;
}
G.RecettePDF={render,pdfBytes,priceCents,total,ttc,money,qty};
})(globalThis);
