import { router } from 'expo-router';
import { KeyRound, LogOut } from '../../lib/ikon';
import { View } from 'react-native';
import { tanggal } from '../../lib/label';
import { useSesi } from '../../lib/sesi';
import { useTema } from '../../lib/tema';
import { Data, Judul, Kartu, Layar, Sakelar, Sub, Teks, Tombol } from '../../lib/ui';

export default function Akun() {
  const { saya, keluar } = useSesi();
  const { gelap, ganti } = useTema();
  const m = saya!.mahasiswa;
  return (
    <Layar>
      <Judul>{saya!.nama}</Judul>
      {m && <Kartu><Sub>Data dari kampus</Sub>
        <Data baris={[['NIM', m.nim], ['Prodi', m.prodi], ['Lahir', `${m.tempat_lahir}, ${tanggal(m.tanggal_lahir)}`], ['Semester', m.semester], ['Tahun akademik', m.tahun_akademik],
          ['Tanggal lulus', m.tanggal_lulus && tanggal(m.tanggal_lulus)], ['IPK', m.ipk?.toFixed(2).replace('.', ',')]]} />
        <Teks redup kecil>Hubungi BAAK jika ada yang salah.</Teks></Kartu>}
      <Kartu><View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}><Teks tebal>Tampilan gelap</Teks><Teks redup kecil>Mengikuti ponsel sampai Anda mengubahnya</Teks></View>
        <Sakelar label="Tampilan gelap" nilai={gelap} ubah={ganti} />
      </View></Kartu>
      <Tombol ikon={KeyRound} label="Ganti password" jenis="garis" aksi={() => router.push('/password')} />
      <Tombol ikon={LogOut} label="Keluar" jenis="garis" aksi={keluar} />
    </Layar>
  );
}
