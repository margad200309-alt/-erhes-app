// Сагсанд хоол байхад доор гарах "Сагс" мөр
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { money } from '../lib/core';
import { useStore } from '../lib/store';
import { C, R, SH } from '../lib/theme';

export function CartBar() {
  const { count, subtotal } = useStore();
  if (!count) return null;
  return (
    <View style={S.wrap} pointerEvents="box-none">
      <Pressable onPress={() => router.push('/cart')} style={({ pressed }) => [S.bar, pressed && S.barPressed]} accessibilityRole="button">
        <Text style={S.count}>{count}</Text>
        <Text style={S.tx}>Сагс үзэх</Text>
        <Text style={S.sum}>{money(subtotal)}</Text>
      </Pressable>
    </View>
  );
}

const S = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingBottom: 12 },
  bar: { height: 56, borderRadius: R.md, backgroundColor: C.brand, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, gap: 12,
    ...SH.pop },
  barPressed: { backgroundColor: C.brandDark, transform: [{ scale: 0.99 }] },
  count: { color: '#fff', fontWeight: '800', fontSize: 15, minWidth: 26, height: 26, lineHeight: 26, textAlign: 'center', borderRadius: 13, backgroundColor: 'rgba(255,255,255,.2)', overflow: 'hidden' },
  tx: { flex: 1, color: '#fff', fontWeight: '700', fontSize: 16 },
  sum: { color: '#fff', fontWeight: '700', fontSize: 16, fontVariant: ['tabular-nums'] },
});
