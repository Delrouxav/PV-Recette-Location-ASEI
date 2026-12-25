(function(){
'use strict';
const E=ASEIEngine,P=RecettePDF,D=RecetteDocBak,U=RecetteClientMail,$=id=>document.getElementById(id),uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2),copy=x=>JSON.parse(JSON.stringify(x));
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>{let d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const fmtDate=x=>/^\d{4}-\d{2}-\d{2}$/.test(x||'')?x.split('-').reverse().join('/'):x||'';
const native=!!window.NativeRecette,kindLabel={materiels:'Matériels',logiciels:'Logiciels',prestations:'Prestations'};
const initial=()=>({version:1,catalog:{materiels:[],logiciels:[],prestations:[],sites:[]},requests:[],pvs:[],recipient:'xavier.delpratrouan@spie.com',clientContacts:[],clientDirectoryName:'',catalogName:'',addressName:'',stockName:'',stockBytes:null,revision:0,history:[]});
let state=initial(),db,stock=null,folder=null,backupFolder=null,tab='location',active=null,pvActive=null,plan=null,planRev=-1,busy=false,search='',catKind='materiels',pendingNative=null,toastTimer,dialog=$('dialog');
function msg(s,err=false){let e=$('toast');e.textContent=s;e.hidden=false;e.style.background=err?'#8f2540':'#17394b';clearTimeout(toastTimer);toastTimer=setTimeout(()=>e.hidden=true,8500);}
function warn(s){msg(s,true)}
function problem(e){warn(e?.message||String(e));console.error(e)}
function idb(){return new Promise((ok,no)=>{const r=indexedDB.open('ASEI-PV-Recette-Location-v100',1);r.onupgradeneeded=()=>r.result.createObjectStore('work');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}
function read(key){return new Promise((ok,no)=>{const r=db.transaction('work').objectStore('work').get(key);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}
function write(key,val){return new Promise((ok,no)=>{const t=db.transaction('work','readwrite');t.objectStore('work').put(val,key);t.oncomplete=ok;t.onerror=()=>no(t.error);t.onabort=()=>no(t.error||Error('Enregistrement annulé'))})}
let revisionQueue=Promise.resolve();
function persist(){
 revisionQueue=revisionQueue.catch(()=>{}).then(()=>new Promise((resolve,reject)=>{
  const snap=globalThis.structuredClone?structuredClone(state):state;
  const t=db.transaction('work','readwrite'),o=t.objectStore('work'),r=o.get('state');let conflict=false;
  r.onsuccess=()=>{const last=r.result?.revision||0;if(last!==snap.revision){conflict=true;t.abort();return;}snap.revision=last+1;o.put(snap,'state')};
  t.oncomplete=()=>{state.revision=snap.revision;resolve()};t.onabort=()=>reject(Error(conflict?'Les données ont été modifiées dans une autre fenêtre. Ferme cette fenêtre et recharge l’application.':'Sauvegarde locale annulée.'));t.onerror=()=>reject(t.error||Error('Sauvegarde impossible'));
 }));
 return revisionQueue;
}
// Changement après une modification : une seule capture de l'état est sauvegardée à la fois.
let delayed=null;
function schedule(){clearTimeout(delayed);delayed=setTimeout(()=>{delayed=null;persist().catch(problem)},300)}
async function flush(){if(delayed){clearTimeout(delayed);delayed=null;await persist()}else await revisionQueue;}
function log(text){state.history.unshift({at:new Date().toISOString(),text});state.history=state.history.slice(0,200)}
function items(){return {materiels:[],logiciels:[],prestations:[]}}
function blankSite(){return {code:'',name:'',address:'',cp:'',city:'',tel:'',fax:'',demandeur:'',directeur:''}}
function newDoc(){return {id:uid(),order:'',date:today(),installDate:today(),site:blankSite(),nature:[true,false,false],needs:'',items:items(),signatures:{},funding:'',fundingText:'',status:'Brouillon',reserved:[],confirmed:false}}
function current(){return (tab==='pv'?state.pvs.find(x=>x.id===pvActive):state.requests.find(x=>x.id===active))||null}
function lock(d){return tab==='location'&&(d.confirmed||d.reserved.length>0)}
function invalidate(d){if(Object.keys(d.signatures||{}).length)d.signatures={};if(tab==='pv')d.status='Brouillon';plan=null;}
function touch(d){invalidate(d);schedule();if(tab==='location'&&$('reservationSection')){$('reservationSection').outerHTML=reserveSection(d);bindReservation(d)}}
function newRequest(){if(busy)return;let d=newDoc();state.requests.unshift(d);active=d.id;search='';plan=null;render();schedule()}
const html=(s)=>{$('main').innerHTML=s};
const button=(txt,id,cls='',disable=false)=>'<button type="button" class="'+cls+'" id="'+id+'" '+(disable?'disabled':'')+'>'+esc(txt)+'</button>';
const input=(label,key,val,type='text',extra='')=>'<label>'+esc(label)+'<input data-field="'+key+'" type="'+type+'" value="'+esc(val)+'" '+extra+'></label>';
const select=(label,key,val,opts,extra='')=>'<label>'+esc(label)+'<select data-field="'+key+'" '+extra+'>'+opts.map(([v,t])=>'<option value="'+esc(v)+'" '+(String(v)===String(val)?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>';
const area=(label,key,val,extra='')=>'<label>'+esc(label)+'<textarea data-field="'+key+'" '+extra+'>'+esc(val)+'</textarea></label>';
const on=(id,fn)=>{let a=$(id);if(a)a.addEventListener('click',()=>{try{Promise.resolve(fn()).catch(problem)}catch(e){problem(e)}})};
function bind(selector,fn,event='change'){document.querySelectorAll(selector).forEach(el=>el.addEventListener(event,()=>{try{Promise.resolve(fn(el)).catch(problem)}catch(e){problem(e)}}))}
function setTab(t){tab=t;search='';plan=null;render()}
function nav(){let links=[['location','Demandes de location'],['pv','PV de recette'],['sites','Établissements'],['catalog','Catalogues'],['files','Fichiers et sauvegardes']];$('nav').innerHTML=links.map(([k,t])=>'<button data-tab="'+k+'" '+(k===tab?'class="active" aria-current="page"':'')+'>'+t+'</button>').join('');bind('[data-tab]',el=>setTab(el.dataset.tab),'click')}
function render(){nav();if(tab==='location'||tab==='pv')renderDocs();else if(tab==='sites')renderSites();else if(tab==='catalog')renderCatalog();else renderFiles()}
function modal(markup,setup){$('dialogBody').innerHTML=markup;if(!dialog.open)dialog.showModal();on('modalClose',()=>dialog.close());if(setup)setup()}
function available(){return stock?E.recetteStock(stock).filter(x=>x.free):[]}
function stockNotice(){return stock?'<span class="badge ok">'+available().length+' matériels libres</span> <small>'+esc(state.stockName)+'</small>':'<span class="badge warn">Classeur général non chargé</span>'}

function pvHasSignature(d){return d.status==='Signé'||Object.keys(d.signatures||{}).length>0}
function pvCoordinates(d){return E.recetteSiteCoordinates(state.catalog.sites,d.site)}
function pvCoordinatesNotice(d){
 const result=pvCoordinates(d),incomplete=['address','cp','city'].some(k=>!E.normalize(d.site[k]));
 let notes=[];
 if(result.codeMismatch)notes.push('Correspondance par nom exact : le code du répertoire '+result.match.code+' diffère du code de la commande '+d.site.code+'. Le code de la commande est conservé. Vérifie le site.');
 else if(result.nameMismatch)notes.push('Correspondance par code : le nom du répertoire (« '+result.match.name+' ») diffère de celui de la commande. Vérifie le site.');
 if(incomplete&&result.issue)notes.push(result.issue==='missing'?'Adresse non trouvée : sélectionne le bon établissement ou importe le répertoire des adresses dans Fichiers et sauvegardes.':result.issue==='address-conflict'?'Les coordonnées saisies diffèrent du répertoire. Vérifie-les manuellement.':'Plusieurs correspondances ou codes contradictoires : choisis le bon établissement manuellement.');
 else if(result.changed.length){
  notes.push(pvHasSignature(d)?'Des coordonnées peuvent être complétées depuis le répertoire. Ce PV contient une signature : toute modification nécessitera une nouvelle signature.':'Des coordonnées manquantes sont disponibles dans le répertoire.');
 }else if(incomplete)notes.push('Adresse incomplète dans le répertoire : vérifie ou complète les champs manuellement.');
 if(!notes.length)return '';
 return '<div class="notice warn">'+notes.map(n=>'<p>'+esc(n)+'</p>').join('')+(result.changed.length?button('Compléter les coordonnées','pvFillAddress'):'')+'</div>';
}
function applyPVCoordinates(d,explicit=false){
 const result=pvCoordinates(d);
 if(!result.changed.length)return false;
 const signed=pvHasSignature(d);
 if(signed&&(!explicit||!confirm('Compléter les coordonnées de ce PV signé ? Ses signatures seront effacées et devront être refaites.')))return false;
 d.site={...d.site,...result.site};
 if(signed){d.signatures={};d.status='Brouillon';}
 schedule();return true;
}
function openExistingPV(d){
 if(busy)return;
 applyPVCoordinates(d,false);
 pvActive=d.id;if(tab==='pv')render();else setTab('pv');
}
function renderDocs(){
 const isPV=tab==='pv',list=isPV?state.pvs:state.requests,d=current(),q=search.toLowerCase(),visible=list.filter(x=>[x.order,x.site.name,x.status].join(' ').toLowerCase().includes(q));
 let top='<div class="row between"><div><h2>'+(isPV?'PV de recette':'Demandes de location')+'</h2><p class="muted">'+(isPV?'Préparer et signer le procès-verbal à partir d’une commande.':'Préparer la demande, suivre sa validation et réserver le stock.')+'</p></div>'+button(isPV?'Créer un PV':'Nouvelle demande','newDoc','primary')+'</div>';
 top+='<section class="card"><div class="row between"><h3>Commandes '+(isPV?'et PV':'enregistrées')+'</h3>'+stockNotice()+'</div><div class="grid"><label>Recherche<input id="docSearch" value="'+esc(search)+'" placeholder="Commande, établissement, statut"></label><label>'+(isPV?'PV enregistré':'Demande enregistrée')+'<select id="docSelect"><option value="">Choisir…</option>'+visible.map(x=>'<option value="'+esc(x.id)+'" '+(d?.id===x.id?'selected':'')+'>'+esc((x.order||'Sans référence')+' · '+(x.site.name||'Sans établissement')+' · '+x.status)+'</option>').join('')+'</select></label></div>';
 if(isPV)top+='<div class="row align-end"><label style="flex:1">Numéro de commande dans le classeur général<input id="lookupOrder" placeholder="Ex. AF-27-001"></label>'+button('Rechercher et préparer','lookup','primary')+'</div>';
 top+='<div class="row" style="margin-top:12px">'+button('Ouvrir un document (.bak)','openDocBak')+'<input id="docBakFile" type="file" accept=".bak,application/octet-stream" hidden></div></section>';
 if(!d){html(top+'<div class="notice">'+(isPV?'Choisis un PV, recherche une commande ou ouvre un fichier .bak.':'Crée une demande de location ou ouvre un fichier .bak.')+'</div>');bindDocTop(isPV);return}
 const frozen=lock(d),dis=frozen?'disabled':'',siteOpts=[['','Sélectionner un établissement…'],...state.catalog.sites.map(s=>[s.id,s.code+' — '+s.name+(s.city?' · '+s.city:'')])];
 const siteSelected=d.site.id||'';
 let form='<section class="card"><div class="row between"><h3>'+esc(d.order||'Nouvelle commande')+'</h3><span class="badge '+(d.confirmed||d.status==='Signé'?'ok':'')+'">'+esc(d.status)+'</span></div>';
 if(frozen)form+='<div class="notice">Demande validée : les quantités demandées restent verrouillées. En cas de manque, complète la réservation dans le suivi interne.</div>';
 if(isPV&&d.stockInfo?.length)form+='<div class="notice warn">La sortie de stock correspond à la réservation. Vérifie les quantités réellement installées et la date d’installation avant signature.</div>';
 if(isPV)form+=pvCoordinatesNotice(d);

 form+='<div class="grid">'+input('Référence SPIE / commande','order',d.order,'text',dis+' maxlength="100" placeholder="AF-27-001"')+input(isPV?'Date de fin d’installation':'Date de la demande',isPV?'installDate':'date',isPV?d.installDate:d.date,'date',dis)+select('Établissement (répertoire local)','siteid',siteSelected,siteOpts,dis)+'<div></div>'+input('Code établissement','site.code',d.site.code,'text',dis)+input('Nom de l’établissement','site.name',d.site.name,'text',dis)+'<div class="wide">'+input('Adresse','site.address',d.site.address,'text',dis)+'</div>'+input('Code postal','site.cp',d.site.cp,'text',dis)+input('Ville','site.city',d.site.city,'text',dis)+input('Demandeur','site.demandeur',d.site.demandeur,'text',dis)+input('Téléphone','site.tel',d.site.tel,'tel',dis)+input('Directeur d’établissement','site.directeur',d.site.directeur,'text',dis)+input('Fax','site.fax',d.site.fax,'tel',dis)+'</div>';
 form+='<h3 style="margin-top:16px">Nature de la demande</h3>'+['Nouveau matériel','Remplacement d’un matériel en fin de location','Remplacement d’un matériel hors location'].map((l,i)=>'<label class="check"><input type="checkbox" data-nature="'+i+'" '+(d.nature[i]?'checked':'')+' '+dis+'>'+l+'</label>').join('')+area('Expression des besoins','needs',d.needs,dis+' maxlength="3000"')+'</section>';
 for(let k of Object.keys(kindLabel))form+=lineSection(d,k,isPV,frozen);
 if(!isPV)form+='<section class="card"><h3>Cadre réservé à l’établissement</h3>'+select('Financement (à compléter par l’établissement)','funding',d.funding,[['','Non renseigné'],['covered','Couvert par la ligne budgétaire'],['over','Dépasse le montant budgétaire']],dis)+area('Explication du financement','fundingText',d.fundingText,dis)+'</section>';
 form+=signatureSection(d,isPV,frozen);
 form+='<section class="card"><h3>Document PDF</h3><p class="muted">Le document client est un PDF, distinct du fichier de travail .bak. Le suivi interne et les numéros ASEI ne figurent pas sur le document client.</p><div class="row">'+button('Afficher l’aperçu PDF','preview','primary')+button(isPV?'Exporter le PV en PDF':'Exporter la demande en PDF','directPDF')+button('Envoyer au client','clientMail','primary')+(isPV?'':button('Marquer envoyée','sent','',frozen))+'</div></section>';
 form+='<section class="card"><h3>Fichier de travail individuel (.bak)</h3><p class="muted">Conserve ce document, ses données et ses signatures dans un fichier chiffré réouvrable sur un autre appareil. Aucun autre document ni classeur n’est inclus.</p><p id="docBackupFolderStatus">Chargement…</p><div class="row">'+button(isPV?'Enregistrer ce PV (.bak)':'Enregistrer cette demande (.bak)','saveDocBak','primary')+button('Choisir le dossier des sauvegardes','docBackupPick')+'</div></section>';
 if(!isPV)form+=reserveSection(d);
 form+='<section class="card"><div class="row between">'+button('Enregistrer localement','saveDoc','primary')+button('Supprimer ce brouillon','deleteDoc','danger',frozen||d.status==='Signé')+'</div></section>';
 html(top+form);bindDocTop(isPV);bindDoc(d,isPV,frozen);updateFolder();
}
function bindDocTop(isPV){bindOpenDocBak();on('newDoc',()=>{if(busy)return;if(!isPV)newRequest();else{let d=newDoc();state.pvs.unshift(d);pvActive=d.id;render();schedule()}});bind('#docSearch',el=>{search=el.value;render()});bind('#docSelect',el=>{if(isPV){let d=state.pvs.find(x=>x.id===el.value);if(d){openExistingPV(d);return}pvActive=el.value}else active=el.value;plan=null;render()});on('lookup',()=>lookupPV($('lookupOrder').value));}
function lineSection(d,k,isPV,frozen){
 let opts=state.catalog[k],lines=d.items[k],dis=frozen?'disabled':'';
 let h='<section class="card"><h3>'+kindLabel[k]+'</h3>';
 if(!frozen)h+='<div class="add-row"><select id="add-'+k+'" aria-label="Choisir '+kindLabel[k]+'"><option value="">Choisir dans le catalogue…</option>'+opts.map(x=>'<option value="'+esc(x.id)+'">'+esc((x.designation||x.ref||'Sans désignation')+(x.model?' · '+x.model:'')+(x.ref?' · '+x.ref:''))+'</option>').join('')+'</select><button data-add="'+k+'" class="primary">Ajouter</button><button data-manual="'+k+'">Ligne libre</button></div>';
 if(!lines.length)h+='<p class="muted">Aucune ligne.</p>';
 lines.forEach((l,i)=>{
  let pre=k+'|'+i+'|',line=(lab,key,val,type='text',extra='')=>'<label>'+esc(lab)+'<input data-line="'+pre+key+'" value="'+esc(val)+'" type="'+type+'" '+dis+' '+extra+'></label>';
  h+='<div class="line"><label class="designation">Désignation<textarea data-line="'+pre+'designation" '+dis+' rows="2">'+esc(l.designation)+'</textarea></label>'+line('Référence catalogue','ref',l.ref)+line('Quantité','qty',l.qty,'number','min="1" max="5000" step="1"');
  if(!isPV){if(k==='materiels')h+='<div class="model">'+line('Modèle exact dans le stock','model',l.model)+'<small>Recherche stricte sur la colonne E du classeur général.</small></div>'+line('Maintenance','maintenance',l.maintenance);h+=line('Prix unitaire HT / trimestre','price',l.price??'','number','min="0" step="0.01"');}
  if(!isPV&&k==='materiels')h+='<label class="check wide"><input type="checkbox" data-line="'+pre+'reserve" '+(l.reserve?'checked':'')+' '+dis+'>Réserver dans le stock (numéros ASEI)</label>';
  h+='<div class="actions"><small data-line-total="'+pre+'">'+(!isPV?(l.price===null||l.price===''?'Tarif à compléter':(()=>{try{return P.money(P.total([l]))+' HT'}catch{return 'Quantité ou tarif invalide'}})()):'')+'</small>'+(!frozen?'<button class="danger" data-remove="'+k+'|'+i+'">Retirer</button>':'')+'</div></div>';
 });
 if(!isPV&&k==='logiciels'&&!frozen)h+=button('Proposer les 5 licences pour les ordinateurs','licenses');
 if(!isPV){try{let sum=P.total(lines);h+='<div class="totals" data-section-total="'+k+'">Total trimestriel HT <span>'+P.money(sum)+'</span> TTC <span>'+P.money(P.ttc(sum))+'</span></div>'}catch{h+='<p class="notice warn" data-section-total="'+k+'">Complète les tarifs et les quantités avant de générer le document.</p>'}}
 return h+'</section>';
}
function signatureSection(d,isPV,frozen){
 let h='<section class="card"><h3>Validation et signatures</h3><p class="muted">'+(isPV?'Faire signer l’intervenant SPIE et le représentant de l’établissement.':'Le cadre de signature peut rester vide pour une demande à faire signer.')+'</p><div class="split">';
 for(const [key,lab] of (isPV?[['spie','Intervenant SPIE ICS'],['direction','Direction de l’établissement']]:[['direction','Direction de l’établissement']])){let s=d.signatures?.[key];h+='<div><h4>'+lab+'</h4>'+ (s?'<small>'+esc(s.name+' · '+fmtDate(s.date))+'</small><img class="sig-preview" src="'+esc(s.image)+'" alt="Signature enregistrée">':'<p class="muted">Non signé</p>')+'<div class="row"><button data-sign="'+key+'" '+(frozen?'disabled':'')+'>'+(s?'Modifier / signer':'Signer')+'</button>'+(s&&!frozen?'<button data-clearsign="'+key+'" class="danger">Effacer</button>':'')+'</div></div>'}
 return h+'</div></section>';
}
function pendingGroups(d){return E.recetteOutstanding(d.items.materiels,d.reserved||[])}
const numPending=d=>pendingGroups(d).reduce((n,g)=>n+g.qty,0);
function reservationContext(d){return {order:d.order,code:d.site.code,existing:d.reserved||[]}}
function buildPlan(d){validateDoc(d);if(!stock)throw Error('Importe le classeur général.');plan=E.recettePlan(stock,d.items.materiels,reservationContext(d));planRev=state.stockName;}
function reserveSection(d){
 let h='<section class="card" id="reservationSection"><h3>Suivi interne · réservation</h3><p class="muted">Réservation dans une nouvelle copie du classeur, date de sortie (date du jour de réservation) en colonne K. Priorité aux lots de numéros consécutifs puis à l’ancienneté. Les quantités manquantes restent à réserver.</p>'+stockNotice();
 let outstanding=[],planningError='';
 try{outstanding=pendingGroups(d)}catch(e){planningError=e.message;if(d.confirmed||d.validating)h+='<div class="notice warn">'+esc(e.message)+'</div>'}
 const remaining=outstanding.reduce((a,g)=>a+g.qty,0),requested=outstanding.reduce((a,g)=>a+g.requested,0),hasMaterials=d.items.materiels.some(x=>x.reserve);
 const showPlan=()=>{
  if(!plan)return '';
  const count=plan.reduce((a,g)=>a+g.selected.length,0),missing=plan.reduce((a,g)=>a+g.missing,0);
  return planMarkup(plan)+'<div class="notice '+(missing?'warn':'ok')+'"><strong>'+count+' à réserver · '+missing+' manquant(s)</strong><br>'+(count===0?'Aucun matériel disponible. Aucune modification du classeur.':missing?'Réservation partielle possible : le reliquat sera conservé.':'Tous les matériels restants sont disponibles.')+'</div>'+button(missing?'Réserver uniquement le disponible':'Confirmer la réservation','confirmReservation','primary',!count);
 };
 if(d.confirmed){
  if(planningError)return h+'</section>';
  h+='<div class="notice '+(remaining?'warn':'ok')+'">'+(remaining?'Réservation partielle':'Demande validée')+' · '+d.reserved.length+'/'+requested+' matériels réservés'+(remaining?' · '+remaining+' à réserver':'')+'.</div>';
  if(remaining)h+='<ul>'+outstanding.filter(g=>g.qty).map(g=>'<li>'+esc(g.designation)+' : '+g.qty+' restant(s)</li>').join('')+'</ul><div class="row">'+button('Rechercher le matériel restant','plan','primary',!stock)+'</div>'+showPlan();
  if(d.reserved.length)h+='<div class="scroll"><table><thead><tr><th>ASEI</th><th>Modèle</th><th>Service TAG</th><th>Date de réservation</th></tr></thead><tbody>'+d.reserved.map(x=>'<tr><td>'+esc(x.asei)+'</td><td>'+esc(x.model)+'</td><td>'+esc(x.serial)+'</td><td>'+esc(fmtDate(x.reservationDate)||'Non renseignée (ancienne version)')+'</td></tr>').join('')+'</tbody></table></div><div class="row">'+button('Exporter les lignes réservées','exportLines','primary')+button('Préparer le mail de réservation','mail')+button('Exporter le classeur actuel','exportStock')+'</div>';
  h+=button('Créer / ouvrir le PV de recette','makePV','primary');
 }else{
  h+='<label class="check"><input type="checkbox" id="validated" '+(d.validating?'checked':'')+'> Demande validée (interne)</label>';
  if(d.validating){if(hasMaterials)h+='<div class="row">'+button('Rechercher les matériels disponibles','plan','primary',!stock||!!planningError)+'</div>'+showPlan();else h+='<p class="muted">Aucune ligne à réserver. Valide sans modifier le classeur.</p>'+button('Valider sans réservation','noReservation','primary')}
 }
 return h+'</section>';
}
function planMarkup(groups){if(!groups.length)return '<p>Aucun matériel numéroté à réserver.</p>';return groups.map((g,i)=>'<div class="notice '+(g.missing?'warn':'')+'"><strong>'+esc(g.designation)+'</strong> · '+g.selected.length+'/'+g.qty+' disponible(s)'+(g.already?' · '+g.already+' déjà réservé(s)':'')+(g.missing?' · '+g.missing+' manquant(s)':'')+(g.selected.length?'<div class="scroll"><table><thead><tr><th>Numéro ASEI choisi</th><th>Entrée</th><th>Service TAG</th></tr></thead><tbody>'+g.selected.map((x,j)=>'<tr><td><select data-pick="'+i+'|'+j+'">'+g.pool.map(a=>'<option value="'+esc(a.key)+'" '+(x.key===a.key?'selected':'')+'>'+esc(a.asei)+'</option>').join('')+'</select></td><td>'+esc(x.entryDate)+'</td><td>'+esc(x.serial)+'</td></tr>').join('')+'</tbody></table></div>':'<p>Aucun matériel libre pour ce modèle.</p>')+'</div>').join('')}
function validateDoc(d){if(!d.order.trim()||!d.site.code.trim()||!d.site.name.trim())throw Error('Renseigne la commande, le code et le nom de l’établissement.');if(!d.date&&tab!=='pv'||tab==='pv'&&!d.installDate)throw Error('Renseigne la date.');if(!Object.values(d.items).flat().length)throw Error('Ajoute au moins une ligne de matériel, logiciel ou prestation.');for(let l of Object.values(d.items).flat()){P.qty(l.qty);if(!l.designation.trim())throw Error('Une désignation est vide.');}}
function bindDoc(d,isPV,frozen){
 bind('[data-field]',el=>{if(frozen||busy)return;let k=el.dataset.field,v=el.value;
  if(k==='siteid'){let s=state.catalog.sites.find(x=>x.id===v);if(s){d.site=copy(s);if(!d.order)d.order=s.code.toUpperCase()+'-'+String(new Date().getFullYear()).slice(-2)+'-';}else d.site.id='';touch(d);render();return}
  if(k.startsWith('site.')){let f=k.slice(5);d.site[f]=f==='code'?v.trim().toUpperCase():v;if(f==='code')el.value=d.site[f]}else{d[k]=k==='order'?v.trim().toUpperCase():v;if(k==='order')el.value=d[k]}touch(d);
 });
 bind('[data-nature]',el=>{if(busy)return;d.nature[+el.dataset.nature]=el.checked;touch(d)});
 bind('[data-line]',el=>{if(busy)return;let [k,i,key]=el.dataset.line.split('|');let v=el.type==='checkbox'?el.checked:el.value;if(key==='price'&&v==='')v=null;d.items[k][+i][key]=v;touch(d);if(!isPV&&['qty','price'].includes(key)){const l=d.items[k][+i],lt=document.querySelector('[data-line-total="'+k+'|'+i+'|"]'),total=document.querySelector('[data-section-total="'+k+'"]');try{if(lt)lt.textContent=P.money(P.total([l]))+' HT'}catch{if(lt)lt.textContent='Tarif ou quantité à vérifier'}try{const sum=P.total(d.items[k]);if(total){total.className='totals';total.innerHTML='Total trimestriel HT <span>'+P.money(sum)+'</span> TTC <span>'+P.money(P.ttc(sum))+'</span>'}}catch{if(total){total.className='notice warn';total.textContent='Vérifie les tarifs et les quantités.'}}}});
 for(let attr of ['add','manual'])bind('[data-'+attr+']',el=>{if(busy)return;let k=el.dataset[attr],item=attr==='add'?state.catalog[k].find(x=>x.id===$('add-'+k).value):{designation:'',ref:'',price:null,model:'',maintenance:''};if(!item)throw Error('Choisis une ligne du catalogue.');let l={...copy(item),id:uid(),qty:1,reserve:k==='materiels'&&!isPV&&!!item.model};d.items[k].push(l);touch(d);render()},'click');
 bind('[data-remove]',el=>{if(busy)return;let [k,i]=el.dataset.remove.split('|');d.items[k].splice(+i,1);touch(d);render()},'click');
 on('licenses',()=>{let n=d.items.materiels.filter(x=>/^(ordinateur|portable)$/i.test(x.type||'')).reduce((a,l)=>a+P.qty(l.qty),0);if(!n)throw Error('Aucun ordinateur ou portable reconnu dans le catalogue.');if(!state.catalog.logiciels.length)throw Error('Importe le catalogue logiciels.');if(!confirm('Proposer les licences pour '+n+' ordinateurs ? Les lignes présentes ne sont pas dupliquées.'))return;for(let x of state.catalog.logiciels){if(!d.items.logiciels.some(l=>E.normalize(l.ref)===E.normalize(x.ref)))d.items.logiciels.push({...copy(x),id:uid(),qty:n})}touch(d);render()});
 bind('[data-sign]',el=>{if(!busy)sign(d,el.dataset.sign)},'click');
 bind('[data-clearsign]',el=>{if(busy)return;if(confirm('Effacer cette signature ?')){delete d.signatures[el.dataset.clearsign];if(isPV)d.status='Brouillon';schedule();render()}},'click');
 if(isPV)on('pvFillAddress',()=>{if(busy)return;if(applyPVCoordinates(d,true)){render();msg('Coordonnées complétées. Vérifie le site avant signature.')}});
 on('preview',()=>action(()=>preview(d,isPV?'pv':'location')));
 on('directPDF',()=>action(()=>directPDF(d,isPV?'pv':'location')));
 on('clientMail',()=>clientMail(d,isPV?'pv':'location'));
 on('saveDocBak',()=>passwordDialog('Enregistrer le document individuel (.bak)',pw=>action(()=>backupIndividual(d,isPV?'pv':'location',pw))));
 on('docBackupPick',()=>chooseFolder(true));
 on('saveDoc',async()=>{await flush();await persist();msg('Données conservées localement.');render()});
 on('deleteDoc',async()=>{if(busy)return;if(!confirm('Supprimer ce brouillon local ?'))return;let a=isPV?state.pvs:state.requests;a.splice(a.indexOf(d),1);if(isPV)pvActive=null;else active=null;await persist();render()});
 on('sent',async()=>{validateDoc(d);d.status='Envoyée';await flush();await persist();render()});
 bindReservation(d);
}
function bindReservation(d){
 bind('#validated',el=>{d.validating=el.checked;plan=null;if(el.checked&&stock&&d.items.materiels.some(x=>x.reserve)){try{buildPlan(d)}catch(e){warn(e.message)}}schedule();render()});
 on('plan',()=>{plan=null;try{buildPlan(d)}finally{render()}});
 bind('[data-pick]',el=>{let [i,j]=el.dataset.pick.split('|').map(Number),g=plan[i],key=el.value;if(plan.some((a,k)=>a.selected.some((x,l)=>x.key===key&&(k!==i||l!==j)))){render();warn('Ce numéro ASEI est déjà sélectionné.');return}g.selected[j]=g.pool.find(x=>x.key===key);render()});
 on('confirmReservation',()=>reserve(d));
 on('noReservation',()=>validateWithoutStock(d));
 on('makePV',()=>createPV(d.order,d));
 on('exportStock',()=>action(async()=>{if(!state.stockBytes)throw Error('Classeur absent.');await exportFile('Gestion_STOCK_ASEI_'+safe(d.order)+'_COPIE.xlsx',new Uint8Array(state.stockBytes),XLSX)}));
 on('exportLines',()=>exportLines(d));on('mail',()=>mail(d));
}
async function validateWithoutStock(d){validateDoc(d);if(d.items.materiels.some(x=>x.reserve))throw Error('Des matériels sont à réserver.');if(!confirm('Confirmer la demande validée sans matériel numéroté à réserver ?'))return;await flush();d.confirmed=true;d.validating=false;d.status='Validée';log('Demande validée sans réservation : '+d.order);await persist();render()}
async function reserve(d){return action(async()=>{
 validateDoc(d);if((!d.validating&&!d.confirmed)||!plan||planRev!==state.stockName||!numPending(d))throw Error('Actualise l’aperçu de réservation.');
 const selected=copy(plan),count=selected.reduce((a,g)=>a+g.selected.length,0),missing=selected.reduce((a,g)=>a+g.missing,0),date=today(),snapshot=JSON.stringify(d),source=state.stockBytes,sourceName=state.stockName;
 if(!count)throw Error('Aucun matériel disponible. Le classeur reste intact.');
 if(!confirm((missing?'Réservation PARTIELLE : ':'')+'Réserver '+count+' matériel(s) pour '+d.order+' le '+fmtDate(date)+' ?'+(missing?' '+missing+' matériel(s) resteront à réserver.':'')+' La colonne K sera renseignée. L’original ne sera pas modifié. Utilise ensuite cette nouvelle copie du classeur sur tous tes appareils.'))return;
 await flush();
 if(JSON.stringify(d)!==snapshot||state.stockBytes!==source||state.stockName!==sourceName)throw Error('La demande ou le classeur a changé. Actualise l’aperçu.');
 const existing=copy(d.reserved);
 let result=await E.recetteReserve(new Uint8Array(state.stockBytes),d.site.code,d.order,selected,{date,lines:d.items.materiels,existing,allowPartial:missing>0});
 let reopened=await E.generalRead(result.bytes),reserved=E.recetteCommand(reopened,d.order),newIds=new Set(result.ids.map(E.aseiKey));
 if(JSON.stringify(d)!==snapshot||state.stockBytes!==source||state.stockName!==sourceName)throw Error('La demande ou le classeur a changé. Aucune réservation enregistrée.');
 if(reserved.length!==existing.length+count||reserved.filter(x=>newIds.has(x.key)).length!==count||reserved.some(x=>newIds.has(x.key)&&E.dateDisplay(reopened.sheet.val(x.row,11),reopened.book.date1904)!==fmtDate(date)))throw Error('Contrôle de la réservation échoué.');
 let name='Gestion_STOCK_ASEI_'+safe(d.order)+'_RESERVATION_'+stamp()+'.xlsx';
 const old={stockBytes:state.stockBytes,stockName:state.stockName,status:d.status,confirmed:d.confirmed,reserved:d.reserved,validating:d.validating,history:state.history.slice()};
 try{
  state.stockBytes=result.bytes;state.stockName=name;d.status=result.missing?'Réservation partielle':'Matériel réservé';d.confirmed=true;d.validating=false;
  d.reserved=reserved.map(x=>{const previous=existing.find(r=>E.aseiKey(r.asei)===x.key);return previous||{asei:x.asei,model:x.model,serial:x.serial,ref:x.ref,site:x.site,reservationDate:date}});
  log('Réservation '+d.order+' : '+count+' nouveau(x) matériel(s), '+result.missing+' restant(s)');await persist();
 }catch(e){state.stockBytes=old.stockBytes;state.stockName=old.stockName;state.history=old.history;Object.assign(d,{status:old.status,confirmed:old.confirmed,reserved:old.reserved,validating:old.validating});throw e}
 stock=reopened;plan=null;render();
 try{await exportFile(name,result.bytes,XLSX)}catch(e){warn('Réservation conservée localement. Copie externe non confirmée : '+e.message+'. Utilise Exporter le classeur actuel.');return}
 msg(result.missing?'Réservation partielle enregistrée : '+result.missing+' restant(s) à réserver.':'Réservation complète enregistrée. Exporte les lignes réservées puis prépare le mail.');});
}
function lookupPV(order){order=String(order).trim().toUpperCase();if(!order)throw Error('Renseigne le numéro de commande.');let d=state.requests.find(x=>E.normalize(x.order)===E.normalize(order));return createPV(order,d)}
async function createPV(order,request){
 if(busy)return;let existing=state.pvs.find(x=>E.normalize(x.order)===E.normalize(order));if(existing){openExistingPV(existing);return}
 if(request?.confirmed&&request.reserved.length){if(!stock)throw Error('Importe la dernière copie du classeur pour préparer le PV de cette réservation.');E.recetteCheckExisting(stock,request.site.code,order,request.reserved)}
 let hit=stock?E.recetteCommand(stock,order):[];if(!hit.length&&!request)throw Error('Commande introuvable. Importe le dernier classeur général.');if(hit.length&&new Set(hit.map(x=>E.normalize(x.code))).size!==1)throw Error('Plusieurs établissements pour cette commande : vérifier le classeur.');
 let d=newDoc();d.order=order;
 if(request){d.site=copy(request.site);d.nature=copy(request.nature);d.needs=request.needs;d.items=copy(request.items);if(request.confirmed&&numPending(request)&&!hit.length)throw Error('Aucun matériel réservé trouvé dans le classeur. Vérifie la dernière copie.');}
 if(hit.length){
 const code=hit[0].code,names=[...new Map(hit.filter(x=>E.normalize(x.site)).map(x=>[E.normalize(x.site),x.site])).values()];
 if(!request){
  if(names.length>1)throw Error('Plusieurs noms d’établissement pour cette commande : vérifie les lignes du classeur avant de préparer le PV.');
  d.site={...blankSite(),code,name:names[0]||''};
 }else if(E.normalize(d.site.code)===E.normalize(code)||!E.normalize(d.site.code)){
  if(!E.normalize(d.site.code))d.site.code=code;
  if(!E.normalize(d.site.name)&&names.length===1)d.site.name=names[0];
 }
 const groups=new Map();for(let x of hit){let key=E.strictModel(x.model);if(!groups.has(key))groups.set(key,{sample:x,qty:0});groups.get(key).qty++}
 let actual=[];for(let {sample:x,qty} of groups.values()){let c=state.catalog.materiels.find(a=>E.strictModel(a.model)===E.strictModel(x.model));let req=request?.items.materiels.find(a=>E.strictModel(a.model)===E.strictModel(x.model));actual.push({id:uid(),designation:req?.designation||c?.designation||x.model,ref:req?.ref||c?.ref||x.ref,model:x.model,qty})}
 // Les articles non suivis en stock peuvent être présents dans la demande.
 d.items.materiels=actual.concat(request?request.items.materiels.filter(x=>!x.reserve).map(copy):[]);d.stockInfo=hit.map(x=>({asei:x.asei,model:x.model,sortie:!!x.outDate}));
 msg('La sortie de stock correspond à la réservation : vérifie les quantités réellement installées.');
 }
 d.site=E.recetteSiteCoordinates(state.catalog.sites,d.site).site;
 d.signatures={};d.status='Brouillon';state.pvs.unshift(d);pvActive=d.id;setTab('pv');schedule();
}
function sign(d,key){
 let s=d.signatures[key];modal('<h3>Signature — '+(key==='spie'?'intervenant SPIE':'établissement')+'</h3><div class="grid"><label>Nom du signataire<input id="sigName" value="'+esc(s?.name||(key==='direction'?d.site.directeur:''))+'"></label><label>Date<input type="date" id="sigDate" value="'+esc(s?.date||today())+'"></label></div><canvas id="sigCanvas" width="1000" height="300"></canvas><div class="row">'+button('Effacer','sigClear')+button('Annuler','modalClose')+button('Enregistrer la signature','sigSave','primary')+'</div>',()=>{
  let cv=$('sigCanvas'),ctx=cv.getContext('2d');ctx.lineWidth=4;ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#17334e';let down=false,drawn=false;
  if(s?.image){let im=new Image();im.onload=()=>{ctx.drawImage(im,0,0,cv.width,cv.height);drawn=true};im.src=s.image}
  const point=e=>{let r=cv.getBoundingClientRect();return [(e.clientX-r.left)*cv.width/r.width,(e.clientY-r.top)*cv.height/r.height]};
  cv.addEventListener('pointerdown',e=>{e.preventDefault();down=true;cv.setPointerCapture(e.pointerId);ctx.beginPath();ctx.moveTo(...point(e));});
  cv.addEventListener('pointermove',e=>{if(down){ctx.lineTo(...point(e));ctx.stroke();drawn=true}});for(let ev of ['pointerup','pointercancel','lostpointercapture'])cv.addEventListener(ev,()=>down=false);
  on('sigClear',()=>{ctx.clearRect(0,0,cv.width,cv.height);drawn=false});
  on('sigSave',()=>{let name=$('sigName').value.trim(),date=$('sigDate').value;if(!name||!date||!drawn)throw Error('Renseigne le nom, la date et trace une signature.');d.signatures[key]={name,date,image:cv.toDataURL('image/png')};if(tab==='pv'&&d.signatures.spie&&d.signatures.direction)d.status='Signé';schedule();dialog.close();render()});
 });
}
function pdfName(d,kind){return (kind==='location'?'Fiche de demande de location_':'PV RECETTE demande de location_')+safe(d.order)+'_'+stamp()+'.pdf'}
async function directPDF(d,kind){validateDoc(d);await flush();const pages=await P.render(d,kind);await exportFile(pdfName(d,kind),P.pdfBytes(pages),'application/pdf');msg('PDF préparé. Vérifie le fichier .pdf dans ton dossier.')}
async function preview(d,kind){
 validateDoc(d);await flush();const pages=await P.render(d,kind),bytes=P.pdfBytes(pages);
 const count=pages.length;
 modal('<div class="row between"><h3>Aperçu · '+count+' page'+(count>1?'s':'')+' A4</h3>'+button('Fermer','modalClose')+'</div><div id="pdfPreview" class="pdfpreview"></div><div class="row">'+button(kind==='pv'?'Enregistrer le PV (.pdf)':'Enregistrer la demande (.pdf)','pdfSave','primary')+'</div><small>Toutes les pages seront enregistrées dans un seul PDF. Aucun fichier de sauvegarde .aseibak n’est créé ici.</small>',()=>{for(const [i,can] of pages.entries()){const page=document.createElement('div');page.className='pdfpage';can.setAttribute('aria-label','Page '+(i+1)+' sur '+count);page.append(can);$('pdfPreview').append(page)}on('pdfSave',()=>action(async()=>{await exportFile(pdfName(d,kind),bytes,'application/pdf');msg('PDF préparé. Vérifie le fichier enregistré.')}))});
}
function renderSites(){
 let q=search.toLowerCase(),a=state.catalog.sites.filter(x=>[x.code,x.name,x.city].join(' ').toLowerCase().includes(q));
 html('<div class="row between"><div><h2>Établissements</h2><p class="muted">Répertoire local · '+state.catalog.sites.length+' sites et antennes</p></div>'+button('Ajouter un site','addSite','primary')+'</div><section class="card"><label>Rechercher un établissement<input id="siteSearch" value="'+esc(search)+'" placeholder="Code, établissement, ville"></label><div class="scroll"><table><thead><tr><th>Code</th><th>Établissement</th><th>Adresse</th><th>Téléphone</th><th></th></tr></thead><tbody>'+a.map(x=>'<tr><td>'+esc(x.code)+'</td><td>'+esc(x.name)+'</td><td>'+esc([x.address,x.cp,x.city].join(' '))+'</td><td>'+esc(x.tel)+'</td><td><button data-edit-site="'+esc(x.id)+'">Modifier</button></td></tr>').join('')+'</tbody></table></div>'+(a.length?'':'<p class="muted">Aucun établissement. Importe le fichier Excel dans Fichiers et sauvegardes.</p>')+'</section>');
 bind('#siteSearch',el=>{search=el.value;render()});
 on('addSite',()=>editSite(null));bind('[data-edit-site]',el=>editSite(state.catalog.sites.find(x=>x.id===el.dataset.editSite)),'click');
}
function editSite(old){
 let s=old?copy(old):{...blankSite(),id:uid(),ad:''},labels={code:'Code établissement',ad:'Code AD',name:'Nom du site ou de l’antenne',address:'Adresse',cp:'Code postal',city:'Ville',tel:'Téléphone',fax:'Fax',demandeur:'Demandeur',directeur:'Directeur'};
 modal('<h3>'+ (old?'Modifier un établissement':'Ajouter un établissement')+'</h3><div class="grid">'+Object.entries(labels).map(([k,l])=>'<label>'+l+'<input id="site-'+k+'" value="'+esc(s[k])+'"></label>').join('')+'</div><div class="row">'+button('Enregistrer','siteSave','primary')+button('Annuler','modalClose')+(old?button('Supprimer','siteDelete','danger'):'')+'</div>',()=>{
 on('siteSave',async()=>{for(let k of Object.keys(labels))s[k]=$('site-'+k).value.trim();s.code=s.code.toUpperCase();if(!s.code||!s.name)throw Error('Code et nom obligatoires.');await flush();if(old)Object.assign(old,s);else state.catalog.sites.push(s);await persist();dialog.close();render()});
 on('siteDelete',async()=>{if(!confirm('Supprimer cette entrée du répertoire local ? Les documents existants restent inchangés.'))return;await flush();state.catalog.sites=state.catalog.sites.filter(x=>x.id!==old.id);await persist();dialog.close();render()})});
}
function renderCatalog(){
 let q=search.toLowerCase(),a=state.catalog[catKind].filter(x=>[x.designation,x.model,x.ref].join(' ').toLowerCase().includes(q));
 html('<div class="row between"><div><h2>Catalogues</h2><p class="muted">Tarifs trimestriels HT sur 48 mois · modifiables localement</p></div>'+button('Ajouter une référence','addCat','primary')+'</div><section class="card"><div class="row">'+Object.entries(kindLabel).map(([k,l])=>'<button data-catalog="'+k+'" '+(k===catKind?'class="primary"':'')+'>'+l+' ('+state.catalog[k].length+')</button>').join('')+'</div><label>Rechercher<input id="catSearch" value="'+esc(search)+'" placeholder="Désignation, référence, modèle"></label><div class="scroll"><table><thead><tr><th>Désignation</th><th>Référence</th>'+(catKind==='materiels'?'<th>Modèle stock</th><th>Maintenance</th>':'')+'<th>Prix HT</th><th></th></tr></thead><tbody>'+a.map(x=>'<tr><td>'+esc(x.designation)+'</td><td>'+esc(x.ref)+'</td>'+(catKind==='materiels'?'<td>'+esc(x.model)+'</td><td>'+esc(x.maintenance)+'</td>':'')+'<td>'+esc(x.price===null?'À renseigner':P.money(P.priceCents(x.price)))+'</td><td><button data-edit-cat="'+esc(x.id)+'">Modifier</button></td></tr>').join('')+'</tbody></table></div><p class="muted">Les tarifs absents ne sont pas remplacés par zéro. Vérifie les tarifs et les références avec ton catalogue de l’année.</p></section>');
 bind('[data-catalog]',el=>{catKind=el.dataset.catalog;search='';render()},'click');bind('#catSearch',el=>{search=el.value;render()});on('addCat',()=>editCat(null,catKind));bind('[data-edit-cat]',el=>editCat(state.catalog[catKind].find(x=>x.id===el.dataset.editCat),catKind),'click');
}
function editCat(old,k){
 let s=old?copy(old):{id:uid(),designation:'',ref:'',type:'',stockRef:'',model:'',maintenance:'',price:null},labs={designation:'Désignation',ref:'Référence catalogue',...(k==='materiels'?{type:'Type',stockRef:'Référence stock',model:'Modèle exact du stock',maintenance:'Maintenance'}:{}),price:'Prix unitaire HT / trimestre (€)'};
 modal('<h3>Référence '+kindLabel[k].toLowerCase()+'</h3><div class="grid">'+Object.entries(labs).map(([key,l])=>key==='designation'?'<label class="wide">'+l+'<textarea id="cat-'+key+'">'+esc(s[key])+'</textarea></label>':'<label>'+l+'<input id="cat-'+key+'" '+(key==='price'?'type="number" step="0.01" min="0"':'')+' value="'+esc(s[key])+'"></label>').join('')+'</div><div class="row">'+button('Enregistrer','catSave','primary')+button('Annuler','modalClose')+(old?button('Supprimer','catDelete','danger'):'')+'</div>',()=>{
 on('catSave',async()=>{for(let key of Object.keys(labs))s[key]=$('cat-'+key).value.trim();if(!s.designation)throw Error('Désignation obligatoire.');if(s.price==='')s.price=null;else s.price=P.priceCents(s.price)/100;await flush();if(old)Object.assign(old,s);else state.catalog[k].push(s);await persist();dialog.close();render()});
 on('catDelete',async()=>{if(!confirm('Retirer cette référence du catalogue ? Les demandes déjà créées restent inchangées.'))return;await flush();state.catalog[k]=state.catalog[k].filter(x=>x.id!==old.id);await persist();dialog.close();render()})});
}
const XLSX='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const safe=x=>String(x||'').replace(/[^a-zA-Z0-9_-]+/g,'_').slice(0,100)||'sans_reference';
const stamp=()=>new Date().toISOString().replace(/[:.]/g,'-')+'_'+uid().slice(0,8);
function b64(bytes){let s='';for(let i=0;i<bytes.length;i+=0x8000)s+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return btoa(s)}
const un64=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
async function folderStatus(isBackup=false){if(native){try{return JSON.parse(isBackup?NativeRecette.backupFolderInfo():NativeRecette.folderInfo())}catch{return {name:'',permission:'absent'}}}const h=isBackup?backupFolder:folder;if(!h)return {name:'',permission:'absent'};try{return {name:h.name,permission:await h.queryPermission({mode:'readwrite'})}}catch{return {name:h.name,permission:'denied'}}}
async function chooseFolder(isBackup=false){
 if(native){if(isBackup)NativeRecette.pickBackupFolder();else NativeRecette.pickFolder();return}
 if(!window.showDirectoryPicker)throw Error('Ce navigateur ne permet pas de mémoriser un dossier. Utilise Enregistrer sous / le téléchargement standard.');
 try{const h=await window.showDirectoryPicker({mode:'readwrite',id:isBackup?'asei-sauvegardes':'asei-exports'});await write(isBackup?'backupFolder':'folder',h);if(isBackup)backupFolder=h;else folder=h;await updateFolder()}catch(e){if(e.name!=='AbortError')throw e}
}
async function authorizeFolder(isBackup=false){if(native){return chooseFolder(isBackup)}const h=isBackup?backupFolder:folder;if(!h)return chooseFolder(isBackup);await h.requestPermission({mode:'readwrite'});await updateFolder()}
async function forgetFolder(isBackup=false){if(native){if(isBackup)NativeRecette.forgetBackupFolder();else NativeRecette.forgetFolder();return}await write(isBackup?'backupFolder':'folder',null);if(isBackup)backupFolder=null;else folder=null;await updateFolder()}
function clientDirectorySection(){
 const total=(state.clientContacts||[]).length;
 return '<section class="card"><h3>Répertoire des clients (e-mails)</h3><p class="muted">Importe utili.xlsx : identifiant, nom, prénom, e-mails. Recherche manuelle du destinataire ; aucun rapprochement automatique avec les établissements.</p><input id="clientDirectoryFile" type="file" accept=".xlsx"><p>'+esc(state.clientDirectoryName||'Non configuré')+' · '+total+' adresses associées à des contacts</p><div class="row">'+button('Oublier le répertoire','clientDirectoryForget','danger',!total)+'</div><small>Conservé localement sur cet appareil, inclus uniquement dans la sauvegarde complète chiffrée. Aucun envoi automatique.</small></section>';
}
async function setDirectory(contacts,name){
 await flush();const oldContacts=state.clientContacts,oldName=state.clientDirectoryName;
 state.clientContacts=contacts;state.clientDirectoryName=name;
 try{await persist()}catch(e){state.clientContacts=oldContacts;state.clientDirectoryName=oldName;throw e}
 render();
}
async function importClientDirectory(file){
 if(file.size>35*1024*1024)throw Error('Fichier trop volumineux.');
 const result=await U.readDirectory(await file.arrayBuffer(),E);
 if(!confirm(result.contacts.length+' contacts avec adresse valide. '+result.ignored+' lignes sans adresse valide ignorées. '+result.invalid+' adresses invalides ignorées. Importer et remplacer le répertoire local ?'))return;
 await setDirectory(result.contacts,file.name);
 msg(result.contacts.length+' contacts importés.');
}
function clientMail(d,kind){
 if(busy)return;
 validateDoc(d);
 const contacts=state.clientContacts||[];
 modal('<div class="row between"><h3>Envoyer au client · '+esc(d.order)+'</h3>'+button('Fermer','modalClose')+'</div><p class="muted">Sélectionne les destinataires. Le PDF client ne contient pas les données de réservation ni les numéros ASEI.</p><p><strong>'+esc(d.site.name)+'</strong></p><label>Rechercher un client<input id="clientSearch" autocomplete="off" placeholder="Nom, prénom, identifiant ou e-mail"></label><div id="clientResults" class="client-results" aria-live="polite"></div><label>À (adresses séparées par un point-virgule)<textarea id="clientTo" rows="2" placeholder="client@exemple.fr" spellcheck="false"></textarea></label><label>Copie (Cc)<input id="clientCc" value="'+esc(U.DEFAULT_CC)+'" spellcheck="false"></label><p class="muted">'+(contacts.length?contacts.length+' contacts disponibles dans le répertoire local.':'Répertoire non importé. Saisis une adresse manuellement ou importe utili.xlsx dans Fichiers et sauvegardes.')+'</p><div class="row">'+button('Préparer le PDF et le mail','clientPrepare','primary')+'</div>',()=>{
  function results(){
   const q=$('clientSearch').value, found=U.search(contacts,q);
   $('clientResults').innerHTML=found.length?found.map((c,i)=>'<button type="button" class="client-result" data-client="'+i+'"><strong>'+esc([c.nom,c.prenom].filter(Boolean).join(' ')||c.identifiant||c.email)+'</strong><span>'+esc(c.email)+'</span></button>').join('')+(found.length===30?'<small>30 résultats affichés au maximum. Précise la recherche.</small>':''):'<small>'+ (q.trim().length<2?'Saisis au moins deux caractères.':'Aucun contact trouvé.')+'</small>';
   bind('[data-client]',el=>{const c=found[Number(el.dataset.client)],field=$('clientTo');if(!c)return;const seen=field.value.split(/[;,\s]+/).filter(Boolean);if(!seen.some(e=>e.toLowerCase()===c.email.toLowerCase())){if(seen.length>=U.MAX)throw Error('Maximum '+U.MAX+' destinataires.');field.value=[...seen,c.email].join('; ')}},'click');
  }
  bind('#clientSearch',results,'input');results();
  on('clientPrepare',()=>action(async()=>{
   const control=$('clientPrepare'),draft=U.draft(kind,d,$('clientTo').value,$('clientCc').value);
   validateDoc(d);control.disabled=true;
   try{await flush();const pages=await P.render(d,kind),bytes=P.pdfBytes(pages);if(dialog.open&&$('clientPrepare')===control)clientMailReview(draft,pdfName(d,kind),bytes,pages.length)}
   finally{control.disabled=false}
  }));
 });
}
function clientMailReview(draft,name,bytes,count){
 let exported=false;
 const share=native&&typeof NativeRecette.shareClientPdf==='function';
 modal('<div class="row between"><h3>Vérifier le mail client</h3>'+button('Fermer','modalClose')+'</div><p><strong>PDF :</strong> '+esc(name)+' · '+count+' page(s)</p><label>À<textarea id="clientReviewTo" rows="2" readonly>'+esc(draft.to.join('; '))+'</textarea></label><div class="row">'+button('Copier les destinataires','clientCopyTo')+'</div><label>Cc<textarea id="clientReviewCc" rows="1" readonly>'+esc(draft.cc.join('; '))+'</textarea></label><div class="row">'+button('Copier la Cc','clientCopyCc','',!draft.cc.length)+'</div><label>Objet<input id="clientReviewSubject" readonly value="'+esc(draft.subject)+'"></label><div class="row">'+button('Copier l’objet','clientCopySubject')+'</div><label>Message<textarea id="clientBody" rows="7" maxlength="4000">'+esc(draft.body)+'</textarea></label><div class="row">'+button('Copier le message','clientCopyBody')+'</div><p class="notice warn">Vérifie les adresses et le PDF avant d’envoyer. Aucun envoi automatique : tu confirmeras toi-même dans la messagerie.</p>'+(share?'<div class="row">'+button('Partager le PDF par messagerie','clientShare','primary')+'</div><p class="muted">Sur Android, utilise uniquement la messagerie professionnelle autorisée. Vérifie la pièce jointe, les destinataires, la Cc et le texte.</p>':'')+'<div class="row">'+button('Enregistrer le PDF à joindre','clientSave',share?'':'primary')+button(native?'Ouvrir Outlook Web dans Chrome':'Ouvrir Outlook Web','clientOutlook','',true)+'</div><p id="clientExportStatus" class="muted">Pour Outlook Web, enregistre d’abord le PDF puis ajoute-le manuellement en pièce jointe. Si un champ n’est pas repris, copie-le ici. Si Exchange est bloqué par SPIE, utilise un appareil ou un accès professionnel autorisé.</p>',()=>{
  const body=()=>{const v=$('clientBody').value;if(v.length>4000)throw Error('Message trop long.');return v};
  // Copie volontaire d'un seul champ. Aucun envoi ni changement de compte.
  async function copyField(id){
   const el=$(id),value=el.value;
   if(!value)return;
   if(native&&typeof NativeRecette.copyClientField==='function'){NativeRecette.copyClientField(value);return}
   try{if(!navigator.clipboard||!navigator.clipboard.writeText)throw Error('Presse-papiers indisponible');await navigator.clipboard.writeText(value);msg('Champ copié. Colle-le dans la messagerie professionnelle.');}
   catch{el.focus();el.select();msg('Sélection effectuée. Utilise la commande Copier de ton appareil.');}
  }
  on('clientCopyTo',()=>copyField('clientReviewTo'));
  on('clientCopyCc',()=>copyField('clientReviewCc'));
  on('clientCopySubject',()=>copyField('clientReviewSubject'));
  on('clientCopyBody',()=>copyField('clientBody'));
  on('clientSave',()=>action(async()=>{
   const control=$('clientSave');control.disabled=true;
   try{let saved=await exportFile(name,bytes,'application/pdf');if(dialog.open&&$('clientSave')===control){exported=true;$('clientOutlook').disabled=false;$('clientExportStatus').textContent=(typeof saved==='string'?saved:'Téléchargement proposé : '+name)+'. Vérifie le fichier, joins-le dans Outlook Web et vérifie À, Cc, objet et message. Les boutons Copier sont disponibles si un champ manque.'}}
   finally{control.disabled=false}
  }));
  on('clientOutlook',()=>{if(!exported)return;const m={...draft,body:body()},url=U.outlookUrl(m);if(url.length>12000)throw Error('Message ou liste d’adresses trop longue pour Outlook Web. Réduis le texte.');if(native){if(typeof NativeRecette.clientOutlook!=='function')throw Error('Installe la nouvelle version Android.');NativeRecette.clientOutlook(JSON.stringify(m.to),JSON.stringify(m.cc),m.subject,m.body)}else window.open(url,'_blank','noopener,noreferrer')});
  if(share)on('clientShare',()=>{const b=$('clientShare'),message=body();if(busy)return;b.disabled=true;try{NativeRecette.shareClientPdf(name,JSON.stringify(draft.to),JSON.stringify(draft.cc),draft.subject,message,b64(bytes))}catch(e){b.disabled=false;throw e}});
 });
}
window.nativeRecetteClientMail=(ok,s)=>{if($('clientShare'))$('clientShare').disabled=false;msg(s,!ok)};
window.nativeRecetteClientCopy=(ok,s)=>msg(s,!ok);

function renderFiles(){
 let counts=state.catalog;html('<h2>Fichiers et sauvegardes</h2><p class="muted">Toutes les données de travail restent sur cet appareil.</p><section class="card"><h3>Classeur catalogues et établissements</h3><p class="muted">Importe « pv recette et demande loc.xlsx ». Les onglets sont reconnus par leur intitulé, et les antennes conservent leur code.</p><div class="file"><input id="catalogFile" type="file" accept=".xlsx"></div><p>'+esc(state.catalogName||'Non configuré')+' · '+counts.sites.length+' sites · '+counts.materiels.length+' matériels · '+counts.logiciels.length+' logiciels · '+counts.prestations.length+' prestations</p><p class="notice warn">Les tarifs et coordonnées importés sont à contrôler ; le fichier source n’est jamais modifié.</p><details><summary>Importer / actualiser les adresses depuis un fichier séparé</summary><p class="muted">« adresse et tel etab.xlsx » · mise à jour par code et nom exacts, les contacts et les anciennes entrées sont conservés.</p><input id="addressFile" type="file" accept=".xlsx"><p class="muted">'+esc(state.addressName||'Non configuré')+'</p></details></section><section class="card"><h3>Classeur général de stock</h3><p class="muted">Choisis la dernière copie actualisée, contenant toutes les entrées, sorties et réservations des autres applications.</p><div class="file"><input id="stockFile" type="file" accept=".xlsx"></div><div class="row">'+stockNotice()+'</div><div class="row">'+button('Exporter la copie locale actuelle','copyStock','primary',!stock)+'</div><p class="notice warn">Ne réserve pas simultanément depuis plusieurs appareils ou plusieurs applications. Après chaque opération, utilise la dernière copie exportée dans Entrées de stock et dans cette application.</p></section><section class="card"><h3>Dossier des exports</h3><p id="folderStatus">Chargement…</p><div class="row">'+button('Choisir / modifier','folderPick')+button('Réautoriser','folderAuthorize')+button('Oublier','folderForget')+'</div><small>Dossier réservé aux PDF et aux fichiers Excel. Les sauvegardes ont leur propre dossier ci-dessous.</small></section>'+clientDirectorySection()+'<section class="card"><h3>Mail de réservation</h3><label>Destinataire par défaut<input id="recipient" type="email" value="'+esc(state.recipient)+'"></label>'+button('Enregistrer le destinataire','saveRecipient','primary')+'<p class="muted">Le mail est préparé, jamais envoyé automatiquement. L’Excel exporté doit être joint manuellement dans Outlook.</p></section><section class="card"><h3>Dossier des sauvegardes</h3><p id="backupFolderStatus">Chargement…</p><div class="row">'+button('Choisir / modifier le dossier','backupFolderPick')+button('Réautoriser','backupFolderAuthorize')+button('Oublier','backupFolderForget')+'</div><small>Ce dossier est utilisé pour les fichiers individuels .bak et les sauvegardes complètes .aseibak, indépendamment des PDF et Excel. Sans dossier, enregistrement manuel ou téléchargement selon le navigateur.</small></section><section class="card"><h3>Documents individuels</h3><div class="row">'+button('Ouvrir un document (.bak)','openDocBak')+'<input id="docBakFile" type="file" accept=".bak,application/octet-stream" hidden></div></section><section class="card"><h3>Sauvegarde complète chiffrée</h3><p>Les catalogues, demandes, PV, signatures, répertoire clients et copie locale du stock sont inclus. Ce fichier .aseibak est distinct des documents .bak. Conserve le mot de passe séparément.</p><div class="row">'+button('Créer une sauvegarde (.aseibak)','backup','primary')+'</div><label>Restaurer une sauvegarde<input id="restoreFile" type="file" accept=".aseibak"></label></section><section class="card"><h3>Historique local</h3>'+ (state.history.length?'<div class="scroll"><table><thead><tr><th>Date</th><th>Opération</th></tr></thead><tbody>'+state.history.map(h=>'<tr><td>'+esc(new Date(h.at).toLocaleString('fr-FR'))+'</td><td>'+esc(h.text)+'</td></tr>').join('')+'</tbody></table></div>':'<p>Aucune opération.</p>')+'</section>');
 updateFolder();bind('#catalogFile',el=>{if(el.files[0])action(()=>importCatalog(el.files[0]))});bind('#stockFile',el=>{if(el.files[0])action(()=>importStock(el.files[0]))});bind('#addressFile',el=>{if(el.files[0])action(()=>importAddresses(el.files[0]))});
 bind('#clientDirectoryFile',el=>{if(el.files[0])action(()=>importClientDirectory(el.files[0]))});
 on('clientDirectoryForget',()=>action(async()=>{if(confirm('Oublier le répertoire des clients sur cet appareil ?')){await setDirectory([],'');msg('Répertoire oublié.')}}));
 on('copyStock',()=>action(()=>exportFile('Gestion_STOCK_ASEI_COPIE_'+stamp()+'.xlsx',new Uint8Array(state.stockBytes),XLSX)));
 on('folderPick',()=>chooseFolder(false));on('folderAuthorize',()=>authorizeFolder(false));on('folderForget',()=>forgetFolder(false));
 on('backupFolderPick',()=>chooseFolder(true));on('backupFolderAuthorize',()=>authorizeFolder(true));on('backupFolderForget',()=>forgetFolder(true));
 bindOpenDocBak();
 on('saveRecipient',async()=>{let x=$('recipient').value.trim();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x))throw Error('Adresse mail invalide.');await flush();state.recipient=x;await persist();msg('Destinataire enregistré.');});
 on('backup',()=>passwordDialog('Créer une sauvegarde chiffrée',pw=>action(()=>backup(pw))));bind('#restoreFile',el=>{if(el.files[0]){let file=el.files[0];el.value='';passwordDialog('Restaurer la sauvegarde',pw=>action(()=>restore(file,pw)))}})
}
async function updateFolder(){
 const [exp,bak]=await Promise.all([folderStatus(false),folderStatus(true)]);
 const desc=status=>status.name?(status.name+' · '+(status.permission==='granted'?'Autorisé':'À réautoriser')):'Non configuré · enregistrement manuel';
 if($('folderStatus'))$('folderStatus').textContent=desc(exp);
 if($('backupFolderStatus'))$('backupFolderStatus').textContent=desc(bak);
 if($('docBackupFolderStatus'))$('docBackupFolderStatus').textContent='Dossier : '+desc(bak);
}
window.nativeRecetteFolder=(ok,s)=>{msg(s,!ok);updateFolder()};
window.nativeRecetteSaved=(ok,s)=>{let p=pendingNative;pendingNative=null;if(p){if(ok)p.resolve(s);else p.reject(Error(s))}};
async function writeHandle(h,bytes){const w=await h.createWritable();try{await w.write(bytes);await w.close()}catch(e){try{await w.abort()}catch{}throw e}}
function browserDownload(name,bytes,mime){let a=document.createElement('a'),url=URL.createObjectURL(new Blob([bytes],{type:mime}));a.download=name;a.href=url;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);msg('Téléchargement proposé : vérifie l’enregistrement.');return name;}
function manualBackup(name,bytes,mime){
 // Le clic séparé garantit le geste utilisateur exigé par Enregistrer sous.
 if(!window.showSaveFilePicker)return Promise.resolve(browserDownload(name,bytes,mime));
 return new Promise((resolve,reject)=>{
  let finished=false,saving=false;
  const cancel=e=>{if(saving)e.preventDefault()};
  const cleanup=()=>{dialog.removeEventListener('close',close);dialog.removeEventListener('cancel',cancel)};
  const close=()=>{cleanup();if(!finished){finished=true;reject(Error('Enregistrement annulé. Les données restent locales.'))}};
  dialog.addEventListener('close',close,{once:true});dialog.addEventListener('cancel',cancel);
  modal('<h3>Sauvegarde prête</h3><p>'+esc(name)+'</p><p class="muted">Choisis le chemin du fichier, ou télécharge-le dans le dossier du navigateur.</p><div class="row">'+button('Enregistrer sous…','manualBakSave','primary')+button('Télécharger','manualBakDownload')+button('Annuler','modalClose')+'</div>',()=>{
   on('manualBakSave',async()=>{if(saving||finished)return;saving=true;$('manualBakSave').disabled=true;$('manualBakDownload').disabled=true;$('modalClose').disabled=true;try{
    const h=await window.showSaveFilePicker({id:'asei-sauvegardes',suggestedName:name,types:[{description:'Sauvegarde ASEI',accept:{'application/octet-stream':[name.endsWith('.aseibak')?'.aseibak':'.bak']}}]});
    if(!h.name.toLowerCase().endsWith(name.endsWith('.aseibak')?'.aseibak':'.bak'))throw Error('Conserve l’extension de la sauvegarde.');
    await writeHandle(h,bytes);finished=true;cleanup();dialog.close();msg('Enregistré : '+h.name);resolve(h.name);
   }catch(e){if(e.name!=='AbortError')warn(e.message)}finally{saving=false;for(const id of ['manualBakSave','manualBakDownload','modalClose'])if($(id))$(id).disabled=false}});
   on('manualBakDownload',()=>{if(saving||finished)return;const n=browserDownload(name,bytes,mime);finished=true;cleanup();dialog.close();resolve(n)});
  });
 });
}
async function exportFile(name,bytes,mime,destination='exports'){
 const isBackup=destination==='backup';
 if(native){if(pendingNative)throw Error('Un export est déjà en cours.');return new Promise((resolve,reject)=>{pendingNative={resolve,reject};try{if(isBackup)NativeRecette.saveBackup(name,mime,b64(bytes));else NativeRecette.saveFile(name,mime,b64(bytes))}catch(e){pendingNative=null;reject(e)}})}
 const target=isBackup?backupFolder:folder;let status=await folderStatus(isBackup);if(target&&status.permission!=='granted')throw Error('Réautorise le dossier '+(isBackup?'des sauvegardes':'des exports')+' dans Fichiers et sauvegardes.');
 if(target){let h;for(let i=0;i<5;i++){let candidate=i?name.replace(/(\.[^.]+)$/,'_'+uid().slice(0,8)+'$1'):name;try{await target.getFileHandle(candidate);continue}catch(e){if(e.name!=='NotFoundError')throw e}h=await target.getFileHandle(candidate,{create:true});break}if(!h)throw Error('Nom de fichier déjà présent.');await writeHandle(h,bytes);msg('Enregistré : '+target.name+'/'+h.name);return h.name}
 if(isBackup)return manualBackup(name,bytes,mime);
 return browserDownload(name,bytes,mime);
}
async function importCatalog(file){
 if(file.size>35*1024*1024)throw Error('Fichier trop volumineux.');if(state.catalogName&&!confirm('Remplacer les catalogues et le répertoire locaux ? Les modifications locales du catalogue seront remplacées ; les documents enregistrés restent inchangés.'))return;
 const cat=await E.recetteCatalog(await file.arrayBuffer());await flush();state.catalog=cat;state.catalogName=file.name;log('Catalogues et établissements importés : '+file.name);await persist();render();msg(cat.sites.length+' établissements, '+cat.materiels.length+' matériels, '+cat.logiciels.length+' logiciels importés.');
}
async function importAddresses(file){
 if(file.size>35*1024*1024)throw Error('Fichier trop volumineux.');const incoming=await E.recetteAddresses(await file.arrayBuffer());let updated=0,added=0,ambiguous=0,next=copy(state.catalog.sites),key=x=>E.normalize(x.code)+'|'+E.normalize(x.name);
 for(const x of incoming){let matches=next.filter(y=>key(y)===key(x));if(matches.length>1){ambiguous++;continue}if(matches.length===1){const it=matches[0];let changes=0;for(let f of ['address','cp','city','tel'])if(x[f]&&x[f]!==it[f]){it[f]=x[f];changes++}if(changes)updated++}else{next.push({...x,id:uid()});added++}}
 if(!confirm(incoming.length+' sites lus. '+updated+' mises à jour, '+added+' ajouts, '+ambiguous+' ambiguïtés ignorées. Appliquer ? Les documents existants restent intacts.'))return;
 await flush();state.catalog.sites=next;state.addressName=file.name;log('Adresses importées : '+updated+' mises à jour, '+added+' ajouts');await persist();render();msg('Adresses mises à jour localement.');
}
async function importStock(file){
 if(file.size>50*1024*1024)throw Error('Classeur trop volumineux.');const bytes=new Uint8Array(await file.arrayBuffer()),g=await E.generalRead(bytes),rows=E.recetteStock(g);
 for(const d of state.requests.filter(x=>x.confirmed&&x.reserved.length)){E.recetteCheckExisting(g,d.site.code,d.order,d.reserved)}
 if(state.stockName&&!confirm('Remplacer la copie locale du classeur général par '+file.name+' ? Vérifie qu’il s’agit de la dernière version.'))return;
 await flush();state.stockBytes=bytes;state.stockName=file.name;await persist();stock=g;plan=null;render();msg(rows.length+' matériels uniques lus, '+rows.filter(x=>x.free).length+' disponibles.');
}
async function exportLines(d){return action(async()=>{if(!state.stockBytes||!d.reserved.length)throw Error('Réservation ou classeur absent.');E.recetteCheckExisting(stock,d.site.code,d.order,d.reserved);let bytes=await E.recetteLines(new Uint8Array(state.stockBytes),d.reserved.map(x=>x.asei));await exportFile('Reservation_'+safe(d.order)+'_'+stamp()+'.xlsx',bytes,XLSX)})}
function mail(d){let recipient=state.recipient,subject='Réservation matériel – '+d.order,body='Bonjour,\n\nSuite à la validation de la demande de location '+d.order+' pour '+d.site.name+' ('+d.site.code+'), voici les matériels réservés :\n\n'+d.reserved.map(x=>'ASEI '+x.asei+' | '+x.model+' | '+(x.serial||'Service TAG non renseigné')).join('\n')+'\n\nTotal : '+d.reserved.length+' matériel(s) réservé(s).'+(numPending(d)?'\nMatériels restant à réserver :\n'+pendingGroups(d).filter(g=>g.qty).map(g=>g.qty+' × '+g.designation).join('\n'):'')+'\n\nCordialement,\nXavier';
 modal('<h3>Mail de réservation</h3><p>Destinataire : <strong>'+esc(recipient)+'</strong></p><p>Objet : '+esc(subject)+'</p><textarea id="mailBody" rows="10">'+esc(body)+'</textarea><p class="notice">Joins manuellement l’Excel des lignes réservées avant d’envoyer. Rien n’est envoyé automatiquement.</p><div class="row">'+button('Ouvrir la messagerie','mailOpen','primary')+(!native?button('Outlook Web','mailOutlook'):'')+button('Fermer','modalClose')+'</div>',()=>{
 on('mailOpen',()=>{let text=$('mailBody').value;if(native)NativeRecette.mail(recipient,subject,text);else location.href='mailto:'+encodeURIComponent(recipient)+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(text)});
 on('mailOutlook',()=>{const url='https://outlook.office.com/mail/deeplink/compose?to='+encodeURIComponent(recipient)+'&subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent($('mailBody').value);window.open(url,'_blank','noopener,noreferrer')});
 });
}
function passwordDialog(title,fn){modal('<h3>'+esc(title)+'</h3><label>Mot de passe (12 caractères minimum)<input id="password" type="password" autocomplete="new-password"></label><p class="muted">Conserve ce mot de passe : il est nécessaire à la restauration.</p><div class="row">'+button('Confirmer','pwConfirm','primary')+button('Annuler','modalClose')+'</div>',()=>on('pwConfirm',()=>{let p=$('password').value;if(p.length<12)throw Error('12 caractères minimum.');dialog.close();return fn(p)}))}
function bindOpenDocBak(){
 on('openDocBak',()=>{if(!busy)$('docBakFile').click()});
 bind('#docBakFile',el=>{const file=el.files[0];el.value='';if(!file||busy)return;if(!/\.bak$/i.test(file.name))throw Error('Choisis un fichier document .bak (pas une sauvegarde complète .aseibak ni un PDF).');passwordDialog('Ouvrir le document individuel (.bak)',pw=>action(()=>restoreIndividual(file,pw)))});
}
function documentBakName(d,kind){return (kind==='pv'?'PV_RECETTE_':'DEMANDE_LOCATION_')+safe(d.order)+'_'+stamp()+'.bak'}
async function backupIndividual(d,kind,pw){
 await flush();const list=kind==='pv'?state.pvs:state.requests;if(!list.includes(d))throw Error('Document local introuvable.');
 const snapshot=D.cleanDoc(kind,d),bytes=await D.encode(kind,snapshot,pw);
 await exportFile(documentBakName(snapshot,kind),bytes,'application/octet-stream','backup');
}
const stableDoc=x=>JSON.stringify(x,(_k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
function sameDoc(a,b){return stableDoc(a)===stableDoc(b)}
function findImportTarget(kind,doc,list){
 const hits=list.filter(x=>x.id===doc.id||(doc.order.trim()&&E.normalize(x.order)===E.normalize(doc.order)));
 if(hits.length>1)throw Error('Plusieurs documents correspondent à ce fichier : vérifie les doublons locaux avant de l’ouvrir.');
 if(!hits.length)return null;
 const old=hits[0];if(kind==='location'&&(old.confirmed||old.reserved?.length)){
  const prev=D.cleanDoc(kind,old);
  if(!doc.confirmed||E.normalize(prev.order)!==E.normalize(doc.order)||E.normalize(prev.site.code)!==E.normalize(doc.site.code)||!sameDoc(prev.items,doc.items))throw Error('Ce fichier ne peut pas remplacer une demande déjà validée ou réservée.');
  for(const r of prev.reserved){const current=doc.reserved.find(x=>E.aseiKey(x.asei)===E.aseiKey(r.asei));if(!current||!sameDoc(r,current))throw Error('Ce fichier est antérieur à la réservation locale ou différent. Les réservations locales sont protégées.');}
 }
 return old;
}
async function restoreIndividual(file,pw){
 const {kind,document:incoming}=await D.decode(file,pw);
 if(kind==='location'&&incoming.confirmed){
  E.recetteOutstanding(incoming.items.materiels,incoming.reserved);
  if(incoming.confirmed&&(!incoming.order.trim()||!incoming.site.code.trim()||!incoming.site.name.trim()))throw Error('Demande validée incomplète.');
 }
 await flush();
 const key=kind==='pv'?'pvs':'requests',list=state[key],existing=findImportTarget(kind,incoming,list);
 // Un document importé n'écrit jamais dans le stock et ne remplace jamais le classeur.
 const doc=existing?{...incoming,id:existing.id}:incoming;
 let stockWarning='';
 if(kind==='location'&&doc.reserved.length){try{if(!stock)throw Error('Classeur absent');E.recetteCheckExisting(stock,doc.site.code,doc.order,doc.reserved)}catch{stockWarning=' Importe le dernier classeur général avant toute opération de réservation.'}}
 if(existing&&sameDoc(D.cleanDoc(kind,existing),doc)){if(kind==='pv')pvActive=existing.id;else active=existing.id;setTab(kind);msg('Document déjà présent, ouvert sans doublon.'+stockWarning);return}
 if(existing&&!confirm('Remplacer uniquement le document '+(existing.order||'sans référence')+' par la version du fichier .bak ? Les données et signatures de ce document seront remplacées. Aucun autre document ni classeur ne sera modifié.'))return;
 const oldHistory=state.history.slice();state[key]=existing?list.map(x=>x===existing?doc:x):[doc,...list];log((existing?'Réouverture / remplacement individuel : ':'Import individuel : ')+(kind==='pv'?'PV ':'Demande ')+(doc.order||'sans référence'));
 try{await persist()}catch(e){state[key]=list;state.history=oldHistory;throw e}
 if(kind==='pv')pvActive=doc.id;else active=doc.id;setTab(kind);
 if(stockWarning)warn('Document ouvert.'+stockWarning);else msg('Document ouvert et enregistré localement.');
}
async function cryptoKey(pw,salt){if(!crypto?.subtle)throw Error('Chiffrement indisponible sur cet appareil. Utilise Chrome/HTTPS.');const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:310000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function backup(pw){await flush();let salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),key=await cryptoKey(pw,salt),obj={...state,stockBytes:state.stockBytes?b64(new Uint8Array(state.stockBytes)):null},data=new TextEncoder().encode(JSON.stringify(obj)),cipher=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,data));let wrap={format:'ASEI-RECETTE-BACKUP-1',salt:b64(salt),iv:b64(iv),cipher:b64(cipher)};await exportFile('PV_Recette_Location_'+stamp()+'.aseibak',new TextEncoder().encode(JSON.stringify(wrap)),'application/octet-stream','backup')}
async function restore(file,pw){if(file.size>85*1024*1024)throw Error('Sauvegarde trop volumineuse.');let o=JSON.parse(await file.text());if(o.format!=='ASEI-RECETTE-BACKUP-1')throw Error('Format de sauvegarde étranger.');let salt=un64(o.salt),iv=un64(o.iv),key=await cryptoKey(pw,salt),data;try{data=await crypto.subtle.decrypt({name:'AES-GCM',iv},key,un64(o.cipher))}catch{throw Error('Mot de passe incorrect ou fichier altéré.')}let s=JSON.parse(new TextDecoder().decode(data));if(s.version!==1||!Array.isArray(s.requests)||!Array.isArray(s.pvs)||!s.catalog||!['materiels','logiciels','prestations','sites'].every(k=>Array.isArray(s.catalog[k]))||!Array.isArray(s.history))throw Error('Sauvegarde non compatible.');s.clientContacts=U.cleanDirectory(s.clientContacts);s.clientDirectoryName=s.clientContacts.length?String(s.clientDirectoryName||'Répertoire importé'):'';let g=null;s.stockBytes=s.stockBytes?un64(s.stockBytes):null;if(s.stockBytes)g=await E.generalRead(s.stockBytes);if(!confirm('Remplacer toutes les données locales par cette sauvegarde ? Fais une sauvegarde de l’état actuel avant de continuer.'))return;await flush();let old=state;s.revision=old.revision;state=s;try{await persist()}catch(e){state=old;throw e}stock=g;active=null;pvActive=null;plan=null;render();msg('Sauvegarde restaurée.')}
async function action(fn){if(busy){warn('Une opération est déjà en cours.');return}busy=true;try{return await fn()}catch(e){problem(e)}finally{busy=false}}
async function init(){try{db=await idb();let saved=await read('state');if(saved)state=saved;state.clientContacts=U.cleanDirectory(state.clientContacts);state.clientDirectoryName=state.clientContacts.length?String(state.clientDirectoryName||'Répertoire importé'):'';folder=await read('folder');backupFolder=await read('backupFolder');if(state.stockBytes)try{stock=await E.generalRead(new Uint8Array(state.stockBytes))}catch(e){warn('Classeur local illisible, importe la dernière copie.')}active=state.requests[0]?.id||null;pvActive=state.pvs[0]?.id||null;tab=state.catalogName?'location':'files';render();if('serviceWorker' in navigator&&!native&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js').catch(console.warn)}catch(e){html('<section class="card error"><h2>Stockage local indisponible</h2><p>'+esc(e.message)+'</p></section>')}}
init();
})();
