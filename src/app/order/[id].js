// Захиалгын явцыг 15 секунд тутам шинэчилж харуулна
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Linking, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/Text';
import { onPush } from '../../lib/push';
import { PushBanner } from '../../components/PushBanner';
import { TransferCard } from '../../components/TransferCard';
import { Btn, Card, Dots, Empty } from '../../components/ui';
import { BEAR } from '../../data/images';
import { eta, money, STEPS, whenText } from '../../lib/core';
import { DB } from '../../lib/db';
import { useStore } from '../../lib/store';
import { C, F, T } from '../../lib/theme';

export default function Track() {
  const { id, t } = useLocalSearchParams();
  const { settings: S } = useStore();
  const [o, setO] = useState(undefined); // undefined = ачаалж байна, null = олдсонгүй
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try { setO(await DB.track(Number(id), String(t))); } catch { setO((x) => x ?? null); }
  }, [id, t]);

  // Мэдэгдэл ирэхэд 15 секунд хүлээлгүй шууд шинэчилнэ
  useEffect(() => onPush((d) => { if (String(d.orderId) === String(id)) load(); }), [id, load]);
  useFocusEffect(useCallback(() => {
    load();
    const h = setInterval(load, 15000);
    return () => clearInterval(h);
  }, [load]));

  if (o === undefined) return <ActivityIndicator style={{ marginTop: 60 }} color={C.brand} />;
  if (!o) return <Empty icon="alert-circle-outline" title="Захиалга олдсонгүй" text={`Асуух зүйл байвал ${S.PHONE} руу залгана уу.`} />;

  const steps = STEPS[o.type] || STEPS.delivery;
  const cur = steps.findIndex(([k]) => k === o.status);
  const e = eta(o, S);
  const cancelled = o.status === 'cancelled';

  return (
    <ScrollView
      contentContainerStyle={{ paddingBottom: 24, gap: 8 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
    >
      <Card style={S_.hero}>
        <Image source={BEAR} style={S_.bear} resizeMode="contain" accessibilityElementsHidden />
        <Text style={S_.no}>Захиалга №{o.id}</Text>
        {cancelled ? (
          <Text style={[S_.big, { color: '#FF9C8E' }]}>Цуцлагдсан</Text>
        ) : o.status === 'done' ? (
          <Text style={[S_.big, { color: '#8FE0AE' }]}>{o.type === 'delivery' ? 'Хүргэгдсэн' : 'Авсан'}. Баярлалаа!</Text>
        ) : o.status === 'new' ? (
          <Text style={S_.big}>Ресторан хүлээж авахыг хүлээж байна…</Text>
        ) : (
          <Text style={S_.big}>{e && e.min > 0 ? `~${e.min} минутын дараа` : 'Удахгүй'}</Text>
        )}
        {o.scheduled_for && <Text style={[S_.muted, { color: 'rgba(255,255,255,0.76)' }]}>Товлосон цаг: {whenText(o.scheduled_for)}</Text>}
      </Card>

      {!cancelled && o.status !== 'done' && <PushBanner id={o.id} token={String(t)} />}

      {o.payment === 'transfer' && !cancelled && <TransferCard order={o} bank={S.BANK} phone={S.PHONE} />}

      {!cancelled && (
        <Card>
          {steps.map(([k, label], i) => {
            const done = i <= cur, last = i === steps.length - 1;
            return (
              <View key={k} style={S_.step}>
                <View style={S_.rail}>
                  <View style={[S_.dot, done && S_.dotOn]}>{done && <Ionicons name="checkmark" size={16} color={C.star} />}</View>
                  {!last && <View style={[S_.bar, i < cur && { backgroundColor: C.star }]} />}
                </View>
                <View style={[S_.stepBody, last && { paddingBottom: 0 }]}>
                  <Text style={[S_.stepTx, done && S_.stepTxOn]}>{label}</Text>
                  {o.status_times?.[k] && <Text style={S_.small}>{whenText(o.status_times[k])}</Text>}
                  {k === 'delivering' && o.courier_name && i === cur && (
                    <Text style={S_.courier}>Хүргэгч: {o.courier_name}{o.courier_phone ? ` · ${o.courier_phone}` : ''}</Text>
                  )}
                </View>
              </View>
            );
          })}
        </Card>
      )}

      <Card>
        <Text style={S_.h3}>{o.type === 'delivery' ? 'Хүргэлт' : 'Очиж авах'}</Text>
        {o.address && <Text style={S_.muted}>{o.address}</Text>}
        {o.items.map((i) => (
          <View key={i.id} style={[S_.row, { gap: 0 }]}><Text style={S_.item}>{i.qty} × {i.name}</Text><Dots /><Text style={S_.num}>{money(i.price * i.qty)}</Text></View>
        ))}
        {o.delivery_fee > 0 && <View style={S_.row}><Text style={S_.muted}>Хүргэлт</Text><Text style={S_.num}>{money(o.delivery_fee)}</Text></View>}
        <View style={[S_.row, S_.totalRow]}><Text style={S_.total}>Нийт</Text><Text style={[S_.num, S_.total]}>{money(o.total)}</Text></View>
      </Card>

      <Btn title={`Ресторан руу залгах · ${S.PHONE}`} icon="call" kind="secondary" style={{ marginHorizontal: 20, marginTop: 8, backgroundColor: C.bg }} onPress={() => Linking.openURL(`tel:${S.PHONE}`)} />
    </ScrollView>
  );
}

const S_ = StyleSheet.create({
  hero: { gap: 4, minHeight: 150, justifyContent: 'flex-end', overflow: 'hidden', backgroundColor: C.brandDark },
  bear: { position: 'absolute', right: -56, top: 8, width: 190, height: 155 },
  no: { color: C.star, fontWeight: '600', fontSize: 15, lineHeight: 21, fontVariant: ['tabular-nums'] },
  big: { ...T.display, fontSize: 30, lineHeight: 39, color: '#fff', maxWidth: '64%' },
  muted: { color: C.muted, fontSize: 14, lineHeight: 20 },
  small: { color: C.muted, fontSize: 12, marginTop: 2 },
  step: { flexDirection: 'row', gap: 12 },
  rail: { alignItems: 'center' },
  stepBody: { flex: 1, paddingBottom: 18, paddingTop: 2 },
  stepTx: { fontSize: 15, fontWeight: '500', color: C.muted },
  stepTxOn: { fontWeight: '700', color: C.text },
  courier: { color: C.muted, fontSize: 13, marginTop: 2 },
  h3: { ...T.h2, color: C.brandDark },
  item: { flexShrink: 1, color: C.text, fontSize: 15, lineHeight: 20 },
  num: { color: C.text, fontSize: 15, fontVariant: ['tabular-nums'] },
  totalRow: { borderTopWidth: 2, borderTopColor: C.brandDark, paddingTop: 10, marginTop: 4 },
  total: { fontFamily: F.head, color: C.brandDark, fontSize: 21, lineHeight: 30 },
  dot: { width: 28, height: 28, borderRadius: 4, borderWidth: 2, borderColor: C.line, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  dotOn: { backgroundColor: C.brandDark, borderColor: C.brandDark },
  bar: { width: 3, flex: 1, backgroundColor: C.line, marginVertical: 2 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
});
