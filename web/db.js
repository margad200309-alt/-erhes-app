// Өгөгдлийн давхарга: Supabase, эсвэл ДЕМО үед тухайн browser-ийн localStorage
const DEMO=!CONFIG.SUPABASE_URL;
const sb=DEMO?null:supabase.createClient(CONFIG.SUPABASE_URL,CONFIG.SUPABASE_ANON_KEY,
  // Захиалагч, админ хоёрын нэвтрэлт нэг browser дээр холилдохгүй
  document.getElementById('loginForm')?{}:{auth:{storageKey:'erkhes-customer',detectSessionInUrl:false}});
const OK='erkhes_orders2',MK='erkhes_menu2',RK='erkhes_rooms3',LK='erkhes_loyalty2',TK='erkhes_types1';
// Демо горим: 27 өрөө (101–109, 201–209, 301–309)
const DEMO_ROOMS=Array.from({length:27},(_,i)=>({id:i+1,number:String(i+1),type:'Стандарт',status:'free',guest_phone:null,guest_name:null,checked_in_at:null,sort:i+1}));
const DEMO_TYPES=[{id:1,name:'Стандарт',price:null,capacity:2,amenities:'',description:'',images:[],active:true}];
// Демо: оноо нэмэх/хасах (Supabase дээр _loyalty_add хийнэ). 100-г давбал reached=true
function demoPoints(phone,name,delta,reason){const a=ls.get(LK,[]);let l=a.find(x=>x.phone===phone);const now=new Date().toISOString();
  if(!l){l={phone,name:null,points:0,stays:0,redeemed:0,created_at:now};a.push(l)}if(name)l.name=name;const before=l.points;
  l.points+=delta;if(reason==='stay')l.stays++;if(reason==='redeem')l.redeemed++;l.updated_at=now;const reached=before<100&&l.points>=100;if(reached)l.notified_at=now;
  ls.set(LK,a);return{...l,reached,sent:0}}
// Аль буудлынх вэ: 'erkhes' (анхны утга, 022 ажиллаагүй үед ч) эсвэл 'khovuun'
const hotelOf=x=>x.hotel||'erkhes',hotelRow=h=>h&&h!=='erkhes'?{hotel:h}:{};
const demoMenu=()=>ls.get(MK,MENU);
const fromRow=m=>({id:m.id,cat:m.category,name:m.name,price:m.price,img:m.img,desc:m.description,ingredients:m.ingredients,portion:m.portion,active:m.active,available:m.available,name_en:m.name_en,description_en:m.description_en});
// Англи багана (015_angli.sql) баазад байгаа үед л илгээнэ
const enRow=m=>m.name_en===undefined?{}:{name_en:m.name_en||null,description_en:m.description_en||null};
const toRow=m=>({category:m.cat,name:m.name,price:m.price,img:m.img||null,description:m.desc||null,ingredients:m.ingredients||null,portion:m.portion||null,active:m.active!==false,available:m.available!==false,...enRow(m)});
const pub=o=>({id:o.id,status:o.status,type:o.type,items:o.items,subtotal:o.subtotal,delivery_fee:o.delivery_fee,pack_fee:o.pack_fee||0,total:o.total,scheduled_for:o.scheduled_for,created_at:o.created_at,payment:o.payment,dine_in:!!o.dine_in,guests:o.guests||null,
  address:o.address,lat:o.lat,lng:o.lng,distance_km:o.distance_km,status_times:o.status_times||{},courier_name:o.courier_name||null,courier_phone:o.courier_phone||null});
