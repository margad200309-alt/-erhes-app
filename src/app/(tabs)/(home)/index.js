// Нүүр: танхимын зураг, рестораны мэдээлэл, ангилал, онцлох хоол, бүтэн цэс
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useScrollToTop } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Image, Linking, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CartBar } from '../../../components/CartBar';
import { DishCard } from '../../../components/DishRow';
import { FoodImg } from '../../../components/ui';
import { dishImg, HALL, LOGO } from '../../../data/images';
import { CONFIG } from '../../../lib/config';
import { isOpen, money } from '../../../lib/core';
import { DB, DEMO } from '../../../lib/db';
import { buildFeed, getSeen, unreadCount } from '../../../lib/notify';
import { onPush } from '../../../lib/push';
import { useStore } from '../../../lib/store';
import { C, R } from '../../../lib/theme';

export default function Home() {
  const { settings: S, menu, reload, menuError } = useStore();
  const insets = useSafeAreaInsets();
  const list = useRef(null);
  const [refreshing, setRefreshing] = useState(false);

  const sections = useMemo(() => {
    const by = new Map();
    for (const m of menu) {
      if (m.active === false) continue;
      if (!by.has(m.cat)) by.set(m.cat, []);
      by.get(m.cat).push(m);
    }
    return [...by].map(([title, data]) => ({ title, data }));
  }, [menu]);
  const featured = S.FEATURED.map((id) => menu.find((m) => m.id === id)).filter(Boolean);
  const open = isOpen(S);
  const minutes = S.PREP_MIN + 10;

  useScrollToTop(list); // "Нүүр" товчийг дахин дарахад дээш гүйлгэнэ
  const openCat = (title) => router.push({ pathname: '/category/[cat]', params: { cat: title } });
  // Уншаагүй мэдэгдлийн тоо (хонхны тэмдэг дээр)
  const [unread, setUnread] = useState(0);
  const countUnread = useCallback(async () => {
    const [orders, seen] = await Promise.all([DB.myOrders().catch(() => []), getSeen()]);
    setUnread(unreadCount(buildFeed(orders, S.PHONE), seen));
  }, [S.PHONE]);
  useFocusEffect(useCallback(() => { countUnread(); }, [countUnread]));
  useEffect(() => onPush(() => countUnread()), [countUnread]);

  const onRefresh = async () => { setRefreshing(true); await reload(); setRefreshing(false); };

  const header = (
    <View>
      {/* Танхимын зураг ба дээрх товчлуурууд */}
      <View>
        <Image source={HALL} style={st.hero} resizeMode="cover" />
        <View style={[st.heroBtns, { top: insets.top + 8 }]}>
          <Pressable onPress={() => router.push('/search')} style={st.round} accessibilityLabel="Хоол хайх">
            <Ionicons name="search" size={20} color={C.text} />
          </Pressable>
          <Pressable onPress={() => router.push('/notifications')} style={st.round} accessibilityLabel={unread ? `Мэдэгдэл, ${unread} шинэ` : 'Мэдэгдэл'}>
            <Ionicons name="notifications-outline" size={20} color={C.text} />
            {unread > 0 && <View style={st.badge}><Text style={st.badgeTx}>{unread > 9 ? '9+' : unread}</Text></View>}
          </Pressable>
          <Pressable onPress={() => Linking.openURL(`tel:${S.PHONE}`)} style={st.round} accessibilityLabel="Ресторан руу залгах">
            <Ionicons name="call-outline" size={20} color={C.text} />
          </Pressable>
        </View>
        <View style={st.logo}><Image source={LOGO} style={st.logoImg} resizeMode="contain" /></View>
      </View>

      {/* Рестораны мэдээлэл */}
      <View style={st.info}>
        <Text style={st.title}>{S.NAME}</Text>
        <Text style={st.sub}>{S.ADDRESS}</Text>
        <View style={st.facts}>
          <Fact icon="time-outline" strong={open ? 'Нээлттэй' : 'Хаалттай'} color={open ? C.ok : C.danger} text={open ? `${S.CLOSE} хүртэл` : `${S.OPEN}-д нээгдэнэ`} />
          <Fact icon="bicycle-outline" strong={money(S.ZONES[0].fee)} text="хүргэлт" />
          <Fact icon="hourglass-outline" strong={`~${minutes} мин`} text="бэлэн болох" />
        </View>
        {!open && <Text style={st.note}>Одоо хаалттай ч урьдчилан цаг товлож захиалж болно.</Text>}
        {DEMO && <Text style={st.note}>Туршилтын горим: захиалга зөвхөн энэ утсан дээр хадгалагдана.</Text>}
        {menuError && <Text style={[st.note, { color: C.danger }]}>Цэсийг шинэчилж чадсангүй. Доош татаж дахин оролдоно уу.</Text>}
      </View>

      {featured.length > 0 && (
        <View style={{ paddingTop: 8, paddingBottom: 12 }}>
          <View style={st.h2Row}>
            <Ionicons name="star" size={16} color={C.star} />
            <Text style={st.h2}>Онцлох</Text>
          </View>
          <FlatList
            horizontal
            data={featured}
            keyExtractor={(m) => String(m.id)}
            renderItem={({ item }) => <DishCard item={item} />}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 20, gap: 14 }}
          />
        </View>
      )}
      <View style={[st.h2Row, { paddingTop: 10 }]}>
        <Ionicons name="restaurant" size={16} color={C.brand} />
        <Text style={st.h2}>Цэс</Text>
        <Text style={[st.secCount, { marginLeft: 'auto' }]}>{sections.length} ангилал</Text>
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <FlatList
        ref={list}
        data={sections}
        numColumns={2}
        keyExtractor={(s) => s.title}
        ListHeaderComponent={header}
        columnWrapperStyle={{ paddingHorizontal: 16, gap: 12 }}
        contentContainerStyle={{ paddingBottom: 96, gap: 12 }}
        renderItem={({ item: s }) => (
          <Pressable onPress={() => openCat(s.title)} style={({ pressed }) => [st.tile, pressed && { opacity: 0.75 }]} accessibilityRole="button" accessibilityLabel={`${s.title}, ${s.data.length} хоол`}>
            <FoodImg source={dishImg(s.data.find((m) => dishImg(m)) || s.data[0])} style={st.tileImg} iconSize={26} />
            <View style={st.tileTx}>
              <Text style={st.tileName} numberOfLines={1}>{s.title}</Text>
              <Text style={st.tileCount}>{s.data.length} хоол</Text>
            </View>
          </Pressable>
        )}
        ListFooterComponent={<Text style={st.ver}>{S.NAME} · хувилбар {S.VERSION || CONFIG.VERSION}</Text>}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      />
      <CartBar />
    </View>
  );
}

