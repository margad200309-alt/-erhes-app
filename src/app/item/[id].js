// Хоолны дэлгэрэнгүй (modal): том зураг, тайлбар, орц, тоо ширхэг
import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn, Empty, FoodImg, Stepper } from '../../components/ui';
import { dishImg } from '../../data/images';
import { money } from '../../lib/core';
import { useStore } from '../../lib/store';
import { C, R, SH, T } from '../../lib/theme';

export default function Item() {
  const { id } = useLocalSearchParams();
  const { menu, add } = useStore();
  const insets = useSafeAreaInsets();
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));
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
          <FoodImg source={dishImg(item)} style={{ width: '100%', aspectRatio: 1.08 }} iconSize={56} />
          <Pressable onPress={leave} style={({ pressed }) => [st.close, Platform.OS === 'android' && { top: insets.top + 12 }, pressed && st.closePressed]} accessibilityLabel="Хаах" hitSlop={8}>
            <Ionicons name="close" size={22} color={C.text} />
          </Pressable>
        </View>
        <View style={st.sheet}>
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
          {off && <Text style={st.off}>Энэ хоол өнөөдөр дууссан байна.</Text>}
        </View>
      </ScrollView>
      {!off && (
        <View style={[st.foot, { paddingBottom: insets.bottom + 12 }]}>
          <Stepper qty={qty} onChange={(q) => setQty(Math.max(1, q))} big min={1} />
          <Btn title="Нэмэх" right={money(item.price * qty)} style={{ flex: 1 }} onPress={() => { add(item.id, qty); leave(); }} />
        </View>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  close: { position: 'absolute', top: 14, right: 14, width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center',
    ...SH.float },
  closePressed: { backgroundColor: C.soft, transform: [{ scale: 0.96 }] },
  sheet: { marginTop: -28, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: C.bg, paddingHorizontal: 20, paddingTop: 24, gap: 6 },
  cat: { alignSelf: 'flex-start', color: C.goldInk, backgroundColor: C.sand, fontSize: 13, fontWeight: '700', marginBottom: 4, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, overflow: 'hidden' },
  name: { ...T.display, fontSize: 28, lineHeight: 34, color: C.brandDark },
  price: { fontSize: 22, fontWeight: '800', color: C.brand, marginTop: 2, marginBottom: 6, fontVariant: ['tabular-nums'] },
  portion: { fontSize: 15, fontWeight: '500', color: C.muted },
  desc: { color: C.text, fontSize: 15, lineHeight: 22 },
  box: { marginTop: 12, gap: 4, backgroundColor: C.sand, borderRadius: R.lg, padding: 16 },
  off: { marginTop: 12, color: C.danger, fontWeight: '600', backgroundColor: C.dangerSoft, borderRadius: R.md, padding: 14, overflow: 'hidden' },
  h3: { fontWeight: '700', fontSize: 14, color: C.goldInk },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, backgroundColor: C.bg,
    ...SH.bar },
});
