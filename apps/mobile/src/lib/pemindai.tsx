import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Linking from 'expo-linking';
import { usePathname } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';
import { get } from './api';
import { useTema } from './tema';
import { Galat, Layar, Memuat, Teks, Tombol } from './ui';

/** Opens a scanned code only when it leads to the real Veridoc site. A forged letter can carry any link it likes. */
export function Pemindai({ path }: { path: string }) {
  const { w } = useTema();
  const [izin, minta] = useCameraPermissions();
  const fokus = usePathname() === path;
  const sibuk = useRef(false);
  const [jeda, setJeda] = useState(false);
  const [e, setE] = useState('');
  const terbaca = async (data: string) => {
    if (sibuk.current) return;
    sibuk.current = true;
    setJeda(true); setE('');
    try {
      const { web } = await get('/info');
      const kode = data.startsWith(`${web}/verifikasi/`) ? data.slice(`${web}/verifikasi/`.length) : '';
      if (!/^[\w-]{32}$/.test(kode)) throw new Error('QR Code ini bukan dari Veridoc. Jangan percaya surat yang memuatnya sebelum diperiksa ke BAAK.');
      await Linking.openURL(data);
    } catch (x) { setE((x as Error).message); }
  };
  const lagi = () => { sibuk.current = false; setJeda(false); setE(''); };
  if (!izin) return <Layar><Memuat /></Layar>;
  if (!izin.granted) return (
    <Layar>
      <Teks>Veridoc memerlukan kamera untuk memindai QR Code pada surat.</Teks>
      {izin.canAskAgain ? <Tombol label="Izinkan kamera" aksi={minta} /> : <Tombol label="Buka pengaturan" aksi={() => Linking.openSettings()} />}
    </Layar>
  );
  return (
    <View style={{ flex: 1, backgroundColor: w.bg }}>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        {fokus && !jeda && <CameraView style={{ flex: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={(r) => void terbaca(r.data)} />}
        {fokus && !jeda && <View pointerEvents="none" style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}><View style={{ width: 230, height: 230, borderRadius: 26, borderWidth: 4, borderColor: '#7dd3fc' }} /></View>}
      </View>
      <View style={{ padding: 18, gap: 12 }}>
        <Galat>{e}</Galat>
        {jeda ? <Tombol label="Pindai lagi" aksi={lagi} /> : <Teks>Arahkan kamera ke QR Code di bagian bawah surat.</Teks>}
      </View>
    </View>
  );
}
