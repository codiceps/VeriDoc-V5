import { createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Appearance, Platform, useColorScheme } from 'react-native';
import { bacaTema, simpanTema } from './simpan';

const terang = {
  bg: '#f2f9fe', kartu: '#ffffff', tinta: '#0c2233', redup: '#48657a', garis: '#d3e6f2', tepi: '#7390a6',
  utama: '#0277b5', atasUtama: '#ffffff', pilih: '#d9f0fd', pilihTinta: '#075985', langit: '#7dd3fc', atasLangit: '#052a42',
  ok: '#d9f5e6', okT: '#0b6b3f', awas: '#ffedcf', awasT: '#7a4300', buruk: '#fde3e3', burukT: '#9c1c1c', bahaya: '#c02626', atasBahaya: '#ffffff',
};
export type Warna = typeof terang;
const gelap: Warna = {
  bg: '#0b1a26', kartu: '#122636', tinta: '#e6f2fa', redup: '#9cb7c9', garis: '#23404f', tepi: '#5f8099',
  utama: '#38bdf8', atasUtama: '#062235', pilih: '#123a54', pilihTinta: '#bae6fd', langit: '#0b4f78', atasLangit: '#eaf7ff',
  ok: '#0f3a29', okT: '#86efb9', awas: '#44300f', awasT: '#ffcf85', buruk: '#4a1d22', burukT: '#ffb0b0', bahaya: '#ff8a8a', atasBahaya: '#2b0606',
};
/** React Native picks font weights by family name, not by number. */
export const H = { biasa: 'PlusJakartaSans_400Regular', sedang: 'PlusJakartaSans_600SemiBold', tebal: 'PlusJakartaSans_700Bold' };

interface Tema { w: Warna; gelap: boolean; ganti: () => void }
const Ctx = createContext<Tema | null>(null);
export const useTema = () => use(Ctx)!;

/** Follows the phone's setting until the user picks a theme, then remembers that choice. */
export function PenyediaTema({ children }: { children: ReactNode }) {
  const sistem = useColorScheme();
  const [pilihan, setPilihan] = useState<string | null>();
  useEffect(() => { bacaTema().then(setPilihan, () => setPilihan(null)); }, []);
  const g = (pilihan ?? sistem) === 'dark';
  // Keyboards and system dialogs should match the chosen theme too.
  useEffect(() => { if (pilihan && Platform.OS !== 'web') Appearance.setColorScheme(pilihan === 'dark' ? 'dark' : 'light'); }, [pilihan]);
  const nilai = useMemo<Tema>(() => ({
    w: g ? gelap : terang, gelap: g,
    ganti: () => { const t = g ? 'light' : 'dark'; setPilihan(t); void simpanTema(t).catch(() => {}); },
  }), [g]);
  return pilihan === undefined ? null : <Ctx value={nilai}>{children}</Ctx>;
}
