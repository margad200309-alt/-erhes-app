{
const $=s=>document.querySelector(s),F=$('#checkoutView');
let S=CONFIG,MENU_NOW=[],map,pin,pos=null,trackTimer,lastFocus=null,tmap=null,liveD=null;
const cart=new Map(),ZC=['#157a4a','#d18a00','#c23030','#6b3fa0'];
const PAY_IC={cash:'banknote',transfer:'landmark',qpay:'qr-code'};
const PAY_SUB=()=>({cash:tx('pay_cash_sub'),transfer:tx('pay_transfer_sub'),qpay:tx('pay_qpay_sub')});
const val=n=>(F.querySelector(`[name=${n}]:checked`)||F.elements[n]).value;
const item=id=>MENU_NOW.find(m=>m.id===id);
const cartList=()=>[...cart].map(([id,qty])=>({m:item(id),qty})).filter(x=>x.m);
const subtotal=()=>cartList().reduce((s,x)=>s+x.m.price*x.qty,0);
const count=()=>cartList().reduce((s,x)=>s+x.qty,0);
// Энэ хөтөч дээрх захиалгын лавлагаа. u = бүртгэлийн id; нэвтрээгүй өгсөн бол u байхгүй.
// Хүн бүр зөвхөн өөрийнхөө захиалгыг харна (нэвтрээгүй захиалга бүртгэлийн жагсаалтад холилдохгүй)
const refs=()=>ls.get('erkhes_my',[]),mine=()=>refs().filter(x=>user?x.u===user.id:!x.u);
let user=null,prof=null,loginOn=false;
const pic=(m,cls='pic')=>`<span class="${cls}"><span class="ph">${ic('utensils')}</span>${dishSrc(m)?`<img loading="lazy" alt="${esc(dn(m))}" src="${esc(dishSrc(m))}" onerror="this.remove()">`:''}</span>`;
const fixImgs=root=>root.querySelectorAll('img').forEach(im=>{if(!im.dataset.fx){im.dataset.fx=1;im.addEventListener('error',()=>im.remove());if(im.complete&&!im.naturalWidth&&im.src)im.remove()}});

/* ---------- Харагдац ---------- */
// Footer: Буудал цэсэнд буудлын нэр, утас, 24 цаг, бусад хуудсанд рестораных
let HID='erkhes',HOME='land'; // HID: аль буудлыг үзэж байна. HOME: утасны "буцах" товчны эцсийн хуудас
const htPhone=()=>HID==='khovuun'&&S.KHOVUUN_PHONE||S.HOTEL_PHONE||S.PHONE,htName=()=>tx(HID==='khovuun'?'place_h2':'ht_name');
function footTel(){const h=!$('#hotelView').hidden,t=h?htPhone():S.PHONE,f=$('#fPhone');f.href='tel:'+t;f.textContent=t;$('#fName').textContent=h?htName():tx('rest');$('#fHours').textContent=h?tx('ht_hours'):`${tx('daily')} ${S.OPEN}–${S.CLOSE}`}
// Хаягийн төгсгөл: #menu, #hotel, #khovuun. Шууд линк болно, дахин ачаалахад тэр хуудсандаа үлдэнэ
function syncHash(v){if(/^#order=/.test(location.hash))return;const h=v==='land'?'':v==='hotel'?(HID==='khovuun'?'#khovuun':'#hotel'):'#menu';if(location.hash!==h)history.replaceState(history.state,'',location.pathname+location.search+h)}
function view(v){
  if(v==='land')HOME='land';document.body.classList.toggle('atLand',v==='land');$('#landView').hidden=v!=='land';lhOpen(false);
  $('#homeView').hidden=v!=='menu';F.hidden=v!=='checkout';$('#trackView').hidden=v!=='track';$('#ordersView').hidden=v!=='orders';$('#hotelView').hidden=v!=='hotel';
  $('.foot').hidden=v==='track';
  footTel();
  if(v!=='track'){clearInterval(trackTimer);if(tmap){tmap.remove();tmap=null}}
  document.querySelectorAll('#bnav button').forEach(b=>b.classList.toggle('on',b.dataset.tab===(v==='orders'||v==='track'?'orders':v==='hotel'?'hotel':'home')));
  document.querySelectorAll('[data-place]').forEach(b=>b.classList.toggle('on',v!=='land'&&b.dataset.place===(v!=='hotel'?'menu':HID==='khovuun'?'khovuun':'hotel')));
  updateCart();renderLive();if(v==='menu'||v==='orders')refreshLive();scrollTo({top:0,behavior:'instant'});syncHash(v);holdBack();
}
// Хуудас солих хөдөлгөөн. Дэмждэггүй хөтөч, "хөдөлгөөн багасгах" тохиргоотой утсанд шууд солигдоно
const RANK={land:0,menu:1,hotel:2,khovuun:3,orders:4},here=()=>current()==='hotel'?HID==='khovuun'?'khovuun':'hotel':current();
function glide(to,fn){
  const a=RANK[here()],b=RANK[to];
  if(!document.startViewTransition||document.hidden||a==null||a===b||matchMedia('(prefers-reduced-motion:reduce)').matches)return fn();
  const R=document.documentElement;R.dataset.vt=a===0?'in':b===0?'out':b>a?'next':'prev';
  const t=document.startViewTransition(fn);t.ready.catch(()=>{});glide.t=t;t.finished.catch(()=>{}).then(()=>{if(glide.t===t)delete R.dataset.vt})}
// Утасны "буцах" товч: эхлээд нээлттэй цонхыг хааж, дараа нь нүүр рүү буцна (сайтаас шууд гарахгүй)
let guard=false;
const openOv=()=>['#sheet','#cartDrawer'].find(x=>!$(x).hidden);
function holdBack(){if(!guard&&(openOv()||current()!==HOME)){history.pushState({hold:1},'');guard=true}}
addEventListener('popstate',e=>{guard=false;const o=openOv();
  if(o)closeOverlay(o);else if(current()==='track'&&mine().length>1)renderOrders();else if(current()!==HOME){const v=HOME==='land'&&['menu','hotel'].includes(current())?'land':'menu',f=()=>view(v);e.hasUAVisualTransition?f():glide(v,f);return} // view дотроо holdBack дуудна
  holdBack()});
const current=()=>!$('#landView').hidden?'land':!$('#homeView').hidden?'menu':!F.hidden?'checkout':!$('#trackView').hidden?'track':!$('#hotelView').hidden?'hotel':'orders';

/* ---------- Нээлттэй цаг ---------- */
function refreshOpen(){
  const open=isOpen(S);
  $('#openBadge').textContent=open?tx('open'):tx('closed');$('#openBadge').className='status'+(open?'':' closed');
  $('#closedNote').hidden=open;$('#closedNote').innerHTML=`${ic('clock')}<span>${tx('closed_note',{a:esc(S.OPEN),b:esc(S.CLOSE)})}</span>`;
  const now=F.querySelector('[name=when][value=now]');now.disabled=!open;
  if(!open)F.querySelector('[name=when][value=later]').checked=true;
  fillSlots();syncWhen();paint();
}
const slotTx=s=>s.label.replace('Өнөөдөр',tx('today')).replace('Маргааш',tx('tomorrow')),whenTx=iso=>whenText(iso).replace('Өнөөдөр',tx('today'));
function fillSlots(){
  const keep=$('#slot').value,list=slots(S);
  $('#slot').innerHTML=list.map(s=>`<option value="${s.iso}">${slotTx(s)}</option>`).join('')||`<option value="">${tx('slot_none')}</option>`;
  if(list.some(s=>s.iso===keep))$('#slot').value=keep;
}
function syncWhen(){$('#slotField').hidden=val('when')!=='later'}

/* ---------- Цэс ---------- */
function dishHTML(m){
  const off=m.available===false;
  return`<article class="dish${off?' off':''}" data-id="${m.id}" data-name="${esc((LANG==='en'?dn(m)+' '+m.name:m.name).toLowerCase())}">
    <button type="button" class="open" data-open="${m.id}" aria-label="${tx('details_aria',{n:esc(dn(m))})}"></button>
    <div class="dTx"><h3>${esc(dn(m))}</h3>${m.ingredients||dd(m,'desc')?`<p>${esc(LANG==='en'?dd(m,'desc')||td(m.ingredients):m.ingredients||m.desc)}</p>`:''}
      <div class="meta"><span class="price">${money(m.price)}</span>${m.portion?`<span class="tag">${esc(td(m.portion))}</span>`:''}${off?`<span class="tag dark">${tx('sold_out')}</span>`:''}</div></div>
    ${pic(m).replace('</span>',`</span><span class="qty" data-q="${m.id}" hidden></span>`)}
    ${off?'':`<button type="button" class="add" data-add="${m.id}" aria-label="${tx('add_aria',{n:esc(dn(m))})}">${ic('plus')}</button>`}
  </article>`;
}
let pickedCat=null;
function markCat(id){
  const T=$('#tabs'),was=T.querySelector('.on');if(was&&'cat'+was.dataset.i===id)return;
  T.querySelectorAll('button').forEach(b=>b.classList.toggle('on','cat'+b.dataset.i===id));
  const on=T.querySelector('.on');if(on)T.scrollTo({left:on.offsetLeft-T.clientWidth/2+on.clientWidth/2,behavior:'smooth'});
}
function spyCat(){
  const secs=[...document.querySelectorAll('section.cat:not([hidden])')];if(!secs.length||!secs[0].offsetParent)return;
  if(pickedCat)return markCat(pickedCat);
  const line=$('#menuTop').getBoundingClientRect().bottom+60,end=innerHeight+scrollY>=document.documentElement.scrollHeight-4;
  const cur=end?secs[secs.length-1]:secs.filter(s=>s.getBoundingClientRect().top<=line).pop();
  if(cur)markCat(cur.id);
}
addEventListener('scroll',spyCat,{passive:true});
['wheel','touchmove','keydown'].forEach(n=>addEventListener(n,()=>{pickedCat=null},{passive:true}));
function renderMenu(){
  const cats=[...new Set(MENU_NOW.map(m=>m.cat))];
  $('#tabs').innerHTML=cats.map((c,i)=>`<button type="button" data-i="${i}">${esc(td(c))}</button>`).join('');
  $('#menu').innerHTML=cats.map((c,i)=>{const list=MENU_NOW.filter(m=>m.cat===c);
    return`<section class="cat" id="cat${i}"><div class="catHead"><h2>${esc(td(c))}</h2><span>${list.length}</span></div><div class="grid">${list.map(dishHTML).join('')}</div></section>`}).join('');
  const feat=(S.FEATURED||[]).map(item).filter(m=>m&&m.available!==false);
  $('#featuredSec').hidden=!feat.length;
  $('#featured').innerHTML=feat.map(m=>`<article class="fCard" data-id="${m.id}">
      <button type="button" class="open dish-open" data-open="${m.id}" aria-label="${tx('details_aria',{n:esc(dn(m))})}" style="position:absolute;inset:0;z-index:1;border:0;background:none;cursor:pointer"></button>
      ${pic(m).replace('</span>',`</span><span class="qty" data-q="${m.id}" hidden></span>`)}
      <div class="fTx"><b>${esc(dn(m))}</b><div class="price">${money(m.price)}</div></div>
      <button type="button" class="add" data-add="${m.id}" aria-label="${tx('add_aria',{n:esc(dn(m))})}">${ic('plus')}</button></article>`).join('');
  fixImgs(document);paint();
  $('#catRow').innerHTML=cats.map((c,i)=>`<button type="button" class="catBtn" data-i="${i}"><span class="ci">${ic(catIcon(c))}</span>${esc(td(c))}</button>`).join('');
  paint();
  // Дарсан ангилал нь хэрэглэгч өөрөө гүйлгэх хүртэл тэмдэглэгээтэй үлдэнэ (сүүлийн богино ангилал дээд хэсэгт хүрдэггүй)
  document.querySelectorAll('#tabs button,#catRow button').forEach(b=>b.onclick=()=>{pickedCat='cat'+b.dataset.i;document.getElementById(pickedCat).scrollIntoView({behavior:'smooth'});markCat(pickedCat)});
  spyCat();
  syncQty();
}
document.addEventListener('click',e=>{
  const o=e.target.closest('[data-open]'),a=e.target.closest('[data-add]');
  if(a){const m=item(+a.dataset.add);if(m)addToCart(m,1,a);}
  else if(o){const m=item(+o.dataset.open);if(m)openItem(m)}
});
$('#q').oninput=()=>{const t=$('#q').value.trim().toLowerCase();let total=0;
  document.querySelectorAll('section.cat').forEach(sec=>{let any=0;sec.querySelectorAll('.dish').forEach(d=>{const ok=!t||d.dataset.name.includes(t);d.hidden=!ok;any+=ok});sec.hidden=!any;total+=any});
  $('#noResults').hidden=!!total;$('#featuredSec').hidden=!!t||!(S.FEATURED||[]).length};
function addToCart(m,n,src){
  if(m.available===false)return;
  cart.set(m.id,Math.min(50,(cart.get(m.id)||0)+n));syncQty();
  flyToCart(src.closest('.dish,article')?.querySelector('img'),src);
  toast(tx('added',{n:dn(m)}),'ok');
}
// Сонгосон хоолны зураг баруун доод буланд байгаа сагс руу үсэрч орно
const bumpCart=()=>{const c=$('#cartbar');c.classList.remove('bump');void c.offsetWidth;c.classList.add('bump')};
function flyToCart(img,src,from){
  const to=$('#cartbar .cbI'),a=from||(img&&img.naturalWidth?img:src)?.getBoundingClientRect();
  if(!to||!a||!a.width||!document.body.animate||matchMedia('(prefers-reduced-motion:reduce)').matches)return bumpCart();
  const b=to.getBoundingClientRect(),z=72,x=a.left+a.width/2-z/2,y=a.top+a.height/2-z/2,dx=b.left+b.width/2-z/2-x,dy=b.top+b.height/2-z/2-y;
  const o=document.createElement('span'),i=document.createElement('span');o.className='flyDish';o.setAttribute('aria-hidden','true');o.style.left=x+'px';o.style.top=y+'px';
  if(img&&img.naturalWidth){const c=new Image();c.src=img.currentSrc||img.src;c.alt='';i.append(c)}
  o.append(i);document.body.append(o);
  const up=Math.min(90,Math.max(40,y-20)),t={duration:700,fill:'forwards'};
  o.animate([{transform:'none'},{transform:`translateX(${dx}px)`}],{...t,easing:'cubic-bezier(.35,.1,.6,1)'});
  i.animate([{transform:'scale(.7)',easing:'cubic-bezier(.2,.7,.4,1)'},{transform:`translateY(${-up}px) scale(1)`,offset:.35,easing:'cubic-bezier(.5,0,.8,.5)'},{transform:`translateY(${dy}px) scale(.35)`}],t)
    .finished.catch(()=>{}).then(()=>{o.remove();bumpCart()});
}
const saveCart=()=>ls.set('erkhes_cart',{at:Date.now(),c:[...cart]});
function syncQty(){saveCart();document.querySelectorAll('[data-q]').forEach(q=>{const n=cart.get(+q.dataset.q)||0;q.hidden=!n;q.textContent=n});updateCart()}
function updateCart(){
  const n=count(),v=current();
  $('#cartCount').textContent=n;$('#bnCount').textContent=n;$('#bnCount').hidden=!n;
  $('#cartbar').hidden=v!=='menu'&&(!n||v==='land'||v==='checkout');document.body.classList.toggle('hasCart',!$('#cartbar').hidden);
  const cb=$('#cartbar'),h=`<span class="cbI">${ic('shopping-bag')}${n?`<em class="n">${n}</em>`:''}</span><span class="sp">${n?tx('cart_see'):tx('cart')}</span>${n?`<strong>${money(subtotal())}</strong>`:''}`;
  if(cb.dataset.h!==h){cb.dataset.h=h;cb.innerHTML=h;cb.classList.toggle('empty',!n);paint()}
  if(!$('#cartDrawer').hidden)renderDrawer();
}

/* ---------- Хоолны дэлгэрэнгүй ---------- */
function openItem(m){
  const inCart=cart.get(m.id)||0;let q=inCart||1;
  const sh=$('#sheetIn'),off=m.available===false;
  sh.setAttribute('aria-label',tx('dish_aria'));
  sh.innerHTML=`<div class="sheetPic">${pic(m,'pic sheetPicIn').replace('class="pic sheetPicIn"','class="pic" style="position:absolute;inset:0;width:100%;height:100%;border-radius:0"')}
      <button type="button" class="xBtn" data-close aria-label="${tx('close')}">${ic('x')}</button></div>
    <div class="sBody"><h2>${esc(dn(m))}</h2><div class="sPrice">${money(m.price)}</div>
      ${dd(m,'desc')?`<p class="sDesc">${esc(dd(m,'desc'))}</p>`:''}
      ${m.portion||m.ingredients?`<dl class="specs">${m.portion?`<div>${ic('users')}<dt>${tx('portion')}</dt><dd>${esc(td(m.portion))}</dd></div>`:''}${m.ingredients?`<div>${ic('leaf')}<dt>${tx('ingredients')}</dt><dd>${esc(td(m.ingredients))}</dd></div>`:''}</dl>`:''}
    </div>
    ${off?`<div class="soldNote">${ic('circle-x')}${tx('sold_today')}</div>`:
    `<div class="sFoot"><div class="stepper"><button type="button" data-d="-1" aria-label="${tx('minus')}">${ic('minus')}</button><output id="sq">${q}</output><button type="button" data-d="1" aria-label="${tx('plus')}">${ic('plus')}</button></div>
      <button type="button" class="btn primary lg" id="addBtn"></button></div>`}`;
  fixImgs(sh);paint();
  const draw=()=>{const b=$('#addBtn');if(!b)return;$('#sq').textContent=q;
    b.innerHTML=q?`<span>${inCart?tx('update'):`${tx('plus')}<span class="long"> ${tx('to_cart')}</span>`}</span><span style="opacity:.6">·</span><span>${money(m.price*q)}</span>`:tx('remove_cart');
    b.classList.toggle('danger',!q);b.classList.toggle('primary',!!q)};
  sh.querySelectorAll('[data-d]').forEach(b=>b.onclick=()=>{q=Math.min(50,Math.max(inCart?0:1,q+ +b.dataset.d));draw()});
  if($('#addBtn'))$('#addBtn').onclick=e=>{const b=e.currentTarget;
    const im=sh.querySelector('.sheetPic img'),at=im&&im.getBoundingClientRect(),more=q>inCart;
    if(q){cart.set(m.id,q);toast(inCart?tx('cart_updated'):tx('added',{n:dn(m)}),'ok')}
    else cart.delete(m.id);syncQty();closeOverlay('#sheet');if(more)flyToCart(im,b,at||b.getBoundingClientRect())};
  draw();openOverlay('#sheet');
}
function openOverlay(sel){lastFocus=document.activeElement;$(sel).hidden=false;holdBack();document.body.style.overflow='hidden';
  const f=$(sel).querySelector('#addBtn,#toCheckout,#gIn,[data-close],#closeCart');f&&f.focus({preventScroll:true})}
function closeOverlay(sel){$(sel).hidden=true;if($('#sheet').hidden&&$('#cartDrawer').hidden)document.body.style.overflow='';lastFocus&&lastFocus.focus&&lastFocus.focus({preventScroll:true})}
$('#sheet').addEventListener('click',e=>{if(e.target.id==='sheet'||e.target.closest('[data-close]'))closeOverlay('#sheet')});
$('#cartDrawer').addEventListener('click',e=>{if(e.target.id==='cartDrawer')closeOverlay('#cartDrawer')});
$('#closeCart').onclick=()=>closeOverlay('#cartDrawer');
addEventListener('keydown',e=>{if(e.key!=='Escape')return;if(!$('#sheet').hidden)closeOverlay('#sheet');else if(!$('#cartDrawer').hidden)closeOverlay('#cartDrawer')});

/* ---------- Сагс (drawer) ---------- */
function renderDrawer(){
  const list=cartList();
  $('#cartFoot').hidden=!list.length;
  $('#cartItems').innerHTML=list.length?list.map(({m,qty})=>`<div class="cLine">${pic(m)}
      <div><b>${esc(dn(m))}</b><small>${money(m.price)}</small></div>
      <div class="right"><strong>${money(m.price*qty)}</strong>
        <div class="stepper sm"><button type="button" data-id="${m.id}" data-d="-1" aria-label="${qty>1?tx('minus'):tx('delete')}">${ic(qty>1?'minus':'trash-2')}</button><output>${qty}</output><button type="button" data-id="${m.id}" data-d="1" aria-label="${tx('plus')}">${ic('plus')}</button></div></div></div>`).join('')
    :`<div class="empty"><span class="ei">${ic('shopping-bag')}</span><b>${tx('cart_empty')}</b><span>${tx('cart_empty_tip')}</span></div>`;
  $('#dSub').textContent=money(subtotal());$('#dPackRow').hidden=!S.PACK_FEE;$('#dPack').textContent=money(S.PACK_FEE||0);
  $('#dFee').textContent=tx('fee_from_pick',{x:money(S.ZONES[0].fee)});
  $('#cartItems').querySelectorAll('[data-d]').forEach(b=>b.onclick=()=>{const id=+b.dataset.id,n=Math.min(50,(cart.get(id)||0)+ +b.dataset.d);n?cart.set(id,n):cart.delete(id);syncQty()});
  fixImgs($('#cartItems'));paint();
}
const openCart=()=>{renderDrawer();openOverlay('#cartDrawer')};
$('#cartBtn').onclick=openCart;$('#cartbar').onclick=openCart;
$('#toCheckout').onclick=()=>{if(!count())return;closeOverlay('#cartDrawer');view('checkout');renderSummary();fillMe();syncType();fillSlots()};
$('#editCart').onclick=openCart;

/* ---------- Ирж идэх (урьдчилж захиалаад ресторанд ирж идэх) ----------
   Серверт type='pickup' + dine_in, guests гэж очно. Тэмдэглэлийн эхэнд "Ирж идэх · N хүн" гэж бичигдэх тул админд шууд харагдана. */
let guests=2,whenKept=null;
const isDine=()=>val('type')==='dinein',noDelivery=()=>val('type')!=='delivery';
const dineOf=d=>d.dine_in?Number(d.guests)||1:0;
// Сервер dine_in-г хараахан мэдэхгүй бол энэ төхөөрөмж дээр хадгалснаар нөхнө
const trackOrder=async r=>{const d=await DB.track(r.id,r.token);if(d&&r.dine&&!d.dine_in){d.dine_in=true;d.guests=r.dine}return d};
$('#guests').onclick=e=>{const b=e.target.closest('[data-g]');if(!b)return;guests=Math.min(30,Math.max(1,guests+Number(b.dataset.g)));$('#gN').textContent=guests};

/* ---------- Checkout ---------- */
function renderSummary(){
  if(!count()){view('menu');return}
  $('#sumItems').innerHTML=cartList().map(({m,qty})=>`<li><span><b>${qty}×</b>${esc(dn(m))}</span><strong>${money(m.price*qty)}</strong></li>`).join('');
  totals();
}
function fee(){ // null = тооцох боломжгүй
  if(noDelivery())return 0;if(!pos)return null;
  const z=zoneOf(S,km(S.CENTER,[pos.lat,pos.lng]));return z<0?null:S.ZONES[z].fee;
}
function totals(){
  const f=fee(),sub=subtotal(),pickup=noDelivery(),pack=isDine()?0:S.PACK_FEE||0;
  $('#tPackRow').hidden=!pack;$('#tPack').textContent=money(pack);
  $('#tSub').textContent=money(sub);
  $('#tFee').textContent=pickup?'0₮':f===null?tx(pos?'pick_point':'fee_call'):money(f);
  $('#tFee').classList.toggle('muted',!pickup&&f===null);
  $('#tAll').textContent=f===null?money(sub+pack)+'+':money(sub+f+pack);
}
const paintLegend=()=>{$('#legend').innerHTML=S.ZONES.map((z,i)=>`<span><i style="background:${ZC[i]}"></i>${i?S.ZONES[i-1].km:0}–${z.km} ${tx('km')} · ${money(z.fee)}</span>`).join('');};
function initMap(){
  if(map){setTimeout(()=>map.invalidateSize(),60);return}
  map=L.map('map',{scrollWheelZoom:false,maxBounds:S.BOUNDS,maxBoundsViscosity:.9,minZoom:13}).setView(S.CENTER,15);
  baseLayers(map,[tx('plain'),tx('sat')]);
  [...S.ZONES].reverse().forEach((z,ri)=>{const i=S.ZONES.length-1-ri;L.circle(S.CENTER,{radius:z.km*1000,color:ZC[i],weight:1.5,fillColor:ZC[i],fillOpacity:.06,interactive:false}).addTo(map)});
  L.circleMarker(S.CENTER,{radius:9,color:'#fff',weight:3,fillColor:'#1f3a99',fillOpacity:1}).addTo(map).bindTooltip(tx('rest'));
  map.on('click',e=>setPos(e.latlng));
  paintLegend();
  setTimeout(()=>map.invalidateSize(),60);
}
function setPos(ll){
  pos=ll;if(pin)pin.setLatLng(ll);else{pin=L.marker(ll,{draggable:true,icon:L.divIcon({className:'',html:`<span class="pinHome">${ic('house')}</span>`,iconSize:[40,40],iconAnchor:[20,40]})}).addTo(map);pin.on('dragend',()=>setPos(pin.getLatLng()));paint()}
  const d=km(S.CENTER,[ll.lat,ll.lng]),z=zoneOf(S,d);
  $('#zoneInfo').className='zone '+(z<0?'bad':'ok');
  const nb=nearest(ll.lat,ll.lng),near=nb?`<span class="near">${tx('nearby')} ${esc(nb.l[0])}${nb.d<15?'':` (${Math.round(nb.d/10)*10} ${tx('m')})`}</span>`:'';
  $('#zoneInfo').innerHTML=z<0?`${ic('triangle-alert')}<span>${tx('zone_bad',{d:d.toFixed(1),p:esc(S.PHONE)})}${near}</span>`
    :`${ic('circle-check')}<span>${tx('zone_ok',{d:d.toFixed(1),z:z+1})} <b>${money(S.ZONES[z].fee)}</b>${near}</span>`;
  $('#zoneInfo').insertAdjacentHTML('beforeend',`<button type="button" class="btn secondary sm" id="noPin">${tx('pin_clear')}</button>`);$('#noPin').onclick=clearPos;
  paint();totals();
}
function clearPos(){pos=null;if(pin){pin.remove();pin=null}$('#zoneInfo').className='zone';$('#zoneInfo').innerHTML=`${ic('map-pin')}<span data-i18n="zone_none">${tx('zone_none')}</span>`;paint();totals()}
function syncType(){
  const pickup=noDelivery(),dine=isDine();$('#deliveryBox').hidden=pickup;$('#pickupBox').hidden=!pickup;$('#dineBox').hidden=!dine;
  // Ирж идэхэд цагаа сонгуулна; буцаад хүргэлт сонговол өмнөх сонголт нь сэргэнэ
  $('#whenTitle').textContent=dine?tx('when_come'):tx('when_get');
  const W=v=>F.querySelector(`[name=when][value=${v}]`);
  if(dine&&whenKept===null){whenKept=val('when');W('later').checked=true;syncWhen()}
  else if(!dine&&whenKept!==null){if(whenKept==='now'&&!W('now').disabled)W('now').checked=true;whenKept=null;syncWhen()}
  if(!pickup){initMap();if(!pos&&prof&&prof.lat!=null)setPos(L.latLng(prof.lat,prof.lng))}totals();
}
function renderPay(){
  $('#paySeg').innerHTML=S.PAYMENTS.map((p,i)=>`<label class="opt"><input type="radio" name="payment" value="${esc(p.id)}"${i?'':' checked'}><span class="optBox"><span class="oi">${ic(PAY_IC[p.id]||'wallet')}</span><span><b>${esc(td(p.label))}</b><small>${esc(PAY_SUB()[p.id]||'')}</small></span></span></label>`).join('');
  F.querySelectorAll('[name=payment]').forEach(r=>r.onchange=payNote);payNote();paint();
}
// Данс: IBAN-тай нь болон дангаар нь тусад нь хуулна. d байвал (захиалга өгсний дараа) дүн, гүйлгээний утга нэмэгдэнэ
function bankBox(d){const b=S.BANK,row=(l,show,copy)=>`<div class="bkRow"><span><small>${l}</small><b>${esc(show)}</b></span>${copy?`<button type="button" class="btn secondary sm" data-copy="${esc(copy)}" aria-label="${tx('copy_aria',{x:l})}">${ic('copy')}${tx('copy')}</button>`:''}</div>`;
  return`<div class="bank">${row(tx('bank'),td(b.NAME))}${row(tx('iban'),`${b.IBAN} ${b.ACCOUNT}`,b.IBAN+b.ACCOUNT)}${row(tx('acc_no'),b.ACCOUNT,b.ACCOUNT)}${row(tx('holder'),td(b.HOLDER))}${d?row(tx('amount'),money(d.total),String(Number(d.total)))+row(tx('purpose'),String(Number(d.id)),String(Number(d.id))):''}</div>`}
async function copyText(t){try{await navigator.clipboard.writeText(t)}catch(e){
  const x=document.createElement('textarea');x.value=t;x.style.cssText='position:fixed;opacity:0';document.body.append(x);x.select();const ok=document.execCommand('copy');x.remove();if(!ok)return toast(tx('copy_fail'))}
  toast(`${tx('copied')} `+t,'ok')}
document.addEventListener('click',e=>{const b=e.target.closest('[data-copy]');if(b)copyText(b.dataset.copy)});
function payNote(){const n=$('#payNote'),p=val('payment');
  if(p==='transfer'&&S.BANK){n.innerHTML=bankBox()+`<span>${tx('pay_tr_note')}</span>`;return paint()}
  n.textContent=p==='transfer'?tx('pay_tr_none'):p==='cash'?tx('pay_cash_note'):''}

F.querySelectorAll('[name=type]').forEach(r=>r.onchange=syncType);
F.querySelectorAll('[name=when]').forEach(r=>r.onchange=syncWhen);
F.querySelectorAll('input,textarea').forEach(el=>el.addEventListener('input',()=>el.removeAttribute('aria-invalid')));
$('#back').onclick=()=>view('menu');
$('#gps').onclick=()=>{
  if(!navigator.geolocation)return toast(tx('gps_none'));
  const b=$('#gps');b.classList.add('loading');
  navigator.geolocation.getCurrentPosition(p=>{b.classList.remove('loading');const ll=L.latLng(p.coords.latitude,p.coords.longitude);setPos(ll);map.setView(ll,16)},
    ()=>{b.classList.remove('loading');toast(tx('gps_fail'))},{enableHighAccuracy:true,timeout:10000});
};
// Захиалгын давтагдашгүй код: яг ижил захиалгыг 30 минутын дотор дахин илгээвэл ижил код явна (сервер давхардуулахгүй)
function orderKey(o){const h=JSON.stringify(o),p=ls.get('erkhes_key',null);if(p&&p.h===h&&Date.now()-p.at<18e5)return p.k;
  const k=[...crypto.getRandomValues(new Uint8Array(16))].map(b=>b.toString(16).padStart(2,'0')).join('');ls.set('erkhes_key',{h,k,at:Date.now()});return k}
const errTx=e=>{if(e&&e.lost)return tx('err_lost');const k=Object.keys(ERR).find(k=>String(e&&e.message||e).includes(k));return k?tx('err_'+k):tx('err_send',{p:CONFIG.PHONE})};
function bad(el,msg){toast(msg);if(el){el.setAttribute('aria-invalid','true');el.scrollIntoView({block:'center',behavior:'smooth'});setTimeout(()=>el.focus({preventScroll:true}),300)}}
F.onsubmit=async e=>{
  e.preventDefault();
  const type=val('type'),later=val('when')==='later',phone=F.elements.phone.value.trim();
  if(!count())return toast(tx('cart_empty_dot'));
  if(type==='delivery'){if(!F.elements.address.value.trim())return bad(F.elements.address,tx('need_addr'));
    if(!pos&&!CONFIG.PIN_OPTIONAL){$('#map').scrollIntoView({block:'center',behavior:'smooth'});return toast(tx('need_point'))}
    if(pos&&fee()===null)return toast(tx('err_out_of_zone'))}
  if(!later&&!isOpen(S))return toast(tx('err_closed'));
  if(later&&!$('#slot').value)return bad($('#slot'),tx('need_slot'));
  if(!/^[0-9]{8}$/.test(phone))return bad(F.elements.phone,tx('need_phone'));if(!okPhone(phone))return bad(F.elements.phone,tx('bad_phone'));
  const dine=type==='dinein',note=F.elements.note.value.trim();
  const o={type:dine?'pickup':type,dine_in:dine,guests:dine?guests:null,scheduled_for:later?$('#slot').value:null,phone,note:dine?`Ирж идэх · ${guests} хүн${note?'. '+note:''}`:note,
    address:type==='delivery'?F.elements.address.value.trim():'',lat:type==='delivery'&&pos?pos.lat:null,lng:type==='delivery'&&pos?pos.lng:null,
    vat_type:'person',vat_reg:'',vat_name:'',
    payment:val('payment'),items:cartList().map(x=>({id:x.m.id,qty:x.qty}))};
  pushAuto();
  const btn=$('#send');btn.disabled=true;btn.classList.add('loading');
  try{
    const r=await DB.place(o,orderKey(o));ls.set('erkhes_key',null);const ref={id:Number(r.id),token:String(r.token)};if(dine)ref.dine=guests;
    ls.set('erkhes_my',[...refs(),user?{...ref,u:user.id}:ref].slice(-15));if(type==='delivery')ls.set('erkhes_addr',o.address);cart.clear();syncQty();F.elements.note.value='';
    rememberMe(o);track(ref);
  }catch(err){
    if(type==='delivery'&&!pos&&/invalid/.test(String(err&&err.message))){$('#map').scrollIntoView({block:'center',behavior:'smooth'});toast(tx('need_point'))} // сервер цэггүй захиалга авахгүй бол
    else toast(errTx(err));if(String(err.message).includes('sold_out'))load()}
  finally{btn.disabled=false;btn.classList.remove('loading')}
};

/* ---------- Захиалгын явц ---------- */
const STEP_IC={accepted:'circle-check',cooking:'chef-hat',delivering:'bike',ready:'hand-platter',done:'package-check'};
const HEAD=()=>({new:[tx('h_new'),tx('h_new_s')],accepted:[tx('h_accepted'),tx('h_accepted_s')],
  cooking:[tx('h_cooking'),tx('h_cooking_s')],delivering:[tx('h_delivering'),tx('h_delivering_s')],
  ready:[tx('h_ready'),tx('h_ready_s')],done:[tx('h_done'),tx('h_done_s')],cancelled:[tx('h_cancelled'),tx('h_cancelled_s')]});
const ALLSTEPS=d=>[['new',tx('st_sent')],...STEPS[d.type].map(([k,l])=>[k,{accepted:tx('st_accepted'),cooking:tx('h_cooking'),delivering:tx('st_way'),ready:tx('st_ready'),done:d.type==='delivery'?tx('st_delivered'):dineOf(d)?tx('st_served'):tx('st_taken')}[k]||l])];
const hm=iso=>iso?ubParts(new Date(iso)).hm:'';
function stepLabel(d){if(d.status==='new')return tx('st_waiting');if(d.status==='cancelled')return tx('st_cancelled');if(dineOf(d)&&d.status==='done')return tx('st_served');return STEPS[d.type].some(s=>s[0]===d.status)?{accepted:tx('st_accepted'),cooking:tx('h_cooking'),delivering:tx('st_way'),ready:tx('st_ready_pick'),done:d.type==='delivery'?tx('st_delivered'):tx('st_taken')}[d.status]:''}
let trackRef=null;
async function track(ref){
  trackRef=ref;
  view('track');
  $('#trackView').innerHTML=`<div class="tLayout"><div class="tMap"><div id="tmap"></div>
      <div class="tFloat"><button type="button" class="fab" id="tBack" aria-label="${tx('back')}">${ic('arrow-left')}</button><span class="oChip" id="oChip">${tx('ord_no')}${Number(ref.id)}</span><button type="button" class="fab" id="tFit" aria-label="${tx('fit_aria')}">${ic('locate-fixed')}</button></div></div>
    <div class="tSheet" id="tSheet"><div class="tBlock"><div class="sk" style="height:18px;width:40%"></div><div class="sk" style="height:30px;width:70%;margin-top:10px"></div><div class="sk" style="height:6px;margin-top:20px"></div></div><div class="tBlock"><div class="sk" style="height:120px"></div></div></div></div>`;
  paint();$('#tBack').onclick=()=>mine().length>1?renderOrders():view('menu');
  let first=true,shown=false;
  // Ачаалж чадахгүй бол хоосон skeleton-оор үлдээхгүй: шалтгаан ба "Дахин оролдох" товч харуулна
  const fail=e=>{console.warn('track failed:',e);if(shown)return; // өмнө нь харагдсан бол түр алдаанд хуудсыг солихгүй
    $('#tSheet').innerHTML=`<div class="empty"><span class="ei">${ic('wifi-off')}</span><b>${tx('tr_fail')}</b>
      <p class="small muted">${/function|does not exist|PGRST/i.test(String(e&&e.message))?tx('err_server'):/fetch|network/i.test(String(e&&e.message))?tx('err_net'):esc(String(e&&e.message||e||tx('err_netword')))}</p><button type="button" class="btn secondary" id="tRetry">${ic('refresh-cw')}${tx('retry')}</button></div>`;
    paint();$('#tRetry').onclick=()=>{$('#tSheet').innerHTML='<div class="tBlock sk"></div>';go()}};
  const go=async()=>{let d;try{d=await trackOrder(ref)}catch(e){return fail(e)}
    if(!d){$('#tSheet').innerHTML=`<div class="empty"><span class="ei">${ic('inbox')}</span><b>${tx('tr_none')}</b></div>`;paint();return clearInterval(trackTimer)}
    try{if(first){first=false;drawTrackMap(d)}else moveBike(d)}catch(e){console.warn('map failed:',e)} // газрын зураг ачаалагдаагүй ч мэдээлэл харагдана
    try{renderTrack(d);shown=true}catch(e){return fail(e)}if(['done','cancelled'].includes(d.status))clearInterval(trackTimer)};
  await go();clearInterval(trackTimer);trackTimer=setInterval(go,8000);
}
const divIcon=(cls,icon,size=40)=>L.divIcon({className:'',html:`<span class="${cls}">${ic(icon)}</span>`,iconSize:[size,size],iconAnchor:[size/2,size/2]});
let bike=null,routeLL=null;
function drawTrackMap(d){
  if(tmap){tmap.remove();tmap=null}bike=null;
  tmap=L.map('tmap',{zoomControl:false,attributionControl:true,maxBounds:S.BOUNDS,maxBoundsViscosity:.9,minZoom:13}).setView(S.CENTER,15);
  baseLayers(tmap,[tx('plain'),tx('sat')]);
  L.marker(S.CENTER,{icon:divIcon('pinRest','store'),interactive:false}).addTo(tmap);
  if(d.type==='delivery'&&d.lat!=null){
    const dest=[Number(d.lat),Number(d.lng)];routeLL=[S.CENTER,dest];
    L.polyline(routeLL,{color:'#fff',weight:9,opacity:.9}).addTo(tmap);
    L.polyline(routeLL,{color:'#1f3a99',weight:5,dashArray:'1 10',lineCap:'round'}).addTo(tmap);
    L.marker(dest,{icon:divIcon('pinHome','house'),interactive:false}).addTo(tmap);
    tmap.fitBounds(L.latLngBounds(routeLL),{padding:[70,70]});
  }else routeLL=null;
  moveBike(d);paint();
  $('#tFit').onclick=()=>routeLL?tmap.fitBounds(L.latLngBounds(routeLL),{padding:[70,70]}):tmap.setView(S.CENTER,16);
  setTimeout(()=>tmap&&tmap.invalidateSize(),80);
}
function moveBike(d){ // хүргэгчийн жинхэнэ GPS байхгүй тул замд гарсан хугацаа ба тооцоолсон хугацаагаар зам дагуу байрлуулна
  if(!tmap||!routeLL)return;
  if(d.status!=='delivering'){if(bike){bike.remove();bike=null}return}
  const e=eta(d,S),t0=Date.parse((d.status_times||{}).delivering||Date.now()),f=e?Math.min(.92,Math.max(.08,(Date.now()-t0)/Math.max(1,e.at-t0))):.5;
  const p=[routeLL[0][0]+(routeLL[1][0]-routeLL[0][0])*f,routeLL[0][1]+(routeLL[1][1]-routeLL[0][1])*f];
  if(bike)bike.setLatLng(p);else{bike=L.marker(p,{icon:divIcon('pinBike','bike',44),interactive:false,zIndexOffset:500}).addTo(tmap);paint()}
}
// Захиалгад монгол нэр хадгалагддаг. Англи дээр одоогийн цэсээс англи нэрийг нь олж харуулна
const orderName=i=>{const m=LANG==='en'&&item(Number(i.id));return m&&m.name===i.name?dn(m):i.name};
function renderTrack(d){
  const h=dineOf(d)&&d.status==='ready'?[tx('h_dine'),tx('h_dine_s')]:HEAD()[d.status]||HEAD().new,cancel=d.status==='cancelled',all=ALLSTEPS(d),cur=all.findIndex(x=>x[0]===d.status),e=eta(d,S),t=d.status_times||{};
  const deliv=d.type==='delivery',done=d.status==='done';
  $('#oChip').textContent=`${tx('ord_no')}${Number(d.id)}`;
  $('#tSheet').innerHTML=`
  <div class="tBlock"><div class="tHead"><div><span class="tLive${done||cancel?' off':''}"><i></i>${done?tx('done_tag'):cancel?tx('st_cancelled'):`${tx('live')} `+esc(hm(new Date().toISOString()))}</span>
      <h1>${h[0]}</h1><p>${h[1]}${deliv&&d.distance_km!=null&&!done&&!cancel?` · ${Number(d.distance_km).toFixed(1)} ${tx('km')}`:''}</p></div>
    ${e?`<div class="etaBox">${e.min>0?`<b>${e.min}<small>${tx('min')}</small></b><span>~${esc(hm(new Date(e.at).toISOString()))}</span>`:`<b style="font-size:18px">${tx('soon')}</b><span>${tx('arrives')}</span>`}</div>`:''}</div>
    ${cancel?'':`<div class="segBar">${all.map((x,i)=>`<i class="${i<cur||done?'done':i===cur?'now':''}"></i>`).join('')}</div>
    <div class="segLbl">${all.map((x,i)=>`<span class="${i<=cur?'on':''}">${x[1]}</span>`).join('')}</div>`}
    ${e?`<p class="small muted" style="margin-top:12px">${ic('info')} ${tx('eta_note')}</p>`:''}</div>
  ${S.BANK&&d.payment==='transfer'&&d.payment_status!=='paid'&&!cancel?`<div class="tBlock"><div class="bTitle">${tx('tr_bank')}</div>${feeTbd(d)?`<p class="small">${tx('fee_wait')}</p>`:bankBox(d)}</div>`:''}
  ${done||cancel?'':pushCard()}
  ${d.courier_name||d.courier_phone?`<div class="tBlock courier"><span class="cAv">${esc((d.courier_name||tx('courier')).trim()[0])}</span><div><b>${esc(d.courier_name||tx('courier'))}</b><small>${tx('your_courier')}</small></div>
    ${d.courier_phone?`<a class="callFab" href="tel:${esc(d.courier_phone)}" aria-label="${tx('courier_aria')}">${ic('phone')}</a>`:''}</div>`:''}
  ${cancel?'':`<div class="tBlock"><div class="bTitle">${tx('progress')}</div><ul class="tl">${all.map((x,i)=>`<li class="${i<cur||done?'done':i===cur?'now':''}"><span>${x[1]}</span><time>${i<=cur&&t[x[0]]?esc(hm(t[x[0]])):i===cur?tx('now'):''}</time></li>`).join('')}</ul></div>`}
  <div class="tBlock"><div class="route">
    <div>${ic('store')}<small>${tx('from')}</small><b>${esc(td(S.NAME))}</b><small>${esc(td(S.ADDRESS))}</small></div>
    <div>${ic(deliv?'map-pin':'flag')}<small>${deliv?tx('to'):dineOf(d)?tx('dinein'):tx('pickup')}</small><b>${deliv?esc(d.address||tx('your_addr')):dineOf(d)?tx('at_rest',{n:dineOf(d)}):tx('from_rest')}</b></div></div>
    <div class="rMeta">${ic(d.scheduled_for?'calendar-clock':'clock')}${d.scheduled_for?`${tx('sched')} `+esc(whenTx(d.scheduled_for)):`${tx('ordered')} `+esc(hm(d.created_at))} · ${{cash:tx('pay_cash'),transfer:tx('pay_transfer'),qpay:'QPay'}[d.payment]||esc(d.payment)}</div></div>
  <div class="tBlock"><div class="bTitle">${tx('your_order')}</div><ul class="sumItems" style="max-height:none">${d.items.map(i=>`<li><span><b>${Number(i.qty)}×</b>${esc(orderName(i))}</span><strong>${money(i.price*i.qty)}</strong></li>`).join('')}</ul>
    <dl class="totals" style="margin-bottom:0"><div><dt>${tx('food_total')}</dt><dd>${money(d.subtotal)}</dd></div><div><dt>${tx('delivery')}</dt><dd>${feeTbd(d)?tx('fee_call'):money(d.delivery_fee)}</dd></div>${d.pack_fee?`<div><dt>${tx('pack')}</dt><dd>${money(d.pack_fee)}</dd></div>`:''}<div class="grand"><dt>${tx('total')}</dt><dd>${money(d.total)}${feeTbd(d)?'+':''}</dd></div></dl></div>
  <a class="btn secondary block" href="tel:${esc(S.PHONE)}">${ic('phone')}${tx('call_rest')} ${esc(S.PHONE)}</a>`;
  paint();
}
/* Идэвхтэй захиалга: хөвөгч мөр + навигацийн товч */
async function refreshLive(){
  const last=mine().at(-1);liveD=null;
  if(last){try{const d=await trackOrder(last);if(d&&!['done','cancelled'].includes(d.status))liveD={d,ref:last}}catch(e){}}
  renderLive();
}
function renderLive(){
  const p=$('#livePill'),b=$('#trackBtn');
  b.hidden=false;b.classList.toggle('idle',!liveD);if(!liveD){b.querySelector('span').textContent=tx('progress');b.onclick=renderOrders}
  if(!liveD||current()==='track'||current()==='checkout'){p.hidden=true;if(liveD)b.querySelector('span').textContent=`#${liveD.d.id} · ${stepLabel(liveD.d)}`;return}
  const d=liveD.d,e=eta(d,S);
  p.innerHTML=`<span class="lpI">${ic(STEP_IC[d.status]||'receipt')}</span><span class="lpT"><b>${esc((HEAD()[d.status]||HEAD().new)[0])}</b><small>${tx('ord_no')}${Number(d.id)}${e?' · ~'+esc(hm(new Date(e.at).toISOString())):''}</small></span>${e&&e.min>0?`<span class="lpM">${e.min}<small>${tx('min')}</small></span>`:ic('chevron-right')}`;
  p.hidden=false;b.hidden=false;b.querySelector('span').textContent=`#${Number(d.id)} · ${stepLabel(d)}`;
  p.onclick=b.onclick=()=>track(liveD.ref);paint();
}
const renderStrip=refreshLive;
async function renderOrders(){
  view('orders');const list=mine().slice().reverse();
  $('#ordersView').innerHTML=`<h1>${tx('my_orders')}</h1>`+(list.length?'<div id="myList"><div class="sk" style="height:76px;border-radius:16px"></div></div>':`<div class="empty"><span class="ei">${ic('receipt')}</span><b>${tx('no_orders')}</b><span>${tx('no_orders_tip')}</span></div>`)+`
    <form class="panel findO" id="findO" novalidate><h2>${tx('find_order')}</h2><p class="muted">${tx('find_tip')}</p>
      <div class="findRow"><label class="field"><span>${tx('order_no')}</span><input name="no" inputmode="numeric" maxlength="10" placeholder="${tx('order_ph')}" autocomplete="off"></label>
      <label class="field"><span>${tx('phone')}</span><input name="phone" type="tel" inputmode="numeric" maxlength="8" placeholder="${tx('phone_ph')}" autocomplete="tel"></label>
      <button class="btn primary lg">${ic('search')}${tx('search')}</button></div></form>`;
  $('#findO').onsubmit=async e=>{e.preventDefault();const f=e.target.elements,no=f.no.value.replace(/\D/g,''),ph=f.phone.value.trim(),b=e.target.querySelector('button');
    if(!no)return bad(f.no,tx('need_order'));if(!/^[0-9]{8}$/.test(ph))return bad(f.phone,tx('need_phone'));
    b.disabled=true;b.classList.add('loading');
    try{const r=await DB.findOrder(+no,ph);if(r)return track({id:Number(r.id),token:String(r.token)});toast(tx('find_none'))}
    catch(err){const m=`${err.code||''} ${err.message||''}`;toast(/too_many/.test(m)?tx('find_many'):/fetch|network/i.test(m)?tx('err_net'):tx('find_fail',{p:S.PHONE}))}
    finally{b.disabled=false;b.classList.remove('loading')}};
  paint();if(!list.length)return;
  const rows=await Promise.all(list.map(async r=>{try{return{r,d:await trackOrder(r)}}catch(e){return{r,d:null}}}));
  $('#myList').innerHTML=rows.filter(x=>x.d).map(({d},i)=>{const live=!['done','cancelled'].includes(d.status);
    return`<button type="button" class="myO${live?' live':''}" data-i="${i}"><span class="lpI">${ic(live?STEP_IC[d.status]||'receipt':d.status==='done'?'package-check':'circle-x')}</span>
      <div><b>#${Number(d.id)} · ${esc(stepLabel(d))}</b><small>${esc(whenTx(d.created_at))} · ${tx('pcs',{n:d.items.reduce((s,i)=>s+Number(i.qty),0)})} · ${money(d.total)}</small></div>${ic('chevron-right')}</button>`}).join('')||`<p class="muted">${tx('orders_none')}</p>`;
  const ok=rows.filter(x=>x.d);$('#myList').querySelectorAll('.myO').forEach(b=>b.onclick=()=>track(ok[+b.dataset.i].r));paint();
}
/* ---------- Нэвтрэлт (заавал биш) ---------- */
const ADDR0=()=>tx('city');
const myName=()=>(prof&&prof.name)||(user&&user.user_metadata&&(user.user_metadata.full_name||user.user_metadata.name))||'';
const myPhone=()=>((user&&user.email||'').match(/^(\d{8})@/)||[])[1]||(prof&&prof.phone)||'';
const accLabel=()=>myName().trim()||myPhone()||tx('account'); // товч дээр: нэр, нэргүй бол утасны дугаар
function paintAcc(){
  const b=$('#accBtn');b.hidden=!loginOn;$('#coLogin').hidden=!loginOn||!!user;if(!loginOn)return;
  b.innerHTML=`${ic(user?'circle-user-round':'user')}<span>${user?esc(accLabel()):tx('login')}</span>`;b.setAttribute('aria-label',user?`${tx('my_account')}: ${accLabel()}`:tx('login'));b.title=user?accLabel():'';paint();
}
const AUTH_ERR=e=>{const m=`${e.code||''} ${e.message||''} ${e.status||''}`;
  return/captcha/i.test(m)?tx('captcha'):/invalid_credentials|Invalid login/i.test(m)?tx('bad_login'):/already|user_already_exists/i.test(m)?tx('have_acc'):
    /weak_password|at least/i.test(m)?tx('pw_short'):/rate|429/i.test(m)?tx('rate'):/fetch|network/i.test(m)?tx('err_net'):tx('unavail')};
let regMode=false,regName='';
function openAcc(){
  const p=prof||{},sh=$('#sheetIn');
  sh.innerHTML=`<div class="dHead"><h2>${user?tx('my_account'):tx('login')}</h2><button type="button" class="btn ghost icon" data-close aria-label="${tx('close')}">${ic('x')}</button></div><div class="sBody accBody">`+(user?`
    <form id="accForm" novalidate><label class="field"><span>${tx('name')}</span><input name="name" maxlength="80" autocomplete="name" value="${esc(p.name||(prof?'':myName()))}"></label>
      <label class="field"><span>${tx('phone')}</span><input name="phone" type="tel" inputmode="numeric" maxlength="8" placeholder="${tx('phone_ph')}" autocomplete="tel" value="${esc(p.phone||'')}"></label>
      <label class="field"><span>${tx('prof_addr')}</span><textarea name="address" maxlength="300" rows="2" placeholder="${tx('addr_ph')}">${esc(p.address||'')}</textarea></label>
      <button class="btn primary lg block">${tx('save')}</button></form>
    <div id="pushRow">${pushRow()}</div>
    <button type="button" class="btn secondary block" id="accOrders">${ic('receipt')}${tx('my_orders')}</button>
    <button type="button" class="btn ghost block" id="accOut">${ic('log-out')}${tx('logout')}</button>`:`
    <div class="seg accSeg" role="group"><button type="button" data-reg="0" aria-pressed="${!regMode}">${tx('login')}</button><button type="button" data-reg="1" aria-pressed="${regMode}">${tx('register')}</button></div>
    <form id="inForm" novalidate>${regMode?`<label class="field"><span>${tx('name')}</span><input name="name" maxlength="80" placeholder="${tx('name_ph')}" autocomplete="name"></label>`:''}<label class="field"><span>${tx('phone')}</span><input name="phone" type="tel" inputmode="numeric" maxlength="8" placeholder="${tx('phone_ph')}" autocomplete="username"></label>
      <label class="field"><span>${tx('password')}</span><input name="password" type="password" maxlength="72" placeholder="${regMode?tx('pw_ph'):''}" autocomplete="${regMode?'new-password':'current-password'}"></label>
      <button class="btn primary lg block" id="gIn">${regMode?tx('register'):tx('login')}</button>${regMode?`<p class="muted small regAgree">${tx('reg_agree')} <a href="privacy.html" target="_blank" rel="noopener">${tx('privacy')}</a>, <a href="privacy.html#terms" target="_blank" rel="noopener">${tx('terms')}</a></p>`:''}</form>
    <p class="hint">${regMode?tx('no_login'):`<button type="button" class="lnk" id="fgOpen">${tx('forgot_q')}</button>`}</p>`)+'</div>';
  paint();openOverlay('#sheet');
  if(!user){
    sh.querySelectorAll('[data-reg]').forEach(b=>b.onclick=()=>{const o=$('#inForm').elements,ph=o.phone.value;if(o.name)regName=o.name.value;regMode=b.dataset.reg==='1';openAcc();const n=$('#inForm').elements;n.phone.value=ph;if(n.name)n.name.value=regName});
    if($('#fgOpen'))$('#fgOpen').onclick=()=>openForgot(1,$('#inForm').elements.phone.value.trim());
    $('#inForm').onsubmit=async e=>{e.preventDefault();const f=e.target.elements,ph=f.phone.value.trim(),pw=f.password.value,nm=f.name?f.name.value.trim().replace(/\s+/g,' '):'',b=$('#gIn');
      if(regMode&&nm.length<2)return bad(f.name,tx('need_name'));
      if(!/^[0-9]{8}$/.test(ph))return bad(f.phone,tx('need_phone'));if(regMode&&!okPhone(ph))return bad(f.phone,tx('bad_phone'));
      if(pw.length<6)return bad(f.password,regMode?tx('pw_short'):tx('need_pw'));
      b.disabled=true;b.classList.add('loading');
      try{
        if(regMode){const u=await DB.register(ph,pw,nm,e.target);await DB.saveProfile(u.id,{name:nm,phone:ph,address:null,lat:null,lng:null}).catch(()=>{})}else await DB.login(ph,pw,e.target);
        const isNew=regMode;regMode=false;regName='';await loadMe();if(!F.hidden){fillMe();totals()}closeOverlay('#sheet');toast(isNew?tx('reg_ok'):tx('login_ok'),'ok');
      }catch(err){toast(AUTH_ERR(err))}finally{b.disabled=false;b.classList.remove('loading')}};
    return}
  $('#accForm').onsubmit=async e=>{e.preventDefault();const f=e.target.elements,ph=f.phone.value.trim(),b=e.target.querySelector('button');
    if(ph&&!/^[0-9]{8}$/.test(ph))return bad(f.phone,tx('need_phone'));if(ph&&ph!==p.phone&&!okPhone(ph))return bad(f.phone,tx('bad_phone'));
    b.disabled=true;const ad=f.address.value.trim(),moved=ad!==(p.address||'');
    // Хаягаа гараар өөрчилбөл хуучин газрын зургийн цэгийг хаяна (буруу газар хүргэхээс сэргийлнэ)
    const n={name:f.name.value.trim()||null,phone:ph||null,address:ad||null,lat:moved?null:p.lat??null,lng:moved?null:p.lng??null};
    try{await DB.saveProfile(user.id,n);prof=n;paintAcc();closeOverlay('#sheet');toast(tx('saved'),'ok')}catch(err){b.disabled=false;toast(tx('save_fail'))}};
  $('#accOrders').onclick=()=>{closeOverlay('#sheet');renderOrders()};
  $('#accOut').onclick=async()=>{await Promise.race([pushDrop().catch(()=>{}),new Promise(r=>setTimeout(r,3000))]);await DB.logout().catch(()=>{});
    // Нийтийн төхөөрөмж дээр бүртгэлийн мэдээлэл үлдээхгүй
    ls.set('erkhes_my',refs().filter(x=>!x.u));ls.set('erkhes_addr','');location.reload()};
}
// Нууц үг сэргээх: 1 = дугаараа илгээх, 2 = ажилтны хэлсэн код + шинэ нууц үг
function openForgot(step,ph=''){
  const tel=`<a href="tel:${esc(S.PHONE)}">${esc(S.PHONE)}</a>`,sh=$('#sheetIn');
  sh.innerHTML=`<div class="dHead"><h2>${tx('fg_title')}</h2><button type="button" class="btn ghost icon" data-close aria-label="${tx('close')}">${ic('x')}</button></div><div class="sBody accBody">
    <p class="fgTx">${step===1?tx('fg_1'):tx('fg_2',{a:esc(S.OPEN),b:esc(S.CLOSE)})}</p>
    <form id="fgForm" novalidate><label class="field"><span>${tx('phone')}</span><input name="phone" type="tel" inputmode="numeric" maxlength="8" placeholder="${tx('phone_ph')}" autocomplete="username" value="${esc(ph)}"></label>
      ${step===2?`<label class="field"><span>${tx('code')}</span><input name="code" class="fgCode" inputmode="numeric" maxlength="6" placeholder="000000" autocomplete="one-time-code"></label>
      <label class="field"><span>${tx('new_pw')}</span><input name="password" type="password" maxlength="72" placeholder="${tx('pw_ph')}" autocomplete="new-password"></label>`:''}
      <button class="btn primary lg block" id="fgGo">${step===1?tx('fg_send'):tx('fg_change')}</button></form>
    <p class="hint">${step===1?`<button type="button" class="lnk" id="fgStep">${tx('fg_have')}</button>`:tx('fg_late',{tel})}</p>
    <button type="button" class="btn ghost block" id="fgBack">${tx('fg_back')}</button></div>`;
  paint();openOverlay('#sheet');
  const f=$('#fgForm').elements;$('#fgBack').onclick=()=>{regMode=false;const v=f.phone.value;openAcc();$('#inForm').elements.phone.value=v};
  if(step===1)$('#fgStep').onclick=()=>openForgot(2,f.phone.value.trim());
  $('#fgForm').onsubmit=async e=>{e.preventDefault();const p=f.phone.value.trim(),b=$('#fgGo');if(b.disabled)return;
    if(!/^[0-9]{8}$/.test(p))return bad(f.phone,tx('need_phone'));
    if(step===2){if(!/^[0-9]{6}$/.test(f.code.value.trim()))return bad(f.code,tx('need_code'));if(f.password.value.length<6)return bad(f.password,tx('pw_short'))}
    b.disabled=true;b.classList.add('loading');
    try{
      if(step===1){await DB.pwRequest(p);openForgot(2,p);return toast(tx('fg_sent'),'ok')}
      const pw=f.password.value;
      if(!await DB.pwReset(p,f.code.value.trim(),pw))return bad(f.code,tx('fg_bad'));
      try{await DB.login(p,pw,e.target);await loadMe();if(!F.hidden){fillMe();totals()}closeOverlay('#sheet');toast(tx('fg_ok'),'ok')}
      catch(err){regMode=false;openAcc();$('#inForm').elements.phone.value=p;toast(tx('fg_ok2'),'ok')}
    }catch(err){const m=`${err.code||''} ${err.message||''}`;
      toast(/pw_long/.test(m)?tx('pw_long'):/fetch|network/i.test(m)?tx('err_net'):tx('fg_fail',{p:S.PHONE}))}
    finally{b.disabled=false;b.classList.remove('loading')}};
}
function fillMe(){if(!prof)return;const e=F.elements;if(!e.phone.value&&prof.phone)e.phone.value=prof.phone;if(!e.address.value&&prof.address)e.address.value=prof.address}
// Захиалга өгсний дараа утас, хаягийг дараагийн удаад санана
function rememberMe(o){if(!user)return;const d=o.type==='delivery',old=prof||{};
  const n={name:old.name||null,phone:o.phone,address:d?o.address:old.address||null,lat:d?o.lat:old.lat??null,lng:d?o.lng:old.lng??null};
  if(!n.name&&myName())n.name=myName().slice(0,80);
  prof=n;DB.saveProfile(user.id,n).catch(e=>console.warn('profile:',e))}
// Нэвтрээгүй өгсөн захиалга: дууссан, цуцлагдсаныг сайт нээгдэх бүрд арилгана. Явж байгааг нь дуустал үлдээнэ
async function pruneGuest(){
  const drop=new Set();let left=0;
  await Promise.all(refs().filter(x=>!x.u).map(async r=>{try{const d=await trackOrder(r);if(!d||['done','cancelled'].includes(d.status))drop.add(r.id);else left++}catch(e){left++}}));
  if(drop.size)ls.set('erkhes_my',refs().filter(x=>x.u||!drop.has(x.id)));
  if(!left)ls.set('erkhes_addr','');
  const sa=ls.get('erkhes_addr','');if(sa&&!user)$('#addrTx').textContent=sa;
}
async function initLogin(){loginOn=await DB.loginReady();if(loginOn){await loadMe();const m=location.hash.match(/^#order=(\d+)$/);if(m){history.replaceState(history.state,'',location.pathname);openMine(+m[1])}}if(!F.hidden)fillMe();paintAcc()}
async function loadMe(){
  user=await DB.user();
  if(user){
    const [p,o]=await Promise.all([DB.profile().catch(()=>null),DB.myOrders().catch(()=>null)]);prof=p;
    if(o){const old=new Map(mine().map(x=>[x.id,x])); // серверийн жагсаалт = энэ хүний захиалга; өөр хүний үлдэгдэл арилна
      ls.set('erkhes_my',[...refs().filter(x=>!x.u),...o.map(x=>({...old.get(Number(x.id)),id:Number(x.id),token:String(x.token),u:user.id}))])}
    $('#addrTx').textContent=p&&p.address||ADDR0();refreshLive();initPush();
  }
  paintAcc();
}
$('#accBtn').onclick=openAcc;$('#coLogin').onclick=openAcc;

/* ---------- Захиалгын мэдэгдэл (зөвхөн нэвтэрсэн хүнд) ---------- */
// PUSH: '' боломжгүй · 'off' асаагаагүй · 'on' асаалттай · 'denied' хөтөч дээр хаасан · 'ios' iPhone: эхлээд нүүр дэлгэцэнд нэмнэ
let PUSH='',pushK=null,pushReg=null,pushBusy=false;
const canPush=()=>isSecureContext&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
const isIOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||(/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1);
const keyBytes=s=>Uint8Array.from(atob((s+'='.repeat((4-s.length%4)%4)).replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const sameKey=s=>{const a=s.options&&s.options.applicationServerKey;if(!a)return true;const x=new Uint8Array(a),y=keyBytes(pushK);return x.length===y.length&&x.every((v,i)=>v===y[i])};
const pushBox=(cls,btn)=>`<div class="${cls} pushBox">${ic(PUSH==='on'?'bell-ring':PUSH==='denied'?'bell-off':'bell')}<div><b>${tx('push_title')}</b><small>${tx('push_t_'+PUSH)}</small></div>${btn}</div>`;
const pushRow=()=>!PUSH?'':pushBox('pushRow',PUSH==='off'||PUSH==='on'?`<button type="button" class="btn ${PUSH==='on'?'secondary':'primary'} sm" data-push="${PUSH==='on'?'off':'on'}">${PUSH==='on'?tx('push_btn_off'):tx('push_btn_on')}</button>`:'');
const pushCard=()=>!user?'':PUSH==='off'?pushBox('tBlock',`<button type="button" class="btn primary sm" data-push="on">${tx('push_btn_on')}</button>`):PUSH==='ios'?pushBox('tBlock',''):'';
function paintPush(){const r=$('#pushRow');if(r)r.innerHTML=pushRow();const c=$('#tSheet .pushBox');if(c){const h=pushCard();if(h)c.outerHTML=h;else c.remove()}paint()}
async function initPush(){
  if(DEMO||!user)return;const me=user.id;
  try{
    for(let i=0;i<4&&!pushK;i++){if(i)await new Promise(r=>setTimeout(r,4000));pushK=await DB.pushKey()} // анх удаа түлхүүр хэдэн секундэд үүснэ
    if(!pushK||!user||user.id!==me)return;
    if(!canPush()){if(isIOS&&!navigator.standalone)PUSH='ios';return paintPush()}
    pushReg=await navigator.serviceWorker.register('sw.js');let s=await pushReg.pushManager.getSubscription();
    if(s&&!sameKey(s)){await s.unsubscribe();s=null}
    if(Notification.permission==='denied')PUSH='denied';
    else if(Notification.permission==='granted'&&!ls.get('erkhes_push_off',0)){PUSH='off';await pushSub()}else PUSH='off'; // өмнө зөвшөөрсөн бол дахин асуулгүй асаана
    paintPush();
  }catch(e){console.warn('push:',e&&e.message)} // SQL ажиллаагүй бол чимээгүй нууна
}
async function pushSub(){
  await navigator.serviceWorker.ready;
  const s=await pushReg.pushManager.getSubscription()||await pushReg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes(pushK)});
  await DB.savePush(s.toJSON());PUSH='on';
  // Сайт үндсэн хаяг ба /web/ дээр хоёуланд нь нээгддэг: нөгөөгийнх нь бүртгэлийг хааж, мэдэгдэл давхар ирэхээс сэргийлнэ
  const root=pushReg.scope.replace(/web\/$/,'');
  for(const r of await navigator.serviceWorker.getRegistrations())if(r.scope!==pushReg.scope&&(r.scope===root||r.scope===root+'web/')){
    const x=await r.pushManager.getSubscription();if(x)await Promise.allSettled([DB.deletePush(x.endpoint),x.unsubscribe()])}}
// Захиалга илгээх товч дарахад утас өөрөө нэг удаа асууна. Захиалгыг хүлээлгэхгүй; өөрөө унтраасан хүнээс дахин асуухгүй
async function pushAuto(){
  if(!user||PUSH!=='off'||pushBusy||ls.get('erkhes_push_off',0))return;pushBusy=true;
  try{const p=await Notification.requestPermission();if(p==='granted')await pushSub();else if(p==='denied')PUSH='denied'}
  catch(e){console.warn('push:',e&&e.message)}finally{pushBusy=false;paintPush()}}
async function pushOn(){
  const p=await Notification.requestPermission(); // iPhone: товч дарсан даруйд дуудах ёстой
  if(p!=='granted'){PUSH=p==='denied'?'denied':'off';return toast(tx('push_no'))}
  await pushSub();ls.set('erkhes_push_off',0);toast(tx('push_ok'),'ok')}
// Унтраах, гарах үед: энэ төхөөрөмжид өөр мэдэгдэл ирэхгүй
async function pushDrop(){const s=pushReg&&await pushReg.pushManager.getSubscription();if(!s)return;await Promise.allSettled([DB.deletePush(s.endpoint),s.unsubscribe()])}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-push]');if(!b||pushBusy)return;pushBusy=true;b.disabled=true;
  try{if(b.dataset.push==='on')await pushOn();else{ls.set('erkhes_push_off',1);await pushDrop();PUSH='off';toast(tx('push_off'),'ok')}}
  catch(err){console.warn('push:',err);toast(tx('push_fail'))}finally{pushBusy=false;paintPush()}});
function openMine(id){const r=mine().find(x=>x.id===id);['#sheet','#cartDrawer'].forEach(x=>{if(!$(x).hidden)closeOverlay(x)});if(r)track(r);else renderOrders()}
if('serviceWorker' in navigator)navigator.serviceWorker.addEventListener('message',e=>{const d=e.data||{};if(d.type==='open')d.id?openMine(d.id):view('menu');else if(d.type==='push')refreshLive()});

/* ---------- Буудал: өрөөний төрөл, үнэ, зураг, сул өрөө ---------- */
let HT=[],HTS=0; // HTS: 0 ачаалж байна · 1 ирсэн · -1 ирээгүй
const htPrice=t=>t.price!=null?`<b>${money(t.price)}</b> ${tx('ht_night')}`:`<b>${tx('ht_ask')}</b>`;
const htFree=t=>!t.total?'':Number(t.free)?`<span class="tag ok">${tx('ht_free',{n:Number(t.free)})}</span>`:`<span class="tag danger">${tx('ht_full')}</span>`;
const htPics=t=>(Array.isArray(t.images)?t.images:[]).filter(u=>/^(https:\/\/|data:image\/)/.test(u));
const htImg=(t,u,eager)=>`<span class="htPic"><span class="ph">${ic('bed-double')}</span>${u?`<img ${eager?'':'loading="lazy" '}alt="${tx('ht_alt',{n:esc(dn(t))})}" src="${esc(u)}">`:''}</span>`;
const htCap=t=>t.capacity?`<li>${ic('users')}${tx('ht_cap',{n:Number(t.capacity)})}</li>`:'';
const htAm=t=>String(t.amenities||'').split(',').map(x=>td(x.trim())).filter(Boolean);
const htOf=h=>HT.filter(t=>hotelOf(t)===h);
async function loadHotel(){
  try{HT=await DB.hotel();if(LANG==='en')await DB.hotelEn().then(a=>a.forEach(x=>{const t=HT.find(y=>y.id===x.id);if(t)Object.assign(t,x)})).catch(()=>{});HTS=1}catch(e){if(!HT.length){HTS=-1;if(current()==='hotel')renderHotel();return}} // SQL ажиллаагүй бол "Буудал" цэс харагдахгүй
  const E=htOf('erkhes'),on=E.length>0;document.querySelectorAll('[data-hotel]').forEach(x=>x.hidden=!on);
  if(current()==='hotel')renderHotel();if(!on)return;
  const ps=E.map(t=>t.price).filter(p=>p!=null),first=E.find(t=>htPics(t).length)||E[0];
  $('#htCard').innerHTML=`${htImg(first,htPics(first)[0])}<span class="htCTx"><b>${tx('ht_name')}</b><span>${ps.length?tx('ht_from',{x:money(Math.min(...ps))}):tx('ht_sub')}</span></span><span class="htGo">${tx('ht_see')}${ic('chevron-right')}</span>`;
  fixImgs($('#htCard'));paint()}
// Утсан дээр буудлын танилцуулга нүүр хуудсанд биш, энд байрлана
const htAbout=(k,n,c)=>`<div class="htAb htAbP ${c}"><p class="lSub">${tx(k+'_sub')}</p>${Array.from({length:n},(_,i)=>`<p>${tx(k+'_p'+(i+1))}</p>`).join('')}<p class="lEnd">${tx(k+'_end')}</p></div>`;
function renderHotel(){
  const h=$('#hotelView'),kh=HID==='khovuun',L=htOf(HID),bt=(p,k)=>`<button type="button" data-place="${p}"${(p==='khovuun')===kh?' class="on"':''}>${tx(k)}</button>`;
  h.innerHTML=`<div class="place htSw" role="group" aria-label="${tx('place_aria')}">${bt('hotel','place_h1')}${bt('khovuun','place_h2')}</div>
    <div class="htHead"><div><h1>${htName()}</h1><p class="muted">${kh?tx('kh_addr'):esc(td(S.ADDRESS))}</p></div><a class="btn primary lg" href="tel:${esc(htPhone())}">${ic('phone')}${esc(htPhone())}</a></div>
    ${kh?`<div class="khTop${L.length?' has':''}"><img class="khPic" src="img/khovuun-full.jpg?v=2" width="1301" height="1209" alt="${tx('kh_alt')}"><div class="htAb"><p class="lSub">${tx('kh_sub')}</p><p>${tx('kh_p1')}</p><p>${tx('kh_p2')}</p><p>${tx('kh_p3')}</p><p class="lEnd">${tx('kh_end')}</p></div></div>`:''}<div class="htGrid">${L.map((t,i)=>`<article class="htRoom">${htImg(t,htPics(t)[0],i<2)}<div class="htTx"><div class="htTop"><h3>${esc(dn(t))}</h3>${htFree(t)}</div><ul class="htMeta">${htCap(t)}${htAm(t).slice(0,3).map(x=>`<li>${esc(x)}</li>`).join('')}</ul><p class="htPr">${htPrice(t)}</p></div><button type="button" class="open" data-ht="${Number(t.id)}" aria-label="${tx('ht_aria',{n:esc(dn(t))})}"></button></article>`).join('')}</div>
    ${!L.length&&!HTS?'<div class="sk" style="height:220px;max-width:380px;margin-top:20px;border-radius:16px"></div>':`<p class="htNote">${ic('info')}<span>${tx(L.length?'ht_note':HTS<0||!kh?'ht_none':'kh_soon')}</span></p>`}${kh?L.length?htAbout('kh',3,'kh'):'':htAbout('ek',4,'')}`;
  h.querySelectorAll('[data-ht]').forEach(b=>b.onclick=()=>openRoomType(HT.find(t=>t.id===+b.dataset.ht)));fixImgs(h);paint()}
function openRoomType(t){
  const ps=htPics(t),sh=$('#sheetIn');
  sh.innerHTML=`<div class="htGal"><div class="htRail" tabindex="0" aria-label="${tx('ht_pics')}">${(ps.length?ps:['']).map((u,i)=>htImg(t,u,!i)).join('')}</div>${ps.length>1?`<span class="htCnt">1 / ${ps.length}</span><button type="button" class="htAr l" data-go="-1" aria-label="${tx('ht_prev')}">${ic('chevron-left')}</button><button type="button" class="htAr" data-go="1" aria-label="${tx('ht_next')}">${ic('chevron-right')}</button>`:''}<button type="button" class="xBtn" data-close aria-label="${tx('close')}">${ic('x')}</button></div>
    <div class="sBody"><div class="htTop"><h2>${esc(dn(t))}</h2>${htFree(t)}</div><p class="htPr">${htPrice(t)}</p>${dd(t,'description')?`<p class="sDesc">${esc(dd(t,'description'))}</p>`:''}<ul class="htMeta">${htCap(t)}${htAm(t).map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>
    <div class="sFoot"><a class="btn primary lg block" href="tel:${esc(htPhone())}">${ic('phone')}${tx('ht_call')} ${esc(htPhone())}</a></div>`;
  const r=sh.querySelector('.htRail'),c=sh.querySelector('.htCnt');
  if(c){r.onscroll=()=>{c.textContent=`${Math.round(r.scrollLeft/r.clientWidth)+1} / ${ps.length}`};sh.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>{const n=(Math.round(r.scrollLeft/r.clientWidth)+ +b.dataset.go+ps.length)%ps.length;r.scrollTo({left:n*r.clientWidth,behavior:'smooth'})})}
  sh.setAttribute('aria-label',tx('ht_det'));fixImgs(sh);paint();openOverlay('#sheet')}
function openHotel(h){HID=h==='khovuun'?h:'erkhes';renderHotel();view('hotel');loadHotel()}
$('#htCard').onclick=()=>glide('hotel',()=>openHotel());
const goPlace=p=>p==='menu'?view('menu'):openHotel(p);
document.addEventListener('click',e=>{const b=e.target.closest('[data-place]');if(b)glide(b.dataset.place,()=>goPlace(b.dataset.place))});

/* ---------- Нүүр (танилцуулга) хуудас ---------- */
function lhOpen(on){$('#lhMenu').classList.toggle('open',on);$('#lhBurger').setAttribute('aria-expanded',on)}
$('#lhBurger').onclick=()=>lhOpen(!$('#lhMenu').classList.contains('open'));
document.querySelectorAll('[data-to]').forEach(b=>b.onclick=()=>{lhOpen(false);$('#'+b.dataset.to).scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})});
addEventListener('keydown',e=>{if(e.key==='Escape')lhOpen(false)});
// Утсан дээр буудлын урт тайлбарыг хураангуй харуулж, товчоор дэлгэнэ
// Хөдөлгөөнт лого: толгой хэсэгт (#lhLogo) шууд, компанийн хэсэгт (#coLogo) дэлгэцэнд гарч ирэхэд хэсэг хэсгээрээ угсарна (CSS, .coLogo)
{const L=$('#coLogo'),H=$('#lhLogo'),svg=fetch('img/erkhes-logo.svg').then(r=>r.ok?r.text():Promise.reject()).then(t=>{L.innerHTML=t;H.innerHTML=t.replaceAll('lgClip','lgClipH');H.classList.add('in')}).catch(()=>{L.innerHTML=H.innerHTML='<img src="logo.png" alt="">'});
  const io=new IntersectionObserver(e=>{if(e.some(x=>x.isIntersecting)){io.disconnect();svg.then(()=>L.classList.add('in'))}},{threshold:.45});io.observe(L)}
