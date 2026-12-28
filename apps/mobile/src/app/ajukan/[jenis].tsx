import { router, useLocalSearchParams } from 'expo-router';
import { Paperclip } from '../../lib/ikon';
import { useEffect, useState } from 'react';
import { BackHandler, Pressable, View } from 'react-native';
import { post } from '../../lib/api';
import { pilihBukti, type Bukti } from '../../lib/berkas';
import { JENIS, pilihanSurat, tanggal } from '../../lib/label';
import { useSesi } from '../../lib/sesi';
import { useTema } from '../../lib/tema';
import { Data, Galat, Isian, Judul, Kartu, Layar, Sakelar, Sub, Teks, Tombol } from '../../lib/ui';

export default function Ajukan() {
  const { jenis } = useLocalSearchParams<{ jenis: string }>();
  const m = useSesi().saya!.mahasiswa!;
  const aktif = jenis === 'aktif_kuliah';
  const [f, setF] = useState<Record<string, string>>({});
  const [pns, setPns] = useState(false);
  const [bukti, setBukti] = useState<Bukti | null>(null);
  const [setuju, setSetuju] = useState(false);
  const [e, setE] = useState('');
  const [n, setN] = useState(0);
  const { w } = useTema();
  const isi = (k: string, label: string, max: number, p = {}) => <Isian label={label} value={f[k] ?? ''} onChangeText={(v) => setF((x) => ({ ...x, [k]: v }))} maxLength={max} {...p} />;
  const ada = (k: string) => !!f[k]?.trim();
  const lengkap = setuju && ada('keperluan') && (!aktif || (ada('kepada') && ada('ortu') && ada('pekerjaan') && !!bukti));
  const langkah = aktif ? ['Isi surat', 'Data orang tua', 'Periksa dan kirim'] : ['Isi surat', 'Periksa dan kirim'];
  const nama = langkah[n]!;
  const terisi = nama === 'Isi surat' ? ada('keperluan') && (!aktif || ada('kepada')) : ada('ortu') && ada('pekerjaan') && !!bukti;
  // Android's back button goes one step back instead of dropping the whole form.
  useEffect(() => {
    if (!n) return;
    const b = BackHandler.addEventListener('hardwareBackPress', () => { setN(n - 1); return true; });
    return () => b.remove();
  }, [n]);
  if (!pilihanSurat(m.status).some((p) => p.jenis === jenis && p.boleh)) return <Layar><Judul>Surat ini tidak dapat diajukan</Judul><Tombol label="Kembali ke beranda" aksi={() => router.replace('/')} /></Layar>;
  return (
    <Layar key={nama}>
      <View style={{ gap: 10 }}><View><Teks redup>{JENIS[jenis]}</Teks><Judul>{nama}</Judul></View>
        <View accessibilityLabel={`Tahap ${n + 1} dari ${langkah.length}`} style={{ flexDirection: 'row', gap: 6 }}>{langkah.map((l, i) => <View key={l} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i <= n ? w.utama : w.garis }} />)}</View>
        <Teks redup kecil>Tahap {n + 1} dari {langkah.length}</Teks></View>
      {nama === 'Isi surat' && <Kartu>
      {isi('keperluan', 'Keperluan surat', 200, { multiline: true })}
      {isi('kepada', aktif ? 'Ditujukan kepada' : 'Ditujukan kepada (opsional)', 120)}
      {isi('wa', 'Nomor WhatsApp aktif (opsional)', 20, { keyboardType: 'phone-pad' })}
      <Teks redup kecil>Nomor WhatsApp hanya dilihat BAAK, tidak dicetak pada surat.</Teks></Kartu>}
      {nama === 'Data orang tua' && <Kartu>
        {isi('ortu', 'Nama orang tua', 100)}
        {isi('pekerjaan', 'Pekerjaan', 100)}
        <Saklar label="Orang tua adalah PNS" nilai={pns} ubah={setPns} />
        {pns && <>{isi('nip', 'NIP (opsional)', 30, { keyboardType: 'number-pad' })}{isi('pangkat', 'Pangkat/Golongan (opsional)', 60)}{isi('instansi', 'Instansi (opsional)', 120)}</>}
        <Teks redup kecil>Lampirkan bukti data orang tua, misalnya Kartu Keluarga. PDF, JPG, atau PNG, maksimal 5 MB.</Teks>
        <Tombol ikon={Paperclip} jenis="garis" label={bukti ? `Ganti bukti: ${bukti.nama}` : 'Pilih bukti'} galat={setE} aksi={async () => { const b = await pilihBukti(); if (b) setBukti(b); }} />
      </Kartu>}
      {nama === 'Periksa dan kirim' && <>
      <Kartu><Sub>Isi surat</Sub><Data baris={[['Keperluan', f.keperluan], ['Kepada', f.kepada || 'Tidak diisi'], ['WhatsApp', f.wa || 'Tidak diisi']]} /><Tombol jenis="garis" label="Ubah isi surat" aksi={() => setN(0)} /></Kartu>
      {aktif && <Kartu><Sub>Data orang tua</Sub><Data baris={[['Nama', f.ortu], ['Pekerjaan', f.pekerjaan], ...(pns ? [['NIP', f.nip], ['Pangkat', f.pangkat], ['Instansi', f.instansi]] : []) as [string, string][], ['Bukti', bukti?.nama]]} /><Tombol jenis="garis" label="Ubah data orang tua" aksi={() => setN(1)} /></Kartu>}
      <Kartu><Sub>Data dari kampus</Sub><Data baris={[['Nama', m.nama], ['NIM', m.nim], ['Prodi', m.prodi], ['Lahir', `${m.tempat_lahir}, ${tanggal(m.tanggal_lahir)}`],
        ...(aktif ? [['Semester', `${m.semester}, ${m.tahun_akademik}`]] : [['Tanggal lulus', m.tanggal_lulus && tanggal(m.tanggal_lulus)], ['IPK', m.ipk?.toFixed(2).replace('.', ',')]]) as [string, string][]]} />
      <Teks redup kecil>Jika ada yang salah, hubungi BAAK sebelum mengirim.</Teks></Kartu>
      <Saklar nilai={setuju} ubah={setSetuju} label="Saya setuju data pada surat ini dapat dilihat oleh siapa saja yang memiliki surat atau tautan QR Code-nya" />
      </>}
      <Galat>{e}</Galat>
      {nama !== 'Periksa dan kirim' ? <Tombol label="Lanjutkan" mati={!terisi} aksi={() => { setE(''); setN(n + 1); }} /> :
      <Tombol label="Kirim pengajuan" mati={!lengkap} galat={setE} aksi={async () => {
        const { id } = await post('/surat', {
          jenis, setuju, keperluan: f.keperluan, ditujukan_kepada: f.kepada, whatsapp: f.wa?.replace(/[\s-]/g, ''),
          ...(aktif && { orang_tua: { nama: f.ortu, pekerjaan: f.pekerjaan, ...(pns && { nip: f.nip, pangkat: f.pangkat, instansi: f.instansi }) }, bukti: { mime: bukti!.mime, base64: bukti!.base64 } }),
        });
        router.replace(`/surat/${id}?terkirim=1`);
      }} />}
      {n > 0 && <Tombol jenis="garis" label="Kembali" aksi={() => setN(n - 1)} />}
    </Layar>
  );
}

function Saklar({ label, nilai, ubah }: { label: string; nilai: boolean; ubah: (v: boolean) => void }) {
  return (
  <Pressable onPress={() => ubah(!nilai)} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 6 }}>
    <Teks style={{ flex: 1, fontSize: 15 }}>{label}</Teks>
    <View><Sakelar label={label} nilai={nilai} ubah={ubah} /></View>
  </Pressable>
  );
}
