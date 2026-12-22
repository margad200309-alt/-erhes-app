// Захиалга өгөх: хүргэлт/очиж авах, цаг, хаяг, утас, төлбөр, НӨАТ
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn, Dots, Empty, Section, Segment } from '../components/ui';
import { errText, isOpen, km, money, slots, zoneOf } from '../lib/core';
import { DB } from '../lib/db';
import { getPushToken } from '../lib/push';
import { useStore } from '../lib/store';
import { C, R } from '../lib/theme';

export default function Checkout() {
  const { settings: S, lines, subtotal, spot, setSpot, clear, reload } = useStore();
  const insets = useSafeAreaInsets();
  const open = isOpen(S);
  const times = useMemo(() => slots(S), [S]);

  const [type, setType] = useState('delivery');
  const [when, setWhen] = useState(open ? 'now' : 'later');
  const [slot, setSlot] = useState(null);
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [payment, setPayment] = useState(S.PAYMENTS[0].id);
  const [vat, setVat] = useState('person');
  const [vatReg, setVatReg] = useState('');
  const [vatName, setVatName] = useState('');
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState(null); // дэлгэц дээр харуулах алдаа

  // Өмнө нь оруулсан утас, хаягийг сэргээнэ
  useEffect(() => {
    DB.profile().then((p) => {
      if (p.phone) setPhone(p.phone);
      if (p.address) setAddress(p.address);
      if (p.spot && !spot) setSpot(p.spot); // өмнө хүргүүлсэн цэг (дарж өөрчилж болно)
    });
  }, []);

  if (!lines.length) return <Empty icon="bag-handle-outline" title="Сагс хоосон байна" />;

  let fee = 0, zoneErr = null;
  if (type === 'delivery' && spot) {
    const z = zoneOf(S, km(S.CENTER, [spot.lat, spot.lng]));
    if (z < 0) zoneErr = 'Сонгосон цэг хүргэлтийн бүсээс гадуур байна.';
    else fee = S.ZONES[z].fee;
  }
  const total = subtotal + fee;

  // Алдааг дэлгэц дээр харуулна; утсан дээр нэмж цонхоор анхааруулна (хөтөч дээр Alert ажилладаггүй)
  const fail = (title, msg) => {
    setErr(msg);
    if (Platform.OS !== 'web') Alert.alert(title, msg);
  };

  const send = async () => {
    const miss = [];
    if (!/^[0-9]{8}$/.test(phone)) miss.push('8 оронтой утасны дугаар');
    if (type === 'delivery' && !spot) miss.push('газрын зураг дээрх байршил');
    if (type === 'delivery' && address.trim().length < 3) miss.push('дэлгэрэнгүй хаяг');
    if (when === 'later' && !slot) miss.push('хүлээн авах цаг');
    if (vat === 'org' && !/^[0-9]{7}$/.test(vatReg)) miss.push('байгууллагын 7 оронтой регистр');
    if (zoneErr) miss.push('хүргэлтийн бүс доторх байршил');
    if (miss.length) return fail('Дутуу мэдээлэл', 'Дараахыг бөглөнө үү: ' + miss.join(', ') + '.');
    setErr(null);

    setSending(true);
    try {
      const o = {
        type,
        scheduled_for: when === 'later' ? slot : null,
        phone,
        address: type === 'delivery' ? `${address.trim()} (${spot.label})` : null,
        lat: type === 'delivery' ? spot.lat : null,
        lng: type === 'delivery' ? spot.lng : null,
        note: note.trim() || null,
        payment,
        vat_type: vat,
        vat_reg: vat === 'org' ? vatReg : null,
        vat_name: vat === 'org' ? vatName.trim() || null : null,
        items: lines.map((l) => ({ id: l.item.id, qty: l.qty })),
      };
      const res = await DB.place(o);
      // Мэдэгдэл авах зөвшөөрөл асууж, token-ийг захиалгад холбоно (хүлээхгүй)
      getPushToken().then((pt) => DB.savePush(res.id, res.token, pt)).catch(() => {});
      const old = await DB.profile();
      await DB.saveProfile({ phone, address: address.trim() || old.address, spot: type === 'delivery' ? spot : old.spot });
      clear();
      // Захиалгын дэлгэцийг энэ дэлгэцийн оронд нээнэ (буцахад сагс руу очно)
      router.replace({ pathname: '/order/[id]', params: { id: String(res.id), t: res.token } });
    } catch (e) {
      fail('Захиалга илгээгдсэнгүй', errText(e));
      if (String(e?.message).includes('sold_out')) reload(); // сагсанд аль хоол дууссаныг харуулна
    } finally {
      setSending(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.canvas }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <ScrollView keyboardShouldPersistTaps="handled">
        <Section title="Хэрхэн авах вэ?">
          <Segment
            value={type}
            onChange={setType}
            options={[{ id: 'delivery', label: 'Хүргэлт', icon: 'bicycle' }, { id: 'pickup', label: 'Очиж авах', icon: 'storefront-outline' }]}
          />
          {type === 'pickup' && <Text style={S_.hint}>{S.ADDRESS}. Очиж авбал хүргэлтийн төлбөргүй.</Text>}
        </Section>

        {type === 'delivery' && (
          <Section title="Хүргэх хаяг">
            <Pressable onPress={() => router.push('/location')} style={({ pressed }) => [S_.pick, spot && S_.pickOn, pressed && S_.pickPressed]} accessibilityRole="button" accessibilityLabel="Хүргэх байршил сонгох">
              <Ionicons name="location-outline" size={22} color={spot ? C.brand : C.muted} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '700', color: C.text }}>{spot ? spot.label : 'Газрын зураг дээр байршлаа сонгох'}</Text>
                <Text style={{ color: zoneErr ? C.danger : C.muted, fontSize: 13 }}>
                  {zoneErr || (spot ? `Хүргэлт ${money(fee)}` : 'Хүргэлтийн үнэ байршлаас хамаарна')}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={C.muted} />
            </Pressable>
            <Field label="Дэлгэрэнгүй хаяг" value={address} onChangeText={setAddress} placeholder="Байр, орц, давхар, тоот" maxLength={200} autoComplete="street-address" />
          </Section>
        )}

        <Section title="Хэзээ?">
          <Segment
            value={when}
            onChange={(v) => (v === 'now' && !open ? fail('Одоо хаалттай', `Ресторан ${S.OPEN}–${S.CLOSE} цагт ажиллана. Урьдчилсан цаг сонгоно уу.`) : setWhen(v))}
            options={[{ id: 'now', label: 'Аль болох хурдан' }, { id: 'later', label: 'Цаг товлох' }]}
          />
          {when === 'later' && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {times.map((t) => (
                <Pressable key={t.iso} onPress={() => setSlot(t.iso)} style={({ pressed }) => [S_.chip, slot === t.iso && S_.chipOn, pressed && slot !== t.iso && S_.chipPressed]} accessibilityRole="radio" accessibilityLabel={t.label} accessibilityState={{ selected: slot === t.iso }}>
                  <Text style={[S_.chipTx, slot === t.iso && { color: '#fff' }]}>{t.label}</Text>
                </Pressable>
              ))}
            </ScrollView>
          )}
        </Section>

        <Section title="Холбоо барих">
          <Field label="Утасны дугаар" value={phone} onChangeText={(v) => setPhone(v.replace(/\D/g, ''))} placeholder="8 оронтой дугаар" keyboardType="number-pad" autoComplete="tel" maxLength={8} />
          <Field label="Тэмдэглэл (заавал биш)" value={note} onChangeText={setNote} placeholder="Жишээ нь: ногоогүй, халуун ногоо бага" maxLength={300} multiline />
        </Section>

        <Section title="Төлбөр ба баримт">
          <Segment value={payment} onChange={setPayment} options={S.PAYMENTS} />
          {payment === 'transfer' && (
            <Text style={S_.hint}>Захиалга өгсний дараа дансны дугаар болон захиалгын дугаар гарна. Гүйлгээний утгад захиалгын дугаараа бичнэ.</Text>
          )}
          <Text style={S_.subHead}>НӨАТ баримт (И-баримт)</Text>
          <Segment value={vat} onChange={setVat} options={[{ id: 'person', label: 'Хувь хүн' }, { id: 'org', label: 'Байгууллага' }]} />
          {vat === 'org' && (
            <>
              <Field label="Регистрийн дугаар" value={vatReg} onChangeText={(v) => setVatReg(v.replace(/\D/g, ''))} placeholder="7 оронтой" keyboardType="number-pad" maxLength={7} />
              <Field label="Байгууллагын нэр" value={vatName} onChangeText={setVatName} placeholder="Жишээ: ... ХХК" maxLength={120} />
            </>
          )}
        </Section>

        <Section title="Таны захиалга" last>
          {lines.map(({ item, qty }) => (
            <View key={item.id} style={[S_.row, { gap: 0 }]}>
              <Text style={{ flexShrink: 1, color: C.text }}>{qty} × {item.name}</Text>
              <Dots />
              <Text style={{ color: C.text }}>{money(item.price * qty)}</Text>
            </View>
          ))}
          <View style={S_.hr} />
          <View style={S_.row}><Text style={S_.muted}>Хоолны дүн</Text><Text style={S_.num}>{money(subtotal)}</Text></View>
          <View style={S_.row}>
            <Text style={S_.muted}>Хүргэлт</Text>
            <Text style={{ color: C.text }}>{type === 'pickup' ? 'Үнэгүй' : spot && !zoneErr ? money(fee) : '—'}</Text>
          </View>
        </Section>
      </ScrollView>

      {err && (
        <View style={S_.err}>
          <Ionicons name="alert-circle" size={18} color={C.danger} />
          <Text style={S_.errTx}>{err}</Text>
        </View>
      )}
      <View style={[S_.foot, { paddingBottom: insets.bottom + 12 }]}>
        <Btn title="Захиалах" right={money(total)} onPress={send} loading={sending} style={{ flex: 1 }} />
      </View>
    </KeyboardAvoidingView>
  );
}

