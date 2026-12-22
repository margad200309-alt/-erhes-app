// "Мэдэгдэл" хэсгийн жагсаалт: өөрийн захиалгуудын төлөв өөрчлөгдсөн түүхээс бүтээнэ.
// Текст нь серверээс утсанд илгээх push мэдэгдэлтэй ижил (supabase/huuchin/003_push.sql).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { money, ubParts } from './core';
import { C } from './theme';

const SEEN = 'erkhes_notif_seen';

export function message(kind, o, phone) {
  const n = `№${o.id}`;
  switch (kind) {
    case 'new': return { icon: 'paper-plane-outline', color: C.brand, title: 'Захиалга илгээгдлээ', body: `${n} рестораны баталгаажуулалтыг хүлээж байна.` };
    case 'accepted': return { icon: 'checkmark-circle', color: C.ok, title: 'Захиалга баталгаажлаа', body: `${n} захиалгыг ресторан хүлээж авлаа.${o.scheduled_for ? ' Таны сонгосон цагт бэлэн болно.' : ' Удахгүй бэлтгэж эхэлнэ.'}` };
    case 'cooking': return { icon: 'flame', color: '#D9730D', title: 'Хоолыг бэлтгэж байна', body: `${n} таны хоол хийгдэж байна.` };
    case 'delivering': {
      const who = [o.courier_name, o.courier_phone].filter(Boolean).join(' ');
      return { icon: 'bicycle', color: C.brand, title: 'Захиалга замд гарлаа', body: `${n} таны захиалга хүргэлтэд гарлаа.${who ? ` Хүргэгч: ${who}.` : ''}` };
    }
    case 'ready': return { icon: 'bag-check', color: C.brand, title: 'Захиалга бэлэн боллоо', body: `${n} бэлэн боллоо. Эрхэс ресторанаас ирж авна уу.` };
    case 'done': return o.type === 'delivery'
      ? { icon: 'happy', color: C.ok, title: 'Захиалга хүргэгдлээ', body: `${n} хүргэгдлээ. Сайхан хооллоорой!` }
      : { icon: 'happy', color: C.ok, title: 'Захиалга хүлээлгэн өглөө', body: `${n}. Эрхэсийг сонгосонд баярлалаа. Сайхан хооллоорой!` };
    case 'cancelled': return { icon: 'close-circle', color: C.danger, title: 'Захиалга цуцлагдлаа', body: `${n} цуцлагдлаа. Асуух зүйл байвал ${phone} руу залгана уу.` };
    case 'paid': return { icon: 'card', color: C.ok, title: 'Төлбөр баталгаажлаа', body: `${n} захиалгын ${money(o.total)} төлбөр орлоо. Баярлалаа!` };
    default: return null;
  }
}

// orders: DB.myOrders() → шинэ нь эхэндээ
export function buildFeed(orders, phone) {
  const out = [];
  for (const o of orders || []) {
    const times = { ...(o.status_times || {}) };
    if (!times.new && o.created_at) times.new = o.created_at;
    if (o.paid_at) times.paid = o.paid_at;
    for (const [k, at] of Object.entries(times)) {
      const m = message(k, o, phone);
      if (m && at) out.push({ key: `${o.id}-${k}`, id: o.id, token: o.token, at, ...m });
    }
  }
  return out.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

export const ago = (iso) => {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 6e4));
  if (m < 1) return 'Дөнгөж сая';
  if (m < 60) return `${m} мин өмнө`;
  if (m < 24 * 60) return `${Math.floor(m / 60)} цагийн өмнө`;
  const p = ubParts(new Date(iso));
  return `${p.md} ${p.hm}`;
};

export const getSeen = async () => Number(await AsyncStorage.getItem(SEEN).catch(() => 0)) || 0;
export const markSeen = () => AsyncStorage.setItem(SEEN, String(Date.now())).catch(() => {});
export const unreadCount = (feed, seen) => feed.filter((f) => Date.parse(f.at) > seen).length;