document.querySelectorAll('.lMore').forEach(b=>b.onclick=()=>{b.setAttribute('aria-expanded','true');b.closest('article,.lCo').classList.add('more')});
function paintLand(){
  const T={r:S.PHONE,h:S.HOTEL_PHONE||S.PHONE,k:S.KHOVUUN_PHONE||S.HOTEL_PHONE||S.PHONE};
  document.querySelectorAll('[data-tel]').forEach(a=>{const t=String(T[a.dataset.tel]);a.href='tel:'+t;a.textContent=t.replace(/^(\d{4})(\d{4})$/,'$1-$2')});
  $('#lcHours').textContent=`${tx('daily')} ${S.OPEN}–${S.CLOSE}`;$('#lcAddr').textContent=td(S.ADDRESS);$('#lcMap').href='https://www.google.com/maps/dir/?api=1&destination='+S.CENTER.join(',')}

/* Доод навигаци */
const goSearch=()=>{view('menu');setTimeout(()=>{$('#menuTop').scrollIntoView({behavior:'smooth'});$('#q').focus({preventScroll:true})},50)};
$('#bnav').onclick=e=>{const b=e.target.closest('[data-tab]');if(!b)return;const t=b.dataset.tab;
  if(t==='home')glide('menu',()=>view('menu'));else if(t==='search')goSearch();else if(t==='cart')openCart();else if(t==='hotel')glide('hotel',()=>openHotel());else glide('orders',()=>{renderOrders()})};
