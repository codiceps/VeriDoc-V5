import { Link, router, usePathname } from 'expo-router';
import { ArrowUpDown, ChevronRight, GraduationCap, School } from '../../lib/ikon';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { get } from '../../lib/api';
import { JENIS, langkahSurat, pilihanSurat, SEDANG, tanggal } from '../../lib/label';
import { useNotifikasi } from '../../lib/notifikasi';
import { useSesi } from '../../lib/sesi';
import { useTema } from '../../lib/tema';
import { Alur, Cari, Galat, Judul, Kartu, Layar, Lencana, Memuat, Pil, Sub, Teks, Tombol } from '../../lib/ui';

const SARING: Record<'semua' | 'proses' | 'terbit' | 'gagal', [string, (status: string) => boolean]> = {
  semua: ['Semua', () => true], proses: ['Diproses', (t) => t.startsWith('menunggu')], terbit: ['Diterbitkan', (t) => t === 'diterbitkan'], gagal: ['Ditolak atau batal', (t) => t === 'ditolak' || t === 'dibatalkan'],
};

export default function Beranda() {
  const m = useSesi().saya!.mahasiswa;
  const { w } = useTema();
  const [data, setData] = useState<any[]>();
  const [e, setE] = useState('');
  const [segar, setSegar] = useState(false);
  const [cari, setCari] = useState('');
  const [saring, setSaring] = useState<keyof typeof SARING>('semua');
  const [lama, setLama] = useState(false);
  const kata = cari.toLowerCase().trim().split(/\s+/);
  const baris = data?.filter((x) => SARING[saring][1](x.status) && kata.every((k) => `${JENIS[x.jenis]} ${x.nomor ?? ''} ${x.keperluan}`.toLowerCase().includes(k)))
    .sort((a, b) => (Date.parse(b.dibuat) - Date.parse(a.dibuat)) * (lama ? -1 : 1));
  const muat = useCallback(async () => {
    try { setData(await get('/surat')); setE(''); } catch (x) { setE((x as Error).message); }
  }, []);
  // Not useFocusEffect: it does not run when signing in swaps this screen into view.
  const path = usePathname();
  const { terbaru } = useNotifikasi();
  useEffect(() => { if (path === '/') void muat(); }, [path, muat, terbaru]);
  const proses = data?.filter((x) => x.status.startsWith('menunggu')) ?? [];
  return (
    <Layar refreshControl={<RefreshControl tintColor={w.utama} colors={[w.utama]} refreshing={segar} onRefresh={async () => { setSegar(true); await muat(); setSegar(false); }} />}>
      <View><Judul>Halo, {m?.nama}</Judul><Teks redup>{m?.nim}, {m?.prodi}</Teks></View>
      {proses.map((x) => (
        <Kartu key={x.id}>
          <View style={{ gap: 2 }}><Sub>{JENIS[x.jenis]}</Sub><Teks>{SEDANG[x.status]}</Teks></View>
          <Alur langkah={langkahSurat(x)} />
          <Tombol jenis="garis" label="Lihat detail" aksi={() => router.push(`/surat/${x.id}`)} />
        </Kartu>))}
      {m && data && <><Sub>Ajukan surat</Sub>
        {pilihanSurat(m.status, data).map((p) => {
          const I = p.jenis === 'lulus' ? GraduationCap : School, bisa = p.boleh || !!p.id, warna = bisa ? w.atasLangit : w.redup;
          return (
            <Pressable key={p.jenis} accessibilityRole="button" accessibilityLabel={`${bisa ? 'Ajukan ' : ''}${JENIS[p.jenis]}`} accessibilityHint={p.ket} disabled={!bisa} onPress={() => router.push(p.id ? `/surat/${p.id}` : `/ajukan/${p.jenis}`)}
              style={({ pressed }) => ({ flexDirection: 'row', gap: 14, padding: 18, borderRadius: 16, borderWidth: 1, borderStyle: bisa ? 'solid' : 'dashed', borderColor: bisa ? w.langit : w.tepi, backgroundColor: bisa ? w.langit : 'transparent', opacity: pressed ? 0.75 : 1 })}>
              <I size={28} strokeWidth={1.7} color={warna} />
              <View style={{ flex: 1, gap: 3 }}><Teks tebal warna={warna}>{JENIS[p.jenis]}</Teks><Teks warna={warna} style={{ fontSize: 15, lineHeight: 21 }}>{p.ket}</Teks></View>
              {bisa && <ChevronRight size={20} color={warna} style={{ alignSelf: 'center' }} />}
            </Pressable>);
        })}</>}
      <Sub>Surat saya</Sub>
      <Galat>{e}</Galat>
      {!data && !e && <Memuat />}
      {data?.length === 0 && <Kartu><Teks tebal>Belum ada surat</Teks><Teks redup>Surat yang Anda ajukan akan muncul di sini, lengkap dengan statusnya.</Teks></Kartu>}
      {!!data?.length && <View style={{ gap: 10 }}>
        <Cari label="Cari nomor atau keperluan" nilai={cari} ubah={setCari} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(Object.keys(SARING) as (keyof typeof SARING)[]).map((k) => <Pil key={k} label={SARING[k][0]} dipilih={saring === k} tekan={() => setSaring(k)} />)}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Teks redup kecil>{baris!.length === data.length ? `${data.length} surat` : `${baris!.length} dari ${data.length} surat`}</Teks>
          <Pressable accessibilityRole="button" accessibilityLabel={`Urutan: ${lama ? 'terlama' : 'terbaru'} dahulu. Ganti urutan`} onPress={() => setLama(!lama)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingLeft: 12 }}>
            <ArrowUpDown size={16} color={w.redup} /><Teks tebal kecil>{lama ? 'Terlama dahulu' : 'Terbaru dahulu'}</Teks>
          </Pressable>
        </View>
      </View>}
      {!!data?.length && !baris?.length && <Kartu><Teks tebal>Tidak ada surat yang cocok</Teks><Tombol jenis="garis" label="Hapus filter" aksi={() => { setCari(''); setSaring('semua'); }} /></Kartu>}
      {baris?.map((x) => {
        return (
          <Link key={x.id} href={`/surat/${x.id}`} asChild>
            <Pressable accessibilityRole="button" style={{ gap: 12, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: w.garis, backgroundColor: w.kartu }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ flex: 1 }}><Teks tebal>{JENIS[x.jenis]}</Teks><Teks kecil>{x.keperluan}</Teks><Teks redup kecil>{x.nomor ?? 'Belum bernomor'}, {tanggal(x.dibuat)}</Teks></View>
                <ChevronRight size={20} color={w.redup} />
              </View>
              <Lencana status={x.status} />
            </Pressable>
          </Link>);
      })}
    </Layar>
  );
}
