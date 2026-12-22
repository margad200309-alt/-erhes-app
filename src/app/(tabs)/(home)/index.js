// Нүүр: хөх толгой, алтан "Онцлох" самбар, дугуй зурагтай ангилал, сонгосон ангиллын хоолнууд
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useScrollToTop } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Image, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CartBar } from '../../../components/CartBar';
import { DishRow, FeatureCard } from '../../../components/DishRow';
import { FoodImg } from '../../../components/ui';
import { dishImg, HALL, LOGO } from '../../../data/images';
import { CONFIG } from '../../../lib/config';
import { isOpen, money } from '../../../lib/core';
import { DB, DEMO } from '../../../lib/db';
import { buildFeed, getSeen, unreadCount } from '../../../lib/notify';
import { onPush } from '../../../lib/push';
import { useStore } from '../../../lib/store';
import { C, R, T } from '../../../lib/theme';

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
  // Сонгосон ангилал: эхэндээ эхний онцлох хоолны ангилал
  const [picked, setPicked] = useState(null);
  const cur = sections.find((s) => s.title === (picked || featured[0]?.cat)) || sections[0];
  const y = useRef(0);
  const catsY = useRef(0);
  const pick = (title) => {
    setPicked(title);
    // Доош гүйлгэсэн үед шинэ ангиллын эхнээс харуулна
    if (y.current > catsY.current) list.current?.scrollTo({ y: catsY.current, animated: false });
  };
  const { width } = useWindowDimensions();
  const cardW = Math.min(width - 40, 420);
  // Уншаагүй мэдэгдлийн тоо (хонхны тэмдэг дээр)
  const [unread, setUnread] = useState(0);
  const countUnread = useCallback(async () => {
    const [orders, seen] = await Promise.all([DB.myOrders().catch(() => []), getSeen()]);
    setUnread(unreadCount(buildFeed(orders, S.PHONE), seen));
  }, [S.PHONE]);
  useFocusEffect(useCallback(() => { countUnread(); }, [countUnread]));
  useEffect(() => onPush(() => countUnread()), [countUnread]);

  const onRefresh = async () => { setRefreshing(true); await reload(); setRefreshing(false); };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {/* Утасны цагны мөрийн ард хөх өнгө */}
      <View style={{ height: insets.top, backgroundColor: C.brandDark }} />
      <ScrollView
        ref={list}
        stickyHeaderIndices={[1]}
        onScroll={(e) => { y.current = e.nativeEvent.contentOffset.y; }}
        scrollEventThrottle={32}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 96 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.star} />}
      >
        <View onLayout={(e) => { catsY.current = e.nativeEvent.layout.height; }}>
          <View style={st.head}>
            <Image source={HALL} style={st.hall} resizeMode="cover" />
            <View style={st.headRow}>
              <Image source={LOGO} style={st.logo} resizeMode="contain" accessibilityLabel="Эрхэс лого" />
              <View style={{ flex: 1 }} />
              <Pressable onPress={() => router.push('/search')} style={({ pressed }) => [st.round, pressed && st.roundOn]} accessibilityRole="button" accessibilityLabel="Хоол хайх">
                <Ionicons name="search" size={20} color="#fff" />
              </Pressable>
              <Pressable onPress={() => router.push('/notifications')} style={({ pressed }) => [st.round, pressed && st.roundOn]} accessibilityRole="button" accessibilityLabel={unread ? `Мэдэгдэл, ${unread} шинэ` : 'Мэдэгдэл'}>
                <Ionicons name="notifications-outline" size={20} color="#fff" />
                {unread > 0 && <View style={st.badge}><Text style={st.badgeTx}>{unread > 9 ? '9+' : unread}</Text></View>}
              </Pressable>
              <Pressable onPress={() => Linking.openURL(`tel:${S.PHONE}`)} style={({ pressed }) => [st.round, pressed && st.roundOn]} accessibilityRole="button" accessibilityLabel="Ресторан руу залгах">
                <Ionicons name="call-outline" size={20} color="#fff" />
              </Pressable>
            </View>
            <Text style={st.title}>{S.NAME}</Text>
            <Text style={st.sub}>{S.ADDRESS}</Text>
            <View style={st.facts}>
              <View style={[st.dot, { backgroundColor: open ? '#5FD08D' : '#FF8A7A' }]} />
              <Text style={st.factStrong}>{open ? 'Нээлттэй' : 'Хаалттай'}</Text>
              <Text style={st.factTx}>{open ? `${S.CLOSE} хүртэл` : `${S.OPEN}-д нээгдэнэ`}</Text>
            </View>
          </View>

          {featured.length > 0 && (
            <View style={st.featWrap}>
              <FlatList
                horizontal
                data={featured}
                keyExtractor={(m) => String(m.id)}
                renderItem={({ item, index }) => <FeatureCard item={item} width={cardW} alt={index % 2 === 1} />}
                showsHorizontalScrollIndicator={false}
                snapToInterval={cardW + 12}
                decelerationRate="fast"
                contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}
              />
            </View>
          )}

          <View style={st.info}>
            <Fact icon="bicycle" strong={money(S.ZONES[0].fee)} text="хүргэлт" />
            <View style={st.factLine} />
            <Fact icon="time" strong={`~${minutes} мин`} text="бэлэн болох" />
          </View>
          {!open && <Text style={st.note}>Одоо хаалттай ч урьдчилан цаг товлож захиалж болно.</Text>}
          {DEMO && <Text style={st.note}>Туршилтын горим: захиалга зөвхөн энэ утсан дээр хадгалагдана.</Text>}
          {menuError && <Text onPress={reload} accessibilityRole="button" style={[st.note, { color: C.danger }]}>Цэсийг шинэчилж чадсангүй. Энд дарж дахин оролдоно уу.</Text>}
        </View>

        {/* Ангилал: гүйлгэхэд дээр наалдаж үлдэнэ */}
        <View style={st.cats}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.catsIn}>
            {sections.map((s) => {
              const on = s.title === cur?.title;
              return (
                <Pressable key={s.title} onPress={() => pick(s.title)} style={({ pressed }) => [st.cat, pressed && { opacity: 0.8 }]} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={`${s.title}, ${s.data.length} хоол`}>
                  <View style={[st.ring, on && st.ringOn]}>
                    <FoodImg source={dishImg(s.data.find((m) => dishImg(m)) || s.data[0])} style={st.catImg} iconSize={22} />
                  </View>
                  <Text style={[st.catTx, on && st.catTxOn]} numberOfLines={1}>{s.title}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <View>
          <View style={st.h2Row}>
            <Text style={st.h2}>{cur?.title || 'Цэс'}</Text>
            <Text style={st.secCount}>{cur?.data.length || 0} хоол</Text>
          </View>
          {(cur?.data || []).map((m, i) => <DishRow key={m.id} item={m} last={i === cur.data.length - 1} />)}
          <Text style={st.ver}>{S.NAME} · хувилбар {S.VERSION || CONFIG.VERSION}</Text>
        </View>
      </ScrollView>
      <CartBar />
    </View>
  );
}

function Fact({ icon, strong, text }) {
  return (
    <View style={st.fact}>
      <View style={st.factIc}><Ionicons name={icon} size={18} color={C.goldInk} /></View>
      <View>
        <Text style={st.infoStrong}>{strong}</Text>
        <Text style={st.infoTx}>{text}</Text>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  head: { backgroundColor: C.brandDark, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 124, overflow: 'hidden' },
  hall: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100%', opacity: 0.2 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 60, height: 60, borderRadius: 30, backgroundColor: '#fff', borderWidth: 2, borderColor: C.star },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  roundOn: { backgroundColor: 'rgba(255,255,255,0.28)' },
  badge: { position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: C.star, alignItems: 'center', justifyContent: 'center' },
  badgeTx: { color: C.brandDark, fontSize: 10, fontWeight: '800' },
  title: { ...T.display, fontSize: 30, lineHeight: 36, color: '#fff', marginTop: 16 },
  sub: { fontSize: 14, color: 'rgba(255,255,255,0.76)', lineHeight: 20, marginTop: 2 },
  facts: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  factStrong: { fontSize: 14, fontWeight: '700', color: '#fff' },
  factTx: { fontSize: 14, color: 'rgba(255,255,255,0.76)' },
  featWrap: { marginTop: -104 }, // самбарын дээд тал хөх толгой дээр давхцана
  info: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 20, marginTop: 16, backgroundColor: C.sand, borderRadius: R.lg, paddingVertical: 12 },
  fact: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 },
  factIc: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  factLine: { width: 1, height: 28, backgroundColor: C.sandLine },
  infoStrong: { fontSize: 16, fontWeight: '800', color: C.brandDark, fontVariant: ['tabular-nums'] },
  infoTx: { fontSize: 12, color: C.muted, lineHeight: 16 },
  note: { marginHorizontal: 20, marginTop: 10, color: C.muted, fontSize: 13, lineHeight: 18 },
  cats: { backgroundColor: C.bg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  catsIn: { paddingHorizontal: 14, paddingTop: 14, paddingBottom: 10, gap: 4 },
  cat: { width: 84, alignItems: 'center', gap: 6 },
  ring: { padding: 3, borderRadius: 38, borderWidth: 3, borderColor: 'transparent' },
  ringOn: { borderColor: C.star },
  catImg: { width: 62, height: 62, borderRadius: 31 },
  catTx: { fontSize: 12, fontWeight: '600', color: C.muted, letterSpacing: -0.2 },
  catTxOn: { color: C.brandDark, fontWeight: '800' },
  h2Row: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 18, paddingBottom: 6 },
  h2: { ...T.title, fontSize: 24, color: C.brandDark },
  secCount: { fontSize: 14, color: C.muted },
  ver: { textAlign: 'center', color: C.muted, fontSize: 12, paddingVertical: 24 },
});
