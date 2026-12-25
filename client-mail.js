(function(g){
'use strict';
const DEFAULT_CC='xavier.delpratrouan@spie.com', MAX=20;
const normalize=x=>String(x??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const header=x=>normalize(x).replace(/[^a-z0-9]/g,'');
const value=x=>x==null?'':String(x.type==='s'?x.text:x.type==='e'?'':x.value??'').trim();
const validEmail=x=>typeof x==='string'&&x.length<=254&&/^[A-Za-z0-9_%+-]+(?:\.[A-Za-z0-9_%+-]+)*@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/.test(x)&&x.split('@')[0].length<=64;
const split=x=>String(x??'').trim().split(/[;,\s]+/).filter(Boolean);
const unique=a=>[...new Map(a.map(x=>[x.toLowerCase(),x])).values()];
function parseRecipients(x,required=true){
 const a=unique(split(x));
 if(required&&!a.length)throw Error('Choisis au moins un destinataire client.');
 if(a.length>MAX)throw Error('Maximum '+MAX+' adresses par champ.');
 if(a.some(x=>!validEmail(x)))throw Error('Une adresse mail est invalide. Sépare les adresses par un point-virgule.');
 return a;
}
function cleanDirectory(list){
 if(!Array.isArray(list))return [];
 const seen=new Set(),out=[];
 for(const raw of list.slice(0,100000)){
  if(!raw||!validEmail(raw.email))continue;
  const c={identifiant:String(raw.identifiant??'').slice(0,200),nom:String(raw.nom??'').slice(0,200),prenom:String(raw.prenom??'').slice(0,200),email:raw.email};
  const key=normalize([c.identifiant,c.nom,c.prenom,c.email].join('|'));
  if(!seen.has(key)){seen.add(key);out.push(c)}
 }
 return out;
}
async function readDirectory(bytes,E){
 const book=await E.Book.open(bytes), matches=[];
 for(const name of book.names()){
  const sh=await book.sheet(name);
  for(let r=1;r<=5;r++){
   const h=[1,2,3,4].map(c=>header(value(sh.val(r,c))));
   if(h[0]==='identifiant'&&h[1]==='nomdefamille'&&h[2]==='prenom'&&['emails','email','adresseemail','adressemail','courriel'].includes(h[3]))matches.push({sh,r});
  }
 }
 if(matches.length!==1)throw Error('Répertoire introuvable ou ambigu : colonnes A Identifiant, B Nom de famille, C Prénom, D E-mails attendues.');
 const {sh,r}=matches[0];let list=[],ignored=0,invalid=0;
 for(const n of [...sh.rows.keys()].sort((a,b)=>a-b)){
  if(n<=r)continue;
  const [identifiant,nom,prenom,emails]=[1,2,3,4].map(c=>value(sh.val(n,c)));
  if(!identifiant&&!nom&&!prenom&&!emails)continue;
  let all=split(emails),a=all.filter(validEmail);invalid+=all.length-a.length;
  if(!a.length){ignored++;continue}
  for(const email of a)list.push({identifiant,nom,prenom,email});
  if(list.length>100000)throw Error('Répertoire trop volumineux.');
 }
 const contacts=cleanDirectory(list);
 if(!contacts.length)throw Error('Aucune adresse mail valide dans le répertoire.');
 return {contacts,ignored,invalid};
}
function search(contacts,q,limit=30){
 const tokens=normalize(q).split(/\s+/).filter(Boolean);
 if(tokens.join('').length<2)return [];
 const results=[];
 for(const c of contacts){const hay=normalize([c.nom,c.prenom,c.identifiant,c.email].join(' '));if(tokens.every(t=>hay.includes(t))){results.push(c);if(results.length>=limit)break}}
 return results;
}
function draft(kind,d,to,cc=DEFAULT_CC){
 if(!['pv','location'].includes(kind))throw Error('Type de document inconnu.');
 const label=kind==='pv'?'PV de recette':'Demande de location',order=String(d.order??'').replace(/[\r\n\x00-\x1f]/g,' ').trim().slice(0,100);
 const recipients=parseRecipients(to),keys=new Set(recipients.map(e=>e.toLowerCase()));
 return {to:recipients,cc:parseRecipients(cc,false).filter(e=>!keys.has(e.toLowerCase())),subject:label+' – '+order,body:'Bonjour,\n\nVeuillez trouver en pièce jointe '+(kind==='pv'?'le PV de recette':'la fiche de demande de location')+' concernant la commande '+order+'.\n\nCordialement,\nXavier'};
}
function outlookUrl(d){
 // Outlook Web peut afficher littéralement les espaces encodés en « + » par URLSearchParams.
 // Utiliser l'encodage URI (%20) pour chaque valeur, y compris les délimiteurs et les accents.
 const fields={to:d.to.join(';'),cc:d.cc.join(';'),subject:d.subject,body:d.body};
 const query=Object.entries(fields).map(([k,v])=>k+'='+encodeURIComponent(v)).join('&');
 return 'https://outlook.office.com/mail/deeplink/compose?'+query;
}
const api={DEFAULT_CC,MAX,validEmail,parseRecipients,cleanDirectory,readDirectory,search,draft,outlookUrl};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else g.RecetteClientMail=api;
})(globalThis);
