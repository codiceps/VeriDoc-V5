import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { waktu } from '../../lib/label';
import { useNotifikasi } from '../../lib/notifikasi';
import { useTema } from '../../lib/tema';
import { Galat, Kartu, Layar, Memuat, Teks, Tombol } from '../../lib/ui';

export default function Notifikasi() {
  const { daftar, belum, galat, muat, baca } = useNotifikasi();
  const { w } = useTema();
  const [segar, setSegar] = useState(false);
  return (
    <Layar refreshControl={<RefreshControl tintColor={w.utama} colors={[w.utama]} refreshing={segar} onRefresh={async () => { setSegar(true); await muat(); setSegar(false); }} />}>
      {!daftar && (galat ? <Galat>{galat}</Galat> : <Memuat />)}
      {belum > 0 && <Tombol jenis="garis" label="Tandai semua dibaca" aksi={() => baca()} />}
      {daftar?.length === 0 && <Kartu><Teks tebal>Belum ada notifikasi</Teks><Teks redup>Setiap perkembangan surat akan muncul di sini.</Teks></Kartu>}
      {daftar?.map((n) => (
        <Pressable key={n.id} accessibilityRole="button" accessibilityLabel={`${n.dibaca ? '' : 'Belum dibaca. '}${n.judul}. ${n.isi}`} onPress={() => router.push(`/surat/${n.surat_id}`)}
          style={({ pressed }) => ({ gap: 3, padding: 16, borderRadius: 14, borderWidth: n.dibaca ? 1 : 2, borderColor: n.dibaca ? w.garis : w.utama, backgroundColor: w.kartu, opacity: pressed ? 0.7 : 1 })}>
          <View style={{ flexDirection: 'row', gap: 10 }}><Teks tebal style={{ flex: 1 }}>{n.judul}</Teks>{!n.dibaca && <Teks kecil tebal warna={w.utama}>Baru</Teks>}</View>
          <Teks style={{ fontSize: 15, lineHeight: 22 }}>{n.isi}</Teks><Teks redup kecil>{waktu(n.dibuat)}</Teks>
        </Pressable>))}
    </Layar>
  );
}
