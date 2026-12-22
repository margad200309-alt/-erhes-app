// Аппын нийтлэг төлөв: тохиргоо, цэс, сагс, хүргэх хаяг
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { MENU } from '../data/menu';
import { CONFIG } from './config';
import { DB } from './db';

const Ctx = createContext(null);
const CART_KEY = 'erkhes_cart';

export function StoreProvider({ children }) {
  const [settings, setSettings] = useState(CONFIG);
  const [menu, setMenu] = useState(MENU);
  const [menuError, setMenuError] = useState(null);
  const [cart, setCart] = useState({}); // { [id]: qty }
  // Хүргэх цэг: { lat, lng, label } — газрын зургаас сонгоно
  const [spot, setSpot] = useState(null);

  const reload = useCallback(async () => {
    try {
      const [s, m] = await Promise.all([DB.settings(), DB.menu()]);
      setSettings(s);
      setMenu(m);
      setMenuError(null);
    } catch (e) {
      setMenuError(e);
    }
  }, []);

  useEffect(() => {
    reload();
    AsyncStorage.getItem(CART_KEY).then((v) => v && setCart(JSON.parse(v))).catch(() => {});
  }, [reload]);

  // Апп руу буцаж ирэхэд цэс, үнийг шинэчилнэ (суулгасан апп удаан нээлттэй үлддэг)
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') reload(); });
    return () => sub.remove();
  }, [reload]);

  useEffect(() => {
    AsyncStorage.setItem(CART_KEY, JSON.stringify(cart)).catch(() => {});
  }, [cart]);

  const setQty = useCallback((id, qty) => {
    setCart((c) => {
      const n = { ...c };
      if (qty <= 0) delete n[id];
      else n[id] = Math.min(qty, 50);
      return n;
    });
  }, []);
  const add = useCallback((id, by = 1) => setCart((c) => ({ ...c, [id]: Math.min((c[id] || 0) + by, 50) })), []);
  const clear = useCallback(() => setCart({}), []);

  const lines = useMemo(
    () => Object.entries(cart)
      .map(([id, qty]) => ({ item: menu.find((m) => m.id === +id), qty }))
      .filter((l) => l.item),
    [cart, menu],
  );
  const count = lines.reduce((s, l) => s + l.qty, 0);
  const subtotal = lines.reduce((s, l) => s + l.item.price * l.qty, 0);

  const value = { settings, menu, menuError, reload, cart, lines, count, subtotal, setQty, add, clear, spot, setSpot };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useStore = () => useContext(Ctx);
