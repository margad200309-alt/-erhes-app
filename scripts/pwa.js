// Build-ийн дараа ажиллана: вэб апп-ыг утсанд "апп шиг" суулгадаг (PWA) болгоно.
// Апп-ын код, логикт огт хүрэхгүй — зөвхөн dist/ дотор файл нэмж, index.html-ийн <head>-д мөр нэмнэ.
// Хэрэглээ: BASE_URL=/-erhes-app node scripts/pwa.js dist
const fs = require('fs');
const path = require('path');

const out = process.argv[2] || 'dist';
const base = ((process.env.BASE_URL || '').replace(/\/+$/, '')) + '/';

for (const f of fs.readdirSync('pwa')) fs.copyFileSync(path.join('pwa', f), path.join(out, f));

fs.writeFileSync(path.join(out, 'manifest.webmanifest'), JSON.stringify({
  name: 'Эрхэс ресторан',
  short_name: 'Эрхэс',
  description: 'Эрхэс ресторан — хоол захиалга, хүргэлт',
  lang: 'mn',
  id: base,
  start_url: base,
  scope: base,
  display: 'standalone',
  orientation: 'portrait',
  theme_color: '#0B1F3A',
  background_color: '#FFFFFF',
  icons: [
    { src: base + 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: base + 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: base + 'maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
}, null, 2));

// Кэш хийдэггүй service worker: шинэ хувилбар гарахад хуучин нь хэзээ ч гацахгүй.
// Push мэдэгдлийг харуулж, дарахад тухайн захиалгын хуудсыг нээнэ.
fs.writeFileSync(path.join(out, 'sw.js'), `self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('push',e=>{
  let d={};try{d=e.data?e.data.json():{}}catch(_){d={body:e.data&&e.data.text()}}
  const m=/order\\/(\\d+)/.exec(d.url||'');
  e.waitUntil(Promise.all([
    self.registration.showNotification(d.title||'Эрхэс',{body:d.body||'',icon:'icon-192.png',badge:'icon-192.png',tag:m?'order-'+m[1]:undefined,renotify:true,data:{url:d.url||''}}),
    self.clients.matchAll({type:'window',includeUncontrolled:true}).then(ws=>ws.forEach(w=>w.postMessage({type:'push',data:{orderId:m?m[1]:null}})))
  ]));
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  const u=new URL((e.notification.data&&e.notification.data.url)||'',self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(ws=>{
    const w=ws.find(x=>x.url.startsWith(self.registration.scope));
    // Апп нээлттэй бол дотор нь нээлгэнэ; 1.5 секундэд хариугүй бол хуудсыг шууд нээнэ
    if(w)return w.focus().then(()=>new Promise((ok,no)=>{
      const c=new MessageChannel();c.port1.onmessage=ok;setTimeout(no,1500);
      w.postMessage({type:'open',url:(e.notification.data&&e.notification.data.url)||''},[c.port2]);
    })).catch(()=>w.navigate(u)).catch(()=>self.clients.openWindow(u));
    return self.clients.openWindow(u);
  }));
});
`);

const head = [
  `<link rel="manifest" href="${base}manifest.webmanifest"/>`,
  `<meta name="theme-color" content="#0B1F3A"/>`,
  `<link rel="apple-touch-icon" href="${base}apple-touch-icon.png"/>`,
  `<meta name="apple-mobile-web-app-capable" content="yes"/>`,
  `<meta name="mobile-web-app-capable" content="yes"/>`,
  `<meta name="apple-mobile-web-app-title" content="Эрхэс"/>`,
  `<meta name="apple-mobile-web-app-status-bar-style" content="default"/>`,
  `<script>if('serviceWorker' in navigator)addEventListener('load',function(){navigator.serviceWorker.register('${base}sw.js',{scope:'${base}'}).catch(function(){})})</script>`,
].join('');

const idx = path.join(out, 'index.html');
let html = fs.readFileSync(idx, 'utf8');
if (!html.includes('rel="manifest"')) html = html.replace('</head>', head + '</head>');
// iPhone-ий доод зураас (home indicator)-ыг апп тооцож, таб цэс бүтэн харагдана
html = html.replace(/<meta name="viewport" content="([^"]*)"/, (m, c) => c.includes('viewport-fit') ? m : `<meta name="viewport" content="${c}, viewport-fit=cover"`);
html = html.replace('<html lang="en">', '<html lang="mn">'); // хөтөч "орчуулах уу?" гэж асуухгүй
// Код ачаалагдах хооронд хоосон цагаан биш, эхлэх бичлэгийн эхний кадр (лого) харагдана. React эхлэхэд өөрөө арилна.
fs.copyFileSync('assets/intro/poster.jpg', path.join(out, 'boot.jpg'));
html = html.replace('<div id="root"></div>', `<div id="root"><div style="position:fixed;inset:0;background:#fff;display:flex;align-items:center;justify-content:center"><img src="${base}boot.jpg" alt="Эрхэс" style="width:min(78vw,50vh,420px);height:min(78vw,50vh,420px)"/></div></div>`);
fs.writeFileSync(idx, html);
console.log('PWA ready, base =', base);
