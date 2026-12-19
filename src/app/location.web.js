// Хүргэх байршил — хөтөч (web) хувилбар. react-native-maps хөтөч дээр ажилладаггүй тул
// ойролцоох нэртэй газраас сонгоно. Утсан дээр location.js (газрын зураг) ажиллана.
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { findPlaces, km, money, zoneOf } from '../lib/core';
import { LANDMARKS } from '../data/landmarks';
import { useStore } from '../lib/store';
import { C, R } from '../lib/theme';

export default function PickLocationWeb() {
  const { settings: S, setSpot } = useStore();
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const src = q.trim().length >= 2 ? findPlaces(q) : LANDMARKS;
    return src
      .map((l) => ({ l, d: km(S.CENTER, [l[3], l[4]]) }))
      .sort((a, b) => (q ? 0 : a.d - b.d));
  }, [q, S]);

  const pick = ({ l }) => {
    setSpot({ lat: l[3], lng: l[4], label: `${l[0]}-ийн ойролцоо` });
    router.back();
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Text style={st.note}>Утасны апп дээр газрын зургаас яг байршлаа сонгоно. Энд ойролцоох газраа сонгоно уу.</Text>
      <View style={st.search}>
        <Ionicons name="search" size={18} color={C.muted} />
        <TextInput value={q} onChangeText={setQ} placeholder="Сургууль, дэлгүүр, байгууллага…" placeholderTextColor={C.muted} style={st.input} />
      </View>
      <FlatList
        data={list}
        keyExtractor={(x) => x.l[0] + x.l[3]}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, gap: 8 }}
        renderItem={({ item }) => {
          const z = zoneOf(S, item.d);
          return (
            <Pressable onPress={() => z >= 0 && pick(item)} disabled={z < 0} style={[st.row, z < 0 && { opacity: 0.5 }]} accessibilityRole="button" accessibilityState={{ disabled: z < 0 }}>
              <Ionicons name="location-outline" size={20} color={C.brand} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '700', color: C.text }}>{item.l[0]}</Text>
                <Text style={{ color: C.muted, fontSize: 13 }}>{item.l[1]} · {item.d.toFixed(1)} км</Text>
              </View>
              <Text style={{ fontWeight: '700', color: z >= 0 ? C.brand : C.danger }}>{z >= 0 ? money(S.ZONES[z].fee) : 'Бүсээс гадуур'}</Text>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const st = StyleSheet.create({
  note: { margin: 16, marginBottom: 0, padding: 12, borderRadius: R.sm, backgroundColor: C.brandSoft, color: C.brand, lineHeight: 20 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.card, margin: 16, borderRadius: R.md, paddingHorizontal: 14, height: 48, borderWidth: 1, borderColor: C.line },
  input: { flex: 1, fontSize: 16, color: C.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: R.md, padding: 14 },
});
