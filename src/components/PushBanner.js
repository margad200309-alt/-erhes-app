// Захиалгын дэлгэцэн дээрх "Мэдэгдэл асаах" самбар: зөвшөөрөөгүй бол л харагдана.
// Дарахад зөвшөөрөл асууж, мэдэгдлийг энэ захиалгад холбоно (iPhone вэб апп-д товч дарах шаардлагатай).
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { DB } from '../lib/db';
import { getPushToken, pushPermission } from '../lib/push';
import { C, R } from '../lib/theme';

export function PushBanner({ id, token }) {
  const [perm, setPerm] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { pushPermission().then(setPerm).catch(() => {}); }, []);
  if (perm !== 'undetermined') return null;

  const enable = async () => {
    setBusy(true);
    const pt = await getPushToken();
    if (pt) await DB.savePush(id, token, pt).catch(() => {});
    setPerm(await pushPermission());
    setBusy(false);
  };

  return (
    <View style={st.banner}>
      <Ionicons name="notifications-outline" size={22} color={C.brand} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={st.title}>Мэдэгдэл асаах уу?</Text>
        <Text style={st.text}>Захиалга баталгаажих, замд гарах үед утсандаа мэдэгдэл авна.</Text>
      </View>
      <Pressable onPress={enable} disabled={busy} style={({ pressed }) => [st.btn, (pressed || busy) && { backgroundColor: C.brandDark }]} accessibilityRole="button">
        <Text style={st.btnTx}>{busy ? '…' : 'Асаах'}</Text>
      </Pressable>
    </View>
  );
}

const st = StyleSheet.create({
  banner: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingHorizontal: 20, paddingVertical: 16, backgroundColor: C.card },
  title: { fontSize: 15, fontWeight: '700', color: C.text },
  text: { fontSize: 13, color: C.text, lineHeight: 18 },
  btn: { backgroundColor: C.brand, paddingHorizontal: 16, height: 44, borderRadius: 4, justifyContent: 'center' },
  btnTx: { color: '#fff', fontWeight: '700', fontSize: 14 },
});
