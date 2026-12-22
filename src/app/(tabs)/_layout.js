import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router/js-tabs';
import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../../lib/store';
import { C } from '../../lib/theme';

const icon = (name) => ({ color, size, focused }) => <Ionicons name={focused ? name : `${name}-outline`} size={size} color={color} />;

export default function TabsLayout() {
  const { count } = useStore();
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        // Цагаан + хөх: хөх толгой ба доод цэс
        tabBarActiveTintColor: C.star,
        tabBarInactiveTintColor: 'rgba(255,255,255,0.55)',
        tabBarStyle: {
          backgroundColor: C.brandDark, borderTopWidth: 1, borderTopColor: 'rgba(212,172,110,0.22)',
          // Вэб дээр тэмдэглэгээний (Нүүр, Хайх…) доод хэсэг тасрахгүй байхаар өндрийг нэмнэ
          ...(Platform.OS === 'web' && { height: 58 + insets.bottom }),
        },
        headerStyle: { backgroundColor: C.brandDark },
        headerTintColor: '#FFFFFF',
        headerTitleStyle: { fontWeight: '800', color: '#FFFFFF' },
        tabBarLabelStyle: { fontWeight: '600', fontSize: 11, lineHeight: 14 },
        sceneStyle: { backgroundColor: C.bg },
      }}
    >
      <Tabs.Screen name="(home)" options={{ title: 'Нүүр', headerShown: false, tabBarIcon: icon('home') }} />
      <Tabs.Screen name="search" options={{ title: 'Хайх', tabBarIcon: icon('search') }} />
      <Tabs.Screen
        name="cart"
        options={{ title: 'Сагс', tabBarIcon: icon('bag-handle'), tabBarBadge: count || undefined, tabBarBadgeStyle: { backgroundColor: C.star, color: C.brandDark, fontWeight: '800' } }}
      />
      <Tabs.Screen name="orders" options={{ title: 'Захиалга', sceneStyle: { backgroundColor: C.canvas }, tabBarIcon: icon('receipt') }} />
    </Tabs>
  );
}
