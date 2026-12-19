// Сагс: хоолнууд, ундаа санал болгох, нийт дүн
import { router } from 'expo-router';
import { Alert, FlatList, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Btn, Empty, FoodImg, Stepper } from '../../components/ui';
import { dishImg } from '../../data/images';
import { money } from '../../lib/core';
import { useStore } from '../../lib/store';
import { C, R } from '../../lib/theme';

export default function Cart() {
  const { lines, subtotal, setQty, add, clear, menu, cart, settings: S } = useStore();

  if (!lines.length) {
    return (
      <Empty icon="bag-handle-outline" title="Сагс хоосон байна" text="Цэснээс хоолоо сонгоод сагсандаа нэмээрэй.">
        <Btn title="Цэс үзэх" onPress={() => router.navigate('/')} style={{ marginTop: 12, alignSelf: 'stretch' }} />
      </Empty>
    );
  }

  const askClear = () => (Platform.OS === 'web' ? clear() : Alert.alert('Сагсаа хоослох уу?', '', [
    { text: 'Болих', style: 'cancel' },
    { text: 'Хоослох', style: 'destructive', onPress: clear },
  ]));

  // Сагсанд байхгүй ундаа, цай
  const extras = menu.filter((m) => /ундаа|цай/i.test(m.cat) && !cart[m.id] && m.available !== false && m.active !== false).slice(0, 8);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 16 }}>
        {lines.map(({ item, qty }, i) => (
          <View key={item.id} style={[st.line, i < lines.length - 1 && st.lineBorder]}>
            <FoodImg source={dishImg(item)} style={st.img} iconSize={20} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={st.name} numberOfLines={2}>{item.name}</Text>
              <Text style={st.price}>{money(item.price * qty)}</Text>
            </View>
            <Stepper qty={qty} onChange={(q) => setQty(item.id, q)} />
          </View>
        ))}
        <Pressable onPress={askClear} style={st.clear} hitSlop={10} accessibilityRole="button"><Text style={st.clearTx}>Сагс хоослох</Text></Pressable>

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
                <Pressable onPress={() => add(item.id)} style={({ pressed }) => [st.extra, pressed && { opacity: 0.8 }]} accessibilityRole="button" accessibilityLabel={`${item.name} нэмэх, ${money(item.price)}`}>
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
        <View style={st.row}><Text style={st.lbl}>Хүргэлт</Text><Text style={st.lbl}>{money(S.ZONES[0].fee)}-аас · очиж авбал үнэгүй</Text></View>
        <Btn title="Үргэлжлүүлэх" right={money(subtotal)} onPress={() => router.push('/checkout')} style={{ marginTop: 8 }} />
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 14 },
  lineBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  img: { width: 64, height: 64, borderRadius: R.sm },
  name: { fontWeight: '600', color: C.text, fontSize: 15, lineHeight: 20 },
  price: { fontWeight: '700', color: C.text, fontSize: 15 },
  clear: { alignSelf: 'flex-start', marginLeft: 20, marginTop: 6, paddingVertical: 6 },
  clearTx: { color: C.muted, fontSize: 14, textDecorationLine: 'underline' },
  extras: { marginTop: 18, paddingTop: 20, borderTopWidth: 8, borderTopColor: C.soft, gap: 12 },
  h2: { fontSize: 18, fontWeight: '700', color: C.text, paddingHorizontal: 20 },
  extra: { width: 112, gap: 4 },
  extraImg: { width: 112, height: 84, borderRadius: R.md },
  extraName: { fontSize: 13, fontWeight: '600', color: C.text, marginTop: 4 },
  extraPrice: { fontSize: 13, color: C.muted },
  foot: { backgroundColor: C.bg, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 14, gap: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  lbl: { color: C.muted, fontSize: 14 },
  val: { fontWeight: '700', color: C.text, fontSize: 16 },
});
