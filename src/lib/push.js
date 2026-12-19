// Утсанд мэдэгдэл (push notification): зөвшөөрөл асуух, Expo push token авах, дарахад захиалга нээх
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { Platform } from 'react-native';

const ON = Platform.OS !== 'web';

// Апп нээлттэй үед ч мэдэгдэл дээрээс гарч ирнэ
if (ON) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

// Буцаана: 'ExponentPushToken[...]' эсвэл null (зөвшөөрөөгүй, симулятор, тохиргоо дутуу)
export async function getPushToken() {
  if (!ON || !Device.isDevice) return null;
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('orders', {
        name: 'Захиалгын мэдэгдэл',
        importance: Notifications.AndroidImportance.HIGH,
        sound: 'default',
        vibrationPattern: [0, 250, 250, 250],
      });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
    if (status !== 'granted') return null;
    const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
    if (!projectId) {
      console.warn('Push: app.json-д EAS projectId алга. "npx eas-cli init" ажиллуулна уу.');
      return null;
    }
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    return data;
  } catch (e) {
    console.warn('Push token авч чадсангүй:', e?.message);
    return null;
  }
}

// Мэдэгдлийн зөвшөөрлийн төлөв: 'granted' | 'denied' | 'undetermined' | 'unsupported'
export async function pushPermission() {
  if (!ON || !Device.isDevice) return 'unsupported';
  try { return (await Notifications.getPermissionsAsync()).status; } catch { return 'unsupported'; }
}

// Мэдэгдэл дээр дарахад тухайн захиалгын дэлгэцийг нээнэ (апп хаалттай байсан ч)
export function useOpenFromNotification(open) {
  useEffect(() => {
    if (!ON) return;
    let alive = true;
    const go = (r) => {
      const d = r?.notification?.request?.content?.data || {};
      if (alive && d.orderId && d.token) open(String(d.orderId), String(d.token));
    };
    Notifications.getLastNotificationResponseAsync().then((r) => { if (r) { go(r); Notifications.clearLastNotificationResponseAsync?.(); } }).catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(go);
    return () => { alive = false; sub.remove(); };
  }, []);
}

// Мэдэгдэл ирэхэд (апп нээлттэй үед) callback дуудна — захиалгын дэлгэцийг шууд шинэчлэхэд
export function onPush(cb) {
  if (!ON) return () => {};
  const sub = Notifications.addNotificationReceivedListener((n) => cb(n.request.content?.data || {}));
  return () => sub.remove();
}
