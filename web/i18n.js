// Хэл: монгол (үндсэн), англи. Бүх текст lang-mn.js, lang-en.js дотор. Зөвхөн захиалагчийн сайт ашиглана, админ монголоороо.
let LANG=ls.get('erkhes_lang','mn')==='en'?'en':'mn';
// tx('түлхүүр',{x:..}) → сонгосон хэл дээрх текст
const tx=(k,v)=>{if(!CONFIG.PIN_OPTIONAL&&LANG_MN[k+'_req'])k+='_req'; // цэг заавал үеийн бичвэр
  const s=(LANG==='en'&&LANG_EN[k])||LANG_MN[k]||k;return v?s.replace(/\{(\w+)\}/g,(m,x)=>x in v?v[x]:m):s};
// Баазын монгол утгыг зөвхөн харуулахдаа орчуулна. Таслал, "·"-аар салгасан жагсаалтыг үг үгээр нь
const td=s=>{if(LANG!=='en'||!s)return s;const one=w=>DATA_EN[w]||w.replace(/^(\d+(?:-\d+)?) хүн$/,(m,n)=>`${n} ${n==='1'?'person':'people'}`);
  return DATA_EN[s]||String(s).split(/(\s*,\s*|\s*·\s*)/).map(one).join('')};
// Хоол, өрөөний нэр, тайлбар: англи нь бөглөгдсөн бол түүнийг, үгүй бол монголыг нь
const dn=o=>LANG==='en'&&o.name_en?o.name_en:LANG==='en'?td(o.name):o.name;
const dd=(o,k)=>LANG==='en'&&o.description_en?o.description_en:o[k];
// index.html доторх тогтмол текст: data-i18n = текст, -html = <br>-тэй текст, -ph/-aria/-alt = шинж чанар
function applyLang(){
  document.documentElement.lang=LANG;document.title=tx('title');
  document.querySelectorAll('[data-i18n]').forEach(e=>{const n=[...e.childNodes].find(x=>x.nodeType===3&&x.nodeValue.trim());
    if(n)n.nodeValue=n.nodeValue.replace(/^(\s*)[\s\S]*?(\s*)$/,(m,a,b)=>a+tx(e.dataset.i18n)+b)});
  document.querySelectorAll('[data-i18n-html]').forEach(e=>e.innerHTML=tx(e.dataset.i18nHtml));
  for(const[d,a]of[['ph','placeholder'],['aria','aria-label'],['alt','alt']])document.querySelectorAll(`[data-i18n-${d}]`).forEach(e=>e.setAttribute(a,tx(e.getAttribute('data-i18n-'+d))));
  document.querySelectorAll('[data-lang]').forEach(b=>{const on=b.dataset.lang===LANG;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))});
}
