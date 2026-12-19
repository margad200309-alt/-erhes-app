// Хоолны дэлгэрэнгүй (modal): том зураг, тайлбар, орц, тоо ширхэг
import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn, Empty, FoodImg, Stepper } from '../../components/ui';
import { dishImg } from '../../data/images';
import { money } from '../../lib/core';
import { useStore } from '../../lib/store';
import { C } from '../../lib/theme';

export default function Item() {
  const { id } = useLocalSearchParams();
  const { menu, add } = useStore();
  const insets = useSafeAreaInsets();
  const item = menu.find((m) => m.id === Number(id));
  const [qty, setQty] = useState(1);

  if (!item) return <Empty icon="alert-circle-outline" title="Хоол олдсонгүй" />;
  const off = item.available === false;
  // Англи тайлбарыг (Qmenu-гийн) орцтой давхардахгүйгээр харуулна
  const desc = item.desc && item.desc !== item.ingredients ? item.desc : null;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }} bounces={false}>
        <View>
          <FoodImg source={dishImg(item)} style={{ width: '100%', aspectRatio: 4 / 3 }} iconSize={56} />
          <Pressable onPress={() => router.back()} style={st.close} accessibilityLabel="Хаах" hitSlop={8}>
            <Ionicons name="close" size={22} color={C.text} />
          </Pressable>
        </View>
        <View style={{ padding: 20, gap: 8 }}>
          <Text style={st.cat}>{item.cat}</Text>
          <Text style={st.name}>{item.name}</Text>
          <Text style={st.price}>{money(item.price)}{item.portion ? <Text style={st.portion}>  ·  {item.portion}</Text> : null}</Text>
          {desc ? <Text style={st.desc}>{desc}</Text> : null}
          {item.ingredients ? (
            <View style={st.box}>
              <Text style={st.h3}>Орц</Text>
              <Text style={st.desc}>{item.ingredients}</Text>
            </View>
          ) : null}
          {off && <Text style={{ color: C.danger, fontWeight: '600', marginTop: 8 }}>Энэ хоол өнөөдөр дууссан байна.</Text>}
        </View>
      </ScrollView>
      {!off && (
        <View style={[st.foot, { paddingBottom: insets.bottom + 12 }]}>
          <Stepper qty={qty} onChange={(q) => setQty(Math.max(1, q))} big min={1} />
          <Btn title="Нэмэх" right={money(item.price * qty)} style={{ flex: 1 }} onPress={() => { add(item.id, qty); router.back(); }} />
        </View>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  close: { position: 'absolute', top: 14, right: 14, width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 6, elevation: 3 },
  cat: { color: C.muted, fontSize: 13, fontWeight: '600' },
  name: { fontSize: 26, fontWeight: '800', color: C.text, letterSpacing: -0.3, lineHeight: 31 },
  price: { fontSize: 18, fontWeight: '700', color: C.text },
  portion: { fontSize: 15, fontWeight: '500', color: C.muted },
  desc: { color: C.text, fontSize: 15, lineHeight: 22 },
  box: { marginTop: 10, gap: 4, backgroundColor: C.soft, borderRadius: 14, padding: 14 },
  h3: { fontWeight: '700', fontSize: 14, color: C.muted },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, backgroundColor: C.bg },
});
