// Энэ утаснаас өгсөн захиалгууд
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Btn, Empty } from '../../components/ui';
import { money, STATUS_TEXT, whenText } from '../../lib/core';
import { DB } from '../../lib/db';
import { C, R } from '../../lib/theme';

const COLORS = { done: C.ok, cancelled: C.danger };

export default function Orders() {
  const [list, setList] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(() => DB.myOrders().then(setList).catch(() => setList([])), []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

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
      contentContainerStyle={{ padding: 16, gap: 10 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      renderItem={({ item: o }) => (
        <Pressable onPress={() => router.push({ pathname: '/order/[id]', params: { id: String(o.id), t: o.token } })} style={({ pressed }) => [S.card, pressed && { opacity: 0.8 }]} accessibilityRole="button" accessibilityLabel={`Захиалга №${o.id}`}>
          <View style={S.ic}><Ionicons name={o.type === 'delivery' ? 'bicycle' : 'storefront-outline'} size={22} color={C.brand} /></View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={S.title}>№{o.id} · {money(o.total)}</Text>
            <Text style={S.muted} numberOfLines={1}>{o.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}</Text>
            <Text style={S.muted}>{whenText(o.created_at)}</Text>
          </View>
          <Text style={[S.status, { color: COLORS[o.status] || C.brand }]}>{STATUS_TEXT[o.status] || o.status}</Text>
        </Pressable>
      )}
    />
  );
}

const S = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: R.lg, padding: 14 },
  ic: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.brandSoft, alignItems: 'center', justifyContent: 'center' },
  title: { fontWeight: '800', color: C.text, fontSize: 15 },
  muted: { color: C.muted, fontSize: 13 },
  status: { fontWeight: '700', fontSize: 13 },
});
