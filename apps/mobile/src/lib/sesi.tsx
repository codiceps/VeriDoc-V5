import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { adaToken, ApiError, aturToken, get, post, saatSesiHabis } from './api';
import { hapusUnduhan } from './berkas';
import { daftarPush } from './push';
import { bacaToken, simpanToken } from './simpan';

export interface Mahasiswa { nim: string; nama: string; prodi: string; status: 'aktif' | 'lulus' | 'nonaktif'; tempat_lahir: string; tanggal_lahir: string; semester: number; tahun_akademik: string; ipk: number | null; tanggal_lulus: string | null }
export interface Saya { id: string; nama: string; username: string; peran: string; wajib_ganti_password: boolean; mahasiswa?: Mahasiswa }
interface Sesi { saya: Saya | null | undefined; galat: string; muat: () => Promise<void>; masuk: (token: string) => Promise<void>; keluar: () => Promise<void> }

const Ctx = createContext<Sesi | null>(null);
export const useSesi = () => use(Ctx)!;

export function PenyediaSesi({ children }: { children: ReactNode }) {
  const [saya, setSaya] = useState<Saya | null>();
  const [galat, setGalat] = useState('');
  const bersihkan = useCallback(async () => { aturToken(null); hapusUnduhan(); await simpanToken(null); setSaya(null); }, []);
  const muat = useCallback(async () => {
    setGalat('');
    if (!adaToken()) aturToken(await bacaToken());
    if (!adaToken()) return setSaya(null);
    try {
      const s = await get<Saya>('/saya');
      if (s.peran !== 'mahasiswa') return await bersihkan();
      setSaya(s);
      if (!s.wajib_ganti_password) void daftarPush();
    } catch (e) {
      if ((e as ApiError).status !== 401) setGalat((e as Error).message);
    }
  }, [bersihkan]);
  useEffect(() => { saatSesiHabis(() => void bersihkan()); void muat(); }, [muat, bersihkan]);
  const nilai = useMemo<Sesi>(() => ({
    saya, galat, muat,
    masuk: async (t) => {
      aturToken(t);
      if ((await get<Saya>('/saya')).peran !== 'mahasiswa') {
        await post('/logout').catch(() => {});
        aturToken(null);
        throw new Error('Aplikasi ini hanya untuk mahasiswa. Silakan masuk melalui halaman web Veridoc.');
      }
      await simpanToken(t);
      await muat();
    },
    keluar: async () => { await post('/logout').catch(() => {}); await bersihkan(); },
  }), [saya, galat, muat, bersihkan]);
  return <Ctx value={nilai}>{children}</Ctx>;
}
