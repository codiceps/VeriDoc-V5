import { PlusJakartaSans_400Regular } from '@expo-google-fonts/plus-jakarta-sans/400Regular';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useMemo } from 'react';
import { PenyediaNotifikasi } from '../lib/notifikasi';
import { PenyediaSesi, useSesi } from '../lib/sesi';
import { H, PenyediaTema, useTema } from '../lib/tema';
import { Galat, Layar, Memuat, Tombol, TombolTema } from '../lib/ui';

export default function Root() {
  const [siap, gagal] = useFonts({ PlusJakartaSans_400Regular, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold });
  if (!siap && !gagal) return null;
  return <PenyediaTema><PenyediaSesi><Navigasi /></PenyediaSesi></PenyediaTema>;
}

function Navigasi() {
  const { saya, galat, muat } = useSesi();
  const { w, gelap } = useTema();
  const tema = useMemo(() => {
    const t = gelap ? DarkTheme : DefaultTheme;
    return { ...t, colors: { ...t.colors, primary: w.utama, background: w.bg, card: w.kartu, text: w.tinta, border: w.garis } };
  }, [gelap, w]);
  if (saya === undefined) return <Layar contentInsetAdjustmentBehavior="automatic">{galat ? <><Galat>{galat}</Galat><Tombol label="Coba lagi" aksi={muat} /></> : <Memuat />}</Layar>;
  const siap = !!saya && !saya.wajib_ganti_password;
  return (
    <ThemeProvider value={tema}><PenyediaNotifikasi key={saya?.id ?? ''} aktif={siap}>
      <StatusBar style={gelap ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerTitleStyle: { fontFamily: H.tebal, fontSize: 18 }, headerTintColor: w.tinta, headerStyle: { backgroundColor: w.kartu }, headerBackButtonDisplayMode: 'minimal', headerRight: () => <TombolTema /> }}>
        <Stack.Protected guard={siap}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="surat/[id]" options={{ title: 'Detail surat' }} />
          <Stack.Screen name="ajukan/[jenis]" options={{ title: 'Ajukan surat' }} />
        </Stack.Protected>
        <Stack.Protected guard={!saya}>
          <Stack.Screen name="masuk" options={{ title: '' }} />
          <Stack.Screen name="pindai-umum" options={{ title: 'Pindai QR Code' }} />
        </Stack.Protected>
        <Stack.Protected guard={!!saya}><Stack.Screen name="password" options={{ title: 'Password' }} /></Stack.Protected>
      </Stack>
    </PenyediaNotifikasi></ThemeProvider>
  );
}
