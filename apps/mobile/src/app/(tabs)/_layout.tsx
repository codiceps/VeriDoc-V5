import { Tabs } from 'expo-router';
import { Bell, House, ScanLine, User } from '../../lib/ikon';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNotifikasi } from '../../lib/notifikasi';
import { H, useTema } from '../../lib/tema';
import { TombolTema } from '../../lib/ui';

export default function TataTab() {
  const { w } = useTema();
  const { belum } = useNotifikasi();
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs screenOptions={{
      headerStyle: { backgroundColor: w.kartu }, headerTintColor: w.tinta, headerTitleStyle: { fontFamily: H.tebal, fontSize: 19 }, headerTitleAlign: 'left', headerRight: () => <TombolTema />,
      tabBarActiveTintColor: w.utama, tabBarInactiveTintColor: w.redup, tabBarStyle: { height: 62 + bottom, paddingTop: 4, backgroundColor: w.kartu, borderTopColor: w.garis }, tabBarLabelStyle: { fontFamily: H.sedang, fontSize: 13, lineHeight: 18 },
    }}>
      <Tabs.Screen name="index" options={{ title: 'Beranda', tabBarIcon: ({ color }) => <House size={23} color={color as string} /> }} />
      <Tabs.Screen name="notifikasi" options={{ title: 'Notifikasi', tabBarBadge: belum ? (belum > 99 ? '99+' : belum) : undefined, tabBarBadgeStyle: { backgroundColor: w.utama, color: w.atasUtama, fontFamily: H.tebal }, tabBarIcon: ({ color }) => <Bell size={23} color={color as string} /> }} />
      <Tabs.Screen name="pindai" options={{ title: 'Pindai', tabBarIcon: ({ color }) => <ScanLine size={23} color={color as string} /> }} />
      <Tabs.Screen name="akun" options={{ title: 'Akun', tabBarIcon: ({ color }) => <User size={23} color={color as string} /> }} />
    </Tabs>
  );
}
