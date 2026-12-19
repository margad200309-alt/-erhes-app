// Захиалгын явцыг 15 секунд тутам шинэчилж харуулна
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { onPush } from '../../lib/push';
import { TransferCard } from '../../components/TransferCard';
import { Btn, Card, Empty } from '../../components/ui';
import { eta, money, STEPS, whenText } from '../../lib/core';
import { DB } from '../../lib/db';
import { useStore } from '../../lib/store';
import { C } from '../../lib/theme';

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
      contentContainerStyle={{ padding: 16, gap: 12 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
    >
      <Card style={{ alignItems: 'center', gap: 6 }}>
        <Text style={S_.no}>Захиалга №{o.id}</Text>
        {cancelled ? (
          <Text style={[S_.big, { color: C.danger }]}>Цуцлагдсан</Text>
        ) : o.status === 'done' ? (
          <Text style={[S_.big, { color: C.ok }]}>{o.type === 'delivery' ? 'Хүргэгдсэн' : 'Авсан'}. Баярлалаа!</Text>
        ) : o.status === 'new' ? (
          <Text style={S_.big}>Ресторан хүлээж авахыг хүлээж байна…</Text>
        ) : (
          <Text style={S_.big}>{e && e.min > 0 ? `~${e.min} минутын дараа` : 'Удахгүй'}</Text>
        )}
        {o.scheduled_for && <Text style={{ color: C.muted }}>Товлосон цаг: {whenText(o.scheduled_for)}</Text>}
      </Card>

      {o.payment === 'transfer' && !cancelled && <TransferCard order={o} bank={S.BANK} phone={S.PHONE} />}

      {!cancelled && (
        <Card>
          {steps.map(([k, label], i) => {
            const done = i <= cur, last = i === steps.length - 1;
            return (
              <View key={k} style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ alignItems: 'center' }}>
                  <View style={[S_.dot, done && S_.dotOn]}>{done && <Ionicons name="checkmark" size={14} color="#fff" />}</View>
                  {!last && <View style={[S_.bar, i < cur && { backgroundColor: C.brand }]} />}
                </View>
                <View style={{ paddingBottom: last ? 0 : 18 }}>
                  <Text style={{ fontWeight: done ? '800' : '500', color: done ? C.text : C.muted }}>{label}</Text>
                  {o.status_times?.[k] && <Text style={{ color: C.muted, fontSize: 12 }}>{whenText(o.status_times[k])}</Text>}
                  {k === 'delivering' && o.courier_name && i === cur && (
                    <Text style={{ color: C.muted, fontSize: 13 }}>Хүргэгч: {o.courier_name}{o.courier_phone ? ` · ${o.courier_phone}` : ''}</Text>
                  )}
                </View>
              </View>
            );
          })}
        </Card>
      )}

      <Card>
        <Text style={{ fontWeight: '800', fontSize: 16, color: C.text }}>{o.type === 'delivery' ? 'Хүргэлт' : 'Очиж авах'}</Text>
        {o.address && <Text style={{ color: C.muted }}>{o.address}</Text>}
        {o.items.map((i) => (
          <View key={i.id} style={S_.row}><Text style={{ flex: 1, color: C.text }}>{i.qty} × {i.name}</Text><Text style={{ color: C.text }}>{money(i.price * i.qty)}</Text></View>
        ))}
        {o.delivery_fee > 0 && <View style={S_.row}><Text style={{ color: C.muted }}>Хүргэлт</Text><Text style={{ color: C.text }}>{money(o.delivery_fee)}</Text></View>}
        <View style={S_.row}><Text style={{ fontWeight: '800', color: C.text }}>Нийт</Text><Text style={{ fontWeight: '800', color: C.text }}>{money(o.total)}</Text></View>
      </Card>

      <Btn title={`Ресторан руу залгах · ${S.PHONE}`} icon="call" kind="secondary" onPress={() => Linking.openURL(`tel:${S.PHONE}`)} />
    </ScrollView>
  );
}

const S_ = StyleSheet.create({
  no: { color: C.text, fontWeight: '800', fontSize: 15, backgroundColor: C.soft, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' },
  big: { fontSize: 22, fontWeight: '800', color: C.text, textAlign: 'center' },
  dot: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: C.line, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  dotOn: { backgroundColor: C.brand, borderColor: C.brand },
  bar: { width: 2, flex: 1, backgroundColor: C.line, marginVertical: 2 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
});