const DB={
  async settings(){
    if(DEMO)return CONFIG;
    const{data,error}=await sb.from('settings').select('*').eq('id',1).single();if(error)throw error;
    return{...CONFIG,OPEN:data.open_time.slice(0,5),CLOSE:data.close_time.slice(0,5),CENTER:[data.lat,data.lng],ZONES:data.zones,PACK_FEE:data.pack_fee??0};
  },
  async menu(){
    if(DEMO)return demoMenu();
    const{data,error}=await sb.from('menu_items').select('*').order('sort').order('id');if(error)throw error;return data.map(fromRow);
  },
  async saveItem(m){
    if(DEMO){const a=[...demoMenu()],i=a.findIndex(x=>x.id===m.id);if(i>=0)a[i]=m;else a.push({...m,id:Math.max(0,...a.map(x=>x.id))+1});ls.set(MK,a);return}
    const{error}=m.id?await sb.from('menu_items').update(toRow(m)).eq('id',m.id):await sb.from('menu_items').insert(toRow(m));if(error)throw error;
  },
  // Хоолыг бүрмөсөн устгана. Хуучин захиалгууд нэр, үнээ өөртөө хадгалдаг тул өөрчлөгдөхгүй
  async deleteItem(id){
    if(DEMO){ls.set(MK,demoMenu().filter(x=>x.id!==id));return}
    const{data,error}=await sb.from('menu_items').delete().eq('id',id).select('id');if(error)throw error;
    if(!data.length&&(await sb.from('menu_items').select('id').eq('id',id)).data?.length)throw Error('permission denied'); // эрхгүй бол алдаагүйгээр 0 мөр буцдаг
  },
  // Хоолны зургийг Supabase Storage-ийн "menu" bucket руу хуулж, нийтийн холбоосыг буцаана
  async uploadImage(blob){
    if(DEMO)return await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(blob)});
    const path=`items/${Date.now()}-${Math.random().toString(36).slice(2,8)}.jpg`;
    const{error}=await sb.storage.from('menu').upload(path,blob,{contentType:'image/jpeg',cacheControl:'31536000',upsert:false});if(error)throw error;
    return sb.storage.from('menu').getPublicUrl(path).data.publicUrl;
  },
  // o: {type, scheduled_for, phone, address, note, lat, lng, vat_type, vat_reg, vat_name, payment, items:[{id,qty}]}
  async place(o,key){
    if(!DEMO){
      const call=async(fn,args)=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),20000); // хариу 20 секунд ирэхгүй бол зогсооно
        try{return await sb.rpc(fn,args).abortSignal(c.signal)}finally{clearTimeout(t)}};
      let r=await call('place_order_once',{p:o,p_key:key}),once=true;
      if(r.error&&r.error.code==='PGRST202'){once=false;r=await call('place_order',{p:o})} // 017 SQL ажиллаагүй бол хуучнаар
      // Серверийн өөрийнх нь хариу биш (code байхгүй) = холболт тасарсан. Ижил кодтой дахин илгээхэд давхардахгүй
      if(r.error){if(once&&!r.error.code)throw Object.assign(Error('lost'),{lost:true});throw r.error}
      return r.data}
    // демо: сервер дээрх шалгалтуудыг дуурайна
    const S=CONFIG,menu=demoMenu();
    if(!/^[0-9]{8}$/.test(o.phone))throw Error('invalid');
    if(o.vat_type==='org'&&!/^[0-9]{7}$/.test(o.vat_reg||''))throw Error('vat');
    if(!o.scheduled_for&&!isOpen(S))throw Error('closed');
    if(o.scheduled_for&&Date.parse(o.scheduled_for)<Date.now()+30*6e4)throw Error('slot');
    const items=o.items.map(i=>{const m=menu.find(x=>x.id===i.id&&x.active!==false&&x.available!==false);if(!m)throw Error('sold_out');return{id:m.id,name:m.name,price:m.price,qty:i.qty}});
    let fee=0,dist=null;
    if(o.type==='delivery'&&o.lat!=null){dist=+km(S.CENTER,[o.lat,o.lng]).toFixed(2);const z=zoneOf(S,dist);if(z<0)throw Error('out_of_zone');fee=S.ZONES[z].fee}
    const pack=o.dine_in?0:S.PACK_FEE||0,subtotal=items.reduce((s,i)=>s+i.price*i.qty,0),all=ls.get(OK,[]);
    const rec={...o,id:all.length+1,token:Math.random().toString(36).slice(2),items,subtotal,delivery_fee:fee,pack_fee:pack,total:subtotal+fee+pack,distance_km:dist,
      status:'new',payment_status:'unpaid',created_at:new Date().toISOString(),status_times:{new:new Date().toISOString()}};
    all.push(rec);ls.set(OK,all);return{id:rec.id,token:rec.token};
  },
  async track(id,token){
    if(DEMO){const o=ls.get(OK,[]).find(x=>x.id===id&&x.token===token);return o?pub(o):null}
    const{data,error}=await sb.rpc('get_order',{p_id:id,p_token:token});if(error)throw error;return data;
  },
  async list(){
    if(DEMO)return ls.get(OK,[]).slice().reverse();
    const since=new Date(Date.now()-2*864e5).toISOString();
    const{data,error}=await sb.from('orders').select('*').gte('created_at',since).order('id',{ascending:false}).limit(200);if(error)throw error;return data;
  },
  // Өнгөрсөн захиалгын түүх: from-оос to хүртэл (ISO цаг, to байхгүй бол одоог хүртэл), шинэ нь эхэндээ
  async history(from,to){
    if(DEMO)return ls.get(OK,[]).filter(o=>o.created_at>=from&&(!to||o.created_at<to)).sort((a,b)=>b.created_at.localeCompare(a.created_at));
    // Сервер нэг удаад дээд тал нь 1000 мөр өгдөг тул 500-аар хэсэгчлэн бүгдийг авна
    const all=[];for(;;){let q=sb.from('orders').select('*').gte('created_at',from).order('id',{ascending:false}).limit(500);if(to)q=q.lt('created_at',to);if(all.length)q=q.lt('id',all.at(-1).id);
      const{data,error}=await q;if(error)throw error;all.push(...data);if(data.length<500)return all}
  },
  // Шилжүүлэг шалгах: дугаараар (1004) эсвэл утсаар (8 орон) хайна. Хуучин захиалга ч олдоно.
  async find(q){
    if(DEMO){const a=ls.get(OK,[]);return q.length===8?a.filter(o=>o.phone===q).reverse():a.filter(o=>o.id===+q)}
    const r=q.length===8?await sb.from('orders').select('*').eq('phone',q).order('id',{ascending:false}).limit(10):await sb.from('orders').select('*').eq('id',+q);
    if(r.error)throw r.error;return r.data;
  },
  async update(id,patch){
    if(DEMO){const a=ls.get(OK,[]),o=a.find(x=>x.id===id);if(patch.status&&patch.status!==o.status)o.status_times={...(o.status_times||{}),[patch.status]:new Date().toISOString()};Object.assign(o,patch);ls.set(OK,a);return}
    const{error}=await sb.from('orders').update(patch).eq('id',id);if(error)throw error;
  },

  // Захиалга хайх: дугаар ба утас хоёулаа таарвал {id, token}, үгүй бол null
  async findOrder(id,phone){
    if(DEMO){const o=ls.get(OK,[]).find(x=>x.id===id&&x.phone===phone);return o?{id:o.id,token:o.token}:null}
    const{data,error}=await sb.rpc('find_order',{p_id:id,p_phone:phone});if(error)throw error;return data;
  },

  /* ---------- Захиалагчийн нэвтрэлт (заавал биш): утасны дугаар + нууц үг ---------- */
  // Supabase дугаарыг SMS-гүйгээр бүртгэдэггүй тул дугаараас дотоод хаяг үүсгэнэ. Энэ хаяг руу имэйл очдоггүй.
  // Supabase дээр 010_newtreh.sql + бүртгэл нээлттэй + "Confirm email" унтраалттай гурвуулаа бэлэн үед л товч гарна
  async loginReady(){
    if(DEMO)return false;
    try{const r=await fetch(CONFIG.SUPABASE_URL+'/auth/v1/settings',{headers:{apikey:CONFIG.SUPABASE_ANON_KEY}}),s=await r.json();
      if(!r.ok||s.disable_signup||!s.mailer_autoconfirm||!(s.external&&s.external.email))return false;
      const{error}=await sb.rpc('my_orders');return!error}catch(e){return false}
  },
  loginId:phone=>`${phone}@${new URL(CONFIG.SUPABASE_URL).host}`,
  async user(){if(DEMO)return null;try{const{data}=await sb.auth.getSession();return data.session?data.session.user:null}catch(e){return null}},
  async login(phone,password,form){const captchaToken=await human(form),{data,error}=await sb.auth.signInWithPassword({email:DB.loginId(phone),password,options:{captchaToken}});if(error)throw error;return data.user},
  async register(phone,password,name,form){const captchaToken=await human(form),{data,error}=await sb.auth.signUp({email:DB.loginId(phone),password,options:{data:{name},captchaToken}});if(error)throw error;if(!data.session)throw Error('no_session');return data.user},
  async logout(){await sb.auth.signOut({scope:'local'})},
  async profile(){const{data,error}=await sb.from('customers').select('name,phone,address,lat,lng').maybeSingle();if(error)throw error;return data},
  async saveProfile(uid,p){const{error}=await sb.from('customers').upsert({...p,user_id:uid,updated_at:new Date().toISOString()});if(error)throw error},
  async myOrders(){const{data,error}=await sb.rpc('my_orders');if(error)throw error;return data||[]},
  // Захиалгын мэдэгдэл (013_medegdel.sql). SQL ажиллаагүй бол key алдаа өгч, мэдэгдлийн товч харагдахгүй
  async pushKey(){const{data,error}=await sb.rpc('push_key');if(error)throw error;return data},
  async savePush(sub){const{error}=await sb.rpc('save_push',{p_sub:sub});if(error)throw error},
  async deletePush(endpoint){const{error}=await sb.rpc('delete_push',{p_endpoint:endpoint});if(error)throw error},
  // Нууц үг сэргээх (014_nuuts_ug.sql): хүсэлт → ажилтан залгаж код хэлнэ → шинэ нууц үг
  async pwRequest(phone){const{error}=await sb.rpc('pw_request',{p_phone:phone});if(error)throw error},
  async pwReset(phone,code,password){const{data,error}=await sb.rpc('pw_reset',{p_phone:phone,p_code:code,p_password:password});if(error)throw error;return data===true},
  async pwList(){const{data,error}=await sb.rpc('pw_list');if(error)throw error;return data||[]},
  async pwCode(phone){const{data,error}=await sb.rpc('pw_code',{p_phone:phone});if(error)throw error;return data},
  async pwDismiss(phone){const{error}=await sb.rpc('pw_dismiss',{p_phone:phone});if(error)throw error},
  // Админ эсэх. 010_newtreh.sql ажиллуулаагүй бол шалгах функц байхгүй тул хуучнаараа нэвтрүүлнэ
  // Ажилтан (018_ajiltan.sql). Зөвхөн эзэнд зөвшөөрнө, бусдад сервер алдаа буцаана
  async staff(){const{data,error}=await sb.rpc('admin_list');if(error)throw error;return data||[]},
  // Шинэ хүний нэвтрэх эрхийг түр холболтоор үүсгэнэ: эзэн өөрөө нэвтэрсэн хэвээр үлдэнэ
  async staffAdd(name,email,password,form){
    const t=supabase.createClient(CONFIG.SUPABASE_URL,CONFIG.SUPABASE_ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'erkhes-tmp'}});
    let r=await t.auth.signUp({email,password,options:{captchaToken:await human(form)}});
    // Өмнө нь бүртгэлтэй имэйл: нууц үг нь таарвал л эрх өгнө (өөр хүн урьдчилж бүртгүүлсэн байж болзошгүй)
    if(r.error&&/already|user_already_exists/i.test(`${r.error.code||''} ${r.error.message||''}`)){r=await t.auth.signInWithPassword({email,password,options:{captchaToken:await human(form)}});if(r.error&&/invalid_credentials|Invalid login/i.test(`${r.error.code||''} ${r.error.message||''}`))throw Error('email_taken')}
    if(r.error)throw r.error;const id=r.data.user&&r.data.user.id;if(!id||!r.data.session)throw Error('no_session');
    const{error}=await sb.rpc('admin_add',{p_user:id,p_name:name});if(error)throw error},
  async staffRemove(id){const{error}=await sb.rpc('admin_remove',{p_user:id});if(error)throw error},
  async staffLogin(){try{await sb.rpc('admin_login')}catch(e){}}, // түүхэнд "нэвтэрсэн" гэж бичнэ
  async staffLog(user,before){const{data,error}=await sb.rpc('admin_history',{p_user:user||null,p_before:before||null});if(error)throw error;return data||[]},
  async isStaff(){const{data,error}=await sb.rpc('is_site_admin');if(error){if(error.code==='PGRST202')return true;throw error}return data===true},

  /* ---------- Өрөөний төрөл (сайтын "Буудал" цэс) ---------- */
  // Сайт: зөвхөн идэвхтэй төрөл + сул өрөөний тоо. Зочны мэдээлэл хэзээ ч ирэхгүй
  async hotel(){
    if(DEMO){const r=ls.get(RK,DEMO_ROOMS);return ls.get(TK,DEMO_TYPES).filter(t=>t.active!==false).map(t=>{const a=r.filter(x=>x.type===t.name&&hotelOf(x)===hotelOf(t));return{...t,total:a.length,free:a.filter(x=>x.status==='free').length}})}
    const{data,error}=await sb.rpc('hotel_rooms');if(error)throw error;return data||[];
  },
  // Өрөөний англи нэр, тайлбар: зөвхөн англи хэл дээр дуудна
  async hotelEn(){if(DEMO)return[];const{data,error}=await sb.rpc('hotel_rooms_en');if(error)throw error;return data||[]},
  async roomTypes(){
    if(DEMO)return ls.get(TK,DEMO_TYPES);
    const{data,error}=await sb.from('hotel_room_types').select('*').order('sort').order('id');if(error)throw error;return data;
  },
  async saveRoomType(t){
    const row={name:t.name,price:t.price,capacity:t.capacity,amenities:t.amenities||null,description:t.description||null,images:t.images||[],active:t.active!==false,...(t.id?{}:hotelRow(t.hotel)),...enRow(t)};
    if(DEMO){const a=ls.get(TK,DEMO_TYPES);if(a.some(x=>x.id!==t.id&&x.name===t.name&&hotelOf(x)===hotelOf(t)))throw Error('duplicate');
      const o=a.find(x=>x.id===t.id);if(o){const r=ls.get(RK,DEMO_ROOMS);r.forEach(x=>{if(x.type===o.name&&hotelOf(x)===hotelOf(o))x.type=t.name});ls.set(RK,r);Object.assign(o,row)}else a.push({...row,id:Math.max(0,...a.map(x=>x.id))+1,...hotelRow(t.hotel)});ls.set(TK,a);return}
    const{error}=t.id?await sb.from('hotel_room_types').update({...row,updated_at:new Date().toISOString()}).eq('id',t.id):await sb.from('hotel_room_types').insert(row);if(error)throw error;
  },
  async deleteRoomType(id){
    if(DEMO){ls.set(TK,ls.get(TK,DEMO_TYPES).filter(x=>x.id!==id));return}
    const{error}=await sb.from('hotel_room_types').delete().eq('id',id);if(error)throw error;
  },

  /* ---------- Зочид буудал ---------- */
  async rooms(){
    if(DEMO)return ls.get(RK,DEMO_ROOMS).slice().sort((a,b)=>a.sort-b.sort);
    const{data,error}=await sb.from('rooms').select('*').order('sort').order('number');if(error)throw error;return data;
  },
  async addRoom(number,hotel,type='Стандарт'){
    if(DEMO){const a=ls.get(RK,DEMO_ROOMS);if(a.some(y=>String(y.number)===number&&hotelOf(y)===hotelOf({hotel})))throw Error('room_dup');a.push({id:Math.max(0,...a.map(y=>y.id))+1,number,type,status:'free',sort:parseInt(number)||999,...hotelRow(hotel)});ls.set(RK,a);return}
    const{error}=await sb.from('rooms').insert({number,type,sort:parseInt(number)||999,...hotelRow(hotel)});if(error)throw error;
  },
  async updateRoom(id,r){
    if(DEMO){const a=ls.get(RK,DEMO_ROOMS);const o=a.find(y=>y.id===id);if(a.some(y=>y.id!==id&&String(y.number)===r.number&&hotelOf(y)===hotelOf(o)))throw Error('room_dup');Object.assign(o,r,{sort:parseInt(r.number)||999});ls.set(RK,a);return}
    const{error}=await sb.from('rooms').update({...r,sort:parseInt(r.number)||999,updated_at:new Date().toISOString()}).eq('id',id);if(error)throw error;
  },
  async deleteRoom(id){
    if(DEMO){ls.set(RK,ls.get(RK,DEMO_ROOMS).filter(x=>x.id!==id));return}
    const{error}=await sb.from('rooms').delete().eq('id',id);if(error)throw error;
  },
  // Өрөөнд зочин оруулах: дугаар өгвөл +3 оноо → {points, reached, sent}
  async checkIn(id,phone,name){
    if(phone&&!/^[0-9]{8}$/.test(phone))throw Error('invalid');
    if(DEMO){const a=ls.get(RK,DEMO_ROOMS),r=a.find(x=>x.id===id);if(r.status!=='free')throw Error('room_taken');
      const dup=phone&&a.some(x=>x.id!==id&&x.status==='occupied'&&x.guest_phone===phone);
      Object.assign(r,{status:'occupied',guest_phone:phone||null,guest_name:name||null,checked_in_at:new Date().toISOString()});ls.set(RK,a);
      if(!phone)return{points:null};
      if(dup){const l=ls.get(LK,[]).find(x=>x.phone===phone);return{phone,points:l?l.points:0,skipped:true,reached:false,sent:0}}
      return demoPoints(phone,name,3,'stay')}
    const{data,error}=await sb.rpc('check_in',{p_room:id,p_phone:phone||null,p_name:name||null});if(error)throw error;return data;
  },
  async checkOut(id){
    if(DEMO){const a=ls.get(RK,DEMO_ROOMS),r=a.find(x=>x.id===id);Object.assign(r,{status:'free',guest_phone:null,guest_name:null,checked_in_at:null});ls.set(RK,a);return}
    const{error}=await sb.rpc('check_out',{p_room:id});if(error)throw error;
  },
  async loyalty(){
    if(DEMO)return ls.get(LK,[]).slice().sort((a,b)=>b.points-a.points);
    const{data,error}=await sb.from('loyalty').select('*').order('points',{ascending:false}).order('updated_at',{ascending:false});if(error)throw error;return data;
  },
  // Оноог яг тоогоор засах (буруу нэмэгдсэн үед)
  async saveLoyalty(phone,name,points,stays){
    if(DEMO){const a=ls.get(LK,[]),l=a.find(x=>x.phone===phone),before=l.points,now=new Date().toISOString();
      Object.assign(l,{name:name||null,points,stays,updated_at:now});const reached=before<100&&points>=100;if(reached)l.notified_at=now;ls.set(LK,a);return{...l,reached,sent:0}}
    const{data,error}=await sb.rpc('set_loyalty',{p_phone:phone,p_name:name||null,p_points:points,p_stays:stays});
    if(!error)return data;
    // 008_hotel_zasvar.sql ажиллуулаагүй (функц байхгүй) бол хүснэгтийг шууд засна
    if(!/set_loyalty|PGRST202|function/i.test((error.code||'')+' '+(error.message||'')))throw error;
    const{data:old}=await sb.from('loyalty').select('points').eq('phone',phone).single();
    const{data:row,error:e2}=await sb.from('loyalty').update({name:name||null,points,stays,updated_at:new Date().toISOString()}).eq('phone',phone).select().single();if(e2)throw e2;
    return{...row,reached:false,sent:0,needs008:true,before:old&&old.points};
  },
  async deleteLoyalty(phone){
    if(DEMO){ls.set(LK,ls.get(LK,[]).filter(x=>x.phone!==phone));return}
    const{error}=await sb.from('loyalty').delete().eq('phone',phone);if(error)throw error;
  },
  async redeem(phone){
    if(DEMO){const l=ls.get(LK,[]).find(x=>x.phone===phone);if(!l||l.points<100)throw Error('not_enough');return demoPoints(phone,null,-100,'redeem')}
    const{data,error}=await sb.rpc('redeem_points',{p_phone:phone});if(error)throw error;return data;
  }
};
