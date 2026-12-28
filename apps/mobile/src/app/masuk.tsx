import { router } from 'expo-router';
import { ScanLine } from '../lib/ikon';
import { useState } from 'react';
import { View } from 'react-native';
import { post } from '../lib/api';
import { useSesi } from '../lib/sesi';
import { Galat, Isian, Judul, Layar, Logo, Teks, Tombol } from '../lib/ui';

export default function Masuk() {
  const { masuk } = useSesi();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [e, setE] = useState('');
  return (
    <Layar>
      <View style={{ gap: 14, paddingTop: 28, paddingBottom: 12 }}>
        <Logo ukuran={72} />
        <View style={{ gap: 4 }}><Judul>Masuk ke Veridoc</Judul><Teks redup>Surat akademik STMIK IKMI Cirebon untuk mahasiswa. Password awal diberikan oleh kampus.</Teks></View>
      </View>
      <Isian label="NIM" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} autoComplete="username" />
      <Isian label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" />
      <Galat>{e}</Galat>
      <Tombol label="Masuk" galat={setE} mati={!username.trim() || !password}
        aksi={async () => masuk((await post('/login', { username: username.trim(), password })).token)} />
      <Tombol ikon={ScanLine} label="Pindai QR Code tanpa masuk" jenis="garis" aksi={() => router.push('/pindai-umum')} />
    </Layar>
  );
}
