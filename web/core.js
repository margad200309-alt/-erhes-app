// Хуудас хоорондын нийтлэг туслах функцууд
const TZ='Asia/Ulaanbaatar';
const money=n=>Number(n||0).toLocaleString('en-US')+'₮';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Хоолны зураг: аппын адил img/menu/<id>.jpg (сайттай хамт ирдэг тул интернэтээс хамааралгүй).
// Админаас шинээр оруулсан зураг (Supabase эсвэл өөр https) түрүүлнэ. Qmenu-гийн хуучин холбоосыг ашиглахгүй.
const MENU_LOCAL=52;
const dishSrc=m=>{const u=m&&m.img;if(typeof u==='string'&&/^(https:|data:image)/.test(u)&&!/qmenu\.mn|qrms\.mn/.test(u))return u;
  return m&&m.id>=1&&m.id<=MENU_LOCAL?`img/menu/${m.id}.jpg`:(u||'')};
const pad=n=>String(n).padStart(2,'0');
const toMin=s=>{const[h,m]=String(s).split(':').map(Number);return h*60+m};
function ubParts(d=new Date()){
  const p=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(d).map(x=>[x.type,x.value]));
  return{date:`${p.year}-${p.month}-${p.day}`,md:`${p.month}/${p.day}`,hm:`${p.hour}:${p.minute}`,min:+p.hour*60+ +p.minute};
}
const isOpen=S=>{const m=ubParts().min;return m>=toMin(S.OPEN)&&m<toMin(S.CLOSE)};
function slots(S){ // урьдчилсан захиалгын цагууд: өнөөдөр, маргааш, 30 минут тутам
  const out=[],now=Date.now();
  for(let day=0;day<2;day++){
    const date=ubParts(new Date(now+day*864e5)).date;
    for(let m=toMin(S.OPEN);m<=toMin(S.CLOSE)-30;m+=30){
      const hm=`${pad(Math.floor(m/60))}:${pad(m%60)}`,iso=`${date}T${hm}:00+08:00`;
      if(Date.parse(iso)>=now+45*6e4)out.push({iso,label:`${day?'Маргааш':'Өнөөдөр'} ${hm}`});
    }
  }
  return out;
}
function whenText(iso){if(!iso)return'';const a=ubParts(new Date(iso)),t=ubParts();return(a.date===t.date?'Өнөөдөр':a.md)+' '+a.hm}
function km(a,b){const r=x=>x*Math.PI/180,h=Math.sin(r(b[0]-a[0])/2)**2+Math.cos(r(a[0]))*Math.cos(r(b[0]))*Math.sin(r(b[1]-a[1])/2)**2;return 2*6371*Math.asin(Math.sqrt(h))}
const zoneOf=(S,d)=>S.ZONES.findIndex(z=>d<=z.km); // -1 = бүсээс гадуур
// Ирэх хугацааны ойролцоо тооцоо (ресторан тохируулсан PREP_MIN, SPEED_KMH-аар)
function eta(d,S){
  if(['done','cancelled'].includes(d.status))return null;
  const t=d.status_times||{},start=Date.parse(d.scheduled_for||t.accepted||t.new||d.created_at);
  const travel=d.type==='delivery'?Math.round((Number(d.distance_km)||2)/S.SPEED_KMH*60)+5:0;
  let at=d.scheduled_for?Date.parse(d.scheduled_for):start+(S.PREP_MIN+travel)*6e4;
  if(d.status==='delivering'&&t.delivering)at=Date.parse(t.delivering)+travel*6e4;
  if(d.status==='ready')at=Date.parse(t.ready||Date.now());
  return{at,min:Math.round((at-Date.now())/6e4)}; // min<=0 бол "Удахгүй"
}
// Ойролцоох нэр бүхий газар (landmarks.js)
const LM=()=>typeof LANDMARKS!=='undefined'?LANDMARKS:[];
const mDist=(a,b)=>km(a,b)*1000;
function nearest(lat,lng,max=450){let best=null;for(const l of LM()){const d=mDist([lat,lng],[l[3],l[4]]);if(d<=max&&(!best||d<best.d))best={l,d}}return best}
function findPlaces(q){q=q.trim().toLowerCase();if(q.length<2)return[];
  return LM().filter(l=>l[0].toLowerCase().includes(q)||l[1].toLowerCase().includes(q)).sort((a,b)=>a[0].toLowerCase().indexOf(q)-b[0].toLowerCase().indexOf(q)).slice(0,7)}
