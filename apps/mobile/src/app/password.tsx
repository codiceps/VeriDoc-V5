import { router } from 'expo-router';
import { useState } from 'react';
import { post } from '../lib/api';
import { useSesi } from '../lib/sesi';
import { Galat, Isian, Judul, Layar, Teks, Tombol } from '../lib/ui';

export default function Password() {
  const { saya, masuk, keluar } = useSesi();
  const awal = !!saya?.wajib_ganti_password;
  const [lama, setLama] = useState('');
  const [baru, setBaru] = useState('');
  const [ulang, setUlang] = useState('');
  const [e, setE] = useState('');
  return (
    <Layar>
      <Judul>{awal ? 'Buat password Anda sendiri' : 'Ganti password'}</Judul>
      {awal && <Teks redup>Password awal hanya untuk masuk pertama kali.</Teks>}
      <Isian label="Password sekarang" value={lama} onChangeText={setLama} secureTextEntry autoComplete="current-password" />
      <Isian label="Password baru, minimal 8 karakter" value={baru} onChangeText={setBaru} secureTextEntry autoComplete="new-password" />
      <Isian label="Ulangi password baru" value={ulang} onChangeText={setUlang} secureTextEntry autoComplete="new-password" />
      <Galat>{e}</Galat>
      <Tombol label="Simpan password" galat={setE} mati={!lama || baru.length < 8} aksi={async () => {
        if (baru !== ulang) throw new Error('Kedua password baru tidak sama');
        const { token } = await post('/saya/password', { lama, baru });
        await masuk(token);
        if (!awal) router.back();
      }} />
      {awal && <Tombol label="Keluar" jenis="garis" aksi={keluar} />}
    </Layar>
  );
}
