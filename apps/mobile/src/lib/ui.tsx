import { Check, Eye, EyeOff, Moon, Search, Sun, TriangleAlert, X, type LucideIcon } from './ikon';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, Switch, Text, TextInput, View, type ScrollViewProps, type TextInputProps, type TextStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { STATUS, type Langkah } from './label';
import { H, useTema } from './tema';

export const Logo = ({ ukuran = 56 }: { ukuran?: number }) => (
  <Image source={require('../../assets/icon.png')} style={{ width: ukuran, height: ukuran, borderRadius: ukuran * 0.23 }} />
);

export function TombolTema() {
  const { w, gelap, ganti } = useTema();
  const I = gelap ? Sun : Moon;
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: gelap }} accessibilityLabel="Mode gelap" onPress={ganti} hitSlop={6}
      style={({ pressed }) => ({ width: 40, height: 40, marginHorizontal: 10, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: w.pilih, opacity: pressed ? 0.6 : 1 })}>
      <I size={20} color={w.pilihTinta} />
    </Pressable>
  );
}

export function Layar({ children, ...p }: ScrollViewProps & { children: ReactNode }) {
  const { w } = useTema();
  const { bottom } = useSafeAreaInsets();
  return (
    <ScrollView style={{ backgroundColor: w.bg }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
      contentContainerStyle={{ padding: 18, paddingBottom: bottom + 32, gap: 16, width: '100%', maxWidth: 640, alignSelf: 'center' }} {...p}>
      {children}
    </ScrollView>
  );
}
interface TeksProps { children: ReactNode; redup?: boolean; kecil?: boolean; tebal?: boolean; warna?: string; style?: TextStyle }
export function Teks({ children, redup, kecil, tebal, warna, style }: TeksProps) {
  const { w } = useTema();
  return <Text style={[{ fontFamily: tebal ? H.sedang : H.biasa, fontSize: kecil ? 14 : 16, lineHeight: kecil ? 20 : 24, color: warna ?? (redup ? w.redup : w.tinta) }, style]}>{children}</Text>;
}
export function Judul({ children, warna }: { children: ReactNode; warna?: string }) {
  const { w } = useTema();
  return <Text accessibilityRole="header" style={{ fontFamily: H.tebal, fontSize: 25, lineHeight: 32, letterSpacing: -0.3, color: warna ?? w.tinta }}>{children}</Text>;
}
export function Sub({ children }: { children: ReactNode }) {
  const { w } = useTema();
  return <Text accessibilityRole="header" style={{ fontFamily: H.tebal, fontSize: 17, lineHeight: 23, color: w.tinta }}>{children}</Text>;
}
export function Kartu({ children, warna, rapat }: { children: ReactNode; warna?: string; rapat?: boolean }) {
  const { w } = useTema();
  return <View style={{ gap: 12, padding: rapat ? 0 : 18, borderRadius: 16, borderWidth: 1, borderColor: warna ?? w.garis, backgroundColor: warna ?? w.kartu, overflow: 'hidden' }}>{children}</View>;
}
export function Galat({ children }: { children?: string | null }) {
  const { w } = useTema();
  if (!children) return null;
  return (
    <View accessibilityRole="alert" style={{ flexDirection: 'row', gap: 10, padding: 13, borderRadius: 10, backgroundColor: w.buruk }}>
      <TriangleAlert size={19} color={w.burukT} style={{ marginTop: 2 }} /><Teks warna={w.burukT} style={{ flex: 1, fontSize: 15 }}>{children}</Teks>
    </View>
  );
}

/** Runs its action once at a time and reports failures through `galat`. */
export function Tombol({ label, aksi, galat, jenis = 'utama', mati, ikon: I }: { label: string; aksi: () => unknown; galat?: (pesan: string) => void; jenis?: 'utama' | 'garis'; mati?: boolean; ikon?: LucideIcon }) {
  const { w } = useTema();
  const [sibuk, setSibuk] = useState(false);
  const tekan = async () => {
    setSibuk(true); galat?.('');
    try { await aksi(); } catch (e) { galat?.((e as Error).message); } finally { setSibuk(false); }
  };
  const garis = jenis === 'garis', warna = garis ? w.tinta : w.atasUtama;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={sibuk || mati} onPress={tekan}
      style={({ pressed }) => ({ minHeight: 50, paddingHorizontal: 18, paddingVertical: 10, flexDirection: 'row', gap: 9, alignItems: 'center', justifyContent: 'center', borderRadius: 11, borderWidth: 1,
        borderColor: garis ? w.tepi : w.utama, backgroundColor: garis ? w.kartu : w.utama, opacity: mati ? 0.45 : pressed || sibuk ? 0.7 : 1 })}>
      {sibuk ? <ActivityIndicator color={warna} /> : <>{I && <I size={19} color={warna} />}<Text style={{ flexShrink: 1, fontFamily: H.sedang, fontSize: 16, textAlign: 'center', color: warna }}>{label}</Text></>}
    </Pressable>
  );
}
export function Isian({ label, secureTextEntry, ...p }: { label: string } & TextInputProps) {
  const { w } = useTema();
  const [fokus, setFokus] = useState(false);
  const [tampak, setTampak] = useState(false);
  const I = tampak ? EyeOff : Eye;
  return (
    <View style={{ gap: 6 }}>
      <Teks tebal style={{ fontSize: 15, lineHeight: 21 }}>{label}</Teks>
      <View>
        <TextInput accessibilityLabel={label} placeholderTextColor={w.redup} {...p} secureTextEntry={secureTextEntry && !tampak} onFocus={() => setFokus(true)} onBlur={() => setFokus(false)}
          style={[{ fontFamily: H.biasa, fontSize: 16, minHeight: 50, paddingHorizontal: 14, paddingVertical: 11, borderWidth: fokus ? 2 : 1, margin: fokus ? 0 : 1, borderColor: fokus ? w.utama : w.tepi, borderRadius: 11, backgroundColor: w.kartu, color: w.tinta },
            p.multiline && { minHeight: 92, textAlignVertical: 'top' }, secureTextEntry && { paddingRight: 54 }]} />
        {secureTextEntry && <Pressable accessibilityRole="button" accessibilityLabel={tampak ? 'Sembunyikan isian' : 'Tampilkan isian'} onPress={() => setTampak(!tampak)}
          style={{ position: 'absolute', right: 3, top: 3, width: 48, height: 46, alignItems: 'center', justifyContent: 'center' }}><I size={20} color={w.redup} /></Pressable>}
      </View>
    </View>
  );
}
export function Cari({ label, nilai, ubah }: { label: string; nilai: string; ubah: (v: string) => void }) {
  const { w } = useTema();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 14, borderWidth: 1, borderColor: w.tepi, borderRadius: 11, backgroundColor: w.kartu }}>
      <Search size={19} color={w.redup} />
      <TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor={w.redup} value={nilai} onChangeText={ubah} autoCorrect={false} autoCapitalize="none" returnKeyType="search"
        style={{ flex: 1, minWidth: 0, minHeight: 48, paddingHorizontal: 10, fontFamily: H.biasa, fontSize: 16, color: w.tinta }} />
      {!!nilai && <Pressable accessibilityRole="button" accessibilityLabel="Hapus pencarian" onPress={() => ubah('')} style={{ width: 46, height: 48, alignItems: 'center', justifyContent: 'center' }}><X size={18} color={w.redup} /></Pressable>}
    </View>
  );
}
export function Pil({ label, dipilih, tekan }: { label: string; dipilih: boolean; tekan: () => void }) {
  const { w } = useTema();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: dipilih }} onPress={tekan} hitSlop={3}
      style={{ minHeight: 40, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: dipilih ? w.utama : w.tepi, backgroundColor: dipilih ? w.utama : w.kartu }}>
      <Teks kecil tebal warna={dipilih ? w.atasUtama : w.tinta}>{label}</Teks>
    </Pressable>
  );
}
export function Lencana({ status }: { status: string }) {
  const { w } = useTema();
  const [bg, fg] = status === 'diterbitkan' ? [w.ok, w.okT] : status === 'ditolak' || status === 'dibatalkan' ? [w.buruk, w.burukT] : [w.awas, w.awasT];
  return (
    <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 11, paddingVertical: 4, borderRadius: 20, backgroundColor: bg }}>
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: fg }} /><Teks kecil tebal warna={fg}>{STATUS[status] ?? status}</Teks>
    </View>
  );
}
export function Data({ baris }: { baris: [string, string | number | null | undefined][] }) {
  const { w } = useTema();
  return (
    <View>{baris.filter(([, v]) => v).map(([k, v], i) => (
      <View key={k} style={{ flexDirection: 'row', gap: 12, paddingVertical: 9, borderTopWidth: i ? 1 : 0, borderTopColor: w.garis }}>
        <Teks redup style={{ width: 118, fontSize: 15 }}>{k}</Teks><Teks tebal style={{ flex: 1, fontSize: 15 }}>{v}</Teks>
      </View>))}
    </View>
  );
}
export function Alur({ langkah }: { langkah: Langkah[] }) {
  const { w } = useTema();
  return (
    <View style={{ flexDirection: 'row' }}>{langkah.map((l, i) => {
      const isi = l.keadaan === 'selesai' ? w.utama : l.keadaan === 'gagal' ? w.bahaya : l.keadaan === 'kini' ? w.pilih : w.kartu;
      return (
        <View key={l.nama} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
          {i > 0 && <View style={{ position: 'absolute', top: 15, left: '-50%', right: '50%', marginHorizontal: 16, height: 2, backgroundColor: langkah[i - 1]!.keadaan === 'selesai' ? w.utama : w.garis }} />}
          <View style={{ width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: l.keadaan === 'nanti' ? w.tepi : l.keadaan === 'gagal' ? w.bahaya : w.utama, backgroundColor: isi, alignItems: 'center', justifyContent: 'center' }}>
            {l.keadaan === 'selesai' ? <Check size={16} strokeWidth={3} color={w.atasUtama} /> : l.keadaan === 'gagal' ? <X size={16} strokeWidth={3} color={w.atasBahaya} /> : <Teks kecil tebal warna={l.keadaan === 'kini' ? w.pilihTinta : w.redup}>{i + 1}</Teks>}
          </View>
          <Teks tebal warna={l.keadaan === 'gagal' ? w.burukT : l.keadaan === 'nanti' ? w.redup : w.tinta} style={{ fontSize: 13, lineHeight: 17, textAlign: 'center' }}>{l.nama}</Teks>
        </View>);
    })}</View>
  );
}
/** activeThumbColor is only read in the browser, where the knob is green without it. */
export function Sakelar({ label, nilai, ubah }: { label: string; nilai: boolean; ubah: (v: boolean) => void }) {
  const { w } = useTema();
  return <Switch accessibilityLabel={label} value={nilai} onValueChange={ubah} trackColor={{ true: w.utama, false: w.tepi }} thumbColor="#ffffff" {...({ activeThumbColor: '#ffffff' } as object)} />;
}
export function Memuat() {
  const { w } = useTema();
  return <View style={{ padding: 48 }}><ActivityIndicator size="large" color={w.utama} /></View>;
}
