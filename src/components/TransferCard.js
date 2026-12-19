// Дансаар шилжүүлэх заавар: банк, данс, хүлээн авагч, дүн, гүйлгээний утга (= захиалгын дугаар)
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { money } from '../lib/core';
import { C, R } from '../lib/theme';

function Row({ label, value, copy, strong }) {
  const [done, setDone] = useState(false);
  const onCopy = async () => {
    await Clipboard.setStringAsync(String(copy ?? value));
    setDone(true);
    setTimeout(() => setDone(false), 1500);
  };
  return (
    <View style={st.row}>
      <View style={{ flex: 1 }}>
        <Text style={st.lbl}>{label}</Text>
        <Text style={[st.val, strong && st.strong]} selectable>{value}</Text>
      </View>
      {copy !== undefined && (
        <Pressable onPress={onCopy} style={({ pressed }) => [st.copy, done && { backgroundColor: C.okSoft }, pressed && !done && st.copyPressed]} accessibilityLabel={`${label} хуулах`} hitSlop={6}>
          <Ionicons name={done ? 'checkmark' : 'copy-outline'} size={16} color={done ? C.ok : C.text} />
          <Text style={[st.copyTx, done && { color: C.ok }]}>{done ? 'Хуулсан' : 'Хуулах'}</Text>
        </Pressable>
      )}
    </View>
  );
}

export function TransferCard({ order, bank, phone }) {
  if (order.payment_status === 'paid') {
    return (
      <View style={[st.box, { backgroundColor: C.okSoft, borderColor: C.okSoft, flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
        <Ionicons name="checkmark-circle" size={22} color={C.ok} />
        <Text style={{ color: C.ok, fontWeight: '700', fontSize: 15 }}>Төлбөр баталгаажсан</Text>
      </View>
    );
  }
  return (
    <View style={st.box}>
      <Text style={st.title}>Дансаар шилжүүлэх</Text>
      {bank?.account ? (
        <>
          <Row label="Банк" value={bank.name} />
          <Row label="Дансны дугаар" value={bank.account} copy={bank.account} />
          {bank.holder ? <Row label="Хүлээн авагч" value={bank.holder} /> : null}
          <Row label="Дүн" value={money(order.total)} copy={order.total} />
          <Row label="Гүйлгээний утга" value={String(order.id)} copy={order.id} strong />
          <View style={st.note}>
            <Ionicons name="information-circle" size={18} color={C.brand} />
            <Text style={st.noteTx}>Гүйлгээний утгад зөвхөн захиалгын дугаар <Text style={{ fontWeight: '800' }}>{order.id}</Text>-ийг бичнэ үү. Ресторан шилжүүлгийг шалгаад захиалгыг баталгаажуулна.</Text>
          </View>
        </>
      ) : (
        <Text style={st.noteTx}>Дансны мэдээллийг ресторан {phone} утсаар өгнө. Гүйлгээний утгад захиалгын дугаар <Text style={{ fontWeight: '800' }}>{order.id}</Text>-ийг бичнэ үү.</Text>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  box: { borderRadius: R.lg, padding: 16, gap: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, backgroundColor: C.card },
  title: { fontSize: 17, fontWeight: '700', color: C.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  lbl: { fontSize: 12, color: C.muted },
  val: { fontSize: 16, color: C.text, fontWeight: '600', marginTop: 2, fontVariant: ['tabular-nums'] },
  strong: { fontSize: 22, fontWeight: '800', color: C.brand, letterSpacing: 1 },
  copy: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.soft, paddingHorizontal: 14, height: 40, borderRadius: 999 },
  copyPressed: { backgroundColor: C.line },
  copyTx: { fontSize: 13, fontWeight: '600', color: C.text },
  note: { flexDirection: 'row', gap: 10, backgroundColor: C.brandSoft, borderRadius: R.md, padding: 14, marginTop: 2 },
  noteTx: { flex: 1, color: C.text, fontSize: 14, lineHeight: 20 },
});
