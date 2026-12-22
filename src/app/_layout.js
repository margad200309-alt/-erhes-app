import { useState } from 'react';
import { router, Stack } from 'expo-router';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Intro from '../components/Intro';
import { useOpenFromNotification } from '../lib/push';
import { StoreProvider } from '../lib/store';
import { C, F } from '../lib/theme';
import { Platform } from 'react-native';

const FONTS = {
  [F.head]: require('../../assets/fonts/ErhesHead.ttf'),
  [F.text]: require('../../assets/fonts/ErhesText.ttf'),
  [F.semi]: require('../../assets/fonts/ErhesTextSemi.ttf'),
  [F.bold]: require('../../assets/fonts/ErhesTextBold.ttf'),
};

// Мэдэгдэл, шууд холбоосоор нээгдсэн ч ард нь нүүр хуудас байж, буцах товч гарна
export const unstable_settings = { anchor: '(tabs)' };

export default function RootLayout() {
  const [intro, setIntro] = useState(true); // эхлэх дэлгэц (лого бичлэг)
  const [fonts, fontErr] = useFonts(FONTS);
  // Мэдэгдэл дээр дарахад тухайн захиалгын явцыг нээнэ
  useOpenFromNotification((id, t) => router.push({ pathname: '/order/[id]', params: { id, t } }));
  if (!fonts && !fontErr && Platform.OS !== 'web') return null; // утсанд фонт хормын дотор бэлэн болно
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: C.brandDark },
            headerTintColor: '#FFFFFF',
            headerTitleStyle: { fontFamily: F.head, fontSize: 21, color: '#FFFFFF' },
            headerBackTitle: 'Буцах',
            contentStyle: { backgroundColor: C.bg },
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="item/[id]" options={{ presentation: 'modal', title: '' }} />
          <Stack.Screen name="checkout" options={{ title: 'Захиалга өгөх' }} />
          <Stack.Screen name="location" options={{ title: 'Хүргэх байршил' }} />
          <Stack.Screen name="order/[id]" options={{ title: 'Захиалгын явц', contentStyle: { backgroundColor: C.canvas } }} />
          <Stack.Screen name="notifications" options={{ title: 'Мэдэгдэл', contentStyle: { backgroundColor: C.canvas } }} />
        </Stack>
        {intro && <Intro onDone={() => setIntro(false)} />}
      </StoreProvider>
    </SafeAreaProvider>
  );
}
