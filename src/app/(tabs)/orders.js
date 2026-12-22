// Энэ утаснаас өгсөн захиалгууд
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Btn, Empty } from '../../components/ui';
import { money, STATUS_TEXT, whenText } from '../../lib/core';
import { DB } from '../../lib/db';
import { onPush } from '../../lib/push';
import { C, R, SH } from '../../lib/theme';

const COLORS = { done: C.ok, cancelled: C.danger };
const TINTS = { done: C.okSoft, cancelled: C.dangerSoft }; // төлөвийн шошгоны дэвсгэр

export default function Orders() {
  const [list, setList] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(() => DB.myOrders().then(setList).catch(() => setList([])), []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  // Мэдэгдэл ирэх, апп руу буцаж ирэхэд төлөвүүдийг шинэчилнэ
  useEffect(() => onPush(() => load()), [load]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') load(); });
    return () => sub.remove();
  }, [load]);

  if (list === null) return <View style={S.loading}><ActivityIndicator color={C.brand} /></View>;
  if (list && !list.length) {
    return (
      <Empty icon="receipt-outline" title="Захиалга алга" text="Таны өгсөн захиалгууд энд харагдана.">
        <Btn title="Цэс үзэх" icon="restaurant-outline" onPress={() => router.navigate('/')} style={{ marginTop: 8, alignSelf: 'stretch' }} />
      </Empty>
    );
  }

  return (
    <FlatList
      data={list || []}
      keyExtractor={(o) => String(o.id)}
      contentContainerStyle={{ padding: 16, gap: 12 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      renderItem={({ item: o }) => (
        <Pressable onPress={() => router.push({ pathname: '/order/[id]', params: { id: String(o.id), t: o.token } })} android_ripple={{ color: C.brandSoft }} style={({ pressed }) => [S.card, pressed && S.pressed]} accessibilityRole="button" accessibilityLabel={`Захиалга №${o.id}`}>
          <View style={S.ic}><Ionicons name={o.type === 'delivery' ? 'bicycle' : 'storefront-outline'} size={22} color={C.brand} /></View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={S.title} numberOfLines={1}>№{o.id} · {money(o.total)}</Text>
            <Text style={S.muted} numberOfLines={1}>{o.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}</Text>
            <View style={S.metaRow}>
              <Text style={S.muted}>{whenText(o.created_at)}</Text>
              <Text style={[S.status, { color: COLORS[o.status] || C.brand, backgroundColor: TINTS[o.status] || C.brandSoft }]}>{STATUS_TEXT[o.status] || o.status}</Text>
            </View>
          </View>
        </Pressable>
      )}
    />
  );
}

const S = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: C.card, borderRadius: R.lg, paddingVertical: 14, paddingHorizontal: 16,
    borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, overflow: 'hidden',
    ...SH.card },
  pressed: { backgroundColor: C.soft },
  ic: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.brandSoft, alignItems: 'center', justifyContent: 'center' },
  title: { fontWeight: '800', color: C.text, fontSize: 15, fontVariant: ['tabular-nums'] },
  muted: { color: C.muted, fontSize: 13, lineHeight: 18 },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 4 },
  status: { fontWeight: '700', fontSize: 12, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, overflow: 'hidden', flexShrink: 0 },
});