function Field({ label, multiline, ...p }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={S_.label}>{label}</Text>
      <TextInput
        {...p}
        multiline={multiline}
        placeholderTextColor={C.muted}
        style={[S_.input, multiline && { height: 72, textAlignVertical: 'top', paddingTop: 12 }]}
      />
    </View>
  );
}

const S_ = StyleSheet.create({
  hint: { color: C.muted, fontSize: 14, lineHeight: 20 },
  subHead: { fontWeight: '700', color: C.text, fontSize: 15, marginTop: 6 },
  label: { fontWeight: '600', color: C.muted, fontSize: 13 },
  pick: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.soft, paddingVertical: 14, paddingHorizontal: 12, minHeight: 64, borderRadius: R.md, borderWidth: 1, borderColor: C.line },
  pickOn: { backgroundColor: C.sand, borderColor: C.sandLine },
  pickPressed: { opacity: 0.85 },
  input: { borderRadius: R.sm, paddingHorizontal: 14, height: 50, fontSize: 16, color: C.text, backgroundColor: C.bg, borderWidth: 1, borderColor: '#9AA6B5' },
  chip: { paddingHorizontal: 16, height: 44, borderRadius: R.sm, backgroundColor: C.soft, justifyContent: 'center' },
  chipOn: { backgroundColor: C.brandDark },
  chipPressed: { backgroundColor: C.line },
  chipTx: { fontWeight: '600', color: C.text },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  hr: { height: 1, backgroundColor: C.line },
  muted: { color: C.muted },
  num: { color: C.text, fontVariant: ['tabular-nums'] },
  err: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: C.dangerSoft, paddingHorizontal: 20, paddingVertical: 12 },
  errTx: { flex: 1, color: C.danger, fontWeight: '600', lineHeight: 20 },
  foot: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 12, backgroundColor: C.brandDark },
});
