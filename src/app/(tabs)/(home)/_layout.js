// "Нүүр" табын дотоод цонхнууд: нүүр → ангилал. Нүүр товчийг дахин дарахад нүүр рүү буцна.
import { Stack } from 'expo-router';
import { C } from '../../../lib/theme';

export default function HomeLayout() {
  return (
    <Stack
      screenOptions={{
        headerTintColor: C.brand,
        headerTitleStyle: { fontWeight: '800', color: C.text },
        headerBackTitle: 'Нүүр',
        contentStyle: { backgroundColor: C.bg },
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false, title: 'Нүүр' }} />
      <Stack.Screen name="category/[cat]" options={({ route }) => ({ title: route.params?.cat || 'Цэс' })} />
    </Stack>
  );
}
