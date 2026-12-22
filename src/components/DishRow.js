import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { dishImg } from '../data/images';
import { money } from '../lib/core';
import { useStore } from '../lib/store';
import { C, R } from '../lib/theme';
import { FoodImg } from './ui';

// Сагсанд нэмэх дугуй товч. Сагсанд байвал тоог алтан дэвсгэр дээр харуулна.
function AddBtn({ item }) {
  const { cart, add } = useStore();
  const qty = cart[item.id] || 0;
  if (item.available === false) return <Text style={S.off}>Дууссан</Text>;
  return (
    <Pressable onPress={() => add(item.id)} style={({ pressed }) => [S.add, qty > 0 && S.addOn, pressed && S.addPressed]} accessibilityRole="button" accessibilityLabel={`${item.name} сагсанд нэмэх`} hitSlop={8}>
      {qty > 0 ? <Text style={S.addQty}>{qty}</Text> : <Ionicons name="add" size={24} color="#fff" />}
    </Pressable>
  );
}

// Цэсний мөр: зураг, нэр, орц, үнэ, баруун талд нэмэх товч
export function DishRow({ item }) {
  const off = item.available === false;
  return (
    <Pressable onPress={() => router.push(`/item/${item.id}`)} style={({ pressed }) => [S.row, pressed && { backgroundColor: C.sand }]}
      accessibilityRole="button" accessibilityLabel={`${item.name}, ${money(item.price)}${off ? ', дууссан' : ''}`}>
      <FoodImg source={dishImg(item)} style={[S.img, off && { opacity: 0.4 }]} />
      <View style={S.body}>
        <Text style={[S.name, off && { color: C.muted }]} numberOfLines={2}>{item.name}</Text>
        {item.ingredients || item.desc ? <Text style={S.desc} numberOfLines={1}>{item.ingredients || item.desc}</Text> : null}
        <Text style={S.price}>{money(item.price)}</Text>
      </View>
      <AddBtn item={item} />
    </Pressable>
  );
}

// "Онцлох" том самбар: зүүн талд нэр, үнэ, товч; баруун талд дугуй зураг (хэвтээ гүйлгэнэ)
export function FeatureCard({ item, width, alt }) {
  const { cart, add } = useStore();
  const qty = cart[item.id] || 0;
  const off = item.available === false;
  const ink = alt ? '#fff' : C.brandDark;
  return (
    <Pressable onPress={() => router.push(`/item/${item.id}`)} style={({ pressed }) => [S.feat, { width }, alt && S.featAlt, pressed && { opacity: 0.94 }]}
      accessibilityRole="button" accessibilityLabel={`${item.name}, ${money(item.price)}`}>
      <View style={[S.plate, width < 320 && { right: -96 }, alt && { borderColor: C.star }]}><FoodImg source={dishImg(item)} style={S.plateImg} iconSize={48} /></View>
      <View style={S.featBody}>
        <Text style={[S.featTag, { color: alt ? C.star : C.brandDark }]}>Онцлох</Text>
        <Text style={[S.featName, { color: ink }]} numberOfLines={3}>{item.name}</Text>
        <Text style={[S.featPrice, { color: ink }]}>{money(item.price)}</Text>
        <View style={{ flex: 1 }} />
        <Pressable disabled={off} onPress={() => add(item.id)} style={({ pressed }) => [S.featBtn, alt && { backgroundColor: C.star }, off && { opacity: 0.6 }, pressed && S.featPressed]} accessibilityRole="button" accessibilityLabel={`${item.name} сагсанд нэмэх`}>
          <Text style={[S.featBtnTx, alt && { color: C.brandDark }]}>{off ? 'Дууссан' : qty > 0 ? `Сагсанд ${qty}` : 'Сагсанд нэмэх'}</Text>
        </Pressable>
      </View>
    </Pressable>
  );
}

const S = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 9 },
  body: { flex: 1, gap: 2 },
  name: { fontSize: 16, fontWeight: '700', color: C.text, lineHeight: 21 },
  desc: { color: C.muted, fontSize: 13, lineHeight: 18 },
  price: { fontSize: 16, fontWeight: '800', color: C.brand, marginTop: 3, fontVariant: ['tabular-nums'] },
  img: { width: 108, height: 84, borderRadius: R.lg },
  add: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.brandDark, alignItems: 'center', justifyContent: 'center' },
  addOn: { backgroundColor: C.star },
  addPressed: { transform: [{ scale: 0.9 }] },
  addQty: { color: C.brandDark, fontWeight: '800', fontSize: 16 },
  off: { backgroundColor: C.dangerSoft, color: C.danger, fontWeight: '700', fontSize: 12, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, overflow: 'hidden' },
  feat: { height: 212, borderRadius: 24, backgroundColor: C.star, overflow: 'hidden' },
  featAlt: { backgroundColor: C.brand },
  plate: { position: 'absolute', right: -58, top: -14, width: 240, height: 240, borderRadius: 120, borderWidth: 6, borderColor: C.brandDark, overflow: 'hidden' },
  plateImg: { width: '100%', height: '100%' },
  featBody: { flex: 1, padding: 20, paddingRight: 0, width: '56%', alignItems: 'flex-start' },
  featTag: { fontSize: 13, fontWeight: '700' },
  featName: { fontSize: 21, lineHeight: 25, fontWeight: '800', letterSpacing: -0.4, marginTop: 4 },
  featPrice: { fontSize: 17, fontWeight: '700', marginTop: 4, fontVariant: ['tabular-nums'] },
  featBtn: { backgroundColor: C.brandDark, borderRadius: 999, height: 44, paddingHorizontal: 16, justifyContent: 'center' },
  featBtnTx: { color: '#fff', fontWeight: '700', fontSize: 14 },
  featPressed: { transform: [{ scale: 0.97 }] },
});
