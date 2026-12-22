// Нүүр: мазаалайтай толгой, том зурагтай "Онцлох", ангилал, цаасан цэс шиг жагсаалт
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useScrollToTop } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Image, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '../../../components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CartBar } from '../../../components/CartBar';
import { DishRow, FeatureCard } from '../../../components/DishRow';
import { BEAR } from '../../../data/images';
import { CONFIG } from '../../../lib/config';
import { isOpen, money } from '../../../lib/core';
import { DB, DEMO } from '../../../lib/db';
import { buildFeed, getSeen, unreadCount } from '../../../lib/notify';
import { onPush } from '../../../lib/push';
import { useStore } from '../../../lib/store';
import { C, F, T } from '../../../lib/theme';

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
  const cardW = Math.min(width - 32, 520);
  const bearW = Math.min(width - 138, 252); // жижиг утсан дээр нэртэй давхцахгүй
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
            <Image source={BEAR} style={[st.bear, { width: bearW, height: bearW * 0.816, right: -bearW * 0.17 }]} resizeMode="contain" accessibilityLabel="Эрхэс лого" />
            <View style={st.headRow}>
              <Pressable onPress={() => router.push('/search')} style={({ pressed }) => [st.ic, pressed && st.icOn]} accessibilityRole="button" accessibilityLabel="Хоол хайх">
                <Ionicons name="search" size={23} color="#fff" />
              </Pressable>
              <Pressable onPress={() => router.push('/notifications')} style={({ pressed }) => [st.ic, pressed && st.icOn]} accessibilityRole="button" accessibilityLabel={unread ? `Мэдэгдэл, ${unread} шинэ` : 'Мэдэгдэл'}>
                <Ionicons name="notifications-outline" size={23} color="#fff" />
                {unread > 0 && <View style={st.badge}><Text style={st.badgeTx}>{unread > 9 ? '9+' : unread}</Text></View>}
              </Pressable>
              <Pressable onPress={() => Linking.openURL(`tel:${S.PHONE}`)} style={({ pressed }) => [st.ic, pressed && st.icOn]} accessibilityRole="button" accessibilityLabel="Ресторан руу залгах">
                <Ionicons name="call-outline" size={22} color="#fff" />
              </Pressable>
            </View>
            <Text style={st.title}>{S.NAME}</Text>
            <Text style={st.sub}>{S.ADDRESS}</Text>
          </View>

          <View style={st.info}>
            <Text style={st.infoTx}>{open ? 'Нээлттэй' : 'Хаалттай'} {open ? `${S.CLOSE} хүртэл` : `${S.OPEN}-д нээгдэнэ`}</Text>
            <Text style={st.infoTx}>Хүргэлт {money(S.ZONES[0].fee)}</Text>
            <Text style={st.infoTx}>~{minutes} мин</Text>
          </View>

          {featured.length > 0 && (
            <FlatList
              horizontal
              data={featured}
              keyExtractor={(m) => String(m.id)}
              renderItem={({ item }) => <FeatureCard item={item} width={cardW} height={Math.round(cardW * 0.54)} />}
              showsHorizontalScrollIndicator={false}
              snapToInterval={cardW + 2}
              decelerationRate="fast"
              contentContainerStyle={{ gap: 2 }}
            />
          )}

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
                <Pressable key={s.title} onPress={() => pick(s.title)} style={({ pressed }) => [st.cat, on && st.catOn, pressed && { opacity: 0.7 }]} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={`${s.title}, ${s.data.length} хоол`}>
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

const st = StyleSheet.create({
  head: { backgroundColor: C.brandDark, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 18, minHeight: 222, overflow: 'hidden' },
  bear: { position: 'absolute', top: 8 },
  headRow: { flexDirection: 'row', alignItems: 'center', marginLeft: -11, marginBottom: 'auto' },
  ic: { width: 44, height: 44, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  icOn: { backgroundColor: 'rgba(255,255,255,0.16)' },
  badge: { position: 'absolute', top: 3, right: 1, minWidth: 18, height: 18, borderRadius: 4, paddingHorizontal: 4, backgroundColor: C.star, alignItems: 'center', justifyContent: 'center' },
  badgeTx: { color: C.brandDark, fontSize: 11, lineHeight: 15, fontWeight: '700' },
  title: { fontFamily: F.head, fontSize: 36, lineHeight: 43, color: '#fff', width: 160 },
  sub: { fontSize: 13, color: '#fff', lineHeight: 18, marginTop: 4, maxWidth: 160 },
  info: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 12, backgroundColor: C.star, paddingHorizontal: 20, paddingVertical: 11 },
  infoTx: { fontSize: 13, lineHeight: 19, fontWeight: '600', color: C.brandDark, fontVariant: ['tabular-nums'] },
  note: { marginHorizontal: 20, marginTop: 12, color: C.muted, fontSize: 13, lineHeight: 18 },
  cats: { backgroundColor: C.bg, borderBottomWidth: 1, borderBottomColor: C.line },
  catsIn: { paddingHorizontal: 20, gap: 22 },
  cat: { height: 56, justifyContent: 'center', borderBottomWidth: 4, borderBottomColor: 'transparent', paddingTop: 4 },
  catOn: { borderBottomColor: C.star },
  catTx: { fontFamily: F.head, fontSize: 18, lineHeight: 27, color: C.muted },
  catTxOn: { color: C.brandDark },
  h2Row: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 16 },
  h2: { ...T.title, color: C.brandDark },
  secCount: { fontSize: 14, color: C.muted },
  ver: { textAlign: 'center', color: C.muted, fontSize: 12, paddingVertical: 24 },
});