$('#fakeSearch').onclick=goSearch;
$('#addrBtn').onclick=()=>toast(tx('addr_later'),'ok');

// Тохиргооноос хамаардаг тогтмол текст (эхлэхэд, хэл солиход)
function paintInfo(){
  const hrs=`${S.OPEN}–${S.CLOSE}`;
  $('#hours').textContent=hrs;$('#feeFact').textContent=tx('fee_from',{x:money(S.ZONES[0].fee)});
  $('#optFee').textContent=tx('fee_range',{a:money(S.ZONES[0].fee),b:money(S.ZONES.at(-1).fee)});
  $('#tagline').textContent=td(S.TAGLINE||'');$('#fAddr').textContent=td(S.ADDRESS);
  $('#pickupBox').innerHTML=`<span><b>${esc(td(S.NAME))}</b><span>${esc(td(S.ADDRESS))}</span></span><a class="btn secondary sm" href="https://www.google.com/maps/dir/?api=1&destination=${S.CENTER.join(',')}" target="_blank" rel="noopener">${ic('navigation')}${tx('directions')}</a>`;
  $('#promoSub').textContent=tx('promo_sub',{x:money(S.ZONES[0].fee)});footTel();paintLand();
}
/* ---------- Хэл солих ---------- */
// Зөвхөн дэлгэцийн бичгийг дахин зурна. Сагс, бөглөсөн маягт, сонголт хэвээр үлдэнэ
function setLang(l){
  if(l===LANG)return;const city=[LANG_MN.city,LANG_EN.city],A=$('#addrTx');
  LANG=l;ls.set('erkhes_lang',l);applyLang();paintInfo();if(city.includes(A.textContent))A.textContent=tx('city');
  if(MENU_NOW.length){const on=$('#tabs .on'),i=on&&on.dataset.i;renderMenu();if(i&&!$('#tabs .on'))markCat('cat'+i);if($('#q').value)$('#q').oninput()}
  const pc=F.querySelector('[name=payment]:checked'),pay=pc&&pc.value;if(pc)renderPay();const r=[...F.querySelectorAll('[name=payment]')].find(x=>x.value===pay);if(r){r.checked=true;payNote()}
  refreshOpen();$('#whenTitle').textContent=isDine()?tx('when_come'):tx('when_get');
  if(!F.hidden&&count())renderSummary();
  if(map){[...map.getContainer().querySelectorAll('.leaflet-control-layers-base label>span>span')].forEach((e,i)=>e.textContent=' '+[tx('plain'),tx('sat')][i]);
    map.eachLayer(x=>x.getTooltip&&x.getTooltip()&&x.setTooltipContent(tx('rest')));paintLegend();
    if(pos)setPos(pos)}
  updateCart();paintAcc();renderLive();loadHotel();
  const c=current();
  if(c==='track'&&trackRef)track(trackRef);
  else if(c==='orders'){const f=$('#findO').elements,no=f.no.value,ph=f.phone.value;renderOrders();const g=$('#findO').elements;g.no.value=no;g.phone.value=ph}
}
document.querySelectorAll('[data-lang]').forEach(b=>b.onclick=()=>setLang(b.dataset.lang));