function Fact({ icon, strong, text, color = C.text }) {
  return (
    <View style={st.fact}>
      <Ionicons name={icon} size={18} color={C.brand} />
      <View style={{ flex: 1 }}>
        <Text style={[st.factStrong, { color }]}>{strong}</Text>
        <Text style={st.factTx}>{text}</Text>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  hero: { width: '100%', height: 230, backgroundColor: C.soft },
  heroBtns: { position: 'absolute', right: 16, flexDirection: 'row', gap: 10 },
  tile: { flex: 1, borderRadius: R.md, backgroundColor: C.card, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, overflow: 'hidden' },
  tileImg: { width: '100%', aspectRatio: 16 / 11 },
  tileTx: { paddingHorizontal: 12, paddingVertical: 10, gap: 2 },
  tileName: { fontSize: 15, fontWeight: '700', color: C.text },
  tileCount: { fontSize: 12, color: C.muted },
  ver: { textAlign: 'center', color: C.muted, fontSize: 12, paddingVertical: 20 },
  badge: { position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: C.danger, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff' },
  badgeTx: { color: '#fff', fontSize: 10, fontWeight: '800' },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 6, elevation: 3 },
  logo: { position: 'absolute', left: 20, bottom: -34, width: 76, height: 76, borderRadius: 38, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center',
    borderWidth: 3, borderColor: '#fff', shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 8, elevation: 4, overflow: 'hidden' },
  logoImg: { width: 70, height: 70 },
  info: { paddingHorizontal: 20, paddingTop: 46, paddingBottom: 18, gap: 4 },
  title: { fontSize: 26, fontWeight: '800', color: C.brand, letterSpacing: -0.4 },
  sub: { fontSize: 14, color: C.muted },
  facts: { flexDirection: 'row', marginTop: 14, backgroundColor: C.brandSoft, borderRadius: R.md, paddingVertical: 12 },
  fact: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10 },
  factStrong: { fontSize: 14, fontWeight: '700' },
  factTx: { fontSize: 12, color: C.muted },
  note: { marginTop: 10, color: C.muted, fontSize: 13, lineHeight: 18 },
  cats: { paddingHorizontal: 20, gap: 14, paddingBottom: 18 },
  cat: { width: 68, alignItems: 'center', gap: 6 },
  catImg: { width: 64, height: 64, borderRadius: 32 },
  catTx: { fontSize: 12, fontWeight: '600', color: C.text, textAlign: 'center', lineHeight: 15 },
  h2Row: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 20, marginBottom: 12 },
  h2: { fontSize: 20, fontWeight: '800', color: C.brand },
  secHead: { flexDirection: 'row', alignItems: 'baseline', gap: 8, backgroundColor: C.bg, paddingHorizontal: 20, paddingTop: 22, paddingBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  secTitle: { fontSize: 20, fontWeight: '800', color: C.brand },
  secCount: { fontSize: 14, color: C.muted },
});
