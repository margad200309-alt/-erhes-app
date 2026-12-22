// Хүргэх байршил сонгох — хөтөч (web) хувилбар.
// react-native-maps хөтөч дээр ажилладаггүй тул Leaflet газрын зургийг ашиглана (админ самбартай ижил).
// Харагдах байдал, ажиллагаа нь утасны location.js-тэй адилхан.
import { Ionicons } from '@expo/vector-icons';
import { router, Stack } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn } from '../components/ui';
import { findPlaces, km, money, nearest, zoneOf } from '../lib/core';
import { useStore } from '../lib/store';
import { C, R, F } from '../lib/theme';

const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
const LAYERS = {
  sat: { name: 'Хиймэл дагуул', icon: 'earth-outline', credit: '© Esri',
    tiles: [ESRI + 'World_Imagery/MapServer/tile/{z}/{y}/{x}',
      ESRI + 'Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
      ESRI + 'Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}'] },
  map: { name: 'Энгийн', icon: 'map-outline', credit: '© OpenStreetMap',
    tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'] },
};
const ZONE = [
  { fill: 'rgba(30,142,62,.10)', line: 'rgba(30,142,62,.55)', dot: '#1E8E3E' },
  { fill: 'rgba(249,171,0,.10)', line: 'rgba(214,140,0,.6)', dot: '#E8A100' },
  { fill: 'rgba(217,48,37,.07)', line: 'rgba(217,48,37,.5)', dot: '#D93025' },
];
const PIN = '#EA4335';

// Leaflet-ийг нэг л удаа ачаална (админ самбартай ижил CDN, хувилбар)
const LEAFLET = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/';
let leafletP;
function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (leafletP) return leafletP;
  leafletP = new Promise((ok, fail) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet'; css.href = LEAFLET + 'leaflet.min.css';
    document.head.appendChild(css);
    const js = document.createElement('script');
    js.src = LEAFLET + 'leaflet.min.js';
    js.onload = () => ok(window.L);
    js.onerror = () => { leafletP = null; fail(new Error('leaflet')); };
    document.head.appendChild(js);
  });
  return leafletP;
}

const pinIcon = (L) => L.divIcon({ className: '', iconSize: [30, 42], iconAnchor: [15, 41],
  html: `<svg width="30" height="42" viewBox="0 0 30 42"><path d="M15 1C7.3 1 1 7.2 1 14.9 1 25.3 15 41 15 41s14-15.7 14-26.1C29 7.2 22.7 1 15 1z" fill="${PIN}" stroke="#B3261E" stroke-width="1.5"/><circle cx="15" cy="15" r="5.2" fill="#7A0F0A"/></svg>` });
const shopIcon = (L, name) => L.divIcon({ className: '', iconSize: [120, 48], iconAnchor: [60, 15],
  html: `<div style="display:flex;flex-direction:column;align-items:center;font-family:inherit">
    <div style="width:30px;height:30px;border-radius:15px;background:${C.brand};border:2.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.25);display:flex;align-items:center;justify-content:center">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="#fff"><path d="M8 2v7a2 2 0 0 1-1.5 1.94V22h-2V10.94A2 2 0 0 1 3 9V2h1.5v6h1V2h1v6h1V2H8zm9 0c-2.2 0-4 2.4-4 6v5h2.5v9h2V2h-.5z"/></svg></div>
    <div style="margin-top:2px;font-size:12px;font-weight:800;color:${C.brand};text-shadow:0 0 3px #fff,0 0 3px #fff;white-space:nowrap">${name}</div></div>` });

