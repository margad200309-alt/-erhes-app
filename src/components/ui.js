// Дахин ашиглагдах жижиг бүрэлдэхүүнүүд
import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { money } from '../lib/core';
import { C, R, SH, T } from '../lib/theme';

export function Btn({ title, onPress, kind = 'primary', icon, disabled, loading, style, small, right }) {
  const k = S[kind] || S.primary;
  const off = disabled && !loading; // идэвхгүй: саарал дэвсгэр (ачаалж байхад брэнд өнгө хэвээр)
  const tx = off ? C.muted : k.txt.color;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      style={({ pressed }) => [S.btn, small && S.btnSm, k.box, pressed && [k.pressed, S.btnPressed], off && S.btnOff, loading && { opacity: 0.9 }, style]}
    >
      {loading ? <ActivityIndicator color={k.txt.color} /> : (
        <>
          {icon && <Ionicons name={icon} size={small ? 16 : 18} color={tx} />}
          <Text style={[S.btnTx, small && { fontSize: 14 }, k.txt, { color: tx }]}>{title}</Text>
          {right ? <Text style={[S.btnTx, k.txt, { color: tx, marginLeft: 'auto', fontVariant: ['tabular-nums'] }]}>{right}</Text> : null}
        </>
      )}
    </Pressable>
  );
}

// Хоолны зураг: source нь require(...) эсвэл { uri }. Ачаалагдахгүй бол саарал дэвсгэр.
export function FoodImg({ source, style, iconSize = 26 }) {
  const [bad, setBad] = useState(false);
  return (
    <View style={[S.imgBox, style]}>
      {!source || bad ? (
        <Ionicons name="restaurant-outline" size={iconSize} color={C.muted} style={{ opacity: 0.5 }} />
      ) : (
        <Image source={source} style={S.fill} resizeMode="cover" onError={() => setBad(true)} />
      )}
    </View>
  );
}

export function Stepper({ qty, onChange, min = 0, big }) {
  const s = big ? 44 : 34;
  return (
    <View style={[S.stepper, { height: s }]}>
      <Pressable onPress={() => onChange(qty - 1)} style={({ pressed }) => [S.stepBtn, { width: s, height: s }, pressed && S.stepPressed]} accessibilityLabel="Хасах" hitSlop={6}>
        <Ionicons name={qty <= 1 && min === 0 ? 'trash-outline' : 'remove'} size={18} color={C.text} />
      </Pressable>
      <Text style={S.stepQty}>{qty}</Text>
      <Pressable onPress={() => onChange(qty + 1)} style={({ pressed }) => [S.stepBtn, { width: s, height: s }, pressed && S.stepPressed]} accessibilityLabel="Нэмэх" hitSlop={6}>
        <Ionicons name="add" size={20} color={C.text} />
      </Pressable>
    </View>
  );
}

export function Price({ value, style }) {
  return <Text style={[{ color: C.text, fontWeight: '700', fontSize: 15 }, style]}>{money(value)}</Text>;
}

// Хэсэг: гарчиг + агуулга, хүрээгүй, доороо нимгэн зураастай
export function Section({ title, children, right, last }) {
  return (
    <View style={[S.section, last && { marginBottom: 16 }]}>
      {title ? (
        <View style={S.secHead}>
          <Text style={S.secTitle}>{title}</Text>
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

// Сонголтын товчлуурууд (жишээ: Хүргэлт / Очиж авах)
export function Segment({ options, value, onChange }) {
  return (
    <View style={S.seg}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <Pressable key={o.id} onPress={() => onChange(o.id)} style={({ pressed }) => [S.segItem, on && S.segOn, pressed && !on && S.segPressed]} accessibilityRole="tab" accessibilityLabel={o.label} accessibilityState={{ selected: on }}>
            {o.icon && <Ionicons name={o.icon} size={16} color={on ? C.star : C.muted} />}
            <Text style={[S.segTx, on && { color: '#fff' }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Empty({ icon, title, text, children }) {
  return (
    <View style={S.empty}>
      <View style={S.emptyIc}><Ionicons name={icon} size={40} color={C.goldInk} /></View>
      <Text style={S.emptyTitle}>{title}</Text>
      {text ? <Text style={S.emptyTx}>{text}</Text> : null}
      {children}
    </View>
  );
}

const S = StyleSheet.create({
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 20, height: 54, borderRadius: 999 },
  btnSm: { height: 44, paddingHorizontal: 14, borderRadius: 999 },
  btnTx: { fontSize: 16, fontWeight: '700' },
  btnPressed: { transform: [{ scale: 0.98 }] },
  btnOff: { backgroundColor: C.line },
  primary: { box: { backgroundColor: C.brandDark }, pressed: { backgroundColor: C.brand }, txt: { color: '#fff' } },
  secondary: { box: { backgroundColor: C.soft }, pressed: { backgroundColor: C.line }, txt: { color: C.text } },
  ghost: { box: { backgroundColor: 'transparent' }, pressed: { backgroundColor: C.brandSoft }, txt: { color: C.brand } },
  danger: { box: { backgroundColor: C.dangerSoft }, pressed: { backgroundColor: '#F6D6D2' }, txt: { color: C.danger } },
  fill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  imgBox: { backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  stepper: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.soft, borderRadius: 999 },
  stepBtn: { borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  stepPressed: { backgroundColor: C.line },
  stepQty: { minWidth: 24, textAlign: 'center', fontWeight: '700', fontSize: 16, color: C.text, fontVariant: ['tabular-nums'] },
  section: { marginHorizontal: 12, marginTop: 12, padding: 18, gap: 14, backgroundColor: C.card, borderRadius: 22 },
  secHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  secTitle: { ...T.h2, color: C.brandDark },
  seg: { flexDirection: 'row', backgroundColor: C.soft, borderRadius: R.md, padding: 4, gap: 4 },
  segItem: { flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', height: 44, borderRadius: R.sm },
  segOn: { backgroundColor: C.brandDark },
  segTx: { fontWeight: '600', color: C.muted },
  segPressed: { backgroundColor: 'rgba(255,255,255,0.6)' },
  empty: { alignItems: 'center', padding: 40, gap: 8 },
  emptyIc: { width: 96, height: 96, borderRadius: 48, backgroundColor: C.sand, borderWidth: 3, borderColor: C.star, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  emptyTitle: { ...T.h3, color: C.text, textAlign: 'center' },
  emptyTx: { ...T.callout, color: C.muted, textAlign: 'center', maxWidth: 300 },
});

// Хүрээтэй хайрцаг (захиалгын явц зэрэгт)
export function Card({ children, style }) {
  return <View style={[{ backgroundColor: C.card, borderRadius: 22, padding: 18, gap: 12 }, style]}>{children}</View>;
}
