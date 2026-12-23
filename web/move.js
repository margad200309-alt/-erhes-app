// Хуучин github.io хаягаар орсон хүнийг erkhesgobi.mn руу шилжүүлнэ (хуудас, #захиалга хэвээр).
// Хуучин хаягийн мэдэгдлийг хаана: эс бөгөөс нэг утсанд мэдэгдэл давхар ирнэ.
if(/\.github\.io$/.test(location.hostname)){
  const to='https://erkhesgobi.mn/'+location.pathname.split('/').pop()+location.search+location.hash;
  const off=async()=>{for(const r of await navigator.serviceWorker.getRegistrations()){const s=r.pushManager&&await r.pushManager.getSubscription();if(s)await s.unsubscribe()}};
  window.stop();
  Promise.race([off().catch(()=>{}),new Promise(r=>setTimeout(r,1500))]).then(()=>location.replace(to));
}
