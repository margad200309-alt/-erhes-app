{
const $=s=>document.querySelector(s);
const LABEL={new:'Шинэ',accepted:'Хүлээж авсан',cooking:'Бэлтгэж байна',delivering:'Замд',ready:'Бэлэн',done:'Дууссан',cancelled:'Цуцалсан'};
const TONE={new:'danger',accepted:'warn',cooking:'warn',delivering:'info',ready:'info',done:'ok',cancelled:''};
const FLOW={delivery:['new','accepted','cooking','delivering','done'],pickup:['new','accepted','cooking','ready','done']};
const ACTION={accepted:['Хүлээж авах','check'],cooking:['Бэлтгэж эхлэх','chef-hat'],delivering:['Хүргэлтэнд гаргах','bike'],ready:['Бэлэн болсон','hand-platter']};
const PAY={cash:'Бэлэн',transfer:'Шилжүүлэг',qpay:'QPay'};
const COLS=[['new','Шинэ','c-new',['new']],['prep','Бэлтгэл','c-prep',['accepted','cooking']],['out','Гарсан / Бэлэн','c-out',['delivering','ready']]];
const TITLES={overview:'Тойм',orders:'Захиалга',history:'Захиалгын түүх',map:'Хүргэлтийн газрын зураг',menu:'Цэс',hotel:'Зочид буудал',staff:'Ажилтан'};
const PIN={new:'#c23030',accepted:'#a86200',cooking:'#a86200',delivering:'#2463c7',ready:'#2463c7'};
let amap=null,aLayer=null,S=CONFIG;
let audio=null,timer,orders=[],filter='new',viewName='orders',menuAll=[],editing=null,loaded=false;
// Ирж идэх захиалга: серверийн dine_in, эсвэл (SQL ажиллахаас өмнөх) тэмдэглэлийн эхний үг
const dine=o=>o.type==='pickup'&&(o.dine_in||/^Ирж идэх/.test(o.note||''));
const dineN=o=>Number(o.guests)||Number((String(o.note||'').match(/^Ирж идэх · (\d+)/)||[])[1])||1;
const typeName=o=>o.type==='delivery'?'Хүргэлт':dine(o)?'Ирж идэх':'Очиж авах';
const noteOf=o=>dine(o)?String(o.note||'').replace(/^Ирж идэх · \d+ хүн(\. )?/,''):o.note||'';
const live=o=>!['done','cancelled'].includes(o.status);
const ago=iso=>{const m=Math.max(0,Math.round((Date.now()-Date.parse(iso))/6e4));return m<1?'дөнгөж сая':m<60?`${m} мин өмнө`:m<1440?`${Math.floor(m/60)} цаг ${m%60} мин өмнө`:`${Math.floor(m/1440)} хоногийн өмнө`};
const isToday=iso=>ubParts(new Date(iso)).date===ubParts().date;

/* ---------- Дуу ---------- */
let soundOn=false;
function beep(notes=[[0,880],[.32,1046]]){if(!soundOn||!audio)return;notes.forEach(([t,hz])=>{const o=audio.createOscillator(),g=audio.createGain();o.type='sine';o.connect(g);g.connect(audio.destination);o.frequency.value=hz;g.gain.setValueAtTime(.22,audio.currentTime+t);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+t+.28);o.start(audio.currentTime+t);o.stop(audio.currentTime+t+.3)})}
// Дуу: дарахад асна, дахин дарахад унтарна. Сонголтыг санаж үлдээнэ.
function setSound(on,test){const b=$('#sound');
  if(on){try{audio=audio||new AudioContext();audio.resume();soundOn=true;if(test)beep()}catch(e){soundOn=false;return toast('Энэ төхөөрөмж дээр дуу тоглуулах боломжгүй')}}
  else{soundOn=false;if(audio)audio.suspend().catch(()=>{})}
  try{localStorage.setItem('erkhes_sound',soundOn?'1':'0')}catch(e){}
  b.classList.toggle('on',soundOn);b.setAttribute('aria-pressed',String(soundOn));
  b.innerHTML=soundOn?`${ic('bell')}<span>Дуу асаалттай</span>`:`${ic('bell-off')}<span>Дуу унтраалттай</span>`;paint()}
$('#sound').onclick=()=>setSound(!soundOn,true);
// Өмнө нь асаасан бол: хөтөч дуу тоглуулахын өмнө нэг удаа дарахыг шаарддаг тул эхний дарахад асаана
try{if(localStorage.getItem('erkhes_sound')==='1'){setSound(true,false);addEventListener('pointerdown',()=>{if(soundOn&&audio)audio.resume()},{once:true})}}catch(e){}

/* ---------- Шинэ захиалгын мэдэгдэл (админ хаалттай үед ч энэ төхөөрөмжид ирнэ) ----------
   Товчгүй, автомат: нэвтэрсний дараах эхний даралтад хөтөч өөрөө нэг удаа зөвшөөрөл асууна. iPhone дээр нүүр дэлгэцэнд нэмсэн үед л ажиллана */
let spReg=null,spKey=null,spBusy=false;
const spOk=()=>isSecureContext&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
const spBytes=s=>Uint8Array.from(atob((s+'='.repeat((4-s.length%4)%4)).replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const spReady=()=>new Promise((ok,no)=>{if(spReg.active)return ok();const w=spReg.installing||spReg.waiting;if(!w)return no(Error('sw'));w.addEventListener('statechange',()=>{if(w.state==='activated')ok();if(w.state==='redundant')no(Error('sw'))})});
async function spSub(){await spReady();
  const s=await spReg.pushManager.getSubscription()||await spReg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:spBytes(spKey)});await DB.savePush(s.toJSON())}
async function spInit(){if(DEMO||!spOk())return;
  try{for(let i=0;i<4&&!spKey;i++){if(i)await new Promise(r=>setTimeout(r,4000));spKey=await DB.pushKey()}
    if(!spKey)return;spReg=await navigator.serviceWorker.register('admin-sw.js',{scope:'admin.html'});
    if(Notification.permission==='granted')return await spSub();
    if(Notification.permission==='default')addEventListener('click',spAsk,{once:true,capture:true}); // зөвшөөрлийг зөвхөн дарсан үед асууж болдог
  }catch(e){console.warn('staff push:',e&&e.message)}}
async function spAsk(){if(spBusy)return;spBusy=true;
  try{if(await Notification.requestPermission()==='granted'){await spSub();toast('Шинэ захиалга ирэхэд энэ төхөөрөмжид мэдэгдэнэ','ok')}}
  catch(e){console.warn('staff push:',e&&e.message)}finally{spBusy=false}}
async function spDrop(){const s=spReg&&await spReg.pushManager.getSubscription();if(s)await Promise.allSettled([DB.deletePush(s.endpoint),s.unsubscribe()])}
if('serviceWorker' in navigator)navigator.serviceWorker.addEventListener('message',e=>{if((e.data||{}).type==='staff-open'){go('orders');render()}});

/* ---------- Навигаци ---------- */
function go(v){viewName=v;document.querySelectorAll('.sNav button').forEach(b=>b.classList.toggle('on',b.dataset.view===v));
  for(const k of ['overview','orders','history','map','menu','hotel','staff'])$('#v-'+k).hidden=k!==v;$('#vTitle').textContent=TITLES[v];
  if(v==='map')renderMap();if(v==='history')loadHistory();if(v==='menu')renderMenu();if(v==='overview')renderOverview();if(v==='hotel')renderHotel();if(v==='staff')renderStaff();scrollTo({top:0})}
document.querySelectorAll('.sNav button').forEach(b=>b.onclick=()=>go(b.dataset.view));
$('#showNew').onclick=()=>{go('orders');filter='new';renderOrders()};
$('#refresh').onclick=()=>render();

