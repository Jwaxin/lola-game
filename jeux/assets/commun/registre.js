/* Lola Game — registre graphique commun V1 */
(function(){
  const base = new URL('.', document.currentScript.src);
  const files = Object.freeze({cookie:'objets/cookie.webp',cookie_dore:'objets/cookie_dore.webp',cookie_maudit:'objets/cookie_maudit.webp',bombe:'objets/bombe.webp'});
  const url = id => Object.prototype.hasOwnProperty.call(files,id) ? new URL(files[id],base).href : null;
  async function preload(ids=Object.keys(files), timeout=4000){
    const pairs = await Promise.all(ids.map(id=>new Promise(resolve=>{
      const src=url(id); if(!src){resolve([id,null]);return;}
      const img=new Image(); let done=false;
      const finish=value=>{if(done)return;done=true;clearTimeout(timer);img.onload=null;img.onerror=null;resolve([id,value]);};
      const timer=setTimeout(()=>finish(null),timeout);
      img.onerror=()=>finish(null);
      img.onload=()=>{if(img.decode)img.decode().then(()=>finish(img),()=>finish(null));else finish(img);};
      img.src=src;
    })));
    return Object.fromEntries(pairs);
  }
  window.LolaGraphismes=Object.freeze({files,url,preload});
})();
