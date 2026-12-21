// Өгөгдлийн давхарга: Supabase, эсвэл ДЕМО үед утасны дотоод санах ой (AsyncStorage)
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { MENU } from '../data/menu';
import { CONFIG } from './config';
import { isOpen, km, zoneOf } from './core';

export const DEMO = !CONFIG.SUPABASE_URL;
const sb = DEMO
  ? null
  : createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, {
      auth: { storage: AsyncStorage, persistSession: false, autoRefreshToken: false },
    });

const OK = 'erkhes_orders', MINE = 'erkhes_my_orders';
const get = async (k, d) => {
  try { const v = await AsyncStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; }
};
const set = (k, v) => AsyncStorage.setItem(k, JSON.stringify(v)).catch(() => {});

const fromRow = (m) => ({ id: m.id, cat: m.category, name: m.name, price: m.price, img: m.img, desc: m.description,
  ingredients: m.ingredients, portion: m.portion, active: m.active, available: m.available });

export const DB = {
  async settings() {
    if (DEMO) return CONFIG;
    const { data, error } = await sb.from('settings').select('*').eq('id', 1).single();
    if (error) throw error;
    return { ...CONFIG, OPEN: data.open_time.slice(0, 5), CLOSE: data.close_time.slice(0, 5), CENTER: [data.lat, data.lng], ZONES: data.zones };
  },

  async menu() {
    if (DEMO) return MENU;
    const { data, error } = await sb.from('menu_items').select('*').eq('active', true).order('sort').order('id');
    if (error) throw error;
    return data.map(fromRow);
  },

  // Захиалгын мэдэгдэл авах push token-ийг серверт хадгална (демо горимд хэрэггүй)
  async savePush(id, token, push) {
    if (DEMO || !push) return;
    const { error } = typeof push === 'object'
      ? await sb.rpc('set_web_push', { p_id: Number(id), p_token: token, p_sub: push }) // вэб апп (PWA)
      : await sb.rpc('set_push_token', { p_id: Number(id), p_token: token, p_push: push });
    if (error) console.warn('push token хадгалсангүй:', error.message);
  },

  // Вэб мэдэгдлийн нээлттэй (public) түлхүүр — анх удаа null буцааж болно
  async webPushKey() {
    if (DEMO) return null;
    const { data, error } = await sb.rpc('web_push_key');
    if (error) throw error;
    return data;
  },

  // o: {type, scheduled_for, phone, address, note, lat, lng, vat_type, vat_reg, vat_name, payment, items:[{id,qty}]}
  async place(o) {
    let res;
    if (!DEMO) {
      const { data, error } = await sb.rpc('place_order', { p: o });
      if (error) throw error;
      res = data;
    } else {
      // демо: сервер дээрх шалгалтуудыг дуурайна
      const S = CONFIG;
      if (!/^[0-9]{8}$/.test(o.phone)) throw Error('invalid');
      if (o.vat_type === 'org' && !/^[0-9]{7}$/.test(o.vat_reg || '')) throw Error('vat');
      if (!o.scheduled_for && !isOpen(S)) throw Error('closed');
      if (o.scheduled_for && Date.parse(o.scheduled_for) < Date.now() + 30 * 6e4) throw Error('slot');
      const items = o.items.map((i) => {
        const m = MENU.find((x) => x.id === i.id && x.active !== false && x.available !== false);
        if (!m) throw Error('sold_out');
        return { id: m.id, name: m.name, price: m.price, qty: i.qty };
      });
      let fee = 0, dist = null;
      if (o.type === 'delivery') {
        dist = +km(S.CENTER, [o.lat, o.lng]).toFixed(2);
        const z = zoneOf(S, dist);
        if (z < 0) throw Error('out_of_zone');
        fee = S.ZONES[z].fee;
      }
      const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
      const all = await get(OK, []);
      const now = new Date().toISOString();
      const rec = { ...o, id: 1001 + all.length, token: Math.random().toString(36).slice(2), items, subtotal, delivery_fee: fee,
        total: subtotal + fee, distance_km: dist, status: 'new', created_at: now, status_times: { new: now } };
      all.push(rec);
      await set(OK, all);
      res = { id: rec.id, token: rec.token };
    }
    // Хэрэглэгчийн өөрийн захиалгуудыг утсан дээр санана
    const mine = await get(MINE, []);
    await set(MINE, [{ id: res.id, token: res.token, at: Date.now() }, ...mine].slice(0, 30));
    return res;
  },

  async track(id, token) {
    if (DEMO) {
      const o = (await get(OK, [])).find((x) => x.id === id && x.token === token);
      return o || null;
    }
    const { data, error } = await sb.rpc('get_order', { p_id: id, p_token: token });
    if (error) throw error;
    return data;
  },

  async myOrders() {
    const mine = await get(MINE, []);
    const out = await Promise.all(mine.map((m) => DB.track(m.id, m.token).then((o) => (o ? { ...o, token: m.token } : null)).catch(() => null)));
    return out.filter(Boolean);
  },

  // Хэрэглэгчийн сүүлд оруулсан мэдээлэл (утас, хаяг)
  profile: () => get('erkhes_profile', {}),
  saveProfile: (p) => set('erkhes_profile', p),
};
