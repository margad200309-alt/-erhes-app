// Сагс: хоолнууд, ундаа санал болгох, нийт дүн
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Alert, FlatList, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/Text';
import { Btn, Empty, FoodImg, Stepper } from '../../components/ui';
import { dishImg } from '../../data/images';
import { money } from '../../lib/core';
import { useStore } from '../../lib/store';
import { C, F, R, T } from '../../lib/theme';

export default function Cart() {
  const { lines, subtotal, setQty, add, clear, menu, cart, settings: S } = useStore();

  if (!lines.length) {
    return (
      <Empty icon="bag-handle-outline" title="Сагс хоосон байна" text="Цэснээс хоолоо сонгоод сагсандаа нэмээрэй.">
        <Btn title="Цэс үзэх" onPress={() => router.navigate('/')} style={{ marginTop: 12, alignSelf: 'stretch' }} />
      </Empty>
    );
  }

  const askClear = () => (Platform.OS === 'web' ? window.confirm('Сагсаа хоослох уу?') && clear() : Alert.alert('Сагсаа хоослох уу?', '', [
    { text: 'Болих', style: 'cancel' },
    { text: 'Хоослох', style: 'destructive', onPress: clear },
  ]));

  // Сагсанд байхгүй ундаа, цай
  const extras = menu.filter((m) => /ундаа|цай/i.test(m.cat) && !cart[m.id] && m.available !== false && m.active !== false).slice(0, 8);

  return (
    <View style={{ flex: 1, backgroundColor: C.canvas }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 8 }}>
        <View style={st.box}>
        {lines.map(({ item, qty }, i) => (
          <View key={item.id} style={[st.line, i < lines.length - 1 && st.lineBorder]}>
            <FoodImg source={dishImg(item)} style={st.img} iconSize={20} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={st.name} numberOfLines={2}>{item.name}</Text>
              {item.available === false
                ? <Text style={[st.price, { color: C.danger }]}>Дууссан — сагснаас хасна уу</Text>
                : <Text style={st.price}>{money(item.price * qty)}</Text>}
            </View>
            <Stepper qty={qty} onChange={(q) => setQty(item.id, q)} />
          </View>
        ))}
        <Pressable onPress={askClear} style={({ pressed }) => [st.clear, pressed && st.clearPressed]} hitSlop={4} accessibilityRole="button">
          <Ionicons name="trash-outline" size={16} color={C.muted} />
          <Text style={st.clearTx}>Сагс хоослох</Text>
        </Pressable>
        </View>

        {extras.length > 0 && (
          <View style={st.extras}>
            <Text style={st.h2}>Ундаа нэмэх үү?</Text>
            <FlatList
              horizontal
              data={extras}
              keyExtractor={(m) => String(m.id)}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}
              renderItem={({ item }) => (
                <Pressable onPress={() => add(item.id)} style={({ pressed }) => [st.extra, pressed && st.extraPressed]} accessibilityRole="button" accessibilityLabel={`${item.name} нэмэх, ${money(item.price)}`}>
                  <FoodImg source={dishImg(item)} style={st.extraImg} iconSize={20} />
                  <Text style={st.extraName} numberOfLines={1}>{item.name}</Text>
                  <Text style={st.extraPrice}>+ {money(item.price)}</Text>
                </Pressable>
              )}
            />
          </View>
        )}
      </ScrollView>

      <View style={st.foot}>
        <View style={st.row}><Text style={st.lbl}>Хоолны дүн</Text><Text style={st.val}>{money(subtotal)}</Text></View>
        <View style={st.row}><Text style={st.lbl}>Хүргэлт</Text><Text style={[st.lbl, st.lblEnd]}>{money(S.ZONES[0].fee)}-аас · очиж авбал үнэгүй</Text></View>
        <Btn title="Үргэлжлүүлэх" right={money(subtotal)} onPress={() => router.push('/checkout')} style={{ marginTop: 8 }} />
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  box: { backgroundColor: C.card, paddingTop: 4, paddingBottom: 8 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 20, paddingVertical: 14 },
  lineBorder: { borderBottomWidth: 1, borderBottomColor: C.line },
  img: { width: 80, height: 64, borderRadius: R.sm },
  name: { fontWeight: '700', color: C.text, fontSize: 15, lineHeight: 20 },
  price: { fontFamily: F.head, color: C.brandDark, fontSize: 18, lineHeight: 26, fontVariant: ['tabular-nums'] },
  clear: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 12, marginTop: 4, paddingHorizontal: 8, height: 44, borderRadius: R.sm },
  clearPressed: { backgroundColor: C.soft },
  clearTx: { color: C.muted, fontSize: 14, fontWeight: '600' },
  extras: { marginTop: 8, paddingTop: 16, paddingBottom: 18, backgroundColor: C.card, gap: 10 },
  h2: { ...T.h2, color: C.brandDark, paddingHorizontal: 20 },
  extra: { width: 112, gap: 2 },
  extraPressed: { opacity: 0.85, transform: [{ scale: 0.97 }] },
  extraImg: { width: 112, height: 84, borderRadius: R.md, marginBottom: 6 },
  extraName: { fontSize: 13, fontWeight: '600', color: C.text },
  extraPrice: { fontSize: 13, color: C.brandDark, fontWeight: '600' },
  foot: { backgroundColor: C.brandDark, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 12, gap: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 16 },
  lbl: { color: 'rgba(255,255,255,0.84)', fontSize: 14, lineHeight: 20 },
  lblEnd: { flexShrink: 1, textAlign: 'right' },
  val: { fontWeight: '700', color: '#fff', fontSize: 16, fontVariant: ['tabular-nums'] },
});
