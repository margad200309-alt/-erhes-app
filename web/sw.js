// Захиалгын мэдэгдэл. Кэш хийдэггүй тул сайтын шинэ хувилбар хэзээ ч гацахгүй.
addEventListener('install',()=>skipWaiting());
addEventListener('activate',e=>e.waitUntil(clients.claim()));
const pages=()=>clients.matchAll({type:'window',includeUncontrolled:true}).then(a=>a.filter(w=>w.url.startsWith(registration.scope)&&!w.url.includes('admin.html')));
addEventListener('push',e=>{
  let d={};try{d=e.data.json()}catch(_){}
  const id=Number(d.order)||0;
  e.waitUntil(Promise.all([
    registration.showNotification(d.title||'Эрхэс ресторан',{body:d.body||'',icon:'img/icon-192.png',lang:'mn',data:{id},...(id?{tag:'order-'+id,renotify:true}:{})}),
    pages().then(a=>a.forEach(w=>w.postMessage({type:'push',id})))]));
});
addEventListener('notificationclick',e=>{
  e.notification.close();const id=e.notification.data&&e.notification.data.id;
  e.waitUntil(pages().then(a=>{
    if(a[0]){a[0].postMessage({type:'open',id});return a[0].focus()}
    return clients.openWindow('index.html'+(id?'#order='+id:''))}));
});
