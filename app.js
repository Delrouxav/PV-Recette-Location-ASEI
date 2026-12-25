(function(){
'use strict';
const E=ASEIEngine,P=RecettePDF,$=id=>document.getElementById(id),uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2),copy=x=>JSON.parse(JSON.stringify(x));
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>{let d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const fmtDate=x=>/^\d{4}-\d{2}-\d{2}$/.test(x||'')?x.split('-').reverse().join('/'):x||'';
const native=!!window.NativeRecette,kindLabel={materiels:'Matériels',logiciels:'Logiciels',prestations:'Prestations'};
const initial=()=>({version:1,catalog:{materiels:[],logiciels:[],prestations:[],sites:[]},requests:[],pvs:[],recipient:'xavier.delpratrouan@spie.com',catalogName:'',addressName:'',stockName:'',stockBytes:null,revision:0,history:[]});
let state=initial(),db,stock=null,folder=null,tab='location',active=null,pvActive=null,plan=null,planRev=-1,busy=false,search='',catKind='materiels',pendingNative=null,toastTimer,dialog=$('dialog');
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
function touch(d){invalidate(d);schedule()}
function newRequest(){if(busy)return;let d=newDoc();state.requests.unshift(d);active=d.id;search='';plan=null;render();schedule()}
const html=(s)=>{$('main').innerHTML=s};
const button=(txt,id,cls='',disable=false)=>'<button type="button" class="'+cls+'" id="'+id+'" '+(disable?'disabled':'')+'>'+esc(txt)+'</button>';
const input=(label,key,val,type='text',extra='')=>'<label>'+esc(label)+'<input data-field="'+key+'" type="'+type+'" value="'+esc(val)+'" '+extra+'></label>';
const select=(label,key,val,opts,extra='')=>'<label>'+esc(label)+'<select data-field="'+key+'" '+extra+'>'+opts.map(([v,t])=>'<option value="'+esc(v)+'" '+(String(v)===String(val)?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>';
const area=(label,key,val,extra='')=>'<label>'+esc(label)+'<textarea data-field="'+key+'" '+extra+'>'+esc(val)+'</textarea></label>';
const on=(id,fn)=>{let a=$(id);if(a)a.addEventListener('click',()=>Promise.resolve(fn()).catch(problem))};
function bind(selector,fn,event='change'){document.querySelectorAll(selector).forEach(el=>el.addEventListener(event,()=>{try{Promise.resolve(fn(el)).catch(problem)}catch(e){problem(e)}}))}
function setTab(t){tab=t;search='';plan=null;render()}
function nav(){let links=[['location','Demandes de location'],['pv','PV de recette'],['sites','Établissements'],['catalog','Catalogues'],['files','Fichiers et sauvegardes']];$('nav').innerHTML=links.map(([k,t])=>'<button data-tab="'+k+'" '+(k===tab?'class="active" aria-current="page"':'')+'>'+t+'</button>').join('');bind('[data-tab]',el=>setTab(el.dataset.tab),'click')}
function render(){nav();if(tab==='location'||tab==='pv')renderDocs();else if(tab==='sites')renderSites();else if(tab==='catalog')renderCatalog();else renderFiles()}
function modal(markup,setup){$('dialogBody').innerHTML=markup;if(!dialog.open)dialog.showModal();on('modalClose',()=>dialog.close());if(setup)setup()}
function available(){return stock?E.recetteStock(stock).filter(x=>x.free):[]}
function stockNotice(){return stock?'<span class="badge ok">'+available().length+' matériels libres</span> <small>'+esc(state.stockName)+'</small>':'<span class="badge warn">Classeur général non chargé</span>'}
function renderDocs(){
 const isPV=tab==='pv',list=isPV?state.pvs:state.requests,d=current(),q=search.toLowerCase(),visible=list.filter(x=>[x.order,x.site.name,x.status].join(' ').toLowerCase().includes(q));
 let top='<div class="row between"><div><h2>'+(isPV?'PV de recette':'Demandes de location')+'</h2><p class="muted">'+(isPV?'Préparer et signer le procès-verbal à partir d’une commande.':'Préparer la demande, suivre sa validation et réserver le stock.')+'</p></div>'+button(isPV?'Créer un PV':'Nouvelle demande','newDoc','primary')+'</div>';
 top+='<section class="card"><div class="row between"><h3>Commandes '+(isPV?'et PV':'enregistrées')+'</h3>'+stockNotice()+'</div><div class="grid"><label>Recherche<input id="docSearch" value="'+esc(search)+'" placeholder="Commande, établissement, statut"></label><label>'+(isPV?'PV enregistré':'Demande enregistrée')+'<select id="docSelect"><option value="">Choisir…</option>'+visible.map(x=>'<option value="'+esc(x.id)+'" '+(d?.id===x.id?'selected':'')+'>'+esc((x.order||'Sans référence')+' · '+(x.site.name||'Sans établissement')+' · '+x.status)+'</option>').join('')+'</select></label></div>';
 if(isPV)top+='<div class="row align-end"><label style="flex:1">Numéro de commande dans le classeur général<input id="lookupOrder" placeholder="Ex. AF-27-001"></label>'+button('Rechercher et préparer','lookup','primary')+'</div>';
 top+='</section>';
 if(!d){html(top+'<div class="notice">'+(isPV?'Choisis un PV ou recherche une commande.':'Crée une demande de location pour commencer.')+'</div>');bindDocTop(isPV);return}
 const frozen=lock(d),dis=frozen?'disabled':'',siteOpts=[['','Sélectionner un établissement…'],...state.catalog.sites.map(s=>[s.id,s.code+' — '+s.name+(s.city?' · '+s.city:'')])];
 const siteSelected=d.site.id||'';
 let form='<section class="card"><div class="row between"><h3>'+esc(d.order||'Nouvelle commande')+'</h3><span class="badge '+(d.confirmed||d.status==='Signé'?'ok':'')+'">'+esc(d.status)+'</span></div>';
 if(frozen)form+='<div class="notice">Demande validée : les informations réservées sont verrouillées pour éviter les doubles réservations. Prépare le PV depuis cette commande.</div>';
 if(isPV&&d.stockInfo?.some(x=>!x.sortie))form+='<div class="notice warn">Certaines fiches de cette commande n’avaient pas de date de sortie lors de la recherche. Vérifie les quantités réellement installées avant signature.</div>';

 form+='<div class="grid">'+input('Référence SPIE / commande','order',d.order,'text',dis+' maxlength="100" placeholder="AF-27-001"')+input(isPV?'Date de fin d’installation':'Date de la demande',isPV?'installDate':'date',isPV?d.installDate:d.date,'date',dis)+select('Établissement (répertoire local)','siteid',siteSelected,siteOpts,dis)+'<div></div>'+input('Code établissement','site.code',d.site.code,'text',dis)+input('Nom de l’établissement','site.name',d.site.name,'text',dis)+'<div class="wide">'+input('Adresse','site.address',d.site.address,'text',dis)+'</div>'+input('Code postal','site.cp',d.site.cp,'text',dis)+input('Ville','site.city',d.site.city,'text',dis)+input('Demandeur','site.demandeur',d.site.demandeur,'text',dis)+input('Téléphone','site.tel',d.site.tel,'tel',dis)+input('Directeur d’établissement','site.directeur',d.site.directeur,'text',dis)+input('Fax','site.fax',d.site.fax,'tel',dis)+'</div>';
 form+='<h3 style="margin-top:16px">Nature de la demande</h3>'+['Nouveau matériel','Remplacement d’un matériel en fin de location','Remplacement d’un matériel hors location'].map((l,i)=>'<label class="check"><input type="checkbox" data-nature="'+i+'" '+(d.nature[i]?'checked':'')+' '+dis+'>'+l+'</label>').join('')+area('Expression des besoins','needs',d.needs,dis+' maxlength="3000"')+'</section>';
 for(let k of Object.keys(kindLabel))form+=lineSection(d,k,isPV,frozen);
 if(!isPV)form+='<section class="card"><h3>Cadre réservé à l’établissement</h3>'+select('Financement (à compléter par l’établissement)','funding',d.funding,[['','Non renseigné'],['covered','Couvert par la ligne budgétaire'],['over','Dépasse le montant budgétaire']],dis)+area('Explication du financement','fundingText',d.fundingText,dis)+'</section>';
 form+=signatureSection(d,isPV,frozen);
 form+='<section class="card"><h3>Document PDF</h3><p class="muted">Le suivi interne, les codes ASEI individuels et la réservation ne figurent pas sur le document client.</p><div class="row">'+button('Afficher l’aperçu PDF','preview','primary')+(isPV?'':button('Marquer envoyée','sent','',frozen))+'</div></section>';
 if(!isPV)form+=reserveSection(d);
 form+='<section class="card"><div class="row between">'+button('Enregistrer localement','saveDoc','primary')+button('Supprimer ce brouillon','deleteDoc','danger',frozen||d.status==='Signé')+'</div></section>';
 html(top+form);bindDocTop(isPV);bindDoc(d,isPV,frozen);
}
function bindDocTop(isPV){on('newDoc',()=>{if(!isPV)newRequest();else{let d=newDoc();state.pvs.unshift(d);pvActive=d.id;render();schedule()}});bind('#docSearch',el=>{search=el.value;render()});bind('#docSelect',el=>{if(isPV)pvActive=el.value;else active=el.value;plan=null;render()});on('lookup',()=>lookupPV($('lookupOrder').value));}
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
function reserveSection(d){
 let h='<section class="card"><h3>Suivi interne · réservation</h3><p class="muted">La validation attribue les matériels sélectionnés à la commande dans une nouvelle copie du classeur. Priorité aux lots de numéros consécutifs puis à l’ancienneté (ordre ASEI si dates incomplètes). La date de sortie reste vide.</p>'+stockNotice();
 if(d.confirmed){h+='<div class="notice ok">Demande validée'+(d.reserved.length?' · '+d.reserved.length+' matériels réservés':' · sans matériel à réserver')+'.</div>';if(d.reserved.length)h+='<div class="scroll"><table><thead><tr><th>ASEI</th><th>Modèle</th><th>Service TAG</th></tr></thead><tbody>'+d.reserved.map(x=>'<tr><td>'+esc(x.asei)+'</td><td>'+esc(x.model)+'</td><td>'+esc(x.serial)+'</td></tr>').join('')+'</tbody></table></div><div class="row">'+button('Exporter les lignes réservées','exportLines','primary')+button('Préparer le mail de réservation','mail')+button('Exporter le classeur actuel','exportStock')+'</div>';h+=button('Créer / ouvrir le PV de recette','makePV','primary');}
 else {h+='<label class="check"><input type="checkbox" id="validated" '+(d.validating?'checked':'')+'> Demande validée (interne)</label>';if(d.validating){h+='<div class="row">'+button('Rechercher les matériels disponibles','plan','primary',!stock)+'</div>';if(plan){h+=planMarkup(plan);h+=button('Confirmer la validation et la réservation','confirmReservation','primary',plan.some(g=>g.missing>0))}else if(!d.items.materiels.some(x=>x.reserve)){h+='<p class="muted">Aucune ligne à réserver. Valide sans modifier le classeur.</p>'+button('Valider sans réservation','noReservation','primary')}}}
 return h+'</section>';
}
function planMarkup(groups){if(!groups.length)return '<p>Aucun matériel numéroté à réserver.</p>';return groups.map((g,i)=>'<div class="notice '+(g.missing?'warn':'')+'"><strong>'+esc(g.designation)+'</strong> · '+g.selected.length+'/'+g.qty+(g.missing?' · '+g.missing+' manquant(s)':'')+'<div class="scroll"><table><thead><tr><th>Numéro ASEI choisi</th><th>Entrée</th><th>Service TAG</th></tr></thead><tbody>'+g.selected.map((x,j)=>'<tr><td><select data-pick="'+i+'|'+j+'">'+g.pool.map(a=>'<option value="'+esc(a.key)+'" '+(x.key===a.key?'selected':'')+'>'+esc(a.asei)+'</option>').join('')+'</select></td><td>'+esc(x.entryDate)+'</td><td>'+esc(x.serial)+'</td></tr>').join('')+'</tbody></table></div></div>').join('')}
function validateDoc(d){if(!d.order.trim()||!d.site.code.trim()||!d.site.name.trim())throw Error('Renseigne la commande, le code et le nom de l’établissement.');if(!d.date&&tab!=='pv'||tab==='pv'&&!d.installDate)throw Error('Renseigne la date.');if(!Object.values(d.items).flat().length)throw Error('Ajoute au moins une ligne de matériel, logiciel ou prestation.');for(let l of Object.values(d.items).flat()){P.qty(l.qty);if(!l.designation.trim())throw Error('Une désignation est vide.');}}
function bindDoc(d,isPV,frozen){
 bind('[data-field]',el=>{if(frozen)return;let k=el.dataset.field,v=el.value;
  if(k==='siteid'){let s=state.catalog.sites.find(x=>x.id===v);if(s){d.site=copy(s);if(!d.order)d.order=s.code.toUpperCase()+'-'+String(new Date().getFullYear()).slice(-2)+'-';}else d.site.id='';touch(d);render();return}
  if(k.startsWith('site.')){let f=k.slice(5);d.site[f]=f==='code'?v.trim().toUpperCase():v;if(f==='code')el.value=d.site[f]}else{d[k]=k==='order'?v.trim().toUpperCase():v;if(k==='order')el.value=d[k]}touch(d);
 });
 bind('[data-nature]',el=>{d.nature[+el.dataset.nature]=el.checked;touch(d)});
 bind('[data-line]',el=>{let [k,i,key]=el.dataset.line.split('|');let v=el.type==='checkbox'?el.checked:el.value;if(key==='price'&&v==='')v=null;d.items[k][+i][key]=v;touch(d);if(!isPV&&['qty','price'].includes(key)){const l=d.items[k][+i],lt=document.querySelector('[data-line-total="'+k+'|'+i+'|"]'),total=document.querySelector('[data-section-total="'+k+'"]');try{if(lt)lt.textContent=P.money(P.total([l]))+' HT'}catch{if(lt)lt.textContent='Tarif ou quantité à vérifier'}try{const sum=P.total(d.items[k]);if(total){total.className='totals';total.innerHTML='Total trimestriel HT <span>'+P.money(sum)+'</span> TTC <span>'+P.money(P.ttc(sum))+'</span>'}}catch{if(total){total.className='notice warn';total.textContent='Vérifie les tarifs et les quantités.'}}}});
 for(let attr of ['add','manual'])bind('[data-'+attr+']',el=>{let k=el.dataset[attr],item=attr==='add'?state.catalog[k].find(x=>x.id===$('add-'+k).value):{designation:'',ref:'',price:null,model:'',maintenance:''};if(!item)throw Error('Choisis une ligne du catalogue.');let l={...copy(item),id:uid(),qty:1,reserve:k==='materiels'&&!isPV&&!!item.model};d.items[k].push(l);touch(d);render()},'click');
 bind('[data-remove]',el=>{let [k,i]=el.dataset.remove.split('|');d.items[k].splice(+i,1);touch(d);render()},'click');
 on('licenses',()=>{let n=d.items.materiels.filter(x=>/^(ordinateur|portable)$/i.test(x.type||'')).reduce((a,l)=>a+P.qty(l.qty),0);if(!n)throw Error('Aucun ordinateur ou portable reconnu dans le catalogue.');if(!state.catalog.logiciels.length)throw Error('Importe le catalogue logiciels.');if(!confirm('Proposer les licences pour '+n+' ordinateurs ? Les lignes présentes ne sont pas dupliquées.'))return;for(let x of state.catalog.logiciels){if(!d.items.logiciels.some(l=>E.normalize(l.ref)===E.normalize(x.ref)))d.items.logiciels.push({...copy(x),id:uid(),qty:n})}touch(d);render()});
 bind('[data-sign]',el=>sign(d,el.dataset.sign),'click');
 bind('[data-clearsign]',el=>{if(confirm('Effacer cette signature ?')){delete d.signatures[el.dataset.clearsign];if(isPV)d.status='Brouillon';schedule();render()}},'click');
 on('preview',()=>preview(d,isPV?'pv':'location'));
 on('saveDoc',async()=>{await flush();await persist();msg('Données conservées localement.');render()});
 on('deleteDoc',async()=>{if(!confirm('Supprimer ce brouillon local ?'))return;let a=isPV?state.pvs:state.requests;a.splice(a.indexOf(d),1);if(isPV)pvActive=null;else active=null;await persist();render()});
 on('sent',async()=>{validateDoc(d);d.status='Envoyée';await flush();await persist();render()});
 bind('#validated',el=>{d.validating=el.checked;plan=null;if(el.checked&&stock&&d.items.materiels.some(x=>x.reserve)){try{validateDoc(d);E.generalSite(stock,d.site.code);if(E.recetteCommand(stock,d.order).length)throw Error('Commande déjà présente dans le classeur.');plan=E.recettePlan(stock,d.items.materiels);planRev=state.stockName;}catch(e){warn(e.message)}}schedule();render()});
 on('plan',()=>{validateDoc(d);if(!stock)throw Error('Importe le classeur général.');E.generalSite(stock,d.site.code);if(E.recetteCommand(stock,d.order).length)throw Error('Cette commande figure déjà dans le classeur. Recherche-la dans le PV au lieu de créer une autre réservation.');plan=E.recettePlan(stock,d.items.materiels);planRev=state.stockName;render()});
 bind('[data-pick]',el=>{let [i,j]=el.dataset.pick.split('|').map(Number),g=plan[i],key=el.value;if(plan.some((a,k)=>a.selected.some((x,l)=>x.key===key&&(k!==i||l!==j)))){render();warn('Ce numéro ASEI est déjà sélectionné.');return}g.selected[j]=g.pool.find(x=>x.key===key);render()});
 on('confirmReservation',()=>reserve(d));
 on('noReservation',()=>validateWithoutStock(d));
 on('makePV',()=>createPV(d.order,d));
 on('exportStock',()=>action(async()=>{if(!state.stockBytes)throw Error('Classeur absent.');await exportFile('Gestion_STOCK_ASEI_'+safe(d.order)+'_COPIE.xlsx',new Uint8Array(state.stockBytes),XLSX)}));
 on('exportLines',()=>exportLines(d));on('mail',()=>mail(d));
}
async function validateWithoutStock(d){validateDoc(d);if(d.items.materiels.some(x=>x.reserve))throw Error('Des matériels sont à réserver.');if(!confirm('Confirmer la demande validée sans matériel numéroté à réserver ?'))return;await flush();d.confirmed=true;d.validating=false;d.status='Validée';log('Demande validée sans réservation : '+d.order);await persist();render()}
async function reserve(d){return action(async()=>{
 validateDoc(d);if(!d.validating||d.confirmed||!plan||planRev!==state.stockName)throw Error('Actualise l’aperçu de réservation.');if(plan.some(g=>g.missing||g.selected.length!==g.qty))throw Error('Stock incomplet. Aucune modification.');
 if(!plan.length){await validateWithoutStock(d);return}let count=plan.reduce((a,g)=>a+g.qty,0);
 if(!confirm('Réserver '+count+' matériels pour '+d.order+' ? L’original ne sera pas modifié. Utilise ensuite cette nouvelle copie du classeur sur tous tes appareils.'))return;await flush();
 // Vérification complète par réouverture des octets de la dernière copie locale.
 let result=await E.recetteReserve(new Uint8Array(state.stockBytes),d.site.code,d.order,plan);
 let reopened=await E.generalRead(result.bytes),reserved=E.recetteCommand(reopened,d.order);if(reserved.length!==count||reserved.some(x=>x.outDate))throw Error('Contrôle de la réservation échoué.');
 let name='Gestion_STOCK_ASEI_'+safe(d.order)+'_RESERVATION_'+stamp()+'.xlsx';
 // L'enregistrement de la copie locale et du statut est atomique dans IndexedDB.
 const old={stockBytes:state.stockBytes,stockName:state.stockName,status:d.status,confirmed:d.confirmed,reserved:d.reserved,validating:d.validating,history:state.history.slice()};
 try{state.stockBytes=result.bytes;state.stockName=name;d.status='Matériel réservé';d.confirmed=true;d.validating=false;d.reserved=reserved.map(x=>({asei:x.asei,model:x.model,serial:x.serial,ref:x.ref,site:x.site}));log('Réservation '+d.order+' : '+count+' matériels');await persist()}catch(e){state.stockBytes=old.stockBytes;state.stockName=old.stockName;state.history=old.history;Object.assign(d,{status:old.status,confirmed:old.confirmed,reserved:old.reserved,validating:old.validating});throw e}
 stock=reopened;plan=null;render();
 try{await exportFile(name,result.bytes,XLSX)}catch(e){warn('Réservation conservée localement. Copie externe non confirmée : '+e.message+'. Utilise Exporter le classeur actuel.');return}
 msg('Réservation enregistrée. Exporte les lignes réservées puis prépare le mail.');});
}
function lookupPV(order){order=String(order).trim().toUpperCase();if(!order)throw Error('Renseigne le numéro de commande.');let d=state.requests.find(x=>E.normalize(x.order)===E.normalize(order));return createPV(order,d)}
async function createPV(order,request){
 let existing=state.pvs.find(x=>E.normalize(x.order)===E.normalize(order));if(existing){pvActive=existing.id;setTab('pv');return}
 let hit=stock?E.recetteCommand(stock,order):[];if(!hit.length&&!request)throw Error('Commande introuvable. Importe le dernier classeur général.');if(hit.length&&new Set(hit.map(x=>E.normalize(x.code))).size!==1)throw Error('Plusieurs établissements pour cette commande : vérifier le classeur.');
 let d=newDoc();d.order=order;
 if(request){d.site=copy(request.site);d.nature=copy(request.nature);d.needs=request.needs;d.items=copy(request.items);}
 if(hit.length){
 const code=hit[0].code;let sites=state.catalog.sites.filter(x=>E.normalize(x.code)===E.normalize(code));if(!request)d.site=sites.length===1?copy(sites[0]):{...blankSite(),code,name:hit[0].site};
 const groups=new Map();for(let x of hit){let key=E.strictModel(x.model);if(!groups.has(key))groups.set(key,{sample:x,qty:0});groups.get(key).qty++}
 let actual=[];for(let {sample:x,qty} of groups.values()){let c=state.catalog.materiels.find(a=>E.strictModel(a.model)===E.strictModel(x.model));let req=request?.items.materiels.find(a=>E.strictModel(a.model)===E.strictModel(x.model));actual.push({id:uid(),designation:req?.designation||c?.designation||x.model,ref:req?.ref||c?.ref||x.ref,model:x.model,qty})}
 // Les articles non suivis en stock peuvent être présents dans la demande.
 d.items.materiels=actual.concat(request?request.items.materiels.filter(x=>!x.reserve).map(copy):[]);d.stockInfo=hit.map(x=>({asei:x.asei,model:x.model,sortie:!!x.outDate}));
 if(hit.some(x=>!x.outDate))msg('Certaines lignes sont réservées mais pas encore sorties : vérifie les quantités réellement installées.');
 }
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
async function preview(d,kind){
 validateDoc(d);await flush();const can=await P.render(d,kind),bytes=P.pdfBytes(can),name=(kind==='location'?'Fiche de demande de location_':'PV RECETTE demande de location_')+safe(d.order)+'_'+stamp()+'.pdf';
 modal('<div class="row between"><h3>Aperçu · A4</h3>'+button('Fermer','modalClose')+'</div><div id="pdfPreview" class="pdfpreview"></div><div class="row">'+button('Enregistrer le PDF','pdfSave','primary')+'</div><small>La grille, les prix et les signatures sont ceux de cet aperçu.</small>',()=>{$('pdfPreview').append(can);on('pdfSave',()=>action(async()=>{await exportFile(name,bytes,'application/pdf');msg('PDF préparé. Vérifie le fichier enregistré.')}))});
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
async function folderStatus(){if(native){try{return JSON.parse(NativeRecette.folderInfo())}catch{return {name:'',permission:'absent'}}}if(!folder)return {name:'',permission:'absent'};try{return {name:folder.name,permission:await folder.queryPermission({mode:'readwrite'})}}catch{return {name:folder.name,permission:'denied'}}}
function renderFiles(){
 let counts=state.catalog;html('<h2>Fichiers et sauvegardes</h2><p class="muted">Toutes les données de travail restent sur cet appareil.</p><section class="card"><h3>Classeur catalogues et établissements</h3><p class="muted">Importe « pv recette et demande loc.xlsx ». Les onglets sont reconnus par leur intitulé, et les antennes conservent leur code.</p><div class="file"><input id="catalogFile" type="file" accept=".xlsx"></div><p>'+esc(state.catalogName||'Non configuré')+' · '+counts.sites.length+' sites · '+counts.materiels.length+' matériels · '+counts.logiciels.length+' logiciels · '+counts.prestations.length+' prestations</p><p class="notice warn">Les tarifs et coordonnées importés sont à contrôler ; le fichier source n’est jamais modifié.</p><details><summary>Importer / actualiser les adresses depuis un fichier séparé</summary><p class="muted">« adresse et tel etab.xlsx » · mise à jour par code et nom exacts, les contacts et les anciennes entrées sont conservés.</p><input id="addressFile" type="file" accept=".xlsx"><p class="muted">'+esc(state.addressName||'Non configuré')+'</p></details></section><section class="card"><h3>Classeur général de stock</h3><p class="muted">Choisis la dernière copie actualisée, contenant toutes les entrées, sorties et réservations des autres applications.</p><div class="file"><input id="stockFile" type="file" accept=".xlsx"></div><div class="row">'+stockNotice()+'</div><div class="row">'+button('Exporter la copie locale actuelle','copyStock','primary',!stock)+'</div><p class="notice warn">Ne réserve pas simultanément depuis plusieurs appareils ou plusieurs applications. Après chaque opération, utilise la dernière copie exportée dans Entrées de stock et dans cette application.</p></section><section class="card"><h3>Dossier des exports</h3><p id="folderStatus">Chargement…</p><div class="row">'+button('Choisir / modifier','folderPick')+button('Réautoriser','folderAuthorize')+button('Oublier','folderForget')+'</div><small>PDF, Excel et sauvegardes sont enregistrés sous des noms distincts. En l’absence d’un dossier autorisé, le navigateur ou Android propose un enregistrement manuel.</small></section><section class="card"><h3>Mail de réservation</h3><label>Destinataire par défaut<input id="recipient" type="email" value="'+esc(state.recipient)+'"></label>'+button('Enregistrer le destinataire','saveRecipient','primary')+'<p class="muted">Le mail est préparé, jamais envoyé automatiquement. L’Excel exporté doit être joint manuellement dans Outlook.</p></section><section class="card"><h3>Sauvegarde chiffrée</h3><p>Les catalogues, demandes, PV, signatures et la copie locale du stock sont inclus. Conserve le mot de passe séparément.</p><div class="row">'+button('Créer une sauvegarde','backup','primary')+'</div><label>Restaurer une sauvegarde<input id="restoreFile" type="file" accept=".aseibak"></label></section><section class="card"><h3>Historique local</h3>'+ (state.history.length?'<div class="scroll"><table><thead><tr><th>Date</th><th>Opération</th></tr></thead><tbody>'+state.history.map(h=>'<tr><td>'+esc(new Date(h.at).toLocaleString('fr-FR'))+'</td><td>'+esc(h.text)+'</td></tr>').join('')+'</tbody></table></div>':'<p>Aucune opération.</p>')+'</section>');
 updateFolder();bind('#catalogFile',el=>{if(el.files[0])action(()=>importCatalog(el.files[0]))});bind('#stockFile',el=>{if(el.files[0])action(()=>importStock(el.files[0]))});bind('#addressFile',el=>{if(el.files[0])action(()=>importAddresses(el.files[0]))});
 on('copyStock',()=>action(()=>exportFile('Gestion_STOCK_ASEI_COPIE_'+stamp()+'.xlsx',new Uint8Array(state.stockBytes),XLSX)));
 on('folderPick',async()=>{if(native){NativeRecette.pickFolder();return}if(!window.showDirectoryPicker)throw Error('Ce navigateur ne permet pas de mémoriser un dossier. Utilise le téléchargement standard.');try{let h=await showDirectoryPicker({mode:'readwrite'});await write('folder',h);folder=h;await updateFolder()}catch(e){if(e.name!=='AbortError')throw e}});
 on('folderAuthorize',async()=>{if(native){NativeRecette.pickFolder();return}if(!folder)throw Error('Choisis d’abord un dossier.');await folder.requestPermission({mode:'readwrite'});await updateFolder()});
 on('folderForget',async()=>{if(native)NativeRecette.forgetFolder();else{await write('folder',null);folder=null;await updateFolder()}});
 on('saveRecipient',async()=>{let x=$('recipient').value.trim();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x))throw Error('Adresse mail invalide.');await flush();state.recipient=x;await persist();msg('Destinataire enregistré.');});
 on('backup',()=>passwordDialog('Créer une sauvegarde chiffrée',pw=>action(()=>backup(pw))));bind('#restoreFile',el=>{if(el.files[0]){let file=el.files[0];passwordDialog('Restaurer la sauvegarde',pw=>action(()=>restore(file,pw)))}})
}
async function updateFolder(){const status=await folderStatus();if($('folderStatus'))$('folderStatus').textContent=status.name?(status.name+' · '+(status.permission==='granted'?'Autorisé':'À réautoriser')):'Non configuré'}
window.nativeRecetteFolder=(ok,s)=>{msg(s,!ok);updateFolder()};
window.nativeRecetteSaved=(ok,s)=>{let p=pendingNative;pendingNative=null;if(p){if(ok)p.resolve(s);else p.reject(Error(s))}};
async function exportFile(name,bytes,mime){
 if(native){if(pendingNative)throw Error('Un export est déjà en cours.');return new Promise((resolve,reject)=>{pendingNative={resolve,reject};try{NativeRecette.saveFile(name,mime,b64(bytes))}catch(e){pendingNative=null;reject(e)}})}
 let status=await folderStatus();if(folder&&status.permission!=='granted')throw Error('Réautorise le dossier dans Fichiers et sauvegardes.');
 if(folder){let h;for(let i=0;i<5;i++){let candidate=i?name.replace(/(\.[^.]+)$/,'_'+uid().slice(0,8)+'$1'):name;try{await folder.getFileHandle(candidate);continue}catch(e){if(e.name!=='NotFoundError')throw e}h=await folder.getFileHandle(candidate,{create:true});break}if(!h)throw Error('Nom de fichier déjà présent.');let w=await h.createWritable();try{await w.write(bytes);await w.close()}catch(e){try{await w.abort()}catch{}throw e}msg('Enregistré : '+folder.name+'/'+h.name);return h.name}
 let a=document.createElement('a'),url=URL.createObjectURL(new Blob([bytes],{type:mime}));a.download=name;a.href=url;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);msg('Téléchargement proposé : vérifie l’enregistrement.');return name;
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
 for(const d of state.requests.filter(x=>x.confirmed&&x.reserved.length)){const found=E.recetteCommand(g,d.order);for(const r of d.reserved)if(!found.some(x=>x.key===E.aseiKey(r.asei)&&E.normalize(x.code)===E.normalize(d.site.code)))throw Error('Ce classeur ne contient pas la réservation '+d.order+' / '+r.asei+'. Choisis la copie plus récente ou vérifie manuellement la situation.')}
 if(state.stockName&&!confirm('Remplacer la copie locale du classeur général par '+file.name+' ? Vérifie qu’il s’agit de la dernière version.'))return;
 await flush();state.stockBytes=bytes;state.stockName=file.name;await persist();stock=g;plan=null;render();msg(rows.length+' matériels uniques lus, '+rows.filter(x=>x.free).length+' disponibles.');
}
async function exportLines(d){return action(async()=>{if(!state.stockBytes||!d.reserved.length)throw Error('Réservation ou classeur absent.');let rows=E.recetteCommand(stock,d.order);if(!d.reserved.every(r=>rows.some(x=>x.key===E.aseiKey(r.asei))))throw Error('Le classeur actuel ne contient pas toutes les réservations.');let bytes=await E.recetteLines(new Uint8Array(state.stockBytes),d.reserved.map(x=>x.asei));await exportFile('Reservation_'+safe(d.order)+'_'+stamp()+'.xlsx',bytes,XLSX)})}
function mail(d){let recipient=state.recipient,subject='Réservation matériel – '+d.order,body='Bonjour,\n\nSuite à la validation de la demande de location '+d.order+' pour '+d.site.name+' ('+d.site.code+'), voici les matériels réservés :\n\n'+d.reserved.map(x=>'ASEI '+x.asei+' | '+x.model+' | '+(x.serial||'Service TAG non renseigné')).join('\n')+'\n\nTotal : '+d.reserved.length+' matériel(s).\n\nCordialement,\nXavier';
 modal('<h3>Mail de réservation</h3><p>Destinataire : <strong>'+esc(recipient)+'</strong></p><p>Objet : '+esc(subject)+'</p><textarea id="mailBody" rows="10">'+esc(body)+'</textarea><p class="notice">Joins manuellement l’Excel des lignes réservées avant d’envoyer. Rien n’est envoyé automatiquement.</p><div class="row">'+button('Ouvrir la messagerie','mailOpen','primary')+(!native?button('Outlook Web','mailOutlook'):'')+button('Fermer','modalClose')+'</div>',()=>{
 on('mailOpen',()=>{let text=$('mailBody').value;if(native)NativeRecette.mail(recipient,subject,text);else location.href='mailto:'+encodeURIComponent(recipient)+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(text)});
 on('mailOutlook',()=>{const url='https://outlook.office.com/mail/deeplink/compose?to='+encodeURIComponent(recipient)+'&subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent($('mailBody').value);window.open(url,'_blank','noopener,noreferrer')});
 });
}
function passwordDialog(title,fn){modal('<h3>'+esc(title)+'</h3><label>Mot de passe (12 caractères minimum)<input id="password" type="password" autocomplete="new-password"></label><p class="muted">Conserve ce mot de passe : il est nécessaire à la restauration.</p><div class="row">'+button('Confirmer','pwConfirm','primary')+button('Annuler','modalClose')+'</div>',()=>on('pwConfirm',()=>{let p=$('password').value;if(p.length<12)throw Error('12 caractères minimum.');dialog.close();return fn(p)}))}
async function cryptoKey(pw,salt){if(!crypto?.subtle)throw Error('Chiffrement indisponible sur cet appareil. Utilise Chrome/HTTPS.');const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:310000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function backup(pw){await flush();let salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),key=await cryptoKey(pw,salt),obj={...state,stockBytes:state.stockBytes?b64(new Uint8Array(state.stockBytes)):null},data=new TextEncoder().encode(JSON.stringify(obj)),cipher=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,data));let wrap={format:'ASEI-RECETTE-BACKUP-1',salt:b64(salt),iv:b64(iv),cipher:b64(cipher)};await exportFile('PV_Recette_Location_'+stamp()+'.aseibak',new TextEncoder().encode(JSON.stringify(wrap)),'application/octet-stream')}
async function restore(file,pw){if(file.size>85*1024*1024)throw Error('Sauvegarde trop volumineuse.');let o=JSON.parse(await file.text());if(o.format!=='ASEI-RECETTE-BACKUP-1')throw Error('Format de sauvegarde étranger.');let salt=un64(o.salt),iv=un64(o.iv),key=await cryptoKey(pw,salt),data;try{data=await crypto.subtle.decrypt({name:'AES-GCM',iv},key,un64(o.cipher))}catch{throw Error('Mot de passe incorrect ou fichier altéré.')}let s=JSON.parse(new TextDecoder().decode(data));if(s.version!==1||!Array.isArray(s.requests)||!Array.isArray(s.pvs)||!s.catalog||!['materiels','logiciels','prestations','sites'].every(k=>Array.isArray(s.catalog[k]))||!Array.isArray(s.history))throw Error('Sauvegarde non compatible.');let g=null;s.stockBytes=s.stockBytes?un64(s.stockBytes):null;if(s.stockBytes)g=await E.generalRead(s.stockBytes);if(!confirm('Remplacer toutes les données locales par cette sauvegarde ? Fais une sauvegarde de l’état actuel avant de continuer.'))return;await flush();let old=state;s.revision=old.revision;state=s;try{await persist()}catch(e){state=old;throw e}stock=g;active=null;pvActive=null;plan=null;render();msg('Sauvegarde restaurée.')}
async function action(fn){if(busy){warn('Une opération est déjà en cours.');return}busy=true;try{return await fn()}catch(e){problem(e)}finally{busy=false}}
async function init(){try{db=await idb();let saved=await read('state');if(saved)state=saved;folder=await read('folder');if(state.stockBytes)try{stock=await E.generalRead(new Uint8Array(state.stockBytes))}catch(e){warn('Classeur local illisible, importe la dernière copie.')}active=state.requests[0]?.id||null;pvActive=state.pvs[0]?.id||null;tab=state.catalogName?'location':'files';render();if('serviceWorker' in navigator&&!native&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js').catch(console.warn)}catch(e){html('<section class="card error"><h2>Stockage local indisponible</h2><p>'+esc(e.message)+'</p></section>')}}
init();
})();