/* ---------- Эхлэл ---------- */
// Интернэт удаан, тасалдсан үед: 12 секунд хариу ирэхгүй бол дахин оролдоно (нийт 3 удаа)
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function tries(fn){for(let i=0;;i++)try{return await Promise.race([fn(),pause(12000).then(()=>{throw Error('timeout')})])}catch(e){if(i===2)throw e;await pause(1000+i*2000)}}
let loading=null,menuFail=false;
const load=()=>loading||(loading=loadMenu().finally(()=>loading=null));
async function loadMenu(){
  try{MENU_NOW=(await tries(()=>DB.menu())).filter(m=>m.active!==false);menuFail=false}
  catch(e){menuFail=true;if(MENU_NOW.length)return; // өмнө ачаалсан цэс байвал хэвээр үлдээнэ
    $('#menu').innerHTML=`<div class="empty"><span class="ei">${ic('triangle-alert')}</span><b>${tx('menu_fail')}</b><span>${tx('menu_fail_tip',{p:esc(S.PHONE)})}</span><button type="button" class="btn primary" id="mRetry">${ic('refresh-cw')}${tx('retry')}</button></div>`;
    $('#mRetry').onclick=e=>{const b=e.currentTarget;b.disabled=true;b.classList.add('loading');load()};paint();return}
  for(const id of [...cart.keys()]){const m=item(id);if(!m||m.available===false)cart.delete(id)}
  renderMenu();if(!F.hidden)renderSummary();
}
(async()=>{
  applyLang();
  {const m=location.hash.match(/^#(menu|hotel|khovuun|order)\b/);if(m){HOME='menu';goPlace(m[1]==='order'?'menu':m[1])}} // шууд линкээр орсон бол нүүр хуудсыг алгасна
  if(LANG==='en')$('#addrTx').textContent=tx('city');
  // Хуудас дахин ачаалагдахад сагс алга болохгүй (6 цаг)
  const kept=ls.get('erkhes_cart',null);if(kept&&Date.now()-kept.at<216e5)for(const[id,q]of kept.c||[])cart.set(Number(id),Math.min(50,Number(q)||1));
  $('#demo').hidden=!DEMO;
  // Тохиргоо удвал цэсийг хүлээлгэхгүй: 5 секундын дараа үргэлжлүүлж, ирмэгц нь шинэчилнэ
  let late=false;const setP=tries(()=>DB.settings()).then(x=>{S=x;if(late){paintInfo();refreshOpen();updateCart();if(!F.hidden)totals()}}).catch(()=>{});
  await Promise.race([setP,pause(5000)]);late=true;
  paintInfo();
  $('#callBtn').href='tel:'+S.PHONE;$('#callTx').textContent=S.PHONE;footTel();
  if(S.LOGO){const l=$('#logo');l.onload=()=>$('.logoFb').hidden=true;l.onerror=()=>l.remove();l.src=S.LOGO}else $('#logo').remove();
  if(S.HERO_IMG){const h=$('#heroImg');h.onerror=()=>h.remove();h.src=S.HERO_IMG}else $('#heroImg').remove();
  heroVideo();
  $('#home-link').onclick=e=>{e.preventDefault();glide('land',()=>view('land'))};
  renderPay();refreshOpen();setInterval(refreshOpen,60000);paint();
  $('#ahCall').href='tel:'+S.PHONE;
  if(S.HERO_IMG){const pi=$('#promoImg');pi.onerror=()=>pi.remove();pi.src=S.HERO_IMG}else $('#promoImg').remove();
  addEventListener('online',()=>{if(menuFail)load()});setInterval(()=>{if(menuFail&&!document.hidden)load()},15000);
  await Promise.race([Promise.all([load(),pruneGuest()]),pause(8000)]);refreshLive();initLogin();loadHotel();setInterval(()=>{if(current()!=='track')refreshLive()},15000);
  setInterval(()=>{if(current()==='hotel'&&!document.hidden&&!openOv())loadHotel()},60000);
})();
// Нүүрний видео: утсан дээр энэ хэсэг нуугддаг тул татахгүй. Хөдөлгөөн багасгах эсвэл дата хэмнэх горимд зөвхөн зураг гарна
function heroVideo(){
  const h=$('#heroImg');if(!S.HERO_VIDEO||!h)return;
  const wide=matchMedia('(min-width:640px)');
  const go=()=>{
    if(!wide.matches)return;wide.removeEventListener('change',go);
    if(S.HERO_POSTER){h.dataset.i18nAlt='gate_alt';h.alt=tx('gate_alt');h.src=S.HERO_POSTER}
    if(matchMedia('(prefers-reduced-motion:reduce)').matches||navigator.connection?.saveData)return;
    const v=document.createElement('video');v.muted=v.loop=v.playsInline=true;v.setAttribute('aria-hidden','true');
    v.onplaying=()=>v.classList.add('on');v.onerror=()=>v.remove();v.src=S.HERO_VIDEO;h.after(v);v.play().catch(()=>v.remove());
  };
  wide.addEventListener('change',go);go();
}
}
