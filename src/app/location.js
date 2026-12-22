// Хүргэх байршил сонгох (Google Maps-ийн загвараар):
// дээр хайлт, баруун талд давхарга / ресторан / миний байршил товч, доор сонгосон цэгийн мэдээлэл.
// Улаан тэмдгийг чирэх эсвэл газрын зураг дээр дарж байршлаа заана.
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { router, Stack } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Keyboard, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../components/Text';
import MapView, { Circle, Marker, UrlTile } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn } from '../components/ui';
import { findPlaces, km, money, nearest, zoneOf } from '../lib/core';
import { useStore } from '../lib/store';
import { C, R, F } from '../lib/theme';

// Газрын зургийн давхаргууд (түлхүүр шаардахгүй). Хиймэл дагуул дээр зам, газрын нэрийг давхарлана.
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
const LAYERS = {
  sat: { name: 'Хиймэл дагуул', icon: 'earth-outline', credit: '© Esri',
    tiles: [ESRI + 'World_Imagery/MapServer/tile/{z}/{y}/{x}',
      ESRI + 'Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
      ESRI + 'Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}'] },
  map: { name: 'Энгийн', icon: 'map-outline', credit: '© OpenStreetMap',
    tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'] },
};
// Хүргэлтийн бүсийн өнгө: ойр → ногоон, дунд → шар, хол → улаан
const ZONE = [
  { fill: 'rgba(30,142,62,.10)', line: 'rgba(30,142,62,.55)', dot: '#1E8E3E' },
  { fill: 'rgba(249,171,0,.10)', line: 'rgba(214,140,0,.6)', dot: '#E8A100' },
  { fill: 'rgba(217,48,37,.07)', line: 'rgba(217,48,37,.5)', dot: '#D93025' },
];
const PIN = '#EA4335';

export default function PickLocation() {
  const { settings: S, spot, setSpot } = useStore();
  const insets = useSafeAreaInsets();
  const map = useRef(null);
  const start = spot ? [spot.lat, spot.lng] : S.CENTER;
  const [pt, setPt] = useState(start);
  const [q, setQ] = useState('');
  const [focused, setFocused] = useState(false);
  const [locating, setLocating] = useState(false);
  const [layer, setLayer] = useState('sat');
  const [layersOpen, setLayersOpen] = useState(false);
  const [sheetH, setSheetH] = useState(250); // доод хуудасны өндөр: товчнуудыг яг дээр нь байрлуулна
  const [shopReady, setShopReady] = useState(false); // Android: тусгай тэмдгийг зурсны дараа дахин зурахгүй

  const dist = km(S.CENTER, pt);
  const z = zoneOf(S, dist);
  const near = nearest(pt[0], pt[1]);
  const label = near ? `${near.l[0]}-ийн ойролцоо` : 'Газрын зураг дээр сонгосон цэг';
  const places = findPlaces(q);
  // Бэлтгэх + замын хугацаа (захиалгын явцын тооцоотой ижил)
  const minutes = z >= 0 ? S.PREP_MIN + Math.round((dist / S.SPEED_KMH) * 60) + 5 : null;

  useEffect(() => { const t = setTimeout(() => setShopReady(true), 800); return () => clearTimeout(t); }, []);

  const moveTo = (lat, lng, zoom = 0.006) => {
    setPt([lat, lng]);
    map.current?.animateToRegion({ latitude: lat, longitude: lng, latitudeDelta: zoom, longitudeDelta: zoom }, 450);
  };

  // quiet=true: дэлгэц нээгдэхэд автоматаар оролдоно, амжилтгүй бол чимээгүй өнгөрнө
  const useMine = async (quiet = false) => {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        if (!quiet) Alert.alert('Байршил ашиглах зөвшөөрөл өгөөгүй байна', 'Газрын зураг дээр дарж эсвэл улаан тэмдгийг чирж байршлаа сонгоно уу.');
        return;
      }
      const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      moveTo(p.coords.latitude, p.coords.longitude);
    } catch {
      if (!quiet) Alert.alert('Байршил олдсонгүй', 'Газрын зургаас гараар сонгоно уу.');
    } finally {
      setLocating(false);
    }
  };

  // Өмнө сонгосон цэг байхгүй бол эхлээд хэрэглэгчийн байршлыг олно
  useEffect(() => {
    if (!spot) useMine(true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const fromEvent = (e) => {
    const c = e.nativeEvent.coordinate;
    if (c) setPt([c.latitude, c.longitude]);
    setLayersOpen(false);
    Keyboard.dismiss();
  };

  const showShop = () => map.current?.animateToRegion({ latitude: S.CENTER[0], longitude: S.CENTER[1], latitudeDelta: 0.03, longitudeDelta: 0.03 }, 450);

  const confirm = () => {
    setSpot({ lat: pt[0], lng: pt[1], label });
    router.back();
  };

  const L = LAYERS[layer];
  const top = insets.top + 8;

  return (
    <View style={{ flex: 1, backgroundColor: '#E8EAED' }}>
      <Stack.Screen options={{ headerShown: false }} />
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        initialRegion={{ latitude: start[0], longitude: start[1], latitudeDelta: 0.02, longitudeDelta: 0.02 }}
        onPress={fromEvent}
        showsUserLocation
        showsMyLocationButton={false}
        showsCompass={false}
        toolbarEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        mapType={Platform.OS === 'android' ? 'none' : 'standard'}
        mapPadding={{ top: top + 56, right: 0, bottom: sheetH, left: 0 }}
      >
        {/* Apple/Google-ийн суурь зурагт Даланзадгадын гудамж дутуу тул нээлттэй газрын зургийг ашиглана */}
        {L.tiles.map((t, i) => (
          <UrlTile key={layer + i} urlTemplate={t} maximumZ={20} maximumNativeZ={layer === 'sat' ? 18 : 19} shouldReplaceMapContent={i === 0} tileCacheMaxAge={604800} />
        ))}
        {[...S.ZONES].map((zn, i) => ({ zn, i })).reverse().map(({ zn, i }) => (
          <Circle key={zn.km} center={{ latitude: S.CENTER[0], longitude: S.CENTER[1] }} radius={zn.km * 1000}
            fillColor={(ZONE[i] || ZONE[2]).fill} strokeColor={(ZONE[i] || ZONE[2]).line} strokeWidth={1.5} zIndex={5} />
        ))}
        {/* Ресторан: цэнхэр дугуй тэмдэг + нэр */}
        <Marker coordinate={{ latitude: S.CENTER[0], longitude: S.CENTER[1] }} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={!shopReady} zIndex={10} onPress={showShop}>
          <View style={st.shopWrap}>
            <View style={st.shop}><Ionicons name="restaurant" size={15} color="#fff" /></View>
            <Text style={st.shopName} numberOfLines={1}>{S.NAME.replace(' ресторан', '')}</Text>
          </View>
        </Marker>
        {/* Хүргэх цэг (Google-ийн улаан тэмдэг): чирж эсвэл газрын зураг дээр дарж байрлуулна */}
        <Marker draggable coordinate={{ latitude: pt[0], longitude: pt[1] }} onDragEnd={fromEvent} pinColor={PIN} zIndex={20} title="Хүргэх цэг" />
      </MapView>

      {/* Дээд хэсэг: буцах + хайлт */}
      <View style={[st.topWrap, { top }]}>
        <View style={st.search}>
          <Pressable onPress={() => (focused ? (Keyboard.dismiss(), setQ('')) : router.back())} hitSlop={10} accessibilityLabel="Буцах">
            <Ionicons name="arrow-back" size={22} color={C.text} />
          </Pressable>
          <TextInput
            value={q}
            onChangeText={setQ}
            onFocus={() => { setFocused(true); setLayersOpen(false); }}
            onBlur={() => setFocused(false)}
            placeholder="Газар хайх: сургууль, дэлгүүр, байр…"
            placeholderTextColor={C.muted}
            style={st.input}
            returnKeyType="search"
          />
          {q ? (
            <Pressable onPress={() => setQ('')} hitSlop={8} accessibilityLabel="Цэвэрлэх"><Ionicons name="close" size={22} color={C.muted} /></Pressable>
          ) : (
            <Ionicons name="search" size={20} color={C.muted} />
          )}
        </View>
        {places.length > 0 && (
          <View style={st.results}>
            {places.map((l, i) => (
              <Pressable key={l[0] + l[3]} style={({ pressed }) => [st.res, i === places.length - 1 && { borderBottomWidth: 0 }, pressed && { backgroundColor: C.soft }]}
                onPress={() => { setQ(''); Keyboard.dismiss(); moveTo(l[3], l[4], 0.004); }} accessibilityRole="button" accessibilityLabel={l[0]}>
                <View style={st.resIc}><Ionicons name="location-sharp" size={16} color={C.muted} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={st.resName} numberOfLines={1}>{l[0]}</Text>
                  <Text style={st.resSub} numberOfLines={1}>{l[1]} · {km(S.CENTER, [l[3], l[4]]).toFixed(1)} км</Text>
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </View>

      {/* Баруун талын товчнууд */}
      {places.length === 0 && <View style={[st.side, { top: top + 66 }]}>
        <Pressable onPress={() => setLayersOpen((v) => !v)} style={[st.fab, layersOpen && { backgroundColor: C.brandSoft }]} accessibilityLabel="Газрын зургийн төрөл">
          <Ionicons name="layers" size={22} color={layersOpen ? C.brand : C.text} />
        </Pressable>
        {layersOpen && (
          <View style={st.layers}>
            <Text style={st.layersTitle}>Газрын зургийн төрөл</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {Object.entries(LAYERS).map(([k, v]) => {
                const on = k === layer;
                return (
                  <Pressable key={k} onPress={() => { setLayer(k); setLayersOpen(false); }} style={st.layerOpt} accessibilityState={{ selected: on }}>
                    <View style={[st.layerIc, on && { borderColor: C.brand, backgroundColor: C.brandSoft }]}>
                      <Ionicons name={v.icon} size={24} color={on ? C.brand : C.muted} />
                    </View>
                    <Text style={[st.layerTx, on && { color: C.brand, fontWeight: '700' }]}>{v.name}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
      </View>}

      <View style={[st.sideBottom, { bottom: sheetH + 12 }]}>
        <Pressable onPress={showShop} style={st.fab} accessibilityLabel="Ресторан харах">
          <Ionicons name="restaurant-outline" size={20} color={C.text} />
        </Pressable>
        <Pressable onPress={() => useMine()} style={st.fab} accessibilityLabel="Миний байршил">
          <Ionicons name={locating ? 'hourglass-outline' : 'locate'} size={22} color={C.brand} />
        </Pressable>
      </View>

      <Text style={[st.credit, { bottom: sheetH + 4 }]}>{L.credit}</Text>

      {/* Доод мэдээллийн хуудас */}
      <View style={[st.sheet, { paddingBottom: insets.bottom + 14 }]} onLayout={(e) => setSheetH(Math.round(e.nativeEvent.layout.height))}>
        <View style={st.grab} />
        <View style={st.placeRow}>
          <View style={[st.placeIc, z < 0 && { backgroundColor: C.dangerSoft }]}>
            <Ionicons name="location-sharp" size={22} color={PIN} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={st.place} numberOfLines={2}>{label}</Text>
            <Text style={st.meta}>
              Ресторанаас {dist.toFixed(1)} км{minutes ? ` · ~${minutes} мин` : ''}
            </Text>
          </View>
          {z >= 0 && <View style={st.fee}><Text style={st.feeTx}>{money(S.ZONES[z].fee)}</Text></View>}
        </View>

        {/* Бүсүүд: аль бүсэд байгааг тодруулна */}
        <View style={st.zones}>
          {S.ZONES.map((zn, i) => (
            <View key={zn.km} style={[st.zone, i === z && { backgroundColor: C.soft }]}>
              <View style={[st.zoneDot, { backgroundColor: (ZONE[i] || ZONE[2]).dot }]} />
              <Text style={[st.zoneTx, i === z && { color: C.text, fontWeight: '700' }]}>{zn.km} км · {money(zn.fee)}</Text>
            </View>
          ))}
        </View>

        {z < 0 ? (
          <Text style={st.out}>Энэ цэг хүргэлтийн бүсээс гадуур байна. Бүс доторх цэг сонгох эсвэл "Очиж авах"-ыг ашиглана уу.</Text>
        ) : (
          <Text style={st.hint}><Ionicons name="hand-left-outline" size={13} color={C.muted} /> Улаан тэмдгийг удаан дараад чирэх эсвэл газрын зураг дээр дарна уу.</Text>
        )}
        <Btn title="Энэ байршлыг сонгох" icon="checkmark" onPress={confirm} disabled={z < 0} />
      </View>
    </View>
  );
}

const shadow = { shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 4 };

const st = StyleSheet.create({
  topWrap: { position: 'absolute', left: 12, right: 12, gap: 6 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: 4, paddingHorizontal: 16, height: 52, ...shadow },
  input: { flex: 1, fontSize: 16, color: C.text, height: '100%' },
  results: { backgroundColor: '#fff', borderRadius: 4, overflow: 'hidden', ...shadow },
  res: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  resIc: { width: 32, height: 32, borderRadius: 4, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  resName: { fontSize: 15, fontWeight: '600', color: C.text },
  resSub: { fontSize: 13, color: C.muted },
  side: { position: 'absolute', right: 12, alignItems: 'flex-end', gap: 8 },
  sideBottom: { position: 'absolute', right: 12, gap: 10 },
  fab: { width: 44, height: 44, borderRadius: 4, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', ...shadow },
  layers: { backgroundColor: '#fff', borderRadius: 4, padding: 14, gap: 10, ...shadow },
  layersTitle: { fontSize: 14, fontWeight: '700', color: C.text },
  layerOpt: { alignItems: 'center', gap: 6, width: 78 },
  layerIc: { width: 56, height: 56, borderRadius: 4, borderWidth: 2, borderColor: C.line, alignItems: 'center', justifyContent: 'center', backgroundColor: C.soft },
  layerTx: { fontSize: 12, color: C.text, textAlign: 'center' },
  credit: { position: 'absolute', left: 8, fontSize: 10, color: C.text, backgroundColor: 'rgba(255,255,255,.75)', paddingHorizontal: 4, borderRadius: 3 },
  shopWrap: { alignItems: 'center' },
  shop: { width: 30, height: 30, borderRadius: 15, backgroundColor: C.brand, borderWidth: 2.5, borderColor: '#fff', alignItems: 'center', justifyContent: 'center', ...shadow },
  shopName: { marginTop: 2, fontSize: 12, fontWeight: '800', color: C.brand, textShadowColor: '#fff', textShadowRadius: 3, maxWidth: 120 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#fff', borderTopLeftRadius: 0, borderTopRightRadius: 0, paddingHorizontal: 18, paddingTop: 8, gap: 12,
    shadowColor: C.brandDark, shadowOpacity: 0.15, shadowRadius: 16, shadowOffset: { width: 0, height: -4 }, elevation: 12 },
  grab: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: '#C9CED6', marginBottom: 2 },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  placeIc: { width: 42, height: 42, borderRadius: 4, backgroundColor: C.dangerSoft, alignItems: 'center', justifyContent: 'center' },
  place: { fontFamily: F.head, fontSize: 22, lineHeight: 31, color: C.text },
  meta: { fontSize: 14, color: C.muted },
  fee: { backgroundColor: C.okSoft, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 4 },
  feeTx: { color: C.ok, fontWeight: '800', fontSize: 15 },
  zones: { flexDirection: 'row', gap: 6 },
  zone: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 6, borderRadius: R.sm },
  zoneDot: { width: 8, height: 8, borderRadius: 4 },
  zoneTx: { fontSize: 12, color: C.muted },
  hint: { fontSize: 13, color: C.muted },
  out: { fontSize: 14, color: C.danger, fontWeight: '600', lineHeight: 20 },
});