export default function PickLocationWeb() {
  const { settings: S, spot, setSpot } = useStore();
  const insets = useSafeAreaInsets();
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/checkout'));
  const box = useRef(null);
  const map = useRef(null);
  const tiles = useRef(null);
  const pin = useRef(null);
  const start = spot ? [spot.lat, spot.lng] : S.CENTER;
  const [pt, setPt] = useState(start);
  const [q, setQ] = useState('');
  const [focused, setFocused] = useState(false);
  const [locating, setLocating] = useState(false);
  const [layer, setLayer] = useState('sat');
  const [layersOpen, setLayersOpen] = useState(false);
  const [sheetH, setSheetH] = useState(250);
  const [failed, setFailed] = useState(false);

  const dist = km(S.CENTER, pt);
  const z = zoneOf(S, dist);
  const near = nearest(pt[0], pt[1]);
  const label = near ? `${near.l[0]}-ийн ойролцоо` : 'Газрын зураг дээр сонгосон цэг';
  const places = findPlaces(q);
  const minutes = z >= 0 ? S.PREP_MIN + Math.round((dist / S.SPEED_KMH) * 60) + 5 : null;

  // Газрын зургийг үүсгэх
  useEffect(() => {
    let alive = true;
    loadLeaflet().then((L) => {
      if (!alive || !box.current || map.current) return;
      const m = L.map(box.current, { zoomControl: false, attributionControl: false, minZoom: 12, maxZoom: 19 }).setView(start, spot ? 17 : 15);
      map.current = m;
      [...S.ZONES].map((zn, i) => ({ zn, i })).reverse().forEach(({ zn, i }) => {
        const c = ZONE[i] || ZONE[2];
        L.circle(S.CENTER, { radius: zn.km * 1000, color: c.line, weight: 1.5, fillColor: c.fill, fillOpacity: 1, interactive: false }).addTo(m);
      });
      L.marker(S.CENTER, { icon: shopIcon(L, S.NAME.replace(' ресторан', '')), zIndexOffset: 100 }).addTo(m)
        .on('click', () => m.flyTo(S.CENTER, 15, { duration: 0.45 }));
      pin.current = L.marker(start, { icon: pinIcon(L), draggable: true, zIndexOffset: 200, title: 'Хүргэх цэг' }).addTo(m)
        .on('dragend', (e) => { const p = e.target.getLatLng(); setPt([p.lat, p.lng]); });
      m.on('click', (e) => { setPt([e.latlng.lat, e.latlng.lng]); setLayersOpen(false); Keyboard.dismiss(); });
      setLayer((l) => l); // давхаргыг доорх effect зурна
      setTimeout(() => m.invalidateSize(), 50);
      drawTiles('sat');
    }).catch(() => alive && setFailed(true));
    const onResize = () => map.current && map.current.invalidateSize();
    window.addEventListener('resize', onResize);
    return () => { alive = false; window.removeEventListener('resize', onResize); if (map.current) { map.current.remove(); map.current = null; } };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const drawTiles = (k) => {
    const L = window.L, m = map.current;
    if (!L || !m) return;
    if (tiles.current) tiles.current.remove();
    tiles.current = L.layerGroup(LAYERS[k].tiles.map((t) => L.tileLayer(t, { maxZoom: 19, maxNativeZoom: k === 'sat' ? 18 : 19 }))).addTo(m);
  };
  useEffect(() => { drawTiles(layer); }, [layer]); // eslint-disable-line react-hooks/exhaustive-deps

  // Улаан тэмдгийг сонгосон цэг рүү зөөнө
  useEffect(() => { if (pin.current) pin.current.setLatLng(pt); }, [pt]);

  const moveTo = (lat, lng, zoom = 17) => {
    setPt([lat, lng]);
    map.current?.flyTo([lat, lng], zoom, { duration: 0.45 });
  };

  const useMine = (quiet = false) => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { setLocating(false); moveTo(p.coords.latitude, p.coords.longitude); },
      () => { setLocating(false); if (!quiet) window.alert('Байршил олдсонгүй. Газрын зураг дээр дарж эсвэл улаан тэмдгийг чирж байршлаа сонгоно уу.'); },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };
  useEffect(() => { if (!spot) useMine(true); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const showShop = () => map.current?.flyTo(S.CENTER, 15, { duration: 0.45 });

  const confirm = () => {
    setSpot({ lat: pt[0], lng: pt[1], label });
    leave();
  };

  const L = LAYERS[layer];
  const top = insets.top + 8;

  return (
    <View style={{ flex: 1, backgroundColor: '#E8EAED' }}>
      <Stack.Screen options={{ headerShown: false }} />
      <View ref={box} style={[StyleSheet.absoluteFill, { bottom: sheetH - 20, zIndex: 0 }]} />
      {failed && (
        <View style={st.fail}>
          <Ionicons name="cloud-offline-outline" size={28} color={C.muted} />
          <Text style={st.failTx}>Газрын зураг ачаалж чадсангүй. Интернэтээ шалгаад дахин нээнэ үү, эсвэл дээрх хайлтаас газраа сонгоно уу.</Text>
        </View>
      )}

      {/* Дээд хэсэг: буцах + хайлт */}
      <View style={[st.topWrap, { top }]}>
        <View style={st.search}>
          <Pressable onPress={() => (focused ? (Keyboard.dismiss(), setQ('')) : leave())} hitSlop={10} accessibilityLabel="Буцах">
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
                onPress={() => { setQ(''); Keyboard.dismiss(); moveTo(l[3], l[4], 18); }} accessibilityRole="button" accessibilityLabel={l[0]}>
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
          <Text style={st.hint}><Ionicons name="hand-left-outline" size={13} color={C.muted} /> Улаан тэмдгийг чирэх эсвэл газрын зураг дээр дарна уу.</Text>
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
  fail: { position: 'absolute', top: 140, left: 24, right: 24, alignItems: 'center', gap: 8, backgroundColor: '#fff', borderRadius: R.md, padding: 16 },
  failTx: { textAlign: 'center', color: C.muted, lineHeight: 20 },
  out: { fontSize: 14, color: C.danger, fontWeight: '600', lineHeight: 20 },
});
