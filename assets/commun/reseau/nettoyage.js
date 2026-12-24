/* Lola Game — maintenance collective v1, namespaces explicitement migrés. */
window.LolaNettoyage=(()=>{
 const age=75000, margin=5000, batch=10, namespaces=['puissanceV1'];
 let pending=null,last=0; const cursors={};
 const eligible=(v,now)=>!!v&&['lastSeen','p0','p1'].every(k=>Number.isFinite(v[k])&&v[k]>=0&&now-v[k]>=age);
 // Suppression multi-chemins atomique : aucune lecture du registre d'autrui.
 async function removeExpired(db,ns,code,v,now){
  if(!namespaces.includes(ns)||!eligible(v,now))return false;
  const current=(await db.ref(ns+'/'+code).get()).val();
  if(!current||current.created!==v.created||current.host!==v.host||current.guest!==v.guest||!eligible(current,now))return false;
  const changes={[ns+'/'+code]:null,['indexNettoyageV1/'+ns+'/'+code]:null};
  for(const uid of [current.host,current.guest])if(uid)changes['registreSalonsV1/'+uid+'/'+ns+'/'+code]=null;
  await db.ref().update(changes);
  console.info('[Lola maintenance 17545test] suppression atomique',code);
  return true;
 }
 async function sweep(db,ns,now){
  const base=db.ref('indexNettoyageV1/'+ns), cursor=cursors[ns];
  let q=base.orderByValue().endAt(now-age-margin).limitToFirst(batch);
  if(cursor)q=q.startAfter(cursor.value,cursor.key);
  console.info('[Lola maintenance 17545test] requête',ns,{now,cutoff:now-age-margin,batch,cursor});
  const snap=await q.once('value'), entries=[];snap.forEach(c=>{entries.push({key:c.key,value:c.val()});});
  cursors[ns]=entries.length===batch?entries[entries.length-1]:null;
  for(const entry of entries){try{
   if(!/^[1-9][0-9]{5}$/.test(entry.key)||!Number.isFinite(entry.value))continue;
   const ref=db.ref(ns+'/'+entry.key),v=(await ref.get()).val();
   console.info('[Lola maintenance 17545test] candidat',entry.key,{present:!!v,same:!!v&&v.created===entry.value,eligible:eligible(v,now)});
   if(v&&v.created===entry.value){
    if(!eligible(v,now))continue;
    await removeExpired(db,ns,entry.key,v,now);
    continue;
   }
   // Le serveur interdit de retirer l'index d'un salon de même génération encore présent.
   const result=await base.child(entry.key).transaction(x=>x===null?null:x===entry.value?null:undefined,undefined,false);
   console.info('[Lola maintenance] index',ns,entry.key,result.committed);
  }catch(e){console.warn('[Lola maintenance] candidat différé',ns,entry.key,e.code||e.message);}}
  console.info('[Lola maintenance] examinés',ns,entries.length);
 }
 function run(db){if(pending)return pending;if(Date.now()-last<10000)return Promise.resolve();last=Date.now();pending=(async()=>{const offset=(await db.ref('.info/serverTimeOffset').once('value')).val();if(!Number.isFinite(offset))throw Error('Décalage serveur indisponible');const now=Date.now()+offset;for(const ns of namespaces)await sweep(db,ns,now);})().finally(()=>{pending=null});return pending;}
 return {run,removeExpired};
})();