/* ---------- Захиалгын карт ---------- */
// Хүргэгчийн нэр, утсыг бичиж байхад 8 секундын шинэчлэлт арилгахгүй: ноорог захиалгын дугаараар хадгалагдана
const couriers={};let courierAt=0;
const courierTyping=sel=>Date.now()-courierAt<6e4&&!!document.activeElement?.closest(sel+' .dispatch');
const needPay=o=>o.status==='accepted'&&o.payment!=='cash'&&o.payment_status!=='paid';
function card(o){
  const f=FLOW[o.type],next=f[f.indexOf(o.status)+1],isLive=live(o);
  const payChk=needPay(o),tbd=feeTbd(o); // хүлээж авсны дараа төлбөр орсныг баталж байж бэлтгэж эхэлнэ
  const c=document.createElement('article');c.className='oc s-'+o.status;
  c.innerHTML=`<div class="ocTop"><div><div class="ocNo">#${Number(o.id)}</div><div class="ocTime">${ubParts(new Date(o.created_at)).hm} · ${ago(o.created_at)}</div></div>
      <div class="ocTags"><span class="tag ${TONE[o.status]}"><span class="dot"></span>${LABEL[o.status]||esc(o.status)}</span>
        <span class="tag${dine(o)?' info':''}">${ic(o.type==='delivery'?'bike':dine(o)?'utensils':'store')}${typeName(o)}${dine(o)?` · ${dineN(o)} хүн`:''}</span></div></div>
    ${o.scheduled_for?`<div class="ocSched">${ic('calendar-clock')}${dine(o)?'Ирэх цаг':'Урьдчилсан'}: ${esc(whenText(o.scheduled_for))}</div>`:''}
    <ul class="ocItems">${o.items.map(i=>`<li><b>${Number(i.qty)}×</b><span>${esc(i.name)}</span></li>`).join('')}</ul>
    ${noteOf(o)?`<div class="ocNote">${ic('info')}<span>${esc(noteOf(o))}</span></div>`:''}
    <div class="ocMeta">
      ${o.customer_name?`<div>${ic('user')}<span><b>${esc(o.customer_name)}</b></span></div>`:''}
      <div>${ic('phone')}<span>${esc(o.phone)}</span></div>
      ${o.type==='delivery'?`<div>${ic('map-pin')}<span>${esc(o.address)}${o.distance_km!=null?` · ${Number(o.distance_km).toFixed(1)} км`:''}${o.lat!=null&&nearest(o.lat,o.lng)?` · ойр: ${esc(nearest(o.lat,o.lng).l[0])}`:''}</span></div>`:''}
      ${o.courier_name||o.courier_phone?`<div>${ic('bike')}<span>Хүргэгч: ${esc(o.courier_name||'')} ${esc(o.courier_phone||'')}</span></div>`:''}
      ${o.vat_type==='org'?`<div>${ic('receipt')}<span>НӨАТ: Байгууллага · ${esc(o.vat_reg)}${o.vat_name?' · '+esc(o.vat_name):''}</span></div>`:''}
    </div>
    <div class="ocTotal"><span class="tag ${o.payment_status==='paid'?'ok':'warn'}" style="justify-self:start">${PAY[o.payment]||esc(o.payment)} · ${o.payment_status==='paid'?'Төлсөн':'Төлөөгүй'}</span><strong>${money(o.total)}</strong>
      <span class="sub">Хоол ${money(o.subtotal)} + хүргэлт ${feeTbd(o)?'тодорхойгүй':money(o.delivery_fee)}${o.pack_fee?` + сав ${money(o.pack_fee)}`:''}</span></div>
    ${isLive&&o.type==='delivery'&&o.lat==null&&o.payment_status!=='paid'?`<div class="feeSet${feeTbd(o)?' need':''}"><span>${feeTbd(o)?`<b>Хүргэлтийн үнэ тодорхойгүй</b> Захиалагч руу залгаад үнийг сонгоно уу`:'Хүргэлтийн үнэ'}</span><div>${S.ZONES.map((z,i)=>`<button type="button" class="btn secondary sm${Number(o.delivery_fee)===z.fee?' on':''}" data-fee="${Number(z.fee)}">${i?S.ZONES[i-1].km:0}–${z.km} км · ${money(z.fee)}</button>`).join('')}</div></div>`:''}
    ${payChk?`<div class="payChk">${ic('wallet')}<div><b>Төлбөр орсон эсэхийг шалгана уу</b><span>${tbd?'Эхлээд дээрх хүргэлтийн үнийг сонгоно уу':`Дансны хуулгаас <b>${money(o.total)}</b>, гүйлгээний утга <b>${Number(o.id)}</b> гэж орсныг хараарай`}</span></div></div>`:''}
    ${next==='delivering'?`<div class="dispatch" hidden><b>Хүргэгч (заавал биш)</b><div class="two"><input data-cn placeholder="Нэр" maxlength="40"><input data-cp placeholder="Утас" inputmode="numeric" maxlength="8"></div>
      <button type="button" class="btn primary" data-go>${ic('bike')}Хүргэлтэнд гаргах</button></div>`:''}
    ${isLive?`<div class="ocAct">
      ${payChk?`<button type="button" class="btn dark main" data-paygo${tbd?' disabled':''}>${ic('chef-hat')}<span>Төлбөр орсон, бэлтгэж эхлэх</span></button>`:next?`<button type="button" class="btn ${o.status==='new'?'primary':'dark'} main" data-next>${ic(next==='done'?'package-check':ACTION[next][1])}<span>${next==='done'?(o.type==='delivery'?'Хүргэсэн':dine(o)?'Үйлчилсэн':'Хүлээлгэн өгсөн'):ACTION[next][0]}</span></button>`:''}
      ${o.type==='delivery'&&o.lat!=null?`<a class="btn secondary sm" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${Number(o.lat)},${Number(o.lng)}">${ic('navigation')}Зам</a>`:''}
      <a class="btn secondary sm" href="tel:${esc(o.phone)}">${ic('phone')}Залгах</a>
      ${o.payment_status!=='paid'&&!payChk&&!tbd?`<button type="button" class="btn secondary sm" data-paid>${ic('wallet')}Төлсөн</button>`:''}
      <button type="button" class="btn danger sm" data-cancel>${ic('x')}Цуцлах</button></div>`:o.status==='done'&&o.payment_status!=='paid'?`<div class="ocAct"><button type="button" class="btn secondary sm" data-paid>${ic('wallet')}Төлсөн</button></div>`:''}`;
  const act=async(patch,btn)=>{if(courierTyping(''))document.activeElement.blur();btn&&btn.classList.add('loading');try{await DB.update(o.id,patch)}catch(e){toast(saveErr(e));btn&&btn.classList.remove('loading');return false}try{await render()}catch(e){toast(saveErr(e))}return true}; // хадгалагдсан үед л true
  const doNext=async(patch,btn)=>{if(!await act(patch,btn))return;
    const col=COLS.find(x=>x[3].includes(next));toast(next==='done'?`#${Number(o.id)} дууслаа`:`#${Number(o.id)} → ${col?col[1]:LABEL[next]}`,'ok')};
  if(next!=='delivering')delete couriers[o.id];
  if(next==='delivering'){const box=c.querySelector('.dispatch'),nx=c.querySelector('[data-next]'),cn=box.querySelector('[data-cn]'),cp=box.querySelector('[data-cp]');
    const keep=()=>{couriers[o.id]={n:cn.value,p:cp.value};courierAt=Date.now()};
    if(couriers[o.id]){box.hidden=false;nx.hidden=true;cn.value=couriers[o.id].n;cp.value=couriers[o.id].p}
    box.addEventListener('input',keep);box.addEventListener('focusin',()=>{courierAt=Date.now()});
    nx.addEventListener('click',()=>{box.hidden=false;nx.hidden=true;keep();cn.focus()});
    box.querySelector('[data-go]').addEventListener('click',e=>{const n=box.querySelector('[data-cn]').value.trim(),p=box.querySelector('[data-cp]').value.trim();
      if(p&&!/^[0-9]{8}$/.test(p))return toast('Хүргэгчийн утас 8 оронтой байна');
      doNext({status:'delivering',...(n?{courier_name:n}:{}),...(p?{courier_phone:p}:{})},e.currentTarget)});
  }else c.querySelector('[data-next]')?.addEventListener('click',async e=>{if(!await act({status:next},e.currentTarget))return;
    const now=orders.find(x=>x.id===o.id);if(next==='accepted'&&now&&needPay(now)){filter='prep';renderOrders();return toast(`#${Number(o.id)} хүлээж авлаа. Төлбөр орсон эсэхийг шалгана уу`,'ok')} // утсан дээр тэмдэглэл бүхий картыг шууд харуулна
    const col=COLS.find(x=>x[3].includes(next));toast(next==='done'?`#${Number(o.id)} дууслаа`:`#${Number(o.id)} → ${col?col[1]:LABEL[next]}`,'ok')});
  c.querySelectorAll('[data-fee]').forEach(b=>b.onclick=()=>{const f=+b.dataset.fee;act({delivery_fee:f,total:Number(o.subtotal)+f+Number(o.pack_fee||0)},b)});
  c.querySelector('[data-paygo]')?.addEventListener('click',async e=>{if(await act({payment_status:'paid',status:'cooking'},e.currentTarget))toast(`#${Number(o.id)} төлбөр орсон, бэлтгэж эхэллээ`,'ok')});
  c.querySelector('[data-paid]')?.addEventListener('click',e=>act({payment_status:'paid'},e.currentTarget));
  const cx=c.querySelector('[data-cancel]');if(cx)cx.onclick=()=>{if(cx.dataset.armed)return act({status:'cancelled'},cx);cx.dataset.armed=1;cx.innerHTML=`${ic('triangle-alert')}Дахин дарж цуцлах`;paint()};
  return c;
}
/* ---------- Захиалгын түүх ---------- */
let hDays=0,hMonth='',hAll=[],hOpen=null,hShow=100,hSeq=0; // hMonth: '2026-11' сонгосон үед hDays үйлчлэхгүй
// Улаанбаатарын цагаар d хоногийн өмнөх өдрийн эхлэл
const ubDayStart=d=>{const p=ubParts(new Date(Date.now()-d*864e5));return new Date(p.date+'T00:00:00+08:00').toISOString()};
// Сүүлийн 12 сар
const hMonths=()=>{let[y,m]=ubParts().date.split('-').map(Number);return Array.from({length:12},()=>{const v=`${y}-${pad(m)}`,t=`${y} оны ${m}-р сар`;if(!--m){m=12;y--}return[v,t]})};
const monthIso=v=>new Date(v+'-01T00:00:00+08:00').toISOString();
function fillMonths(){$('#hMonth').innerHTML='<option value="">Сараар харах</option>'+hMonths().map(([v,t])=>`<option value="${v}">${t}</option>`).join('');$('#hMonth').value=hMonth}
async function loadHistory(){
  const seq=++hSeq;fillMonths();
  $('#hList').innerHTML='<div class="sk skCard" style="margin:12px"></div>';
  try{let a;if(hMonth){const[y,m]=hMonth.split('-').map(Number);a=await DB.history(monthIso(hMonth),monthIso(m===12?`${y+1}-01`:`${y}-${pad(m+1)}`))}else a=await DB.history(ubDayStart(hDays));
    if(seq!==hSeq)return;
    if(!hMonth&&hDays===1){const end=ubDayStart(0);a=a.filter(o=>o.created_at<end)}
    hAll=a}catch(e){if(seq!==hSeq)return;$('#hList').innerHTML='<p class="muted small" style="padding:16px">Түүхийг ачаалж чадсангүй. Дахин оролдоно уу.</p>';return}
  renderHistory();
}
function hFiltered(){
  const q=$('#hq').value.trim().toLowerCase(),st=$('#hStatus').value;
  return hAll.filter(o=>{
    if(st==='live'&&!live(o))return false;if(st==='unpaid'&&(o.payment_status==='paid'||o.status==='cancelled'))return false;
    if(st&&!['live','unpaid'].includes(st)&&o.status!==st)return false;
    if(!q)return true;
    return String(o.id).includes(q)||String(o.phone||'').includes(q)||String(o.customer_name||'').toLowerCase().includes(q)||o.items.some(i=>String(i.name).toLowerCase().includes(q));
  });
}
function renderHistory(){
  const list=hFiltered(),valid=list.filter(o=>o.status!=='cancelled'),sum=valid.reduce((s,o)=>s+o.total,0);
  const paid=valid.filter(o=>o.payment_status==='paid').reduce((s,o)=>s+o.total,0);
  $('#hStats').innerHTML=[['receipt','Захиалга',list.length,`${list.length-valid.length} цуцалсан`],['trending-up','Нийт дүн',money(sum),'Цуцалсанаас бусад'],
    ['wallet','Төлөгдсөн',money(paid),`${money(sum-paid)} төлөгдөөгүй`],['bike','Хүргэлт',valid.filter(o=>o.type==='delivery').length,`${valid.filter(o=>o.type==='pickup'&&!dine(o)).length} очиж авсан · ${valid.filter(dine).length} ирж идсэн`]]
    .map(([i,t,v,sub])=>`<div class="stat"><div class="lbl">${ic(i)}${t}</div><div class="v">${v}</div><div class="s">${sub}</div></div>`).join('');
  // Нэг удаад 100 мөр зурна (мянга мянган мөр утсыг гацаана). Дүн, Excel бүгдийг тооцно
  const more=list.length-hShow;$('#hMore').hidden=more<=0;$('#hMore').textContent=`Цааш харах (${more} үлдсэн)`;
  if(!list.length){$('#hList').innerHTML=`<div class="empty" style="padding:32px 16px"><span class="ei">${ic('inbox')}</span><span>Энэ хугацаанд захиалга алга.</span></div>`;return paint()}
  $('#hList').replaceChildren(...list.slice(0,hShow).map(o=>{const w=document.createElement('div');w.className='hItem'+(hOpen===o.id?' open':'');
    const p=ubParts(new Date(o.created_at));
    w.innerHTML=`<button type="button" class="hLine" aria-expanded="${hOpen===o.id}"><b>#${Number(o.id)}</b><span>${p.md} ${p.hm}</span>
      <span class="it">${o.items.map(i=>`${Number(i.qty)}× ${esc(i.name)}`).join(', ')}</span>
      <span>${typeName(o)}</span>
      <span class="tag ${o.status==='cancelled'?'':o.payment_status==='paid'?'ok':'warn'}">${PAY[o.payment]||esc(o.payment)}${o.status==='cancelled'?'':o.payment_status==='paid'?' · Төлсөн':' · Төлөөгүй'}</span>
      <span class="tag ${TONE[o.status]}">${LABEL[o.status]||esc(o.status)}</span><strong>${money(o.total)}</strong></button>`;
    w.querySelector('.hLine').onclick=()=>{hOpen=hOpen===o.id?null:o.id;renderHistory()};
    if(hOpen===o.id){const d=document.createElement('div');d.className='hDetail';d.append(card(o));w.append(d)}
    return w}));
  paint();
}
$('#hRange').querySelectorAll('button').forEach(b=>b.onclick=()=>{hDays=+b.dataset.d;hMonth='';hShow=100;hOpen=null;$('#hRange').querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));loadHistory()});
$('#hMonth').onchange=e=>{hMonth=e.target.value;hShow=100;hOpen=null;$('#hRange').querySelectorAll('button').forEach(x=>x.classList.toggle('on',!hMonth&&+x.dataset.d===hDays));loadHistory()};
$('#hMore').onclick=()=>{hShow+=100;renderHistory()};
$('#hq').addEventListener('input',()=>{hShow=100;renderHistory()});$('#hStatus').addEventListener('change',()=>{hShow=100;renderHistory()});
// Excel-д нээгдэх CSV (кирилл зөв харагдахын тулд BOM-тэй)
$('#hCsv').onclick=()=>{const list=hFiltered();if(!list.length)return toast('Татах захиалга алга');
  const q=v=>`"${String(v??'').replace(/^(?=[=+\-@\t\r])/,"'").replace(/"/g,'""')}"`; // = + - @ -ээр эхэлсэн бичвэрийг Excel томьёо гэж уншихаас сэргийлнэ
  const rows=[['Дугаар','Огноо','Цаг','Төрөл','Нэр','Утас','Хаяг','Хоол','Хоолны дүн','Хүргэлт','Сав','Нийт','Төлбөр','Төлсөн эсэх','Төлөв','НӨАТ','Регистр']]
    .concat(list.map(o=>{const p=ubParts(new Date(o.created_at));return[o.id,p.date,p.hm,typeName(o)+(dine(o)?` (${dineN(o)} хүн)`:''),o.customer_name||'',o.phone,o.address||'',
      o.items.map(i=>`${i.qty}x ${i.name}`).join('; '),o.subtotal,o.delivery_fee,o.pack_fee||0,o.total,PAY[o.payment]||o.payment,o.payment_status==='paid'?'Тийм':'Үгүй',LABEL[o.status]||o.status,
      o.vat_type==='org'?'Байгууллага':'Хувь хүн',o.vat_reg||'']}));
  const blob=new Blob(['\ufeff'+rows.map(r=>r.map(q).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`erhes-zahialga-${hMonth||ubParts().date}.csv`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000)};

/* ---------- Шилжүүлэг шалгах ---------- */
// Гүйлгээний утгаас эхний тоог авна: "1004", "№1004", "zahialga 1004 Bat" гэх мэт
let pfLast='';
async function payFind(q){
  const res=$('#pfRes'),m=String(q||'').match(/\d{3,8}/);pfLast=m?m[0]:'';
  if(!m){res.innerHTML=q.trim()?`<p class="pfMsg">${ic('circle-help')}Захиалгын дугаар (жишээ нь 1004) эсвэл 8 оронтой утас бичнэ үү.</p>`:'';return paint()}
  res.innerHTML='<div class="sk skCard"></div>';
  let list;try{list=await DB.find(m[0])}catch(e){res.innerHTML=`<p class="pfMsg">${ic('wifi-off')}Хайж чадсангүй. Дахин оролдоно уу.</p>`;return paint()}
  if(!list.length){res.innerHTML=`<p class="pfMsg">${ic('search-x')}<b>${esc(m[0])}</b> дугаартай захиалга олдсонгүй. Дугаараа шалгана уу.</p>`;return paint()}
  const wrap=document.createElement('div');wrap.className='pfList';
  wrap.append(...list.map(o=>{const box=document.createElement('div');box.className='pfItem';
    const paid=o.payment_status==='paid';
    box.innerHTML=`<div class="pfSum ${paid?'ok':o.status==='cancelled'?'bad':'wait'}">${ic(paid?'circle-check':o.status==='cancelled'?'circle-x':'wallet')}
      <span>${paid?'Энэ захиалгын төлбөр аль хэдийн баталгаажсан.':o.status==='cancelled'?'Энэ захиалга цуцлагдсан. Мөнгийг буцаах эсэхийг шалгана уу.':`Хуулгын дүн <b>${money(o.total)}</b> бол <b>Төлсөн</b> дарна уу.`}</span></div>`;
    box.append(card(o));return box}));
  res.replaceChildren(wrap);paint();
}
$('#pfForm').onsubmit=e=>{e.preventDefault();payFind($('#pfQ').value)};
$('#pfQ').addEventListener('input',e=>{if(!e.target.value.trim()){pfLast='';$('#pfRes').innerHTML=''}});

const emptyCol=t=>{const d=document.createElement('div');d.className='empty panel';d.style.padding='28px 16px';d.innerHTML=`<span class="ei">${ic('inbox')}</span><span>${t}</span>`;return d};

function renderOrders(){
  const act=orders.filter(live).sort((a,b)=>(a.scheduled_for||a.created_at).localeCompare(b.scheduled_for||b.created_at));
  $('#filters').innerHTML=COLS.map(([k,t,,st])=>`<button type="button" data-f="${k}" class="${filter===k?'on':''}">${t} <em>${act.filter(o=>st.includes(o.status)).length}</em></button>`).join('');
  $('#filters').querySelectorAll('button').forEach(b=>b.onclick=()=>{filter=b.dataset.f;renderOrders()});
  $('#kanban').replaceChildren(...COLS.map(([k,t,cls,st])=>{const list=act.filter(o=>st.includes(o.status));
    const col=document.createElement('div');col.className='col'+(filter===k?' show':'');
    col.innerHTML=`<div class="colHead ${cls}"><span class="dot"></span>${t}<span class="tag">${list.length}</span></div>`;
    col.append(...(list.length?list.map(card):[emptyCol(k==='new'?'Шинэ захиалга алга':'Захиалга алга')]));return col}));
  const hist=orders.filter(o=>!live(o)).slice(0,40);$('#histCount').textContent=hist.length;
  $('#history').innerHTML=hist.length?hist.map(o=>`<div class="hRow"><b>#${Number(o.id)}</b><span class="it">${o.items.map(i=>`${Number(i.qty)}× ${esc(i.name)}`).join(', ')}</span><span class="tag ${TONE[o.status]}">${LABEL[o.status]}</span><strong>${money(o.total)}</strong></div>`).join(''):'<p class="muted small" style="padding:8px 0">Одоогоор байхгүй.</p>';
  paint();
}

/* ---------- Тойм ---------- */
function renderOverview(){
  const today=orders.filter(o=>isToday(o.created_at)),valid=today.filter(o=>o.status!=='cancelled');
  const sum=valid.reduce((s,o)=>s+o.total,0),avg=valid.length?Math.round(sum/valid.length):0;
  const S=[['receipt','Өнөөдрийн захиалга',today.length,`${today.filter(o=>o.status==='cancelled').length} цуцлагдсан`],
    ['trending-up','Өнөөдрийн дүн',money(sum),'Цуцлагдсанаас бусад'],
    ['clock-3','Идэвхтэй',orders.filter(live).length,`${orders.filter(o=>o.status==='new').length} нь шинэ`],
    ['wallet','Дундаж захиалга',money(avg),`${valid.filter(o=>o.payment_status==='paid').length} нь төлөгдсөн`]];
  $('#stats').innerHTML=S.map(([i,l,v,s])=>`<div class="stat"><div class="lbl">${ic(i)}${l}</div><div class="v">${v}</div><div class="s">${s}</div></div>`).join('');
  const cnt={};valid.forEach(o=>o.items.forEach(i=>cnt[i.name]=(cnt[i.name]||0)+Number(i.qty)));
  const top=Object.entries(cnt).sort((a,b)=>b[1]-a[1]).slice(0,6),max=top[0]?.[1]||1;
  $('#topItems').innerHTML=top.length?`<div class="bars">${top.map(([n,q])=>`<div class="barRow"><div class="bt"><span>${esc(n)}</span><b>${q}</b></div><div class="track"><i style="width:${q/max*100}%"></i></div></div>`).join('')}</div>`
    :`<div class="empty" style="padding:24px"><span class="ei">${ic('inbox')}</span><span>Өнөөдөр захиалга ороогүй байна</span></div>`;
  const d=valid.filter(o=>o.type==='delivery').length,e=valid.filter(dine).length,p=valid.length-d-e,t=valid.length||1;
  $('#byType').innerHTML=`<div class="bars"><div class="barRow"><div class="bt"><span>Хүргэлт</span><b>${d}</b></div><div class="track"><i style="width:${d/t*100}%"></i></div></div>
    <div class="barRow"><div class="bt"><span>Очиж авах</span><b>${p}</b></div><div class="track"><i class="alt" style="width:${p/t*100}%"></i></div></div>
    <div class="barRow"><div class="bt"><span>Ирж идэх</span><b>${e}</b></div><div class="track"><i style="width:${e/t*100}%"></i></div></div>
    <div class="barRow"><div class="bt"><span>Урьдчилсан</span><b>${valid.filter(o=>o.scheduled_for).length}</b></div><div class="track"><i style="width:${valid.filter(o=>o.scheduled_for).length/t*100}%;background:var(--ink-2)"></i></div></div></div>`;
  paint();
}

/* ---------- Ачаалал ---------- */
async function render(){
  renderPw();
  try{orders=await DB.list()}catch(e){$('#sync').textContent='Холболт тасарлаа — дахин оролдож байна…';return}
  loaded=true;
  if(pfLast&&!courierTyping('#pfRes'))payFind(pfLast);
  if(viewName==='history'&&!hMonth&&hDays===0&&!hOpen&&document.activeElement!==$('#hMonth'))loadHistory();
  const fresh=orders.filter(o=>o.status==='new');
  if(fresh.length)beep(); // шинэ захиалгыг хүлээж авах хүртэл 8 секунд тутам дуугарна
  document.title=fresh.length?`(${fresh.length}) Шинэ захиалга — Эрхэс`:'Эрхэс — Удирдлагын самбар';
  $('#navNew').hidden=!fresh.length;$('#navNew').textContent=fresh.length;
  $('#newBanner').hidden=!fresh.length;
  $('#newText').textContent=`${fresh.length} шинэ захиалга хүлээж байна`;
  $('#sync').textContent=`Шинэчилсэн ${ubParts().hm} · 8 секунд тутам автоматаар`;
  if(!courierTyping('#kanban'))renderOrders();if(viewName==='overview')renderOverview();if(viewName==='map')renderMap();if(viewName==='hotel'&&!anyOpen()&&!hBusy)renderHotel();if(viewName==='staff'&&stRows.length<=50)stLoad(false,true);
}

/* ---------- Нууц үг сэргээх хүсэлт ---------- */
let pwOff=DEMO,pwRows=[],pwBusy=false;const pwCodes={}; // код зөвхөн энэ хуудсан дээр, хугацаа дуустал харагдана
async function renderPw(){
  if(pwOff||pwBusy)return;
  try{pwRows=await DB.pwList()}catch(e){if(e&&e.code==='PGRST202')pwOff=true;return} // 014 SQL ажиллаагүй бол хэсэг харагдахгүй
  drawPw();pwRing();
}
// Код гаргаагүй хүсэлт байвал минут тутам дуугарна (захиалгаас өөр, намуухан 3 дуу). 30 минутын дараа зогсоно
let pwRang=0,pwSeen='';
function pwRing(){
  const w=pwRows.filter(r=>!r.code_until&&!pwCodes[r.phone]&&Date.now()-new Date(r.requested_at)<18e5),fresh=w.some(r=>!pwSeen.includes(r.phone+r.requested_at));
  pwSeen=w.map(r=>r.phone+r.requested_at).join();
  if(w.length&&(fresh||Date.now()-pwRang>=6e4)){pwRang=Date.now();beep([[1,660],[1.25,587],[1.5,494]])}
}
function drawPw(){
  const h=pwRows.map(r=>{const c=pwCodes[r.phone],ok=c&&r.code_until&&c.until===r.code_until;
    return`<div class="pwRow"><div class="pwTx"><b>${esc(r.name||'Нэргүй')}</b><a href="tel:${esc(r.phone)}">${ic('phone')}${esc(r.phone)}</a><small>${esc(ubParts(new Date(r.requested_at)).hm)}-д хүсэлт илгээсэн</small></div>
      ${ok?`<div class="pwCode"><b>${esc(c.code)}</b><small>${esc(ubParts(new Date(r.code_until)).hm)} хүртэл</small></div>`:''}
      <div class="pwAct"><button type="button" class="btn ${ok?'secondary':'primary'} sm" data-pwcode="${esc(r.phone)}">${ok||r.code_until?'Шинэ код':'Код гаргах'}</button><button type="button" class="btn ghost sm" data-pwx="${esc(r.phone)}">Хаах</button></div></div>`}).join('');
  $('#pwPanel').hidden=!pwRows.length;if(drawPw.h!==h){drawPw.h=h;$('#pwList').innerHTML=h;paint()}
}
$('#pwList').addEventListener('click',async e=>{
  const g=e.target.closest('[data-pwcode]'),x=e.target.closest('[data-pwx]'),b=g||x;if(!b||pwBusy)return;pwBusy=true;b.disabled=true;b.classList.add('loading');
  try{
    if(g){const ph=g.dataset.pwcode,code=await DB.pwCode(ph);pwRows=await DB.pwList();const r=pwRows.find(y=>y.phone===ph);if(r)pwCodes[ph]={code,until:r.code_until}}
    else{await DB.pwDismiss(x.dataset.pwx);delete pwCodes[x.dataset.pwx];pwRows=await DB.pwList();toast('Хүсэлтийг хаалаа','ok')}
  }catch(err){toast(/no_request/.test(err&&err.message)?'Энэ хүсэлт хаагдсан эсвэл хугацаа нь дууссан байна.':saveErr(err).replace('Хадгалж чадсангүй','Болсонгүй').replace('Хадгалах эрхгүй','Энэ үйлдлийн эрхгүй'))}
  finally{pwBusy=false;b.disabled=false;b.classList.remove('loading');drawPw()}
});

/* ---------- Хүргэлтийн газрын зураг ---------- */
function renderMap(){
  if(!window.L){$('#amap').textContent='Газрын зураг ачаалж чадсангүй';return}
  if(!amap){
    amap=L.map('amap',{maxBounds:S.BOUNDS,maxBoundsViscosity:.9,minZoom:13}).setView(S.CENTER,14);
    baseLayers(amap);
    const ZC=['#157a4a','#d18a00','#c23030','#6b3fa0'];
    [...S.ZONES].reverse().forEach((z,ri)=>{const i=S.ZONES.length-1-ri;L.circle(S.CENTER,{radius:z.km*1000,color:ZC[i],weight:1.5,fillOpacity:.04,interactive:false}).addTo(amap)});
    L.marker(S.CENTER,{icon:L.divIcon({className:'',html:`<span class="pinRest">${ic('store')}</span>`,iconSize:[40,40],iconAnchor:[20,20]})}).addTo(amap).bindTooltip(S.NAME);
    aLayer=L.layerGroup().addTo(amap);
    $('#aLegend').innerHTML=[['Шинэ',PIN.new],['Бэлтгэл',PIN.cooking],['Замд',PIN.delivering]].map(([t,c])=>`<span><i style="background:${c}"></i>${t}</span>`).join('')+S.ZONES.map((z,i)=>`<span><i style="background:${ZC[i]};opacity:.5"></i>${i?S.ZONES[i-1].km:0}–${z.km} км · ${money(z.fee)}</span>`).join('');
  }
  setTimeout(()=>amap.invalidateSize(),60);
  aLayer.clearLayers();
  const list=orders.filter(o=>live(o)&&o.type==='delivery'&&o.lat!=null).sort((a,b)=>(a.scheduled_for||a.created_at).localeCompare(b.scheduled_for||b.created_at));
  list.forEach(o=>{const nb=nearest(o.lat,o.lng);
    L.marker([o.lat,o.lng],{icon:L.divIcon({className:'',html:`<span class="oPin" style="background:${PIN[o.status]}">${Number(o.id)}</span>`,iconSize:[30,30],iconAnchor:[15,15]})}).addTo(aLayer)
     .bindTooltip(`<b>#${Number(o.id)}</b> ${esc(o.address||'Хаяггүй')}`,{permanent:true,direction:'right',offset:[16,0],className:'addrTip'})
     .bindPopup(`<div class="pop"><b>#${Number(o.id)} · ${LABEL[o.status]}</b><p>${esc(o.address)}</p>${nb?`<p class="muted">Ойролцоо: ${esc(nb.l[0])}</p>`:''}<p>${o.items.reduce((s,i)=>s+Number(i.qty),0)} ширхэг · ${money(o.total)} · ${o.customer_name?esc(o.customer_name)+' · ':''}${esc(o.phone)}</p><a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${Number(o.lat)},${Number(o.lng)}">Google Maps-ээр зам заах</a></div>`)});
  $('#mapList').innerHTML=list.length?list.map((o,i)=>{const nb=nearest(o.lat,o.lng);return`<button type="button" class="mo" data-i="${i}"><span class="oPin" style="background:${PIN[o.status]}">${Number(o.id)}</span><div><b>${LABEL[o.status]} · ${o.distance_km!=null?Number(o.distance_km).toFixed(1)+' км':''}</b><small>${esc(o.address)}</small>${nb?`<small>Ойролцоо: ${esc(nb.l[0])}</small>`:''}${o.scheduled_for?`<small>Урьдчилсан: ${esc(whenText(o.scheduled_for))}</small>`:''}</div></button>`}).join('')
    :`<div class="empty" style="padding:24px 8px"><span class="ei">${ic('map')}</span><span>Хүргэх идэвхтэй захиалга алга</span></div>`;
  $('#mapList').querySelectorAll('.mo').forEach(b=>b.onclick=()=>{const o=list[+b.dataset.i];amap.setView([o.lat,o.lng],17);aLayer.eachLayer(m=>{const p=m.getLatLng();if(p.lat===o.lat&&p.lng===o.lng)m.openPopup()})});
  if(list.length&&!renderMap.fitted){amap.fitBounds(L.latLngBounds([S.CENTER,...list.map(o=>[o.lat,o.lng])]),{padding:[50,50],maxZoom:16});renderMap.fitted=true}
  paint();
}

/* ---------- Цэс ---------- */
async function renderMenu(){
  if(!menuAll.length)$('#items').innerHTML=[1,2,3,4].map(()=>`<div class="mRow"><div class="sk" style="height:44px"></div></div>`).join('');
  try{menuAll=await DB.menu()}catch(e){return toast('Цэс ачаалж чадсангүй')}
  const cats=[...new Set(menuAll.map(m=>m.cat))],sel=$('#mcat').value;
  $('#mcat').innerHTML=`<option value="">Бүх ангилал (${menuAll.length})</option>`+cats.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');$('#mcat').value=cats.includes(sel)?sel:'';
  $('#cats').innerHTML=cats.map(c=>`<option value="${esc(c)}">`).join('');
  drawMenu();
}
function drawMenu(){
  const t=$('#mq').value.trim().toLowerCase(),c=$('#mcat').value;
  const list=menuAll.filter(m=>(!c||m.cat===c)&&(!t||m.name.toLowerCase().includes(t)));
  let last=null,html='';
  for(const m of list){
    if(!c&&m.cat!==last){html+=`<div class="catSep">${esc(m.cat)}</div>`;last=m.cat}
    html+=`<div class="mRow${m.active===false?' hidden':''}">
      <div class="mName"><span class="th">${ic('utensils')}${dishSrc(m)?`<img alt="" loading="lazy" src="${esc(dishSrc(m))}" onerror="this.remove()">`:''}</span><span><b>${esc(m.name)}</b><small>${esc(m.portion||(m.active===false?'Цэснээс хасагдсан':''))}</small></span></div>
      <span class="mCat muted small">${esc(m.cat)}</span><span class="mPrice">${money(m.price)}</span>
      <label class="switch"><input type="checkbox" data-avail="${m.id}"${m.available!==false?' checked':''}><span class="sw"></span><span class="st">${m.available!==false?'Байгаа':'Дууссан'}</span></label>
      <span class="mActs"><button type="button" class="btn ghost sm icon" data-edit="${m.id}" aria-label="${esc(m.name)} засах" title="Засах">${ic('pencil')}</button>
        <button type="button" class="btn ghost sm icon" data-active="${m.id}" aria-label="${m.active===false?'Цэсэнд буцааж нэмэх':'Цэснээс хасах'}" title="${m.active===false?'Цэсэнд буцааж нэмэх':'Цэснээс хасах'}">${ic(m.active===false?'eye':'eye-off')}</button>
        <button type="button" class="btn ghost sm icon delBtn" data-del="${m.id}" aria-label="${esc(m.name)} устгах" title="Устгах">${ic('trash-2')}</button></span></div>`;
  }
  $('#items').innerHTML=html||`<div class="empty"><span class="ei">${ic('search')}</span><b>Хоол олдсонгүй</b></div>`;
  $('#items').querySelectorAll('img').forEach(im=>im.onerror=()=>im.remove());paint();
}
$('#mq').oninput=drawMenu;$('#mcat').onchange=drawMenu;
$('#items').addEventListener('change',async e=>{const id=+e.target.dataset.avail;if(!id)return;const m=menuAll.find(x=>x.id===id);
  try{await DB.saveItem({...m,available:e.target.checked});toast(e.target.checked?`${m.name}: байгаа`:`${m.name}: дууссан`,'ok');renderMenu()}catch(err){e.target.checked=!e.target.checked;toast(saveErr(err))}});
$('#items').addEventListener('click',async e=>{
  const ed=e.target.closest('[data-edit]'),ac=e.target.closest('[data-active]');
  if(ed)openEdit(menuAll.find(x=>x.id===+ed.dataset.edit));
  const dl=e.target.closest('[data-del]');if(dl)askDelete(menuAll.find(x=>x.id===+dl.dataset.del));
  if(ac){const m=menuAll.find(x=>x.id===+ac.dataset.active);try{await DB.saveItem({...m,active:m.active===false});toast(m.active===false?'Цэсэнд буцааж нэмлээ':'Цэснээс хаслаа','ok');renderMenu()}catch(err){toast(saveErr(err))}}
});
// Хоол устгах: заавал баталгаажуулна
let delCur=null;
const askDel=d=>{delCur=d;$('#delTitle').textContent=d.title;$('#delName').textContent=d.name;$('#delNote').textContent=d.note;$('#delDlg').showModal();$('#delNo').focus()};
const askDelete=m=>askDel({title:'Энэ хоолыг устгах уу?',name:`${m.name} · ${money(m.price)}`,note:'Цэснээс бүрмөсөн устах бөгөөд буцаах боломжгүй. Өмнөх захиалгууд хэвээр үлдэнэ. Түр хасах бол “нүд” товчоор нуугаарай.',
  run:async()=>{await DB.deleteItem(m.id);toast(`${m.name}: устгалаа`,'ok');await renderMenu()}});
$('#delNo').onclick=()=>$('#delDlg').close();
$('#delYes').onclick=async()=>{const d=delCur,b=$('#delYes');if(!d||b.disabled)return;b.disabled=true;b.classList.add('loading');
  try{await d.run();$('#delDlg').close()}
  catch(err){$('#delDlg').close();toast(saveErr(err).replace('Хадгалж чадсангүй','Устгаж чадсангүй').replace('Хадгалах эрхгүй','Устгах эрхгүй'))}
  finally{b.disabled=false;b.classList.remove('loading')}};
// Supabase-ийн алдааг ойлгомжтой болгоно (юу хийхийг хэлнэ)
const saveErr=e=>{const m=String(e&&(e.message||e.details)||e||'');console.warn('save failed:',e);
  return /duplicate key|_pkey/i.test(m)?'Хадгалж чадсангүй: дугаарлалт зөрсөн. Supabase дээр ERHES_SHINE.sql-ийг ажиллуулна уу.'
    :/row-level security|permission denied|42501/i.test(m)?'Хадгалах эрхгүй байна. Гараад дахин нэвтэрнэ үү.'
    :/JWT|token.*expired/i.test(m)?'Нэвтрэлтийн хугацаа дууссан. Хуудсыг дахин ачаалж нэвтэрнэ үү.'
    :/Failed to fetch|NetworkError|network/i.test(m)?'Интернэт холболтоо шалгана уу.'
    :/does not exist|PGRST20/i.test(m)?'Supabase бүрэн тохируулагдаагүй байна. ERHES_SHINE.sql-ийг ажиллуулна уу.'
    :'Хадгалж чадсангүй: '+m};
const IF=$('#itemForm');
function preview(){const u=IF.elements.img.value.trim();
  const src=u?dishSrc({id:editing&&editing.id,img:u}):'';$('#imgPrev').innerHTML=src?`<img alt="Хоолны зураг" src="${esc(src)}">`:'';$('#imgDrop').classList.toggle('has',!!u);$('#clearImg').hidden=!u;
  const im=$('#imgPrev img');if(im)im.onerror=()=>{im.remove();$('#imgDrop').classList.remove('has')};paint()}
// Компьютерээс сонгосон зургийг 1000px хүртэл жижигрүүлж JPG болгоно (хурдан ачаалагдана)
const blobToDataUrl=b=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(b)});
async function shrink(file,max=1000,q=.85){
  const url=URL.createObjectURL(file);
  try{const img=await new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>no(Error('decode'));i.src=url});
    const k=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas');
    c.width=Math.round(img.naturalWidth*k);c.height=Math.round(img.naturalHeight*k);
    const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);
    return await new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('decode')),'image/jpeg',q));
  }finally{URL.revokeObjectURL(url)}
}
let uploading=false;
async function useFile(file){
  if(!file)return;
  if(!/^image\//.test(file.type))return toast('Зөвхөн зураг (JPG, PNG) сонгоно уу');
  if(file.size>20e6)return toast('Зураг хэт том байна (20MB-аас бага)');
  const drop=$('#imgDrop'),b=$('#saveItem');uploading=true;drop.classList.add('busy');b.disabled=true;
  try{
    let blob;try{blob=await shrink(file,DB_DEMO_MAX())}catch(e){throw Error('decode')}
    try{IF.elements.img.value=await DB.uploadImage(blob);toast('Зураг орлоо','ok')}
    catch(upErr){
      // Supabase Storage ажиллахгүй (005_storage.sql ажиллуулаагүй, эрхгүй г.м) бол зургийг жижигрүүлж хоолтой нь хамт хадгална
      console.warn('Storage upload failed:',upErr);
      const small=await shrink(file,600,.8);IF.elements.img.value=await blobToDataUrl(small);
      toast('Зураг орлоо (Storage-гүйгээр хадгаллаа)','ok')}
    preview()}
  catch(err){toast(String(err&&err.message||'').includes('decode')?'Энэ зургийг уншиж чадсангүй. JPG, PNG эсвэл WEBP сонгоно уу (iPhone-ы HEIC зургийг эхлээд JPG болгоно).':'Зураг оруулж чадсангүй: '+(err&&err.message||'алдаа'))}
  finally{uploading=false;drop.classList.remove('busy');b.disabled=false;$('#imgFile').value=''}
}
const DB_DEMO_MAX=()=>DEMO?480:1000; // демо үед browser-т хадгалах тул жижиг
$('#imgDrop').onclick=()=>!uploading&&$('#imgFile').click();
$('#imgDrop').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('#imgFile').click()}};
$('#imgFile').onchange=e=>useFile(e.target.files[0]);
for(const ev of ['dragenter','dragover'])$('#imgDrop').addEventListener(ev,e=>{e.preventDefault();$('#imgDrop').classList.add('over')});
for(const ev of ['dragleave','drop'])$('#imgDrop').addEventListener(ev,e=>{e.preventDefault();$('#imgDrop').classList.remove('over')});
$('#imgDrop').addEventListener('drop',e=>useFile(e.dataTransfer.files[0]));
$('#clearImg').onclick=()=>{IF.elements.img.value='';$('#imgUrl').value='';preview()};
$('#imgUrl').addEventListener('change',e=>{const v=e.target.value.trim();if(v&&!/^https:\/\//.test(v))return toast('Холбоос https:// -ээр эхэлнэ');IF.elements.img.value=v;preview()});
// Англи талбар: 015_angli.sql ажилласан (багана нь байгаа) үед л гарна
const hasEn=a=>DEMO||a.some(x=>x.name_en!==undefined),enVal=(on,g)=>on?{name_en:g('name_en'),description_en:g('description_en')}:{};
function openEdit(m){editing=m||null;IF.reset();$('#formTitle').textContent=m?'Хоол засах':'Хоол нэмэх';
  for(const k of ['name','cat','price','portion','ingredients','desc','img'])IF.elements[k].value=m?m[k]??'':'';
  $('#enItem').hidden=!hasEn(menuAll);for(const k of ['name_en','description_en'])IF.elements[k].value=m?m[k]??'':'';
  $('#imgUrl').value='';$('#imgFile').value='';
  preview();$('#editPanel').hidden=false;document.body.style.overflow='hidden';setTimeout(()=>IF.elements.name.focus(),50)}
function closeEdit(){$('#editPanel').hidden=true;document.body.style.overflow=''}
$('#newItem').onclick=()=>openEdit(null);$('#closeEdit').onclick=$('#cancelEdit').onclick=closeEdit;
$('#editPanel').addEventListener('click',e=>{if(e.target.id==='editPanel')closeEdit()});
addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#editPanel').hidden)closeEdit()});
IF.onsubmit=async e=>{e.preventDefault();if(uploading)return toast('Зураг ачаалж байна, түр хүлээнэ үү');const f=new FormData(IF),g=k=>String(f.get(k)||'').trim(),b=$('#saveItem');b.classList.add('loading');
  try{await DB.saveItem({...(editing||{active:true,available:true}),name:g('name'),cat:g('cat'),price:Number(g('price')),portion:g('portion'),ingredients:g('ingredients'),desc:g('desc'),img:g('img'),...enVal(hasEn(menuAll),g)});
    closeEdit();toast('Хадгаллаа','ok');renderMenu()}
  catch(err){toast(saveErr(err))}finally{b.classList.remove('loading')}};

/* ---------- Зочид буудал: өрөө ба урамшууллын оноо ---------- */
const HOTEL={PER_STAY:3,GOAL:100,DISCOUNT:30000};
let rooms=[],loyal=[],ciRoom=null,lCur=null,hBusy=false;
// Сонгосон буудал: 'erkhes' | 'khovuun'. 022_khuvuun.sql ажиллаагүй бол зөвхөн Эрхэс ажиллана
let HH='erkhes';
const inH=x=>hotelOf(x)===HH,noKh=()=>HH==='khovuun'&&!DEMO&&[...rooms,...types].length>0&&![...rooms,...types].some(x=>'hotel' in x);
const KH_SQL='Хөвүүн буудлыг ашиглахын тулд Supabase → SQL Editor дээр <b>022_khuvuun.sql</b>-ийг нэг удаа ажиллуулна.';
$('#hotelSeg').onchange=e=>{HH=e.target.value;renderHotel()};
const hErr=e=>{const m=String(e&&e.message||e);toast(m.includes('room_taken')?'Энэ өрөө аль хэдийн хүнтэй байна':m.includes('duplicate')||m.includes('room_dup')?'Ийм дугаартай өрөө байна':m.includes('not_enough')?'Оноо 100 хүрээгүй байна':m.includes('invalid')?'Утасны дугаар 8 оронтой байна':/function|PGRST202|does not exist/i.test(m)?'Supabase дээр ERHES_SHINE.sql-ийг ажиллуулна уу':'Хадгалж чадсангүй: '+m);renderHotel()};
// Давхар дарахаас хамгаална: нэг үйлдэл дуусахаас өмнө дахин ажиллахгүй
async function once(btn,fn){if(hBusy)return;hBusy=true;btn&&btn.classList.add('loading');try{await fn()}catch(e){hErr(e)}finally{hBusy=false;btn&&btn.classList.remove('loading')}}
const reachedMsg=r=>{if(!r||!r.reached)return;
  toast(DEMO?`🎉 ${r.phone} — 100 оноо хүрлээ! (туршилтын горим)`:`🎉 ${r.phone} — 100 оноо хүрлээ! 30,000₮-ийн хөнгөлөлт эдлэх эрхтэй болсныг утсаар мэдэгдээрэй`,'ok')};
const anyOpen=()=>$('#ciDlg').open||$('#lDlg').open||!$('#typePanel').hidden;
async function renderHotel(){
  try{[rooms,loyal]=await Promise.all([DB.rooms(),DB.loyalty()])}
  catch(e){$('#roomGrid').innerHTML=`<p class="muted">Буудлын мэдээлэл ачаалж чадсангүй. Supabase дээр ERHES_SHINE.sql ажиллуулсан эсэхээ шалгана уу.</p>`;return}
  const list=rooms.filter(inH),free=list.filter(r=>r.status==='free').length;
  $('#roomSum').textContent=`Нийт ${list.length} өрөө · ${free} сул · ${list.length-free} хүнтэй`;
  $('#roomGrid').innerHTML=list.map(r=>{const ok=r.status==='free';return`<div class="room ${ok?'free':'busy'}"><button type="button" class="roomBtn" data-room="${Number(r.id)}" aria-label="${esc(r.number)} тоот, ${ok?'сул':'хүнтэй'}">
      <span class="rNo">${esc(r.number)}</span><span class="rType">${esc(r.type||'')}</span>
      ${ok?'<span class="rSt">Сул</span>':`<span class="rGuest">${esc(r.guest_phone||r.guest_name||'Зочин')}</span><span class="rSt">Хүнтэй</span>`}</button></div>`}).join('')||'<p class="muted">Өрөө алга. “Өрөө нэмэх” товч дарна уу.</p>';
  $('#roomGrid').querySelectorAll('[data-room]').forEach(b=>b.onclick=()=>openRoom(rooms.find(x=>x.id===+b.dataset.room)));
  renderLoyal();await renderTypes();const no=noKh();$('#addRoom').hidden=no;if(no){$('#addType').hidden=true;$('#roomGrid').innerHTML=`<p class="muted">${KH_SQL}</p>`;$('#typeList').innerHTML=''}paint();
}
$('#addRoom').onclick=e=>once(e.currentTarget,async()=>{const n=Math.max(0,...rooms.filter(inH).map(r=>parseInt(r.number)||0))+1,ty=HH==='khovuun'&&types.find(inH);await DB.addRoom(String(n),HH,ty?ty.name:undefined);toast(`${n} тоот өрөө нэмэгдлээ`,'ok');await renderHotel()});
// Өрөөн дээр дарахад: сул бол зочин оруулах, хүнтэй бол чөлөөлөх; доор нь дугаар/төрөл засах
function openRoom(r){ciRoom=r;const ok=r.status==='free',F=$('#ciForm');F.reset();
  $('#ciNo').textContent=r.number;$('#ciNo').className='ciNo '+(ok?'free':'busy');
  $('#ciTitle').textContent=ok?`${r.number} тоот — сул`:`${r.number} тоот — хүнтэй`;$('#ciSub').textContent=r.type||'';
  $('#ciIn').hidden=!ok;$('#ciOut').hidden=ok;$('#ciPts').textContent='';
  $('#ciOut').innerHTML=ok?'':`<p>${ic('user')}<b>${esc(r.guest_name||'Зочин')}</b>${r.guest_phone?` · <a href="tel:${esc(r.guest_phone)}">${esc(r.guest_phone)}</a>`:''}</p>${r.checked_in_at?`<p class="muted small">${ic('clock')}Орсон: ${ubParts(new Date(r.checked_in_at)).hm} · ${ago(r.checked_in_at)}</p>`:''}`;
  $('#ciOk').innerHTML=ok?`${ic('log-in')}Хүнтэй болгох`:`${ic('log-out')}Чөлөөлөх (сул болгох)`;$('#ciOk').className='btn '+(ok?'primary':'dark');
  const R=$('#reForm');R.elements.number.value=r.number;R.elements.type.value=r.type||'';$('#ciDlg .reBox').open=false;
  $('#ciDlg').showModal();paint();if(ok)setTimeout(()=>F.elements.phone.focus(),30)}
$('#ciForm').elements.phone.oninput=e=>{const v=e.target.value=e.target.value.replace(/\D/g,'').slice(0,8);const l=loyal.find(x=>x.phone===v);
  const inRoom=rooms.some(r=>r.status!=='free'&&r.guest_phone===v);
  $('#ciPts').textContent=v.length<8?'':inRoom?'Энэ дугаар өөр өрөөнд байгаа тул дахин оноо нэмэгдэхгүй':l?`${l.name?l.name+' · ':''}Одоо ${l.points} оноо → ${l.points+HOTEL.PER_STAY} болно${l.points<HOTEL.GOAL&&l.points+HOTEL.PER_STAY>=HOTEL.GOAL?' · 100 хүрч хөнгөлөлт эдлэх эрхтэй болно':''}`:'Шинэ дугаар — бүртгэгдэж 3 оноо авна';
  if(l&&l.name&&!$('#ciForm').elements.name.value)$('#ciForm').elements.name.value=l.name};
$('#ciX').onclick=()=>$('#ciDlg').close();
$('#ciForm').onsubmit=e=>{e.preventDefault();const r=ciRoom,F=e.target;
  if(r.status==='free'){const ph=F.elements.phone.value.trim();if(ph&&!/^[0-9]{8}$/.test(ph))return toast('Утасны дугаар 8 оронтой байна')}
  once($('#ciOk'),async()=>{
    if(r.status==='free'){const ph=F.elements.phone.value.trim(),nm=F.elements.name.value.trim();
      const res=await DB.checkIn(r.id,ph,nm);$('#ciDlg').close();
      toast(!ph?`${r.number} тоот хүнтэй боллоо`:res.skipped?`${r.number} тоот хүнтэй · ${ph} энэ удаад оноо аль хэдийн авсан (нийт ${res.points})`:`${r.number} тоот хүнтэй · ${ph} +${HOTEL.PER_STAY} оноо (нийт ${res.points})`,'ok');setTimeout(()=>reachedMsg(res),2400)}
    else{await DB.checkOut(r.id);$('#ciDlg').close();toast(`${r.number} тоот сул боллоо`,'ok')}
    await renderHotel()})};
$('#reForm').onsubmit=e=>{e.preventDefault();const r=ciRoom,F=e.target,n=F.elements.number.value.trim(),t=F.elements.type.value.trim()||'Стандарт';if(!n)return;
  if(rooms.some(x=>x.id!==r.id&&hotelOf(x)===hotelOf(r)&&String(x.number)===n))return toast('Ийм дугаартай өрөө байна');
  once(F.querySelector('[type=submit]'),async()=>{await DB.updateRoom(r.id,{number:n,type:t});$('#ciDlg').close();toast('Өрөө хадгаллаа','ok');await renderHotel()})};
$('#reDel').onclick=e=>{const r=ciRoom;if(r.status!=='free')return toast('Хүнтэй өрөөг эхлээд чөлөөлнө үү');if(!confirm(`${r.number} тоот өрөөг устгах уу?`))return;
  once(e.currentTarget,async()=>{await DB.deleteRoom(r.id);$('#ciDlg').close();toast('Өрөө устгалаа','ok');await renderHotel()})};
/* Сайтын буудлын цэс: өрөөний төрөл (үнэ, зураг, тайлбар) */
let types=[],tyCur=null,tyPics=[],tyBusy=false;
const TF=$('#typeForm');
const tyErr=e=>{const m=`${e&&e.code||''} ${e&&e.message||e}`;return/duplicate|23505/i.test(m)?'Ийм нэртэй төрөл байна':/PGRST205|PGRST202|42P01|does not exist|schema cache/i.test(m)?'Supabase дээр 011_buudal.sql-ийг ажиллуулна уу':saveErr(e)};
const roomsOf=n=>rooms.filter(r=>inH(r)&&String(r.type||'').trim()===n);
async function renderTypes(){
  try{types=await DB.roomTypes();$('#addType').hidden=false}
  catch(e){const no=/PGRST205|42P01|schema cache/i.test(`${e.code} ${e.message}`);if(no)$('#addType').hidden=true;
    $('#typeList').innerHTML=`<p class="muted" style="margin:0">${no?'Энэ хэсгийг ашиглахын тулд Supabase → SQL Editor дээр <b>011_buudal.sql</b>-ийг нэг удаа ажиллуулна.':'Ачаалж чадсангүй. Интернэт холболтоо шалгана уу.'}</p>`;return}
  const my=types.filter(inH),names=new Set(my.map(t=>t.name)),lost=[...new Set(rooms.filter(inH).map(r=>String(r.type||'').trim()).filter(n=>n&&!names.has(n)))];
  $('#roomTypes').innerHTML=my.map(t=>`<option value="${esc(t.name)}">`).join('');
  $('#typeList').innerHTML=my.map(t=>{const a=roomsOf(t.name),f=a.filter(r=>r.status==='free').length,im=(t.images||[])[0];return`<div class="tyRow${t.active===false?' off':''}">
      <span class="tyTh">${ic('bed-double')}${im?`<img alt="" loading="lazy" src="${esc(im)}">`:''}</span>
      <div class="tyTx"><b>${esc(t.name)}</b><small>${t.price!=null?money(t.price)+' / хоног':'Үнэ оруулаагүй'} · ${a.length} өрөө, ${f} сул · ${(t.images||[]).length} зураг</small></div>
      <label class="switch"><input type="checkbox" data-tyon="${Number(t.id)}"${t.active!==false?' checked':''}><span class="sw"></span><span class="st">${t.active!==false?'Сайтад харагдана':'Нуусан'}</span></label>
      <button type="button" class="btn secondary sm" data-tyed="${Number(t.id)}">${ic('pencil')}Засах</button><button type="button" class="btn ghost sm icon delBtn" data-tydel="${Number(t.id)}" aria-label="${esc(t.name)} төрлийг устгах" title="Устгах">${ic('trash-2')}</button></div>`}).join('')||'<p class="muted" style="margin:0">Төрөл алга. “Төрөл нэмэх” товч дарна уу.</p>';
  if(lost.length)$('#typeList').insertAdjacentHTML('beforeend',`<p class="tyLost">${ic('triangle-alert')}<span>Сайтад харагдахгүй байгаа төрөл: <b>${lost.map(esc).join(', ')}</b>. Энэ нэрээр төрөл нэмнэ, эсвэл өрөөн дээр дарж төрлийг нь солино.</span></p>`);
  $('#typeList').querySelectorAll('img').forEach(im=>im.onerror=()=>im.remove());
}
$('#typeList').addEventListener('click',e=>{const b=e.target.closest('[data-tyed]');if(b)openType(types.find(t=>t.id===+b.dataset.tyed));const d=e.target.closest('[data-tydel]');if(d)askDelType(types.find(t=>t.id===+d.dataset.tydel))});
$('#typeList').addEventListener('change',async e=>{const id=+e.target.dataset.tyon;if(!id)return;const t=types.find(x=>x.id===id),on=e.target.checked;
  try{await DB.saveRoomType({...t,active:on});toast(on?`${t.name}: сайтад харагдана`:`${t.name}: сайтаас нуулаа`,'ok')}catch(err){toast(tyErr(err))}await renderTypes();paint()});
function drawPics(){
  $('#tyPics').innerHTML=tyPics.map((u,i)=>`<div class="tyPic"><img alt="Зураг ${i+1}" src="${esc(u)}">${i?`<button type="button" class="tyB l" data-first="${i}" aria-label="Нүүр зураг болгох" title="Нүүр зураг болгох">${ic('star')}</button>`:'<span class="tyMain">Нүүр</span>'}<button type="button" class="tyB" data-rm="${i}" aria-label="Зураг хасах" title="Хасах">${ic('x')}</button></div>`).join('')
    +(tyPics.length<8?`<button type="button" class="tyAdd${tyBusy?' loading':''}" id="tyAdd"${tyBusy?' disabled':''}>${ic('image-plus')}<span>${tyBusy?'Ачаалж байна…':'Зураг нэмэх'}</span></button>`:'');
  $('#saveType').disabled=tyBusy;paint()}
$('#tyPics').onclick=e=>{const f=e.target.closest('[data-first]'),r=e.target.closest('[data-rm]');
  if(e.target.closest('#tyAdd'))return $('#typeFile').click();if(tyBusy)return;
  if(f){const[u]=tyPics.splice(+f.dataset.first,1);tyPics.unshift(u);drawPics()}if(r){tyPics.splice(+r.dataset.rm,1);drawPics()}};
$('#typeFile').onchange=async e=>{const all=[...e.target.files].filter(f=>/^image\//.test(f.type)),fs=all.slice(0,8-tyPics.length),cur=tyCur;e.target.value='';
  if(!fs.length)return toast('Зөвхөн зураг (JPG, PNG) сонгоно уу');if(all.length>fs.length)toast('Нэг төрөлд 8 хүртэл зураг орно');
  tyBusy=true;drawPics();let bad=0,why;
  for(const f of fs){try{let b;try{if(f.size>30e6)throw 0;b=await shrink(f,DEMO?480:1600)}catch(x){throw Error('decode')}
      const u=await DB.uploadImage(b);if(tyCur!==cur||$('#typePanel').hidden){tyBusy=false;return}tyPics.push(u);drawPics()}catch(err){bad++;why=err}}
  tyBusy=false;drawPics();
  toast(bad?(why.message==='decode'?`${bad} зургийг уншиж чадсангүй. JPG, PNG сонгоно уу (iPhone-ы HEIC-ийг эхлээд JPG болгоно).`:tyErr(why)):'Зураг орлоо. “Хадгалах” дарна уу.',bad?undefined:'ok')};
function openType(t){tyCur=t||{};tyPics=[...(tyCur.images||[])];TF.reset();$('#typeTitle').textContent=t?'Төрөл засах':'Төрөл нэмэх';$('#delType').hidden=!t;
  for(const k of ['name','price','capacity','amenities','description'])TF.elements[k].value=t?t[k]??'':'';
  $('#enType').hidden=!hasEn(types);for(const k of ['name_en','description_en'])TF.elements[k].value=t?t[k]??'':'';
  tyBusy=false;drawPics();$('#typePanel').hidden=false;document.body.style.overflow='hidden';setTimeout(()=>TF.elements.name.focus(),50)}
function closeType(){$('#typePanel').hidden=true;tyBusy=false;document.body.style.overflow=''}
$('#addType').onclick=()=>openType(null);$('#closeType').onclick=$('#cancelType').onclick=closeType;
addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#typePanel').hidden)closeType()});
TF.onsubmit=async e=>{e.preventDefault();if(tyBusy)return toast('Зураг ачаалж байна, түр хүлээнэ үү');
  const v=k=>TF.elements[k].value.trim(),b=$('#saveType');if(!v('name'))return toast('Төрлийн нэр бичнэ үү');
  b.disabled=true;b.classList.add('loading');
  try{await DB.saveRoomType({hotel:HH,...tyCur,name:v('name'),price:v('price')===''?null:Math.round(+v('price')),capacity:v('capacity')===''?null:+v('capacity'),amenities:v('amenities'),description:v('description'),images:tyPics,...enVal(hasEn(types),v)});
    closeType();toast('Хадгаллаа','ok');await renderHotel()}
  catch(err){toast(tyErr(err))}finally{b.disabled=false;b.classList.remove('loading')}};
function askDelType(t){const n=roomsOf(t.name).length;askDel({title:'Энэ төрлийг устгах уу?',name:t.name,
  note:`Үнэ, зураг, тайлбар нь бүрмөсөн устаж, сайтаас алга болно.${n?` Энэ төрөлтэй ${n} өрөө админд хэвээр үлдэнэ, харин өөр төрөл сонгох хүртэл сайтад тоологдохгүй.`:''} Түр хасах бол товчийг нь унтрааж нуугаарай.`,
  run:async()=>{await DB.deleteRoomType(t.id);if(!$('#typePanel').hidden)closeType();toast(`${t.name}: устгалаа`,'ok');await renderHotel()}})}
$('#delType').onclick=()=>askDelType(tyCur);
function renderLoyal(){
  const q=($('#lq').value||'').trim().toLowerCase();
  const list=loyal.filter(l=>!q||l.phone.includes(q)||(l.name||'').toLowerCase().includes(q));
  const elig=loyal.filter(l=>l.points>=HOTEL.GOAL).length;
  $('#lStats').innerHTML=`<div><b>${loyal.length}</b><span>Бүртгэлтэй дугаар</span></div><div class="ok"><b>${elig}</b><span>Хөнгөлөлт эдлэх эрхтэй</span></div><div><b>${loyal.reduce((s,l)=>s+(l.stays||0),0)}</b><span>Нийт буудалласан</span></div><div><b>${loyal.reduce((s,l)=>s+(l.redeemed||0),0)}</b><span>Ашигласан хөнгөлөлт</span></div>`;
  $('#lTable').innerHTML=list.length?`<div class="lRow lHead"><span>Утас</span><span>Нэр</span><span>Оноо</span><span>Буудалласан</span><span></span></div>`+list.map(l=>{const ok=l.points>=HOTEL.GOAL;return`<div class="lRow${ok?' elig':''}">
    <a href="tel:${esc(l.phone)}"><b>${esc(l.phone)}</b></a><span>${esc(l.name||'—')}</span>
    <span class="lPts"><b>${l.points}</b><i class="lBar"><i style="width:${Math.min(100,l.points/HOTEL.GOAL*100)}%"></i></i>${ok?`<span class="tag ok">${ic('party-popper')}${money(HOTEL.DISCOUNT)} хөнгөлөлт эдлэх эрхтэй</span>`:`<span class="muted small">${HOTEL.GOAL-l.points} дутуу</span>`}</span>
    <span>${l.stays||0} удаа${l.redeemed?` · ${l.redeemed} хөнгөлөлт`:''}</span>
    <span class="lAct"><button type="button" class="btn secondary sm" data-edit="${esc(l.phone)}">${ic('pencil')}Засах</button>${ok?`<button type="button" class="btn primary sm" data-redeem="${esc(l.phone)}">${ic('badge-percent')}Хөнгөлөлт ашиглах</button>`:''}</span></div>`}).join('')
    :`<p class="muted" style="padding:16px 0">${q?'Олдсонгүй':'Одоогоор бүртгэлтэй дугаар алга. Өрөөнд зочин оруулахад дугаар автоматаар бүртгэгдэнэ.'}</p>`;
  $('#lTable').querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>openLoyal(loyal.find(x=>x.phone===b.dataset.edit)));
  $('#lTable').querySelectorAll('[data-redeem]').forEach(b=>b.onclick=()=>{if(!confirm(`${b.dataset.redeem} дугаарт ${money(HOTEL.DISCOUNT)}-ийн хөнгөлөлт олгож, 100 оноо хасах уу?`))return;
    once(b,async()=>{await DB.redeem(b.dataset.redeem);toast('Хөнгөлөлт ашиглалаа · −100 оноо','ok');await renderHotel()})});
  paint();
}
function openLoyal(l){lCur=l;const F=$('#lEdit');$('#lTitle').textContent=l.phone;F.elements.name.value=l.name||'';F.elements.points.value=l.points;F.elements.stays.value=l.stays||0;
  lBase={p:+l.points||0,s:+l.stays||0};lHint();$('#lDlg').showModal();paint()}
// Оноо ба буудалласан тоо уялдана: 1 буудаллалт = 3 оноо (100 оноо ашиглах бүрт −100)
let lBase={p:0,s:0};
const lExpect=s=>Math.max(0,s*HOTEL.PER_STAY-(+(lCur&&lCur.redeemed)||0)*HOTEL.GOAL);
function lHint(){const F=$('#lEdit'),p=parseInt(F.elements.points.value)||0,s=parseInt(F.elements.stays.value)||0,want=lExpect(s),red=+(lCur&&lCur.redeemed)||0;
  const h=$('#lHint');
  if(p===want){h.className='lHint ok';h.innerHTML=`${ic('check')} ${s} удаа × ${HOTEL.PER_STAY} = ${want} оноо${red?` (хөнгөлөлт ${red} удаа ашигласан: −${red*HOTEL.GOAL})`:''} · таарч байна`}
  else{h.className='lHint warn';h.innerHTML=`${ic('triangle-alert')} ${s} удаа буудалласан бол <b>${want}</b> оноо байх ёстой (одоо ${p}). <button type="button" class="linkBtn" id="lFix">Тааруулах</button>`;
    $('#lFix').onclick=()=>{F.elements.points.value=want;lBase={p:want,s};lHint()}}
  paint()}
$('#lEdit').elements.stays.addEventListener('input',e=>{const F=$('#lEdit'),s=parseInt(e.target.value);if(isNaN(s))return;
  F.elements.points.value=Math.max(0,lBase.p+(s-lBase.s)*HOTEL.PER_STAY);lHint()});
$('#lEdit').elements.points.addEventListener('input',e=>{const F=$('#lEdit'),p=parseInt(e.target.value);if(isNaN(p))return;
  F.elements.stays.value=Math.max(0,lBase.s+Math.round((p-lBase.p)/HOTEL.PER_STAY));lHint()});
$('#lX').onclick=()=>$('#lDlg').close();
$('#lEdit').onsubmit=e=>{e.preventDefault();const F=e.target,p=parseInt(F.elements.points.value),st=parseInt(F.elements.stays.value);
  if(!(p>=0)||!(st>=0))return toast('Тоо буруу байна');
  once(F.querySelector('[type=submit]'),async()=>{const r=await DB.saveLoyalty(lCur.phone,F.elements.name.value.trim(),p,st);$('#lDlg').close();toast(`${lCur.phone} · ${p} оноо болголоо`,'ok');setTimeout(()=>r&&r.needs008?toast('Анхаар: Supabase дээр ERHES_SHINE.sql ажиллуулаагүй байна — өрөө 1–27 болон давхар онооны хамгаалалт идэвхжээгүй'):reachedMsg(r),2400);await renderHotel()})};
$('#lDel').onclick=e=>{if(!confirm(`${lCur.phone} дугаарыг онооны жагсаалтаас устгах уу?`))return;
  once(e.currentTarget,async()=>{await DB.deleteLoyalty(lCur.phone);$('#lDlg').close();toast('Устгалаа','ok');await renderHotel()})};
$('#lq').oninput=renderLoyal;

/* ---------- Ажилтан: нэмэх, хасах, хийсэн үйлдлийн түүх (зөвхөн эзэн) ---------- */
let staff=[],stRows=[],stBusy=false,stSeq=0;
async function staffInit(){if(DEMO)return;try{staff=await DB.staff();$('#navStaff').hidden=false}catch(e){}} // эзэн биш, эсвэл 018 SQL ажиллаагүй бол цэс харагдахгүй
const stWhen=iso=>{const a=ubParts(new Date(iso));return(isToday(iso)?'Өнөөдөр':a.md)+' '+a.hm};
async function renderStaff(){
  try{staff=await DB.staff()}catch(e){$('#stList').innerHTML='<p class="muted">Ачаалж чадсангүй. Интернэтээ шалгаад дахин оролдоно уу.</p>';return}
  $('#stList').innerHTML=staff.map(a=>`<div class="stRow"><span class="stIc">${ic(a.owner?'shield-check':'user')}</span><div><b>${esc(a.name||a.email)}</b><small class="muted">${a.name?esc(a.email)+' · ':''}${a.last_at?'Сүүлд: '+stWhen(a.last_at):'Үйлдэл хийгээгүй'}</small></div>
    <button type="button" class="btn secondary sm" data-log="${esc(a.id)}">${ic('history')}Түүх</button>${a.owner?'<span class="tag ok">Эзэн</span>':`<button type="button" class="btn ghost sm icon delBtn" data-rm="${esc(a.id)}" aria-label="${esc(a.name||a.email)} хасах" title="Хасах">${ic('trash-2')}</button>`}</div>`).join('');
  const w=$('#stWho').value;$('#stWho').innerHTML='<option value="">Бүх ажилтан</option>'+staff.map(a=>`<option value="${esc(a.id)}">${esc(a.name||a.email)}</option>`).join('');$('#stWho').value=staff.some(a=>a.id===w)?w:'';
  paint();await stLoad();
}
async function stLoad(more,quiet){const seq=++stSeq;
  let r;try{r=await DB.staffLog($('#stWho').value,more&&stRows.length?stRows.at(-1).id:null)}catch(e){if(!quiet)toast('Түүх ачаалж чадсангүй');return}
  if(seq!==stSeq)return;stRows=more?stRows.concat(r):r;$('#stMore').hidden=r.length<50;
  $('#stHist').innerHTML=stRows.map(x=>`<div class="stH"><time class="muted">${stWhen(x.at)}</time><b>${esc(x.who)}</b><span>${esc(x.action)}</span></div>`).join('')||`<div class="empty"><span class="ei">${ic('history')}</span><b>Одоогоор түүх алга</b><span>Захиалга, цэс, буудал дээр хийсэн үйлдэл энд гарна.</span></div>`;paint()}
$('#stWho').onchange=()=>stLoad();$('#stMore').onclick=()=>stLoad(true);
$('#stList').addEventListener('click',e=>{const l=e.target.closest('[data-log]');if(l){$('#stWho').value=l.dataset.log;stLoad();$('.stLog').scrollIntoView({behavior:'smooth'});return}
  const b=e.target.closest('[data-rm]');if(!b)return;const a=staff.find(x=>x.id===b.dataset.rm);if(!a)return;
  askDel({title:'Энэ ажилтныг хасах уу?',name:a.name||a.email,note:'Админ эрх нь шууд хаагдана. Өмнө хийсэн үйлдлийн түүх нь үлдэнэ.',run:async()=>{await DB.staffRemove(a.id);toast(`${a.name||a.email}: хаслаа`,'ok');await renderStaff()}})});
$('#stForm').onsubmit=async e=>{e.preventDefault();if(stBusy)return;const F=e.target,g=k=>F.elements[k].value.trim(),pw=F.elements.password.value,b=$('#stAdd');
  if(!g('name'))return toast('Нэрээ бичнэ үү');if(pw.length<8)return toast('Нууц үг 8-аас доошгүй тэмдэгт байна');
  stBusy=true;b.classList.add('loading');b.disabled=true;
  try{await DB.staffAdd(g('name'),g('email').toLowerCase(),pw,F);toast(`${g('name')} нэмэгдлээ`,'ok');F.reset();await renderStaff()}
  catch(err){const m=`${err.code||''} ${err.message||''}`;console.warn('staff add:',err);
    toast(isCaptcha(err)?'Робот шалгалт амжилтгүй. Дахин оролдоно уу':/email_taken/.test(m)?'Энэ имэйл өөр нууц үгээр бүртгэлтэй байна. Зөв нууц үг эсвэл өөр имэйл бичнэ үү':/exists/.test(m)?'Энэ хүн аль хэдийн админ байна':/weak_password|Password/i.test(m)?'Нууц үг хэт энгийн байна. Өөрийг бичнэ үү':/rate|429/i.test(m)?'Хэт олон удаа оролдлоо. Хэдэн минут хүлээнэ үү':/email|invalid/i.test(m)?'Имэйл хаягаа шалгана уу':/fetch|network/i.test(m)?'Интернэт холболтоо шалгана уу':'Нэмж чадсангүй. Дахин оролдоно уу')}
  finally{stBusy=false;b.classList.remove('loading');b.disabled=false}};

/* ---------- Эхлэл ---------- */
function start(){
  DB.settings().then(x=>{S=x}).catch(()=>{});
  $('#login').hidden=true;$('#board').hidden=false;$('#demolink').hidden=!DEMO;$('#demoTag').hidden=!DEMO;$('#logout').hidden=DEMO;
  $('#kanban').innerHTML=COLS.map(()=>`<div class="col show"><div class="sk skCard"></div><div class="sk skCard"></div></div>`).join('');
  paint();render();clearInterval(timer);timer=setInterval(render,8000);spInit();staffInit();
}
$('#logout').onclick=async()=>{try{await spDrop()}catch(e){}try{await sb.auth.signOut()}catch(e){}location.reload()};
if(DEMO)start();else{
  const enter=async()=>{ // зөвхөн ажилтан орно; шалгаж чадаагүй (сүлжээ) бол орно — эрхийг сервер өөрөө хамгаална
    let ok=true;try{ok=await DB.isStaff()}catch(e){}
    if(ok)return start();
    try{await sb.auth.signOut()}catch(e){}$('#login').hidden=false;paint();toast('Энэ хаяг админы эрхгүй байна')};
  sb.auth.getSession().then(({data})=>{if(data.session)enter();else{$('#login').hidden=false;paint()}});
  $('#loginForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);
    let captchaToken;try{captchaToken=await human(e.target)}catch(err){return toast('Робот шалгалт амжилтгүй. Хуудсаа дахин ачаалаад оролдоно уу')}
    const{error}=await sb.auth.signInWithPassword({email:String(f.get('email')).trim(),password:f.get('password'),options:{captchaToken}});if(!error){DB.staffLogin();return enter()}
    const m=`${error.code||''} ${error.message||''}`;
    toast(/captcha/i.test(m)?'Робот шалгалт амжилтгүй. Хуудсаа дахин ачаалаад оролдоно уу':/invalid_credentials|Invalid login/i.test(m)?'Имэйл эсвэл нууц үг буруу байна':/not_confirmed|not confirmed/i.test(m)?'Имэйл баталгаажаагүй байна. Supabase → Authentication → Users дээр баталгаажуулна уу':
      /rate|429/i.test(m+error.status)?'Хэт олон удаа оролдлоо. Хэдэн минут хүлээгээд дахин оролдоно уу':/fetch|network/i.test(m)?'Интернэт холболтоо шалгана уу':'Нэвтрэлт амжилтгүй: '+m.trim())};
}
}
