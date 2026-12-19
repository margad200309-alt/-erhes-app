import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { dishImg } from '../data/images';
import { money } from '../lib/core';
import { useStore } from '../lib/store';
import { C, R, SH } from '../lib/theme';
import { FoodImg } from './ui';

// Сагсанд нэмэх товч: зургийн буланд байрлана. Сагсанд байвал тоог харуулна.
function AddBtn({ item }) {
  const { cart, add } = useStore();
  const qty = cart[item.id] || 0;
  if (item.available === false) return <Text style={S.off}>Дууссан</Text>;
  return (
    <Pressable onPress={() => add(item.id)} style={({ pressed }) => [S.add, qty > 0 && S.addOn, pressed && S.addPressed]} accessibilityLabel={`${item.name} сагсанд нэмэх`} hitSlop={8}>
      {qty > 0 ? <Text style={S.addQty}>{qty}</Text> : <Ionicons name="add" size={22} color={C.text} />}
    </Pressable>
  );
}

// Цэсний мөр: зүүн талд нэр, тайлбар, үнэ; баруун талд зураг
export function DishRow({ item, last }) {
  const off = item.available === false;
  return (
    <Pressable onPress={() => router.push(`/item/${item.id}`)} style={({ pressed }) => [S.row, !last && S.rowLine, pressed && { backgroundColor: C.soft }]}
      accessibilityRole="button" accessibilityLabel={`${item.name}, ${money(item.price)}${off ? ', дууссан' : ''}`}>
      <View style={S.body}>
        <Text style={[S.name, off && { color: C.muted }]} numberOfLines={2}>{item.name}</Text>
        {item.ingredients || item.desc ? <Text style={S.desc} numberOfLines={2}>{item.ingredients || item.desc}</Text> : null}
        <Text style={S.price}>{money(item.price)}</Text>
      </View>
      <View>
        <FoodImg source={dishImg(item)} style={[S.img, off && { opacity: 0.4 }]} />
        <View style={S.addPos}><AddBtn item={item} /></View>
      </View>
    </Pressable>
  );
}

// Онцлох хоолны том карт (хэвтээ гүйлгэх)
export function DishCard({ item }) {
  return (
    <Pressable onPress={() => router.push(`/item/${item.id}`)} style={({ pressed }) => [S.card, pressed && { opacity: 0.85 }]}
      accessibilityRole="button" accessibilityLabel={`${item.name}, ${money(item.price)}`}>
      <View>
        <FoodImg source={dishImg(item)} style={S.cardImg} iconSize={36} />
        <View style={S.addPos}><AddBtn item={item} /></View>
      </View>
      <Text style={[S.name, { marginTop: 10 }]} numberOfLines={1}>{item.name}</Text>
      <Text style={S.cardMeta} numberOfLines={1}>{money(item.price)}{item.portion ? ` · ${item.portion}` : ''}</Text>
    </Pressable>
  );
}

const S = StyleSheet.create({
  row: { flexDirection: 'row', gap: 16, paddingHorizontal: 20, paddingVertical: 16 },
  rowLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  body: { flex: 1, gap: 4 },
  name: { fontSize: 16, fontWeight: '600', color: C.text, lineHeight: 21 },
  desc: { color: C.muted, fontSize: 14, lineHeight: 19 },
  price: { fontSize: 15, fontWeight: '700', color: C.text, marginTop: 4, fontVariant: ['tabular-nums'] },
  img: { width: 112, height: 96, borderRadius: R.md },
  addPos: { position: 'absolute', right: 6, bottom: 6 },
  add: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center',
    ...SH.chip },
  addOn: { backgroundColor: C.brand },
  addPressed: { transform: [{ scale: 0.9 }] },
  addQty: { color: '#fff', fontWeight: '800', fontSize: 15 },
  off: { position: 'absolute', right: 0, bottom: 0, backgroundColor: '#fff', color: C.danger, fontWeight: '700', fontSize: 12, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' },
  card: { width: 220 },
  cardImg: { width: 220, height: 150, borderRadius: R.lg },
  cardMeta: { color: C.muted, fontSize: 14, marginTop: 2 },
});