const CAT_IC=[['салат','salad'],['шөл','soup'],['цуйван','cooking-pot'],['үндсэн','beef'],['шейр','hand-platter'],['солонгос','flame'],['ундаа','cup-soda'],['ус','cup-soda'],['цай','coffee'],['кофе','coffee'],['нэмэлт','circle-plus']];
const catIcon=c=>(CAT_IC.find(([k])=>c.toLowerCase().includes(k))||[,'utensils'])[1];
const STEPS={
  delivery:[['accepted','Хүлээж авсан'],['cooking','Бэлтгэж байна'],['delivering','Замд'],['done','Хүргэсэн']],
  pickup:[['accepted','Хүлээж авсан'],['cooking','Бэлтгэж байна'],['ready','Бэлэн, ирж авна уу'],['done','Авсан']]
};
const ERR={closed:'Одоо хаалттай байна. Урьдчилсан захиалга өгнө үү.',slot:'Сонгосон цаг боломжгүй боллоо. Өөр цаг сонгоно уу.',
  out_of_zone:'Энэ байршил хүргэлтийн бүсээс гадуур байна.',sold_out:'Сагсан дахь зарим хоол дууссан байна. Цэсээ шинэчилнэ үү.',
  too_many:'Хэт олон захиалга илгээлээ. Түр хүлээгээд дахин оролдоно уу.',vat:'Байгууллагын регистр 7 оронтой тоо байна.',invalid:'Мэдээллээ шалгана уу.'};
const errText=e=>{const k=Object.keys(ERR).find(k=>String(e&&e.message||e).includes(k));return ERR[k]||'Илгээж чадсангүй. '+CONFIG.PHONE+' руу залгана уу.'};
const ls={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
function toast(t,kind='error'){let e=document.getElementById('toast');if(!e){e=document.createElement('div');e.id='toast';e.setAttribute('role','status');document.body.append(e)}
  e.className='toast '+kind;e.textContent=t;e.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>e.hidden=true,kind==='ok'?2200:4200)}
// Lucide икон: <i data-lucide>-г SVG болгоно (сан ачаалагдаагүй бол чимээгүй алгасна)
const ic=(n,c='')=>`<i data-lucide="${n}" class="${c}" aria-hidden="true"></i>`;
const paint=()=>{try{window.lucide&&lucide.createIcons({attrs:{'stroke-width':1.8}})}catch(e){}};

// Газрын зураг: хиймэл дагуулын зураг + зам, газрын нэрийн давхарга (Esri — түлхүүр шаардахгүй)
const ESRI='https://server.arcgisonline.com/ArcGIS/rest/services/';
function satLayer(map){
  // Даланзадгадад Esri-ийн зураг z17 хүртэл л бий (z18+ нь "зураг байхгүй" гэсэн саарал дөрвөлжин өгдөг) тул цааш нь z17-г томруулна.
  // Замын давхарга z15-аас цааш хоосон. Газрын нэрийн давхарга Даланзадгадыг "Khankhongor" гэж буруу бичдэг тул ашиглахгүй.
  const t=(p,o={})=>L.tileLayer(ESRI+p+'/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,maxNativeZoom:17,...o});
  return L.layerGroup([t('World_Imagery',{attribution:'© Esri'}),t('Reference/World_Transportation',{opacity:.9,maxNativeZoom:15,maxZoom:16})]).addTo(map);
}
// Хэрэглэгчийн хуудас: хиймэл дагуул (үндсэн) + OpenStreetMap сонголт
function baseLayers(map,names=['Хиймэл дагуул','Энгийн']){
  const sat=satLayer(map);
  const osm=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'});
  L.control.layers({[names[0]]:sat,[names[1]]:osm},null,{position:'topright',collapsed:true}).addTo(map);
  return sat;
}
// Монголын утас: 8 орон, 5-9-өөр эхэлнэ (00000000, 12345678 зэрэг хуурамч дугаарыг хүлээж авахгүй)
const okPhone=p=>/^[5-9][0-9]{7}$/.test(p);
