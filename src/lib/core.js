// Аппын нийтлэг туслах функцууд (вэб хувилбарын core.js-ээс шилжүүлсэн)
import { LANDMARKS } from '../data/landmarks';
import { CONFIG } from './config';

const TZ = 'Asia/Ulaanbaatar';
export const money = (n) => Number(n || 0).toLocaleString('en-US') + '₮';
export const pad = (n) => String(n).padStart(2, '0');
const toMin = (s) => {
  const [h, m] = String(s).split(':').map(Number);
  return h * 60 + m;
};

// Улаанбаатарын цагаар огноо, цаг (утасны цагийн бүсээс үл хамаарна)
export function ubParts(d = new Date()) {
  const u = new Date(d.getTime() + 8 * 3600e3); // UTC+8
  const date = `${u.getUTCFullYear()}-${pad(u.getUTCMonth() + 1)}-${pad(u.getUTCDate())}`;
  const h = u.getUTCHours(), m = u.getUTCMinutes();
  return { date, md: `${pad(u.getUTCMonth() + 1)}/${pad(u.getUTCDate())}`, hm: `${pad(h)}:${pad(m)}`, min: h * 60 + m };
}

export const isOpen = (S) => {
  const m = ubParts().min;
  return m >= toMin(S.OPEN) && m < toMin(S.CLOSE);
};

// Урьдчилсан захиалгын цагууд: өнөөдөр, маргааш, 30 минут тутам
export function slots(S) {
  const out = [], now = Date.now();
  for (let day = 0; day < 2; day++) {
    const date = ubParts(new Date(now + day * 864e5)).date;
    for (let m = toMin(S.OPEN); m <= toMin(S.CLOSE) - 30; m += 30) {
      const hm = `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
      const iso = `${date}T${hm}:00+08:00`;
      if (Date.parse(iso) >= now + 45 * 6e4) out.push({ iso, label: `${day ? 'Маргааш' : 'Өнөөдөр'} ${hm}` });
    }
  }
  return out;
}

export function whenText(iso) {
  if (!iso) return '';
  const a = ubParts(new Date(iso)), t = ubParts();
  return (a.date === t.date ? 'Өнөөдөр' : a.md) + ' ' + a.hm;
}

// Хоёр цэгийн шулуун зай, км
export function km(a, b) {
  const r = (x) => (x * Math.PI) / 180;
  const h = Math.sin(r(b[0] - a[0]) / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(r(b[1] - a[1]) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
export const zoneOf = (S, d) => S.ZONES.findIndex((z) => d <= z.km); // -1 = бүсээс гадуур

// Ирэх хугацааны ойролцоо тооцоо
export function eta(d, S) {
  if (['done', 'cancelled'].includes(d.status)) return null;
  const t = d.status_times || {};
  const start = Date.parse(d.scheduled_for || t.accepted || t.new || d.created_at);
  const travel = d.type === 'delivery' ? Math.round(((Number(d.distance_km) || 2) / S.SPEED_KMH) * 60) + 5 : 0;
  let at = d.scheduled_for ? Date.parse(d.scheduled_for) : start + (S.PREP_MIN + travel) * 6e4;
  if (d.status === 'delivering' && t.delivering) at = Date.parse(t.delivering) + travel * 6e4;
  if (d.status === 'ready') at = Date.parse(t.ready || Date.now());
  return { at, min: Math.round((at - Date.now()) / 6e4) };
}

// Ойролцоох нэр бүхий газар
export function nearest(lat, lng, max = 450) {
  let best = null;
  for (const l of LANDMARKS) {
    const d = km([lat, lng], [l[3], l[4]]) * 1000;
    if (d <= max && (!best || d < best.d)) best = { l, d };
  }
  return best;
}
export function findPlaces(q) {
  q = q.trim().toLowerCase();
  if (q.length < 2) return [];
  return LANDMARKS.filter((l) => l[0].toLowerCase().includes(q) || l[1].toLowerCase().includes(q))
    .sort((a, b) => a[0].toLowerCase().indexOf(q) - b[0].toLowerCase().indexOf(q))
    .slice(0, 7);
}

// Ангиллын икон (Ionicons)
const CAT_IC = [['салат', 'leaf-outline'], ['шөл', 'cafe-outline'], ['цуйван', 'restaurant-outline'], ['үндсэн', 'flame-outline'],
  ['шейр', 'people-outline'], ['солонгос', 'bonfire-outline'], ['ундаа', 'beer-outline'], ['цай', 'cafe-outline'], ['нэмэлт', 'add-circle-outline']];
export const catIcon = (c) => (CAT_IC.find(([k]) => c.toLowerCase().includes(k)) || [, 'restaurant-outline'])[1];

export const STEPS = {
  delivery: [['accepted', 'Хүлээж авсан'], ['cooking', 'Бэлтгэж байна'], ['delivering', 'Замд'], ['done', 'Хүргэсэн']],
  pickup: [['accepted', 'Хүлээж авсан'], ['cooking', 'Бэлтгэж байна'], ['ready', 'Бэлэн, ирж авна уу'], ['done', 'Авсан']],
};
export const STATUS_TEXT = {
  new: 'Хүлээгдэж байна', accepted: 'Хүлээж авсан', cooking: 'Бэлтгэж байна', delivering: 'Замд',
  ready: 'Бэлэн', done: 'Дууссан', cancelled: 'Цуцлагдсан',
};

const ERR = {
  closed: 'Одоо хаалттай байна. Урьдчилсан захиалга өгнө үү.',
  slot: 'Сонгосон цаг боломжгүй боллоо. Өөр цаг сонгоно уу.',
  out_of_zone: 'Энэ байршил хүргэлтийн бүсээс гадуур байна.',
  sold_out: 'Сагсан дахь зарим хоол дууссан байна. Цэсээ шинэчилнэ үү.',
  too_many: 'Хэт олон захиалга илгээлээ. Түр хүлээгээд дахин оролдоно уу.',
  vat: 'Байгууллагын регистр 7 оронтой тоо байна.',
  invalid: 'Мэдээллээ шалгана уу.',
};
export const errText = (e) => {
  const k = Object.keys(ERR).find((k) => String((e && e.message) || e).includes(k));
  return ERR[k] || 'Илгээж чадсангүй. ' + CONFIG.PHONE + ' руу залгана уу.';
};
