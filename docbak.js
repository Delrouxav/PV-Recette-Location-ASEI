/* Sauvegarde individuelle chiffrée, séparée du classeur et de la sauvegarde complète. */
(function(G){
'use strict';
const FORMAT='ASEI-RECETTE-DOCUMENT-1',MAX=20*1024*1024;
const groups=['materiels','logiciels','prestations'];
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const bad=()=>{throw Error('Document .bak invalide ou incompatible.');};
const obj=x=>{if(!x||typeof x!=='object'||Array.isArray(x))bad();return x};
function text(x,max=65536,optional=false){if(x===undefined&&optional)return '';if(typeof x!=='string'||x.length>max)bad();return x;}
function date(x,optional=false){x=text(x,10,optional);if(x&&!/^\d{4}-\d{2}-\d{2}$/.test(x))bad();if(x&&(!Number.isFinite(Date.parse(x+'T00:00:00Z'))||new Date(x+'T00:00:00Z').toISOString().slice(0,10)!==x))bad();return x;}
function bool(x,optional=false){if(x===undefined&&optional)return false;if(typeof x!=='boolean')bad();return x;}
function array(x,max=10000){if(!Array.isArray(x)||x.length>max)bad();return x;}
function fields(x,names){obj(x);const out={};for(const k of names)if(own(x,k))out[k]=text(x[k]);return out;}
function scalar(x){if(typeof x==='string')return text(x,128);if(typeof x==='number'&&Number.isFinite(x))return x;if(x===null)return null;bad();}
function cleanLine(l){obj(l);const o=fields(l,['id','type','stockRef','model','designation','ref','maintenance']);
 for(const k of ['id','designation','ref'])if(!own(o,k))o[k]='';
 o.qty=scalar(l.qty);if(own(l,'price'))o.price=scalar(l.price);if(own(l,'reserve'))o.reserve=bool(l.reserve);
 return o;
}
function cleanSignature(s){obj(s);const name=text(s.name,4096),d=date(s.date),image=text(s.image,4*1024*1024);if(!name||!d||!/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$/.test(image))bad();return {name,date:d,image};}
function cleanReservation(r){obj(r);const out=fields(r,['asei','model','serial','ref','site']);if(!out.asei||!out.model)bad();if(own(r,'reservationDate'))out.reservationDate=date(r.reservationDate,true);return out;}
function cleanDoc(kind,d){
 if(!['pv','location'].includes(kind))bad();obj(d);const id=text(d.id,160);if(!id)bad();
 const site=fields(d.site,['id','code','name','address','cp','city','tel','fax','demandeur','directeur','ad']);
 for(const k of ['code','name','address','cp','city','tel','fax','demandeur','directeur'])if(!own(site,k))site[k]='';
 const nature=array(d.nature,3);if(nature.length!==3||nature.some(x=>typeof x!=='boolean'))bad();
 obj(d.items);const items={};for(const k of groups)items[k]=array(d.items[k]).map(cleanLine);
 obj(d.signatures);const signatures={};for(const k of (kind==='pv'?['spie','direction']:['direction']))if(own(d.signatures,k))signatures[k]=cleanSignature(d.signatures[k]);
 const reserved=array(d.reserved||[]).map(cleanReservation),confirmed=bool(d.confirmed,true);
 if((kind==='pv'&&(confirmed||reserved.length))||(!confirmed&&reserved.length))bad();
 const status=text(d.status,100);
 if(!['Brouillon','Envoyée','Validée','Matériel réservé','Réservation partielle','Signé'].includes(status))bad();
 if(status==='Signé'&&(kind!=='pv'||!signatures.spie||!signatures.direction))bad();
 const out={id,order:text(d.order,100),date:date(d.date),installDate:date(d.installDate),site,nature:[...nature],needs:text(d.needs),items,signatures,funding:text(d.funding,100,true),fundingText:text(d.fundingText,65536,true),status,reserved,confirmed};
 if(own(d,'stockInfo'))out.stockInfo=array(d.stockInfo).map(x=>{obj(x);return {asei:text(x.asei,200),model:text(x.model,1024),sortie:bool(x.sortie,true)}});
 return out;
}
function b64(a){let s='';for(let i=0;i<a.length;i+=0x8000)s+=String.fromCharCode(...a.subarray(i,i+0x8000));return btoa(s);}
const un64=s=>{if(typeof s!=='string'||s.length>MAX||!/^[A-Za-z0-9+/]+={0,2}$/.test(s)||s.length%4!==0)bad();return Uint8Array.from(atob(s),x=>x.charCodeAt(0));};
function password(pw){if(typeof pw!=='string'||pw.length<12)throw Error('Mot de passe : 12 caractères minimum.');}
async function key(pw,salt){password(pw);if(!G.crypto?.subtle)throw Error('Chiffrement indisponible sur cet appareil.');
 const base=await G.crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey']);
 return G.crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:310000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
const aad=new TextEncoder().encode(FORMAT);
async function encode(kind,doc,pw){
 password(pw);const d=cleanDoc(kind,doc),payload=new TextEncoder().encode(JSON.stringify({version:1,kind,document:d}));
 if(payload.length>MAX*0.7)throw Error('Document trop volumineux.');
 const salt=G.crypto.getRandomValues(new Uint8Array(16)),iv=G.crypto.getRandomValues(new Uint8Array(12)),k=await key(pw,salt);
 const cipher=new Uint8Array(await G.crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad},k,payload));
 const bytes=new TextEncoder().encode(JSON.stringify({format:FORMAT,salt:b64(salt),iv:b64(iv),cipher:b64(cipher)}));
 if(bytes.length>MAX)throw Error('Document trop volumineux.');return bytes;
}
async function decode(file,pw){
 password(pw);if(!file||file.size>MAX)throw Error('Fichier .bak trop volumineux.');
 let envelope;try{envelope=JSON.parse(await file.text())}catch{bad()}
 obj(envelope);if(envelope.format!==FORMAT)throw Error('Ce fichier n’est pas un document individuel .bak. Pour une sauvegarde complète .aseibak, utilise Fichiers et sauvegardes.');
 let salt,iv,cipher;try{salt=un64(envelope.salt);iv=un64(envelope.iv);cipher=un64(envelope.cipher);if(salt.length!==16||iv.length!==12||cipher.length<17)bad()}catch{bad()}
 const k=await key(pw,salt);let data;try{data=await G.crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:aad},k,cipher)}catch{throw Error('Mot de passe incorrect ou fichier altéré.')}
 let payload;try{payload=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data));}catch{bad()}
 obj(payload);if(payload.version!==1)bad();
 return {kind:payload.kind,document:cleanDoc(payload.kind,payload.document)};
}
const api={cleanDoc,encode,decode,FORMAT};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else G.RecetteDocBak=api;
})(typeof globalThis!=='undefined'?globalThis:this);
