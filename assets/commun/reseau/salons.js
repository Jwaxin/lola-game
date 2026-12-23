/* Lola Game — salons v0.4.5 : création et arrivée, SDK compat chargé à la demande. */
window.LolaSalons = (()=>{
 let init;
 const load=src=>new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.onload=resolve;s.onerror=()=>reject(new Error('Chargement réseau impossible'));document.head.append(s)});
 async function connect(){if(!init)init=(async()=>{for(const n of ['app','auth','database'])await load('https://www.gstatic.com/firebasejs/10.14.1/firebase-'+n+'-compat.js');await load('../firebase-config.js');if(!firebase.apps.length)firebase.initializeApp(window.LOLA_FIREBASE);const a=firebase.auth();await new Promise((ok,fail)=>{const off=a.onAuthStateChanged(()=>{off();ok()},fail)});if(!a.currentUser)await a.signInAnonymously();return {uid:a.currentUser.uid,db:firebase.database()}})();return init}
 const random=n=>{const a=new Uint32Array(1);const limit=Math.floor(4294967296/n)*n;do{crypto.getRandomValues(a)}while(a[0]>=limit);return a[0]%n};
 const stamp=()=>firebase.database.ServerValue.TIMESTAMP;
 async function clock(db){const s=await db.ref('.info/serverTimeOffset').once('value');return Date.now()+(s.val()||0)}
 async function cleanup(ns,db){
 const now=await clock(db),cutoff=now-1805000;
 console.info('Lola Game : avant recherche', JSON.stringify({ns,now,cutoff,local:Date.now(),offset:now-Date.now(),date:new Date(now).toISOString()}));
 const snap=await db.ref(ns).orderByChild('lastSeen').endAt(cutoff).limitToFirst(30).get();
 console.info('Lola Game : nettoyage', {now,cutoff,found:snap.numChildren()});
 const jobs=[];snap.forEach(c=>{jobs.push((async()=>{try{
 await c.ref.get();
 const r=await c.ref.transaction(v=>v===null?null:typeof v.lastSeen==='number'&&v.lastSeen<=cutoff?null:undefined,undefined,false);
 console.info('Lola Game : résultat nettoyage',c.key,r.committed,r.snapshot.exists());
 }catch(err){console.warn('Lola Game : suppression du salon expiré refusée',c.key,err)}})())});await Promise.all(jobs)}
 async function create(ns){const {uid,db}=await connect();await cleanup(ns,db).catch(err=>console.warn('Lola Game : recherche des salons expirés impossible',err));for(let i=0;i<8;i++){const code=String(100000+random(900000)),ref=db.ref(ns+'/'+code);await ref.get();const r=await ref.transaction(v=>v===null?{host:uid,guest:'',first:-1,moves:'',round:0,request:-1,created:stamp(),lastSeen:stamp(),p0:0,p1:0}:undefined,undefined,false);if(r.committed)return {code,ref,uid}}throw Error('Impossible de créer un salon. Réessaie.')}
 async function join(ns,code){if(!/^[1-9][0-9]{5}$/.test(code))throw Error('Code à six chiffres invalide.');const {uid,db}=await connect(),ref=db.ref(ns+'/'+code),s=await ref.get();if(!s.exists())throw Error('Salon introuvable.');const first=random(2),now=await clock(db);const r=await ref.transaction(v=>{if(v===null)return null;if(v.host===uid||v.guest===uid)return v;if(v.guest!==''||now-v.lastSeen>=1800000)return;return {...v,guest:uid,first,lastSeen:stamp()}},undefined,false);const v=r.snapshot.val();if(!r.committed||!v||(v.host!==uid&&v.guest!==uid))throw Error('Salon complet ou expiré.');return {code,ref,uid}}
 async function resume(ns,code){const {uid,db}=await connect(),ref=db.ref(ns+'/'+code),s=await ref.get(),v=s.val();if(!v||(v.host!==uid&&v.guest!==uid)||await clock(db)-v.lastSeen>=1800000)throw Error('Salon fermé ou expiré.');return {code,ref,uid}}
 function presence(room,seat,onChange){const db=room.ref.root, conn=db.child('.info/connected'),offset=db.child('.info/serverTimeOffset'), key='p'+seat,pr=room.ref.child(key);let live=false,stop=false,delta=0,timer,epoch=0;
 const off=s=>{delta=s.val()||0};offset.on('value',off);
 let pending=null,armed=false;
 async function beat(){if(stop||!live)return;if(pending)return pending;const e=epoch;const job=(async()=>{try{await room.ref.update({[key]:stamp(),lastSeen:stamp()});if(!stop&&live&&e===epoch&&armed)onChange(true)}catch(err){if(!stop&&e===epoch)onChange(false);throw err}})();pending=job;try{await job}finally{if(pending===job)pending=null}}
 const listener=async s=>{const e=++epoch;live=s.val()===true;pending=null;armed=false;onChange(false);if(!live||stop)return;try{const registration=pr.onDisconnect().set(0);await Promise.all([registration,beat()]);if(!stop&&e===epoch){armed=true;onChange(true)}}catch(err){if(!stop&&e===epoch)onChange(false)}};
 conn.on('value',listener);timer=setInterval(()=>beat().catch(()=>{}),20000);return {now:()=>Date.now()+delta,stop:()=>{stop=true;live=false;epoch++;clearInterval(timer);conn.off('value',listener);offset.off('value',off);pr.onDisconnect().cancel().catch(()=>{})}}}
 return {connect,create,join,random,resume,presence};
})();
