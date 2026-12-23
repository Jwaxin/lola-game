/* Lola Game — maintenance collective v1, namespaces explicitement migrés. */
window.LolaNettoyage=(()=>{
 const age=1815000, batch=10, namespaces=['puissanceV1'];
 let pending=null,last=0; const cursors={};
 const eligible=(v,now)=>!!v&&['lastSeen','p0','p1'].every(k=>Number.isFinite(v[k])&&v[k]>=0&&now-v[k]>=age);
 async function sweep(db,ns,now){
  const base=db.ref('indexNettoyageV1/'+ns), cursor=cursors[ns];
  let q=base.orderByValue().endAt(now-age).limitToFirst(batch);
  if(cursor)q=q.startAfter(cursor.value,cursor.key);
  const snap=await q.once('value'), entries=[];snap.forEach(c=>{entries.push({key:c.key,value:c.val()});});
  cursors[ns]=entries.length===batch?entries[entries.length-1]:null;
  for(const entry of entries){try{
   if(!/^[1-9][0-9]{5}$/.test(entry.key)||!Number.isFinite(entry.value))continue;
   const ref=db.ref(ns+'/'+entry.key),v=(await ref.get()).val();
   if(v&&v.created===entry.value){
    if(!eligible(v,now))continue;
    const result=await ref.transaction(x=>x===null?null:x.created===entry.value&&eligible(x,now)?null:undefined,undefined,false);
    if(!result.committed||result.snapshot.exists())continue;
   }
   // Le serveur interdit de retirer l'index d'un salon de même génération encore présent.
   const result=await base.child(entry.key).transaction(x=>x===null?null:x===entry.value?null:undefined,undefined,false);
   console.info('[Lola maintenance] index',ns,entry.key,result.committed);
  }catch(e){console.warn('[Lola maintenance] candidat différé',ns,entry.key,e.code||e.message);}}
  console.info('[Lola maintenance] examinés',ns,entries.length);
 }
 function run(db){if(pending)return pending;if(Date.now()-last<60000)return Promise.resolve();last=Date.now();pending=(async()=>{const offset=(await db.ref('.info/serverTimeOffset').once('value')).val()||0;const now=Date.now()+offset;for(const ns of namespaces)await sweep(db,ns,now);})().finally(()=>{pending=null});return pending;}
 return {run};
})();
