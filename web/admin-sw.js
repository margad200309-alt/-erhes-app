// Ажилтны мэдэгдэл: шинэ захиалга. Кэш хийдэггүй.
addEventListener('install',()=>skipWaiting());
addEventListener('activate',e=>e.waitUntil(clients.claim()));
addEventListener('push',e=>{let d={};try{d=e.data.json()}catch(_){}
  const id=Number(d.order)||0;
  e.waitUntil(registration.showNotification(d.title||'Шинэ захиалга',{body:d.body||'',icon:'img/icon-192.png',lang:'mn',requireInteraction:true,vibrate:[300,150,300],...(id?{tag:'staff-'+id,renotify:true}:{})}))});
addEventListener('notificationclick',e=>{e.notification.close();
  e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(a=>{const w=a.find(x=>x.url.startsWith(registration.scope));
    if(w){w.postMessage({type:'staff-open'});return w.focus()}return clients.openWindow('admin.html')}))});
