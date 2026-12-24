/* Lola Game — salons v0.4.22 : création et arrivée, SDK compat chargé à la demande. */
window.LolaSalons = (()=>{
 let init, maintenanceLoad;
 const maintenanceURL=new URL('nettoyage.js?v=17545test',document.currentScript.src).href;
 function maintenance(db){if(!maintenanceLoad)maintenanceLoad=load(maintenanceURL).catch(e=>{maintenanceLoad=null;throw e});return maintenanceLoad.then(()=>window.LolaNettoyage.run(db)).catch(e=>console.warn('[Lola maintenance] différée',e));}
 const load=src=>new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.onload=resolve;s.onerror=()=>reject(new Error('Chargement réseau impossible'));document.head.append(s)});
 async function connect(){if(!init)init=(async()=>{for(const n of ['app','auth','database'])await load('https://www.gstatic.com/firebasejs/10.14.1/firebase-'+n+'-compat.js');await load('../firebase-config.js');if(!firebase.apps.length)firebase.initializeApp(window.LOLA_FIREBASE);const a=firebase.auth();await new Promise((ok,fail)=>{const off=a.onAuthStateChanged(()=>{off();ok()},fail)});if(!a.currentUser)await a.signInAnonymously();return {uid:a.currentUser.uid,db:firebase.database()}})();return init}
 const random=n=>{const a=new Uint32Array(1);const limit=Math.floor(4294967296/n)*n;do{crypto.getRandomValues(a)}while(a[0]>=limit);return a[0]%n};
 const stamp=()=>firebase.database.ServerValue.TIMESTAMP;
 async function clock(db){const s=await db.ref('.info/serverTimeOffset').once('value');return Date.now()+(s.val()||0)}
 const expired=(v,now)=>!v||now-v.lastSeen>=75000||now-(v.p0||v.lastSeen)>=75000||(!!v.guest&&now-(v.p1||v.lastSeen)>=75000);
 async function createLimited(uid,db){
 const quota=db.ref('quotasPuissanceV1/'+uid);
 for(let attempt=0;attempt<5;attempt++){
  const now=await clock(db), q=(await quota.get()).val()||{};
  let slot=null;
  for(const key of ['a','b']){const code=q[key];if(!code){slot=key;break}const v=(await db.ref('puissanceV1/'+code).get()).val();if(!v||v.host!==uid||expired(v,now)){slot=key;break}}
  if(!slot)throw Error('Tu as déjà deux salons actifs. Ferme un salon ou attends son expiration.');
  const code=String(100000+random(900000)),ref=db.ref('puissanceV1/'+code);
  if(code===q.a||code===q.b||(await ref.get()).exists())continue;
  const base='quotasPuissanceV1/'+uid, globalBase='quotasGlobauxV1/'+uid;
  const global=(await db.ref(globalBase).get()).val()||{};let globalSlot=null;
  for(const key of ['a','b','c','d','e']){const entry=global[key];if(!entry){globalSlot=key;break}const v=(await db.ref(entry.ns+'/'+entry.code).get()).val();if(!v||v.host!==uid||(entry.ns==='puissanceV1'?expired(v,now):(!v||now-v.lastSeen>=1815000||now-(v.p0||v.lastSeen)>=1815000||(!!v.guest&&now-(v.p1||v.lastSeen)>=1815000)))){globalSlot=key;break}}
  if(!globalSlot)throw Error('Tu as déjà cinq salons actifs dans Lola Game.');
  try{await db.ref().update({['puissanceV1/'+code]:{host:uid,guest:'',first:-1,moves:'',round:0,request:-1,created:stamp(),lastSeen:stamp(),p0:stamp(),p1:0},['indexNettoyageV1/puissanceV1/'+code]:stamp(),[base+'/'+slot]:code,[base+'/last']:stamp(),[globalBase+'/'+globalSlot]:{ns:'puissanceV1',code},[globalBase+'/last']:stamp()});return {code,ref,uid}}catch(e){if(!/permission.denied/i.test(String(e.code)+' '+e.message))throw e;const latest=(await quota.get()).val()||{};if(latest.last!==q.last||JSON.stringify((await db.ref(globalBase).get()).val()||{})!==JSON.stringify(global))continue; if((await ref.get()).exists())continue;console.warn('Lola Game : création atomique refusée', {code, slot, a:q.a||null, b:q.b||null, erreur:e.code||e.message});throw Error('Création refusée par Firebase. Vérifie les règles réseau.');}
 }
 throw Error('Création simultanée ou code indisponible. Réessaie.');
 }
 async function create(ns){const {uid,db}=await connect();void prune(ns).catch(e=>console.warn('Lola Game : nettoyage différé',e));if(ns==='puissanceV1')return createLimited(uid,db);for(let i=0;i<8;i++){const code=String(100000+random(900000)),ref=db.ref(ns+'/'+code);await ref.get();const r=await ref.transaction(v=>v===null?{host:uid,guest:'',first:-1,moves:'',round:0,request:-1,created:stamp(),lastSeen:stamp(),p0:0,p1:0}:undefined,undefined,false);if(r.committed)return {code,ref,uid}}throw Error('Impossible de créer un salon. Réessaie.')}
 async function join(ns,code){if(!/^[1-9][0-9]{5}$/.test(code))throw Error('Code à six chiffres invalide.');const {uid,db}=await connect(),ref=db.ref(ns+'/'+code),s=await ref.get();if(!s.exists())throw Error('Salon introuvable.');const first=random(2),now=await clock(db);const r=await ref.transaction(v=>{if(v===null)return null;if(ns==='puissanceV1'&&expired(v,now))return;if(v.host===uid||v.guest===uid)return v;if(v.guest!==''||now-v.lastSeen>=(ns==='puissanceV1'?75000:1800000))return;return {...v,guest:uid,first,lastSeen:stamp(),...(ns==='puissanceV1'?{p1:stamp()}:{})}},undefined,false);const v=r.snapshot.val();if(!r.committed||!v||(v.host!==uid&&v.guest!==uid))throw Error('Salon complet ou expiré.');return {code,ref,uid}}
 async function resume(ns,code){const {uid,db}=await connect(),ref=db.ref(ns+'/'+code),s=await ref.get(),v=s.val();if(!v||(v.host!==uid&&v.guest!==uid)||(ns==='puissanceV1'?expired(v,await clock(db)):await clock(db)-v.lastSeen>=1800000))throw Error('Salon fermé ou expiré.');return {code,ref,uid}}
 function presence(room,seat,onChange){const db=room.ref.root, conn=db.child('.info/connected'),offset=db.child('.info/serverTimeOffset'), key='p'+seat,pr=room.ref.child(key);let live=false,stop=false,delta=0,timer,epoch=0;
 const off=s=>{delta=s.val()||0};offset.on('value',off);
 let pending=null,armed=false;
 async function beat(){if(stop||!live)return;if(pending)return pending;const e=epoch;const job=(async()=>{try{await room.ref.update({[key]:stamp(),lastSeen:stamp()});if(!stop&&live&&e===epoch&&armed)onChange(true)}catch(err){if(!stop&&e===epoch)onChange(false);throw err}})();pending=job;try{await job}finally{if(pending===job)pending=null}}
 const listener=async s=>{const e=++epoch;live=s.val()===true;pending=null;armed=false;onChange(false);if(!live||stop)return;try{const registration=room.ref.parent.key==='puissanceV1'?Promise.resolve():pr.onDisconnect().set(0);await Promise.all([registration,beat()]);if(!stop&&e===epoch){armed=true;onChange(true)}}catch(err){if(!stop&&e===epoch)onChange(false)}};
 conn.on('value',listener);timer=setInterval(()=>beat().catch(()=>{}),room.ref.parent.key==='puissanceV1'?5000:20000);return {now:()=>Date.now()+delta,stop:()=>{stop=true;live=false;epoch++;clearInterval(timer);conn.off('value',listener);offset.off('value',off);pr.onDisconnect().cancel().catch(()=>{})}}}
 // Registre prive, indicatif en v1.7.2 (pas encore un quota de securite).
 function registryRef(room){return room.ref.root.child('registreSalonsV1').child(room.uid).child(room.ref.parent.key).child(room.code)}
 async function remember(room,v){if(room.ref.parent.key!=='puissanceV1')return;const role=v.host===room.uid?'host':v.guest===room.uid?'guest':null;if(!role||typeof v.created!=='number')return;room.registryCreated=v.created;try{await registryRef(room).set({created:v.created,role});console.info('Lola Game : salon enregistre',room.code,role)}catch(e){console.warn('Lola Game : registre indisponible',e)}}
 async function forget(room){if(room.ref.parent.key!=='puissanceV1'||typeof room.registryCreated!=='number')return;try{const ref=registryRef(room);await ref.get();await ref.transaction(v=>v===null||v.created===room.registryCreated?null:undefined,undefined,false)}catch(e){console.warn('Lola Game : retrait du registre impossible',e)}}
 async function registry(){const {uid,db}=await connect();return (await db.ref('registreSalonsV1/'+uid).get()).val()||{}}
 // Nettoyage opportuniste : aucune lecture globale, aucun changement de quota.
 const cleanupAge=75000, cleanupBatch=12;
 const physicallyExpired=(v,now)=>!!v&&['lastSeen','p0','p1'].every(k=>Number.isFinite(v[k])&&v[k]>=0&&now-v[k]>=cleanupAge);
 let cleanupPending=null, cleanupCursor=0;
 async function prune(ns){
  if(ns!=='puissanceV1')return;
  if(cleanupPending)return cleanupPending;
  const job=(async()=>{
   const {uid,db}=await connect(),now=await clock(db),base=db.ref('registreSalonsV1/'+uid+'/'+ns);
   const [reg,quota,global]=await Promise.all([base.get(),db.ref('quotasPuissanceV1/'+uid).get(),db.ref('quotasGlobauxV1/'+uid).get()]);
   const entries=reg.val()||{},q=quota.val()||{},g=global.val()||{},codes=new Set(Object.keys(entries));
   for(const k of ['a','b'])if(q[k])codes.add(q[k]);
   for(const k of ['a','b','c','d','e'])if(g[k]?.ns===ns)codes.add(g[k].code);
   const list=[...codes].filter(c=>typeof c==='string'&&/^[1-9][0-9]{5}$/.test(c)).sort();
   console.info('[Lola nettoyage 1753] candidats',list);if(!list.length)return;
   const offset=cleanupCursor%list.length;cleanupCursor=offset+cleanupBatch;
   const batch=[...list.slice(offset),...list.slice(0,offset)].slice(0,cleanupBatch);
   for(const code of batch){try{
    const old=entries[code],ref=db.ref(ns+'/'+code),v=(await ref.get()).val();
    const member=x=>x&&(x.host===uid||x.guest===uid);
    const same=x=>member(x)&&(!old||x.created===old.created);
    let gone=!v||!same(v);
    console.info('[Lola nettoyage 1753] examen',code,{present:!!v,member:!!member(v),same:!!same(v),age:v?now-v.lastSeen:null,eligible:!!same(v)&&physicallyExpired(v,now)});
    if(!gone&&physicallyExpired(v,now)){
     if(!maintenanceLoad)maintenanceLoad=load(maintenanceURL).catch(e=>{maintenanceLoad=null;throw e});
     await maintenanceLoad;
     gone=await window.LolaNettoyage.removeExpired(db,ns,code,v,now);

    }
    if(gone&&old){const r=await base.child(code).transaction(x=>x===null?null:x.created===old.created&&x.role===old.role?null:undefined,undefined,false);console.info('[Lola nettoyage 1753] registre',code,{committed:r.committed});}
    // Les références des salons expirés depuis moins de 75 s sont conservées.
   }catch(e){console.warn('Lola Game : nettoyage différé',code,e)}}
  })();cleanupPending=job;try{await job}finally{if(cleanupPending===job)cleanupPending=null}
 }
 // Nettoyage conservateur des quotas personnels : uniquement salons physiquement absents.
 let quotaCleanupPending=null;
 async function pruneQuotas(ns){
  if(ns!=='puissanceV1')return;
  if(quotaCleanupPending)return quotaCleanupPending;
  const job=(async()=>{
   const {uid,db}=await connect();
   const specs=[['quotasPuissanceV1','ab',false],['quotasGlobauxV1','abcde',true]];
   const missing=new Map();
   for(const [name,keys,global] of specs){
    const ref=db.ref(name+'/'+uid), initial=(await ref.get()).val()||{}, candidates={};
    for(const k of keys){const entry=initial[k],code=global?entry?.code:entry;
     if(global&&entry?.ns!==ns)continue;
     if(typeof code!=='string'||!/^[1-9][0-9]{5}$/.test(code))continue;
     if(!missing.has(code))missing.set(code,!(await db.ref(ns+'/'+code).get()).exists());
     if(missing.get(code))candidates[k]=code;
    }
    if(!Object.keys(candidates).length)continue;
    // Garder un abonnement actif pour alimenter le cache des transactions.
    let listener;
    try {
     await new Promise((resolve,reject)=>{
      listener=()=>resolve();ref.on('value',listener,reject);
     });
     let calls=0,reason='';
     const result=await ref.transaction(current=>{
      calls++;
      if(!current){reason='quota vide ou cache initial vide';return null;}
      const next={...current};let changed=false;
      for(const [k,code] of Object.entries(candidates)){
       const entry=current[k];if(global?(entry?.ns===ns&&entry?.code===code):entry===code){delete next[k];changed=true;}
      }
      if(!changed){reason='references deja modifiees';return;}
      reason='suppression proposee';
      if(![...keys].some(k=>next[k]!=null))return null;
      next.last=stamp();return next;
     },undefined,false);
     console.info('[Lola quotas 17545test]',name,{candidats:candidates,committed:result.committed,calls,reason,remaining:result.snapshot.val()});
    } catch(e){console.warn('[Lola quotas 17545test] transaction refusee',name,e.code,e.message);}
    finally{if(listener)ref.off('value',listener);}

   }
  })();quotaCleanupPending=job;try{await job}finally{if(quotaCleanupPending===job)quotaCleanupPending=null;}
 }
 async function recoverable(ns){if(ns!=='puissanceV1')return [];void (async()=>{const {db}=await connect();await maintenance(db);await prune(ns);await pruneQuotas(ns);})().catch(e=>console.warn('[Lola quotas 17545test] nettoyage différé',e));const {uid,db}=await connect(),now=await clock(db),snap=await db.ref('registreSalonsV1/'+uid+'/'+ns).get(),jobs=[];snap.forEach(c=>{jobs.push((async()=>{const old=c.val(),v=(await db.ref(ns+'/'+c.key).get()).val();if(!v||v.created!==old.created||expired(v,now)||(v.host!==uid&&v.guest!==uid))return null;const role=v.host===uid?'host':'guest';return {code:c.key,role,waiting:!v.guest,suspended:now-(v.p0||v.lastSeen)>=15000||!!v.guest&&now-(v.p1||v.lastSeen)>=15000,created:v.created}})())});return (await Promise.all(jobs)).filter(Boolean).sort((a,b)=>b.created-a.created)}
 async function close(room){const v=(await room.ref.get()).val();if(!v){await forget(room);return}if(v.host!==room.uid&&v.guest!==room.uid)throw Error('Salon non autorise');const ns=room.ref.parent.key;if(ns!=='puissanceV1'){await room.ref.remove();return}const changes={[ns+'/'+room.code]:null,['indexNettoyageV1/'+ns+'/'+room.code]:null};for(const uid of [v.host,v.guest])if(uid)changes['registreSalonsV1/'+uid+'/'+ns+'/'+room.code]=null;await room.ref.root.update(changes)}
 // Réinitialisation limitée aux espaces explicitement pris en charge.
 async function resetConnections(ns){
  if(ns!=='puissanceV1')throw Error('Jeu non compatible avec la réinitialisation.');
  const {uid,db}=await connect();
  await new Promise((resolve,reject)=>{const ref=db.ref('.info/connected');let timer;const cleanup=()=>{clearTimeout(timer);ref.off('value',listener)};const listener=s=>{if(s.val()===true){cleanup();resolve()}};timer=setTimeout(()=>{cleanup();reject(Error('Connexion réseau indisponible.'))},5000);ref.on('value',listener,e=>{cleanup();reject(e)})});
  const [reg,quota,global]=await Promise.all([db.ref('registreSalonsV1/'+uid+'/'+ns).get(),db.ref('quotasPuissanceV1/'+uid).get(),db.ref('quotasGlobauxV1/'+uid).get()]);
  const entries=reg.val()||{},q=quota.val()||{},g=global.val()||{};
  const codes=new Set(Object.keys(entries));for(const k of ['a','b'])if(q[k])codes.add(q[k]);for(const k of ['a','b','c','d','e'])if(g[k]?.ns===ns)codes.add(g[k].code);
  const result={closed:[],skipped:[],failed:[]};
  for(const code of codes){try{
   if(!/^[1-9][0-9]{5}$/.test(code))throw Error('Code invalide');
   const ref=db.ref(ns+'/'+code),v=(await ref.get()).val();
   if(!v||(v.host!==uid&&v.guest!==uid)||(entries[code]&&entries[code].created!==v.created)){result.skipped.push(code);continue;}
   await close({uid,ref,code,registryCreated:v.created});result.closed.push(code);
  }catch(e){result.failed.push({code,message:e.message});}}
  await prune(ns);return result;
 }
 return {expired,connect,maintenance,create,join,random,resume,presence,remember,forget,registry,prune,pruneQuotas,recoverable,close,resetConnections};
})();
