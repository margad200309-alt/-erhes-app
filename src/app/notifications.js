// Мэдэгдлийн түүх: захиалгын явц бүрийн мэдэгдэл (шинэ нь дээрээ), дарахад захиалга нээгдэнэ
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, FlatList, Linking, Platform, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Btn, Empty } from '../components/ui';
import { DB } from '../lib/db';
import { ago, buildFeed, getSeen, markSeen } from '../lib/notify';
import { getPushToken, onPush, pushPermission } from '../lib/push';
import { useStore } from '../lib/store';
import { C, R } from '../lib/theme';

export default function Notifications() {
  const { settings: S } = useStore();
  const [feed, setFeed] = useState(null);
  const [perm, setPerm] = useState('granted');
  const [refreshing, setRefreshing] = useState(false);
  const seenRef = useRef(0); // энэ дэлгэцийг нээхээс өмнө харсан цаг — шинэ мэдэгдлийг тодруулна

  const load = useCallback(async () => {
    const orders = await DB.myOrders().catch(() => []);
    setFeed(buildFeed(orders, S.PHONE));
    setPerm(await pushPermission());
  }, [S.PHONE]);

  useFocusEffect(useCallback(() => {
    let live = true;
    getSeen().then((s) => { if (live) seenRef.current = s; load().then(markSeen); });
    return () => { live = false; markSeen(); };
  }, [load]));

  useEffect(() => onPush(() => load()), [load]);
  // Тохиргооноос буцаж ирэхэд зөвшөөрлийг дахин шалгана
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && pushPermission().then(setPerm));
    return () => sub.remove();
  }, []);

  const enable = async () => {
    if (perm === 'denied') return Linking.openSettings();
    await getPushToken();
    setPerm(await pushPermission());
  };

  // Хөтөч апп-аас утасны тохиргоог нээж чаддаггүй тул заавар харуулна
  const blocked = perm === 'denied' && Platform.OS === 'web';
  const banner = perm === 'denied' || perm === 'undetermined' ? (
    <View style={st.banner}>
      <Ionicons name="notifications-off-outline" size={22} color={C.brand} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={st.bTitle}>Мэдэгдэл унтраалттай байна</Text>
        <Text style={st.bText}>{blocked ? 'Утасны Тохиргоо → Мэдэгдэл хэсгээс Эрхэс апп-ыг зөвшөөрнө үү.' : 'Захиалга замд гарах, бэлэн болох үед утсандаа мэдэгдэл авахын тулд асаана уу.'}</Text>
      </View>
      {!blocked && <Pressable onPress={enable} style={({ pressed }) => [st.bBtn, pressed && { backgroundColor: C.brandDark }]} accessibilityRole="button"><Text style={st.bBtnTx}>{perm === 'denied' ? 'Тохиргоо' : 'Асаах'}</Text></Pressable>}
    </View>
  ) : null;

  if (feed === null) return <View style={st.loading}><ActivityIndicator color={C.brand} /></View>;
  if (feed && !feed.length) {
    return (
      <View style={{ flex: 1 }}>
        {banner && <View style={{ padding: 16, paddingBottom: 0 }}>{banner}</View>}
        <Empty icon="notifications-outline" title="Мэдэгдэл алга" text="Захиалга өгөхөд явцын мэдэгдлүүд энд харагдана.">
          <Btn title="Цэс үзэх" icon="restaurant-outline" onPress={() => router.navigate('/')} style={{ marginTop: 8, alignSelf: 'stretch' }} />
        </Empty>
      </View>
    );
  }

  return (
    <FlatList
      data={feed || []}
      keyExtractor={(f) => f.key}
      ListHeaderComponent={banner && <View style={{ marginBottom: 6 }}>{banner}</View>}
      contentContainerStyle={{ padding: 16, gap: 8 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      renderItem={({ item: f }) => {
        const fresh = Date.parse(f.at) > seenRef.current;
        return (
          <Pressable
            onPress={() => router.push({ pathname: '/order/[id]', params: { id: String(f.id), t: f.token } })}
            android_ripple={{ color: C.brandSoft }}
            style={({ pressed }) => [st.row, fresh && st.fresh, pressed && st.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`${f.title}. ${f.body}`}
          >
            <View style={[st.ic, { backgroundColor: f.color + '1A' }]}><Ionicons name={f.icon} size={22} color={f.color} /></View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={st.title}>{f.title}</Text>
              <Text style={st.body}>{f.body}</Text>
              <Text style={st.time}>{ago(f.at)}</Text>
            </View>
            {fresh && <View style={st.dot} />}
          </Pressable>
        );
      }}
    />
  );
}

const st = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg },
  row: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: R.md, backgroundColor: C.card, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, alignItems: 'flex-start', overflow: 'hidden' },
  fresh: { backgroundColor: C.brandSoft, borderColor: 'rgba(23,55,94,0.16)' },
  pressed: { opacity: 0.85 },
  ic: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 15, fontWeight: '700', color: C.text },
  time: { fontSize: 12, color: C.muted, marginTop: 2 },
  body: { fontSize: 14, color: C.text, lineHeight: 20 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.brand, marginTop: 6 },
  banner: { flexDirection: 'row', gap: 12, alignItems: 'center', padding: 14, borderRadius: R.md, backgroundColor: C.brandSoft },
  bTitle: { fontSize: 15, fontWeight: '700', color: C.text },
  bText: { fontSize: 13, color: C.text, lineHeight: 18 },
  bBtn: { backgroundColor: C.brand, paddingHorizontal: 16, height: 44, borderRadius: 999, justifyContent: 'center' },
  bBtnTx: { color: '#fff', fontWeight: '700', fontSize: 14 },
});
