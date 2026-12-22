// Робот шалгагч (Cloudflare Turnstile). CONFIG.TURNSTILE_KEY хоосон бол унтраалттай, юу ч ачаалахгүй.
// Токеныг Supabase өөрөө шалгана: Authentication → Attack Protection → Enable Captcha protection
let humanLib=null;
const humanLoad=()=>humanLib||(humanLib=new Promise((ok,no)=>{const s=document.createElement('script');s.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  const t=setTimeout(()=>s.onerror(),12000);s.onload=()=>{clearTimeout(t);window.turnstile?ok():s.onerror()};s.onerror=()=>{clearTimeout(t);humanLib=null;s.remove();no(Error('captcha'))};document.head.append(s)}));
// Нэг удаагийн токен. Ихэнх хүнд юу ч харагдахгүй, эргэлзвэл form-ийн доор "Би хүн" гэсэн нүд гарна
async function human(form){
  if(!CONFIG.TURNSTILE_KEY)return;
  await humanLoad();
  const box=document.createElement('div');box.className='humanBox';(form||document.body).append(box);let id,t;
  try{return await new Promise((ok,no)=>{const bad=()=>no(Error('captcha'));t=setTimeout(bad,90000);
    id=turnstile.render(box,{sitekey:CONFIG.TURNSTILE_KEY,appearance:'interaction-only',size:'flexible',language:document.documentElement.lang==='en'?'en':'auto',
      callback:ok,'error-callback':()=>{bad();return true},'before-interactive-callback':()=>box.scrollIntoView({block:'nearest'})})})}
  finally{clearTimeout(t);try{turnstile.remove(id)}catch(e){}box.remove()}
}
const isCaptcha=e=>/captcha/i.test(`${e&&e.code||''} ${e&&e.message||''}`);
