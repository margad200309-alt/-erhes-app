// Вэб апп (утсанд суулгасан PWA)-ын push мэдэгдэл: push.js-тэй ижил функцууд, Web Push ашиглана.
// iPhone дээр зөвхөн "Нүүр дэлгэцэнд нэмсэн" апп-д ажиллана (iOS 16.4+).
import { useEffect } from 'react';
import { DB } from './db';

const ok = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const b64 = (s) => {
  const p = '='.repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + p).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function registration() {
  const reg = await navigator.serviceWorker.getRegistration();
  if (reg) return reg;
  return Promise.race([navigator.serviceWorker.ready, wait(5000).then(() => null)]);
}

// Серверийн нээлттэй түлхүүр: анх удаа хэдэн секундын дараа бэлэн болдог тул хэд дахин оролдоно
async function serverKey() {
  for (let i = 0; i < 6; i++) {
    const k = await DB.webPushKey().catch(() => null);
    if (k) return k;
    await wait(1500);
  }
  return null;
}

// Буцаана: subscription (JSON) эсвэл null. Хэрэглэгчийн дарсан товчноос дуудвал iPhone зөвшөөрөл асууна.
export async function getPushToken() {
  if (!ok()) return null;
  try {
    let perm = Notification.permission;
    if (perm === 'default') perm = await Notification.requestPermission();
    if (perm !== 'granted') return null;
    const reg = await registration();
    if (!reg) return null;
    let s = await reg.pushManager.getSubscription();
    if (!s) {
      const key = await serverKey();
      if (!key) return null;
      s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) });
    }
    const sub = s.toJSON();
    // Явагдаж буй захиалгууддаа мөн холбоно (мэдэгдлийг дараа нь асаасан ч ирнэ)
    DB.myOrders().then((list) => list
      .filter((o) => o.status !== 'done' && o.status !== 'cancelled')
      .forEach((o) => DB.savePush(o.id, o.token, sub))).catch(() => {});
    return sub;
  } catch (e) {
    console.warn('Вэб мэдэгдэл асаасангүй:', e?.message);
    return null;
  }
}

// 'granted' | 'denied' | 'undetermined' | 'unsupported'
export async function pushPermission() {
  if (!ok()) return 'unsupported';
  const p = Notification.permission;
  if (p === 'denied') return 'denied';
  // Сервер тал тохируулагдаагүй бол "Асаах" санал болгохгүй (дарахад юу ч болохгүй байхаас сэргийлнэ)
  if (!(await DB.webPushKey().catch(() => null))) return 'unsupported';
  if (p === 'default') return 'undetermined';
  try {
    const reg = await registration();
    return reg && (await reg.pushManager.getSubscription()) ? 'granted' : 'undetermined';
  } catch { return 'granted'; }
}

// Апп нээлттэй үед мэдэгдэл дээр дарвал дахин ачаалахгүйгээр захиалгыг нээнэ (хаалттай бол service worker нээнэ)
export function useOpenFromNotification(open) {
  useEffect(() => {
    if (!ok()) return;
    const h = (e) => {
      const m = e.data && e.data.type === 'open' && /order\/(\d+)\?t=([^&]+)/.exec(e.data.url || '');
      if (!m) return;
      if (e.ports && e.ports[0]) e.ports[0].postMessage('ok');
      open(m[1], decodeURIComponent(m[2]));
    };
    navigator.serviceWorker.addEventListener('message', h);
    return () => navigator.serviceWorker.removeEventListener('message', h);
  }, []);
}

// Апп нээлттэй үед мэдэгдэл ирвэл (service worker-оос) дэлгэцийг шинэчилнэ
export function onPush(cb) {
  if (!ok()) return () => {};
  const h = (e) => { if (e.data && e.data.type === 'push') cb(e.data.data || {}); };
  navigator.serviceWorker.addEventListener('message', h);
  return () => navigator.serviceWorker.removeEventListener('message', h);
}
