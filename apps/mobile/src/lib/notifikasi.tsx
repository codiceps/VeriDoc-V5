import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { get, post } from './api';

export interface Notif { id: number; surat_id: string; judul: string; isi: string; dibuat: string; dibaca: boolean }
interface Nilai { daftar?: Notif[]; belum: number; /** Changes when something new arrives, so screens know to reload. */ terbaru: number; galat: string; muat: () => Promise<void>; baca: (suratId?: string) => Promise<void> }
const Ctx = createContext<Nilai | null>(null);
export const useNotifikasi = () => use(Ctx)!;

/** Asks the server every 20 seconds while the app is open. A closed app only hears of news through push, which needs an installed build. */
export function PenyediaNotifikasi({ aktif, children }: { aktif: boolean; children: ReactNode }) {
  const [isi, setIsi] = useState<{ daftar: Notif[]; belum: number }>();
  const [galat, setGalat] = useState('');
  const muat = useCallback(async () => {
    try { setIsi(await get('/notifikasi')); setGalat(''); } catch (e) { setGalat((e as Error).message); }
  }, []);
  const baca = useCallback(async (surat_id?: string) => { await post('/notifikasi/baca', { surat_id }).catch(() => {}); await muat(); }, [muat]);
  useEffect(() => {
    if (!aktif) return setIsi(undefined);
    const cek = () => { if (AppState.currentState !== 'background') void muat(); };
    cek();
    const t = setInterval(cek, 20_000);
    const a = AppState.addEventListener('change', (s) => { if (s === 'active') cek(); });
    return () => { clearInterval(t); a.remove(); };
  }, [aktif, muat]);
  const nilai = useMemo<Nilai>(() => ({ daftar: isi?.daftar, belum: isi?.belum ?? 0, terbaru: isi?.daftar[0]?.id ?? 0, galat, muat, baca }), [isi, galat, muat, baca]);
  return <Ctx value={nilai}>{children}</Ctx>;
}
