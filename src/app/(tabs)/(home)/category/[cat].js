// Нэг ангиллын хоолнууд тусдаа цонхонд. Дээд талын товчнуудаар өөр ангилал руу шууд шилжинэ.
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useMemo, useRef } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../../components/Text';
import { CartBar } from '../../../../components/CartBar';
import { DishRow } from '../../../../components/DishRow';
import { Empty } from '../../../../components/ui';
import { useStore } from '../../../../lib/store';
import { C } from '../../../../lib/theme';

export default function Category() {
  const { cat } = useLocalSearchParams();
  const nav = useNavigation();
  const { menu } = useStore();
  const list = useRef(null);
  const chips = useRef(null);

  const cats = useMemo(() => {
    const seen = [];
    for (const m of menu) if (m.active !== false && !seen.includes(m.cat)) seen.push(m.cat);
    return seen;
  }, [menu]);
  const items = useMemo(() => menu.filter((m) => m.active !== false && m.cat === cat), [menu, cat]);

  useEffect(() => {
    nav.setOptions({ title: String(cat || 'Цэс') });
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [cat, nav]);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={st.bar}>
        <ScrollView ref={chips} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.chips}>
          {cats.map((c) => {
            const on = c === cat;
            return (
              <Pressable key={c} onPress={() => !on && router.setParams({ cat: c })} style={({ pressed }) => [st.chip, on && st.chipOn, pressed && !on && st.chipPressed]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
                <Text style={[st.chipTx, on && st.chipTxOn]}>{c}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      <FlatList
        ref={list}
        data={items}
        keyExtractor={(m) => String(m.id)}
        renderItem={({ item, index }) => <DishRow item={item} last={index === items.length - 1} />}
        ListHeaderComponent={<Text style={st.count}>{items.length} хоол</Text>}
        ListEmptyComponent={<Empty icon="restaurant-outline" title="Хоол алга" text="Энэ ангилалд одоогоор хоол байхгүй." />}
        contentContainerStyle={{ paddingBottom: 96 }}
      />
      <CartBar />
    </View>
  );
}

const st = StyleSheet.create({
  bar: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line, backgroundColor: C.bg },
  chips: { paddingHorizontal: 16, paddingVertical: 10, gap: 8 },
  chip: { paddingHorizontal: 16, height: 44, borderRadius: 4, backgroundColor: C.soft, justifyContent: 'center' },
  chipOn: { backgroundColor: C.brandDark },
  chipPressed: { backgroundColor: C.line },
  chipTx: { fontSize: 14, fontWeight: '600', color: C.text, letterSpacing: -0.1 },
  chipTxOn: { color: '#fff' },
  count: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 2, color: C.muted, fontSize: 13, fontWeight: '600' },
});
