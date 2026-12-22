// "Нүүр" табын дотоод цонхнууд: нүүр → ангилал. Нүүр товчийг дахин дарахад нүүр рүү буцна.
import { Stack } from 'expo-router';
import { C } from '../../../lib/theme';

export const unstable_settings = { anchor: 'index' };

export default function HomeLayout() {
  return (
    <Stack
      screenOptions={{
        // Бусад цонхтой адил хөх толгой (цагаан статус мөр харагдана)
        headerStyle: { backgroundColor: C.brandDark },
        headerTintColor: '#FFFFFF',
        headerTitleStyle: { fontWeight: '800', color: '#FFFFFF' },
        headerBackTitle: 'Нүүр',
        contentStyle: { backgroundColor: C.bg },
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false, title: 'Нүүр' }} />
      <Stack.Screen name="category/[cat]" options={({ route }) => ({ title: route.params?.cat || 'Цэс' })} />
    </Stack>
  );
}
