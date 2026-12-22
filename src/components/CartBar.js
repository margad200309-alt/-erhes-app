// Сагсанд хоол байхад доор гарах "Сагс" мөр
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { money } from '../lib/core';
import { useStore } from '../lib/store';
import { C, F } from '../lib/theme';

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
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, },
  bar: { height: 56, backgroundColor: C.star, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, gap: 12 },
  barPressed: { backgroundColor: '#C68640' },
  count: { color: '#fff', fontWeight: '700', fontSize: 14, minWidth: 28, height: 28, lineHeight: 28, textAlign: 'center', borderRadius: 4, backgroundColor: C.brandDark, overflow: 'hidden' },
  tx: { flex: 1, color: C.brandDark, fontFamily: F.head, fontSize: 19, lineHeight: 28 },
  sum: { color: C.brandDark, fontFamily: F.head, fontSize: 19, lineHeight: 28, fontVariant: ['tabular-nums'] },
});
