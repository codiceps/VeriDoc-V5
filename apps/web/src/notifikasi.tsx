import { Bell, BellOff, CheckCheck, X } from 'lucide-react';
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { get, kirim, waktu } from './api.ts';
import { Kosong, Memuat } from './ui.tsx';

interface Notif { id: number; surat_id: string; tugas: boolean; judul: string; isi: string; dibuat: string; dibaca: boolean }
interface Isi { daftar: Notif[]; belum: number; tugas: number }
interface Nilai { isi?: Isi; muat: () => Promise<void>; baca: (suratId?: string) => Promise<void> }
const Ctx = createContext<Nilai>({ muat: async () => {}, baca: async () => {} });
export const useNotifikasi = () => use(Ctx);

/** Asks the server every 20 seconds while the page is visible, and at once when the person comes back to it. */
export function PenyediaNotifikasi({ children }: { children: ReactNode }) {
  const [isi, setIsi] = useState<Isi>();
  const [baru, setBaru] = useState<Notif | null>(null);
  const terakhir = useRef<number>(undefined);
  const muat = useCallback(async () => {
    try {
      const x = await get<Isi>('/notifikasi');
      const puncak = x.daftar[0]?.id ?? 0;
      if (terakhir.current !== undefined && puncak > terakhir.current) {
        if (!x.daftar[0]!.dibaca) setBaru(x.daftar[0]!);
        dispatchEvent(new Event('veridoc:baru'));
      }
      terakhir.current = puncak;
      setIsi(x);
    } catch { /* The next round tries again. Pages show their own errors. */ }
  }, []);
  useEffect(() => {
    const cek = () => { if (!document.hidden) void muat(); };
    cek();
    const t = setInterval(cek, 20_000);
    document.addEventListener('visibilitychange', cek);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', cek); };
  }, [muat]);
  useEffect(() => { if (!baru) return; const t = setTimeout(() => setBaru(null), 10_000); return () => clearTimeout(t); }, [baru]);
  const baca = useCallback(async (surat_id?: string) => { await kirim('POST', '/notifikasi/baca', { surat_id }).catch(() => {}); await muat(); }, [muat]);
  const nilai = useMemo<Nilai>(() => ({ isi, muat, baca }), [isi, muat, baca]);
  return (
    <Ctx value={nilai}>
      {children}
      <div className="kabar" role="status">{baru && <div><Bell size={20} />
        <Link to={`/surat/${baru.surat_id}`} onClick={() => setBaru(null)}><strong>{baru.judul}</strong><span>{baru.isi}</span></Link>
        <button type="button" aria-label="Tutup" onClick={() => setBaru(null)}><X size={18} /></button></div>}
      </div>
    </Ctx>
  );
}

export function Notifikasi() {
  const { isi, baca } = useNotifikasi();
  const pergi = useNavigate();
  const [semua, setSemua] = useState(true);
  const daftar = isi?.daftar.filter((n) => semua || !n.dibaca);
  return (
    <main className="sedang">
      <div className="judul"><h1>Notifikasi</h1>{!!isi?.belum && <button className="tombol garis" onClick={() => baca()}><CheckCheck size={18} />Tandai semua dibaca</button>}</div>
      <div className="alat"><div className="tab"><button aria-pressed={semua} onClick={() => setSemua(true)}>Semua</button><button aria-pressed={!semua} onClick={() => setSemua(false)}>Belum dibaca{isi && <b>{isi.belum}</b>}</button></div></div>
      {!isi && <Memuat />}
      {daftar?.length === 0 && <Kosong ikon={BellOff} judul={semua ? 'Belum ada notifikasi' : 'Semua sudah dibaca'}>{semua && 'Setiap perkembangan surat akan muncul di sini.'}</Kosong>}
      {!!daftar?.length && <ul className="daftar pesan">{daftar.map((n) => (
        <li key={n.id} className={n.dibaca ? '' : 'baru'}><Link to={`/surat/${n.surat_id}`} onClick={(e) => { e.preventDefault(); pergi(`/surat/${n.surat_id}`, { state: { asal: '/notifikasi' } }); }}>
          <span><strong>{n.judul}</strong>{!n.dibaca && <em>Belum dibaca</em>}<span>{n.isi}</span><small>{waktu(n.dibuat)}</small></span>
        </Link></li>))}
      </ul>}
    </main>
  );
}
