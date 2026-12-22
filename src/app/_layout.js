import { useState } from 'react';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Intro from '../components/Intro';
import { useOpenFromNotification } from '../lib/push';
import { StoreProvider } from '../lib/store';
import { C } from '../lib/theme';

// Мэдэгдэл, шууд холбоосоор нээгдсэн ч ард нь нүүр хуудас байж, буцах товч гарна
export const unstable_settings = { anchor: '(tabs)' };

export default function RootLayout() {
  const [intro, setIntro] = useState(true); // эхлэх дэлгэц (лого бичлэг)
  // Мэдэгдэл дээр дарахад тухайн захиалгын явцыг нээнэ
  useOpenFromNotification((id, t) => router.push({ pathname: '/order/[id]', params: { id, t } }));
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: C.brandDark },
            headerTintColor: '#FFFFFF',
            headerTitleStyle: { fontWeight: '800', color: '#FFFFFF' },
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
