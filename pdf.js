/* A4 local, modèle ASEI. Aucun fichier client embarqué. */
(function(G){
'use strict';
const W=595.28,H=841.89,M=18,R=W-M,U=W-2*M,S=3;
const money=x=>(x/100).toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2})+' €';
function priceCents(x){if(x===null||x===undefined||String(x).trim()==='')throw Error('Tarif manquant : complète le prix avant de générer la demande.');const n=Number(String(x).replace(',','.'));if(!Number.isFinite(n)||n<0||n>1000000||Math.abs(n*100-Math.round(n*100))>.00001)throw Error('Tarif invalide (maximum deux décimales).');return Math.round(n*100);}
function qty(x){const n=Number(x);if(!Number.isSafeInteger(n)||n<1||n>5000)throw Error('Quantité invalide : '+x);return n;}
function total(lines){return lines.reduce((s,l)=>s+qty(l.qty)*priceCents(l.price),0);}
const ttc=x=>Math.round(x*120/100);
const date=x=>/^\d{4}-\d{2}-\d{2}$/.test(x||'')?x.split('-').reverse().join('/'):x||'';
function oneImage(url){return new Promise((ok,no)=>{const im=new Image();im.onload=()=>ok(im);im.onerror=()=>no(Error('Image illisible.'));im.src=url;});}
async function render(doc,kind){
const rental=kind==='location',can=document.createElement('canvas');can.width=Math.round(W*S);can.height=Math.round(H*S);let c=can.getContext('2d',{alpha:false});c.scale(S,S);c.fillStyle='#fff';c.fillRect(0,0,W,H);c.textBaseline='top';
const [asei,spie]=await Promise.all([oneImage('asei.jpeg'),oneImage('spie.jpeg')]);
let font=8.2,y=15;
function f(size=font,bold=false,italic=false,serif=false){c.font=(italic?'italic ':'')+(bold?'bold ':'')+size+'px '+(serif?'Georgia, "Times New Roman", serif':'Arial, sans-serif');}
function txt(text,x,yy,size=font,bold=false,color='#111',align='left',italic=false,serif=false){f(size,bold,italic,serif);c.fillStyle=color;c.textAlign=align;c.fillText(String(text??''),x,yy);}
function line(x1,y1,x2,y2){c.strokeStyle='#262626';c.lineWidth=.48;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();}
function box(x,yy,w,h,fill){if(fill){c.fillStyle=fill;c.fillRect(x,yy,w,h)}c.strokeStyle='#303030';c.lineWidth=.48;c.strokeRect(x,yy,w,h)}
function wrap(text,w,size=font,bold=false){f(size,bold);let lines=[];for(let par of String(text??'').split('\n')){let words=par.split(/\s+/),cur='';for(let word of words){if(!word)continue;if(c.measureText(word).width>w){if(cur){lines.push(cur);cur=''}let p='';for(let ch of word){if(c.measureText(p+ch).width>w){lines.push(p);p=ch}else p+=ch}cur=p;continue}let n=cur?cur+' '+word:word;if(c.measureText(n).width>w&&cur){lines.push(cur);cur=word}else cur=n}lines.push(cur)}return lines;}
function textLines(ls,x,yy,size=font,bold=false,color='#111',align='left',lh=size+2){ls.forEach((s,i)=>txt(s,x,yy+i*lh,size,bold,color,align));}
function fitImage(im,x,yy,w,h){const k=Math.min(w/im.width,h/im.height);c.drawImage(im,x+(w-im.width*k)/2,yy+(h-im.height*k)/2,im.width*k,im.height*k)}
function label(title,val,x,yy,width,labelWidth,size=font){txt(title,x,yy,size);let ls=wrap(val,width-labelWidth-4,size);textLines(ls,x+labelWidth,yy,size,false,'#0000a6');line(x+labelWidth,yy+ls.length*(size+2)-1,x+width,yy+ls.length*(size+2)-1);return ls.length*(size+2)}
function title(s){txt(s,M,y,7.3,true,'#111','left',true);y+=9;line(M,y,R,y);y+=3}
function checks(checked,x,yy){box(x,yy+1,6,6);if(checked){c.strokeStyle='#0000a6';c.lineWidth=.9;c.beginPath();c.moveTo(x+1.1,yy+4);c.lineTo(x+2.7,yy+6);c.lineTo(x+6.6,yy+.4);c.stroke()}}
function group(name,lines,isMat){
 title(name);let cols,head;
 if(rental){cols=isMat?[.51,.125,.10,.10,.055,.11]:[.635,.10,.10,.055,.11];head=isMat?['Désignation','Référence\ncatalogue','maintenance','Coût unitaire\ntrimestriel sur\n48 Mois € HT','Qté','Coût total\ntrimestriel sur\n48 Mois € HT']:['Désignation','Référence','Coût unitaire\ntrimestriel sur\n48 Mois € HT','Qté','Coût total\ntrimestriel sur\n48 Mois € HT'];}
 else{cols=[.80,.11,.09];head=['Désignation',isMat?'Référence\ncatalogue':'Référence','Qté'];}
 let widths=cols.map(x=>U*x),x=M,hh=rental?23:isMat?16:12;
 head.forEach((h,i)=>{const w=widths[i];box(x,y,w,hh,'#d0e8ee');const ls=h.split('\n');textLines(ls,x+w/2,y+(hh-ls.length*7)/2,6.6,false,'#111','center',7);x+=w});y+=hh;
 for(let l of (lines.length?lines:[null])){
 let cells=l?(rental?(isMat?[l.designation,l.ref,l.maintenance,money(priceCents(l.price)),qty(l.qty),money(priceCents(l.price)*qty(l.qty))]:[l.designation,l.ref,money(priceCents(l.price)),qty(l.qty),money(priceCents(l.price)*qty(l.qty))]):[l.designation,l.ref,qty(l.qty)]):widths.map(()=> '');
 let ll=cells.map((a,i)=>wrap(a,widths[i]-6,font));let lh=font+2,hr=Math.max(rental?11:16,...ll.map(a=>a.length*lh+4));x=M;
 ll.forEach((ls,i)=>{let w=widths[i];box(x,y,w,hr);let align=i===0?'left':(rental&&((isMat&&[3,5].includes(i))||(!isMat&&[2,4].includes(i))))?'right':'center';textLines(ls,align==='left'?x+3:align==='right'?x+w-3:x+w/2,y+(hr-ls.length*lh)/2,font,false,'#111',align,lh);x+=w});y+=hr;
 }
 if(rental){y+=3;let sum=total(lines),start=M+U*.51,w=U*.49;for(const [lab,num] of [['HT',sum],['TTC',ttc(sum)]]){box(start,y,w,10);line(R-67,y,R-67,y+10);txt('Total redevance trimestrielle (location 48 mois) € '+lab,start+3,y+1,7.1,true);txt(money(num),R-3,y+1,7.1,true,'#111','right');y+=10;}}
 y+=rental?7:17;
}
function makeBody(base){
 font=base;y=rental?14:28;
 fitImage(asei,M,y,64,28);fitImage(spie,R-65,y,65,28);const x=M+(rental?105:82),w=rental?U-200:U*.47;
 box(x,y,w,rental?28:27);
 txt(rental?'FICHE DE DEMANDE DE LOCATION':'PROCES VERBAL DE RECETTE',x+w/2,y+4,rental?12:12.4,true,'#111','center',false,true);
 if(rental)txt('Contrat d’application au marché de référence : AO-2021-DIQPI – 01',x+w/2,y+18,8.5,true,'#111','center',false,true);
 y+=31;line(M,y,R,y);y+=rental?15:16;
 txt(rental?'Référence SPIE :':'Référence SPIE (commande d’origine) :',M,y,10,true);txt(doc.order,M+(rental?115:245),y,11.3,true,'#0000a6');y+=15;
 txt(rental?'Date de la demande :':'Date de fin d’installation :',M,y,9.3,!rental);txt(date(rental?doc.date:doc.installDate),M+(rental?110:245),y,10.5,true,'#0000a6');y+=14;
 let d=doc.site||{};
 let hh=Math.max(label('Demandeur :',d.demandeur,M,y,U*.49,70),label('Téléphone :',d.tel,M+U*.50,y,U*.26,52),label('Fax :',d.fax,M+U*.77,y,U*.23,25));y+=hh+2;
 hh=Math.max(label('Etablissement :',d.name,M,y,U*.76,70),label('Code établissement :',d.code,M+U*.77,y,U*.23,93,7.6));y+=hh+2;
 y+=label('Adresse :',[d.address,d.cp,d.city].filter(Boolean).join('     '),M,y,U,48)+2;
 y+=label('Directeur d’établissement :',d.directeur,M,y,U,121)+12;
 title('Nature de la demande');['Nouveau matériel :','Remplacement d’un matériel en fin de location :','Remplacement d’un matériel hors location :'].forEach((a,i)=>{txt(a,M+4,y,8);checks(!!doc.nature?.[i],M+198,y);txt('Oui',M+207,y,8);checks(!doc.nature?.[i],M+241,y);txt('Non',M+250,y,8);y+=11});y+=3;
 let needs=wrap(doc.needs||'',U-14,base,true),nh=Math.max(22,needs.length*(base+2)+15);box(M,y,U,nh);txt('Expression des besoins :',M+5,y+2,7.2,false,'#111','left',true);textLines(needs,M+U/2,y+12,base,true,'#111','center',base+2);y+=nh+8;
 group(rental?'Synthèse des coûts matériels (Financement sur 48 mois)':'Synthèse des matériels installés',doc.items.materiels,true);
 group(rental?'Synthèse des coûts logiciels (Financement sur 48 mois)':'Synthèse des logiciels installés',doc.items.logiciels,false);
 group(rental?'Synthèse des Prestations (Financement sur 48 mois)':'Synthèse des Prestations réalisées',doc.items.prestations,false);
 if(rental){
  title('Récapitulatif des coûts pour la commande (Financement sur 48 mois)');const sum=['materiels','logiciels','prestations'].reduce((a,k)=>a+total(doc.items[k]),0);
  box(M,y,U*.51,28,'#d0e8ee');txt('Total commande',M+4,y+3,10,true);txt('(Matériels, logiciels et prestations)',M+4,y+15,9,true);
  for(const [i,t,n] of [[0,'HT',sum],[1,'TTC',ttc(sum)]]){box(M+U*.51,y+14*i,U*.49,14);line(R-65,y+14*i,R-65,y+14*(i+1));txt('Total redevance trimestrielle (location 48 mois) € '+t,M+U*.51+3,y+14*i+3,7,true);txt(money(n),R-3,y+14*i+3,8,true,'#111','right');}
  y+=35;
  let explanations=wrap(doc.fundingText||'',U-35,7),bh=Math.max(64,55+explanations.length*8.5);box(M,y,U,bh);txt('Cadre réservé à l’A.S.E.I',M+5,y+3,7.4,true);txt('A compléter obligatoirement par l’établissement',M+U*.55,y+3,8,true,'#c40000','center');txt('Pour valider cette commande, merci de préciser les éléments ci-dessous :',M+5,y+13,7.2);
  checks(doc.funding==='covered',M+6,y+25);txt('Le montant de cette location est couvert par la ligne budgétaire dédiée à la location informatique de mon établissement.',M+21,y+25,6.7);
  checks(doc.funding==='over',M+6,y+37);txt('Cette location dépasse le montant budgétaire alloué aux locations informatiques de mon établissement.',M+21,y+37,6.7);
  txt('Expliquez comment vous comptez la financer :',M+21,y+45,6.7);textLines(explanations,M+21,y+53,7,false,'#111','left',8.5);y+=bh+8;
 }
 return y;
}
 let body=makeBody(8.1),limit=rental?710:690; // La validation reste sur la même page.
 if(body>limit){c.fillStyle='#fff';c.fillRect(0,0,W,H);body=makeBody(7.1);}
 if(body>limit)throw Error('Le contenu dépasse la page A4. Réduis le texte des prestations ou répartis la commande. Aucun document tronqué ne sera créé.');
 y=rental?Math.max(body+6,715):Math.max(body+8,560);title('Validation (Date, nom et Visa)');
 const boxY=y,boxH=rental?64:90;box(M,boxY,U,boxH);line(M+U/2,boxY,M+U/2,boxY+boxH);line(M,boxY+(rental?17:21),R,boxY+(rental?17:21));
 if(rental){textLines(['Pour valider votre commande, merci de nous retourner toutes les pages jointes datées et signées par','courrier à l’adresse suivante :'],M+U/4,boxY+2,5.3,false,'#111','center',6);textLines(['SPIE ICS','Mr MENDONCA Jacques','Direction des Activités Grand Atlantique','8, rue Jules Védrines','31405 Toulouse','Tél : 05 61 71 04 94'],M+U/4,boxY+18,6.8,true,'#111','center',7.4);txt('Bon pour accord Direction de l’établissement ASEI',M+U*.75,boxY+4,7.3,true,'#111','center');txt('Cachet, Date, nom et Visa',M+U/2+5,boxY+20,7,false,'#111','left',true);}
 else{for(const [i,lab] of [[0,'Intervenant SPIE ICS'],[1,'Direction de l’établissement']]){textLines(['Bon pour validation de fin d’installation',lab],M+U*(.25+i*.5),boxY+2,7.4,true,'#111','center',8);txt('Date, nom et Visa',M+i*U/2+5,boxY+24,7,false,'#111','left',true);}}
 const signatures=rental?[['direction',1]]:[['spie',0],['direction',1]];
 for(const [key,i] of signatures){let sig=doc.signatures?.[key];if(!sig)continue;let px=M+i*U/2+7;txt([date(sig.date),sig.name].filter(Boolean).join('   '),px,boxY+31,7.8);if(sig.image){const img=await oneImage(sig.image);fitImage(img,px,boxY+42,U/2-14,boxH-45);}}
 if(rental){const terms='Ce contrat, établi pour une durée de 4 ans, est payable au trimestre civil, à terme d’avance par virement à 45 jours, prorogeable par période d’une année, conditions marché ASEI.\nPas de loyers intercalaires, mise en place le premier de chaque trimestre suivant, à partir de la date du PV d’installation.\nDans le cadre d’un déploiement, le délai entre le début du projet et le début du contrat ne pourra excéder deux trimestres.';textLines(wrap(terms,U,5.7),W/2,boxY+boxH+2,5.7,false,'#111','center',6.3);txt('Page 1 sur 1',M,H-16,6.5);txt('Fiche de demande de location V.2026-06',R,H-16,6.5,false,'#111','right');}
 return can;
}
function pdfBytes(canvas){
 const jpg=Uint8Array.from(atob(canvas.toDataURL('image/jpeg',.97).split(',')[1]),x=>x.charCodeAt(0)),encoder=new TextEncoder(),chunks=[],offset=[0];let n=0;
 const push=x=>{let b=typeof x==='string'?encoder.encode(x):x;chunks.push(b);n+=b.length};
 const obj=(i,start,bytes,end='')=>{offset[i]=n;push(i+' 0 obj\n'+start);if(bytes)push(bytes);if(end)push(end);push('\nendobj\n')};
 push('%PDF-1.4\n%ASEI\n');
 obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,'<< /Type /Pages /Kids [3 0 R] /Count 1 >>');obj(3,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>');
 obj(4,'<< /Type /XObject /Subtype /Image /Width '+canvas.width+' /Height '+canvas.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpg.length+' >>\nstream\n',jpg,'\nendstream');
 let stream='q\n'+W+' 0 0 '+H+' 0 0 cm\n/Im0 Do\nQ\n';obj(5,'<< /Length '+encoder.encode(stream).length+' >>\nstream\n'+stream+'endstream');
 const start=n;push('xref\n0 6\n0000000000 65535 f \n'+offset.slice(1).map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n');let output=new Uint8Array(n),pos=0;for(let ch of chunks){output.set(ch,pos);pos+=ch.length}return output;
}
G.RecettePDF={render,pdfBytes,priceCents,total,ttc,money,qty};
})(globalThis);
