import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { dishImg } from '../data/images';
import { money } from '../lib/core';
import { useStore } from '../lib/store';
import { C, F } from '../lib/theme';
import { Dots, FoodImg } from './ui';

// Сагсанд нэмэх товч. Сагсанд байвал тоог алтан дэвсгэр дээр харуулна.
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

// Цэсний мөр: дөрвөлжин зураг, нэр, орц, цэгэн зураасаар холбосон үнэ, нэмэх товч
export function DishRow({ item }) {
  const off = item.available === false;
  return (
    <Pressable onPress={() => router.push(`/item/${item.id}`)} style={({ pressed }) => [S.row, pressed && { backgroundColor: C.sand }]}
      accessibilityRole="button" accessibilityLabel={`${item.name}, ${money(item.price)}${off ? ', дууссан' : ''}`}>
      <FoodImg source={dishImg(item)} style={[S.img, off && { opacity: 0.4 }]} />
      <View style={S.body}>
        <Text style={[S.name, off && { color: C.muted }]} numberOfLines={2}>{item.name}</Text>
        {item.ingredients || item.desc ? <Text style={S.desc} numberOfLines={1}>{item.ingredients || item.desc}</Text> : null}
        <View style={S.priceRow}><Dots /><Text style={S.price}>{money(item.price)}</Text></View>
      </View>
      <AddBtn item={item} />
    </Pressable>
  );
}

// "Онцлох": дэлгэц дүүрэн том зураг, доор нь хөх мөрөнд нэр, үнэ, алтан нэмэх товч (хэвтээ гүйлгэнэ)
export function FeatureCard({ item, width, height }) {
  const { cart, add } = useStore();
  const qty = cart[item.id] || 0;
  const off = item.available === false;
  return (
    <Pressable onPress={() => router.push(`/item/${item.id}`)} style={({ pressed }) => [{ width }, pressed && { opacity: 0.94 }]}
      accessibilityRole="button" accessibilityLabel={`${item.name}, ${money(item.price)}`}>
      <FoodImg source={dishImg(item)} style={{ width, height }} iconSize={48} />
      <View style={S.cap}>
        <View style={S.capTx}>
          <Text style={S.capName} numberOfLines={1}>{item.name}</Text>
          <Text style={S.capPrice}>Онцлох · {money(item.price)}</Text>
        </View>
        <Pressable disabled={off} onPress={() => add(item.id)} style={({ pressed }) => [S.capBtn, off && { opacity: 0.6 }, pressed && { backgroundColor: '#C68640' }]} accessibilityRole="button" accessibilityLabel={`${item.name} сагсанд нэмэх`}>
          <Text style={S.capBtnTx}>{off ? 'Дууссан' : qty > 0 ? `Сагсанд ${qty}` : 'Сагсанд нэмэх'}</Text>
        </Pressable>
      </View>
    </Pressable>
  );
}

const S = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, marginHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: C.line },
  body: { flex: 1, gap: 2 },
  name: { fontSize: 16, fontWeight: '600', color: C.text, lineHeight: 21 },
  desc: { color: C.muted, fontSize: 13, lineHeight: 18 },
  priceRow: { flexDirection: 'row', alignItems: 'center', marginLeft: -6 },
  price: { fontFamily: F.head, fontSize: 18, lineHeight: 26, color: C.brandDark, fontVariant: ['tabular-nums'] },
  img: { width: 112, height: 84, borderRadius: 4 },
  add: { width: 44, height: 44, borderRadius: 4, backgroundColor: C.brandDark, alignItems: 'center', justifyContent: 'center' },
  addOn: { backgroundColor: C.star },
  addPressed: { transform: [{ scale: 0.94 }] },
  addQty: { color: C.brandDark, fontFamily: F.head, fontSize: 19, lineHeight: 28 },
  off: { color: C.danger, fontWeight: '700', fontSize: 13 },
  cap: { flexDirection: 'row', backgroundColor: C.brandDark, minHeight: 72 },
  capTx: { flex: 1, paddingHorizontal: 20, paddingVertical: 10, justifyContent: 'center' },
  capName: { fontFamily: F.head, fontSize: 22, lineHeight: 31, color: '#fff' },
  capPrice: { fontSize: 14, lineHeight: 19, color: 'rgba(255,255,255,0.84)', fontVariant: ['tabular-nums'] },
  capBtn: { backgroundColor: C.star, paddingHorizontal: 14, justifyContent: 'center' },
  capBtnTx: { color: C.brandDark, fontFamily: F.head, fontSize: 17, lineHeight: 25 },
});
