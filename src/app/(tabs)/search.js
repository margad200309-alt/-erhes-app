import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { TextInput } from '../../components/Text';
import { CartBar } from '../../components/CartBar';
import { DishRow } from '../../components/DishRow';
import { Empty } from '../../components/ui';
import { useStore } from '../../lib/store';
import { C, R } from '../../lib/theme';

export default function Search() {
  const { menu } = useStore();
  const [q, setQ] = useState('');
  const res = useMemo(() => {
    const s = q.trim().toLowerCase();
    const act = menu.filter((m) => m.active !== false);
    if (!s) return act;
    return act.filter((m) => [m.name, m.cat, m.desc, m.ingredients].some((x) => x && x.toLowerCase().includes(s)));
  }, [q, menu]);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={S.box}>
        <Ionicons name="search" size={18} color={C.muted} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Хоол, ангилал, орц…"
          placeholderTextColor={C.muted}
          style={S.input}
          autoFocus
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
      </View>
      <FlatList
        data={res}
        keyExtractor={(m) => String(m.id)}
        renderItem={({ item, index }) => <DishRow item={item} last={index === res.length - 1} />}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 100 }}
        ListEmptyComponent={<Empty icon="search-outline" title="Олдсонгүй" text={`"${q}" гэсэн хоол цэсэнд алга байна.`} />}
      />
      <CartBar />
    </View>
  );
}

const S = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.bg, marginHorizontal: 20, marginTop: 12, marginBottom: 4, borderRadius: R.sm, paddingHorizontal: 16, height: 52, borderWidth: 1.5, borderColor: C.brandDark },
  input: { flex: 1, fontSize: 16, color: C.text, height: '100%', outlineStyle: 'none' },
});
