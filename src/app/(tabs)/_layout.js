import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router/js-tabs';
import { useStore } from '../../lib/store';
import { C } from '../../lib/theme';

const icon = (name) => ({ color, size, focused }) => <Ionicons name={focused ? name : `${name}-outline`} size={size} color={color} />;

export default function TabsLayout() {
  const { count } = useStore();
  return (
    <Tabs
      screenOptions={{
        // Цагаан + хөх: хөх толгой ба доод цэс
        tabBarActiveTintColor: '#FFFFFF',
        tabBarInactiveTintColor: 'rgba(255,255,255,0.55)',
        tabBarStyle: { backgroundColor: C.brand, borderTopWidth: 0 },
        headerStyle: { backgroundColor: C.brand },
        headerTintColor: '#FFFFFF',
        headerTitleStyle: { fontWeight: '800', color: '#FFFFFF' },
        tabBarLabelStyle: { fontWeight: '600', fontSize: 11 },
        sceneStyle: { backgroundColor: C.bg },
      }}
    >
      <Tabs.Screen name="(home)" options={{ title: 'Нүүр', headerShown: false, tabBarIcon: icon('home') }} />
      <Tabs.Screen name="search" options={{ title: 'Хайх', tabBarIcon: icon('search') }} />
      <Tabs.Screen
        name="cart"
        options={{ title: 'Сагс', tabBarIcon: icon('bag-handle'), tabBarBadge: count || undefined, tabBarBadgeStyle: { backgroundColor: C.star, color: C.brandDark, fontWeight: '800' } }}
      />
      <Tabs.Screen name="orders" options={{ title: 'Захиалга', tabBarIcon: icon('receipt') }} />
    </Tabs>
  );
}
