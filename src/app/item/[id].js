// Хоолны дэлгэрэнгүй (modal): том зураг, тайлбар, орц, тоо ширхэг
import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn, Dots, Empty, FoodImg, Stepper } from '../../components/ui';
import { BEAR_DISC, dishImg } from '../../data/images';
import { money } from '../../lib/core';
import { useStore } from '../../lib/store';
import { C, F, R, T } from '../../lib/theme';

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
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} bounces={false}>
        <View>
          <FoodImg source={dishImg(item)} style={{ width: '100%', aspectRatio: 1 }} iconSize={56} />
          <Pressable onPress={leave} style={({ pressed }) => [st.close, Platform.OS === 'android' && { top: insets.top + 12 }, pressed && st.closePressed]} accessibilityLabel="Хаах" hitSlop={8}>
            <Ionicons name="close" size={22} color={C.text} />
          </Pressable>
        </View>
        <View style={st.sheet}>
          <Text style={st.cat}>{item.cat}</Text>
          <Text style={st.name}>{item.name}</Text>
          <View style={st.priceRow}>
            {item.portion ? <Text style={st.portion}>{item.portion}</Text> : null}
            <Dots /><Text style={st.price}>{money(item.price)}</Text>
          </View>
          {desc ? <Text style={st.desc}>{desc}</Text> : null}
          {item.ingredients ? (
            <View style={st.box}>
              <Text style={st.h3}>Орц</Text>
              <Text style={st.desc}>{item.ingredients}</Text>
            </View>
          ) : null}
          {off && <Text style={st.off}>Энэ хоол өнөөдөр дууссан байна.</Text>}
        </View>
        <Image source={BEAR_DISC} style={st.bear} accessibilityElementsHidden />
      </ScrollView>
      {!off && (
        <View style={[st.foot, { paddingBottom: insets.bottom + 12 }]}>
          <Stepper qty={qty} onChange={(q) => setQty(Math.max(1, q))} big dark min={1} />
          <Btn title="Нэмэх" right={money(item.price * qty)} style={{ flex: 1 }} onPress={() => { add(item.id, qty); leave(); }} />
        </View>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  close: { position: 'absolute', top: 14, right: 14, width: 44, height: 44, borderRadius: 4, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  closePressed: { backgroundColor: C.brandSoft },
  sheet: { paddingHorizontal: 20, paddingTop: 20, gap: 4 },
  cat: { color: C.muted, fontSize: 14, fontWeight: '600' },
  name: { ...T.display, fontSize: 36, lineHeight: 47, color: C.brandDark },
  priceRow: { flexDirection: 'row', alignItems: 'center', marginLeft: 0, marginBottom: 8 },
  price: { fontFamily: F.head, fontSize: 26, lineHeight: 37, color: C.brandDark, fontVariant: ['tabular-nums'] },
  portion: { fontSize: 16, color: C.text },
  desc: { color: C.text, fontSize: 16, lineHeight: 24 },
  box: { marginTop: 10, gap: 2 },
  off: { marginTop: 12, color: C.danger, fontWeight: '600', backgroundColor: C.dangerSoft, borderRadius: R.md, padding: 14, overflow: 'hidden' },
  h3: { ...T.h3, color: C.brandDark },
  bear: { width: 190, height: 190, alignSelf: 'flex-end', marginTop: 'auto', marginRight: -46, marginBottom: -34 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingTop: 14, backgroundColor: C.brandDark },
});
