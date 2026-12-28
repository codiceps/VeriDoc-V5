import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import { FileText, Share2, ShieldCheck } from '../../lib/ikon';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { get } from '../../lib/api';
import { bagikanPdf, bukaPdf } from '../../lib/berkas';
import { AKSI, JENIS, langkahSurat, PERAN, SEDANG, tanggal, waktu } from '../../lib/label';
import { useNotifikasi } from '../../lib/notifikasi';
import { useTema } from '../../lib/tema';
import { Alur, Data, Galat, Judul, Kartu, Layar, Lencana, Memuat, Sub, Teks, Tombol } from '../../lib/ui';

export default function Surat() {
  const { id, terkirim } = useLocalSearchParams<{ id: string; terkirim?: string }>();
  const { daftar, terbaru, baca } = useNotifikasi();
  const belumDibaca = !!daftar?.some((n) => n.surat_id === id && !n.dibaca);
  useEffect(() => { if (belumDibaca) void baca(id); }, [belumDibaca, id, baca]);
  const { w } = useTema();
  const [x, setX] = useState<any>();
  const [e, setE] = useState('');
  useEffect(() => { get(`/surat/${id}`).then((d) => { setX(d); setE(''); }, (z) => setE(z.message)); }, [id, terbaru]);
  if (!x) return <Layar>{e ? <Galat>{e}</Galat> : <Memuat />}</Layar>;
  const d = x.data, o = d.orang_tua, nama = `${JENIS[x.jenis]} ${d.nim}`, pdf = `/surat/${id}/pdf`;
  const terakhir = x.riwayat.at(-1);
  const sudah = !!x.url_verifikasi;
  return (
    <Layar>
      {terkirim && <Kartu warna={w.ok}><Teks tebal warna={w.okT}>Pengajuan terkirim</Teks><Teks warna={w.okT}>Perkembangannya akan muncul di Notifikasi.</Teks></Kartu>}
      <View style={{ gap: 10 }}><Judul>{JENIS[x.jenis]}</Judul><Lencana status={x.status} /></View>
      {['ditolak', 'dibatalkan'].includes(x.status) && terakhir?.alasan && <Galat>{`Alasan: ${terakhir.alasan}`}</Galat>}
      <Kartu><Alur langkah={langkahSurat(x)} />{SEDANG[x.status] && <Teks>{SEDANG[x.status]}</Teks>}</Kartu>
      {x.status === 'ditolak' && <Tombol label="Ajukan lagi" aksi={() => router.push(`/ajukan/${x.jenis}`)} />}
      <Tombol ikon={FileText} jenis={sudah ? 'utama' : 'garis'} label={sudah ? 'Buka surat' : 'Lihat draf surat'} galat={setE} aksi={() => bukaPdf(pdf, nama)} />
      {sudah && <>
        <Tombol ikon={Share2} jenis="garis" label="Simpan atau bagikan PDF" galat={setE} aksi={() => bagikanPdf(pdf, nama)} />
        <Tombol ikon={ShieldCheck} jenis="garis" label="Buka halaman verifikasi" galat={setE} aksi={() => Linking.openURL(x.url_verifikasi)} />
      </>}
      <Galat>{e}</Galat>
      <Kartu><Sub>Data surat</Sub>
        <Data baris={[['Nomor', x.nomor ?? 'Belum ada'], ['Nama', d.nama], ['NIM', d.nim], ['Prodi', d.prodi], ['Lahir', `${d.tempat_lahir}, ${tanggal(d.tanggal_lahir)}`],
          ...(x.jenis === 'lulus' ? [['Tanggal lulus', tanggal(d.tanggal_lulus)], ['IPK', d.ipk?.toFixed(2).replace('.', ',')]] : [['Semester', `${d.semester}, ${d.tahun_akademik}`]]) as [string, string][],
          ['Keperluan', d.keperluan], ['Kepada', d.ditujukan_kepada]]} /></Kartu>
      {o && <Kartu><Sub>Data orang tua</Sub><Data baris={[['Nama', o.nama], ['Pekerjaan', o.pekerjaan], ['NIP', o.nip], ['Pangkat', o.pangkat], ['Instansi', o.instansi]]} /></Kartu>}
      <Kartu><Sub>Riwayat</Sub>{x.riwayat.map((r: any, i: number) => (
        <View key={i} style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ width: 11, height: 11, marginTop: 7, borderRadius: 6, backgroundColor: r.alasan ? w.bahaya : w.utama }} />
          <View style={{ flex: 1 }}><Teks tebal>{AKSI[r.aksi]} oleh {PERAN[r.peran]}</Teks><Teks redup kecil>{waktu(r.pada)}</Teks>{r.alasan && <Teks>{r.alasan}</Teks>}</View>
        </View>))}
      </Kartu>
    </Layar>
  );
}
