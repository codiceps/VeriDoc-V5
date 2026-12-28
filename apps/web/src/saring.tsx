import { Search, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';

type Opsi = Record<string, string>;
export type Pilihan = Record<string, { label: string; opsi: Opsi }>;

/** Search, filter and sort choices, kept in the address so Back and reload keep them. */
export function useSaring(bawaan: string) {
  const [q, setQ] = useSearchParams();
  const nilai = (k: string) => q.get(k) ?? '';
  const ubah = (k: string, v: string) => setQ((p) => { v ? p.set(k, v) : p.delete(k); return p; }, { replace: true });
  const bersih = () => setQ((p) => { for (const k of [...p.keys()]) if (k !== 'tab' && k !== 'urut') p.delete(k); return p; }, { replace: true });
  const cocok = (...isi: unknown[]) => {
    const teks = isi.filter(Boolean).join(' ').toLowerCase();
    return nilai('cari').toLowerCase().split(/\s+/).every((kata) => teks.includes(kata));
  };
  return { nilai, ubah, bersih, cocok, urut: nilai('urut') || bawaan, aktif: [...q.keys()].some((k) => k !== 'tab' && k !== 'urut'), kunci: q.toString() };
}
export type Saring = ReturnType<typeof useSaring>;

export function BilahSaring({ s, cari, pilihan = {}, urutan, jumlah, total, benda }: { s: Saring; cari: string; pilihan?: Pilihan; urutan: Opsi; jumlah: number; total: number; benda: string }) {
  return (
    <div className="bilah">
      <div className="saring">
        <div className="cari"><Search size={18} /><input type="search" aria-label={cari} placeholder={cari} value={s.nilai('cari')} onChange={(e) => s.ubah('cari', e.target.value)} /></div>
        {Object.entries(pilihan).map(([k, p]) => (
          <select key={k} aria-label={p.label} className={s.nilai(k) ? 'dipakai' : ''} value={s.nilai(k)} onChange={(e) => s.ubah(k, e.target.value)}>
            <option value="">{p.label}</option>{Object.entries(p.opsi).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
          </select>))}
        <label className="urut"><span>Urutkan</span><select value={s.urut} onChange={(e) => s.ubah('urut', e.target.value)}>{Object.entries(urutan).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
      </div>
      <div className="hitung"><span role="status">{jumlah === total ? `${total} ${benda}` : `${jumlah} dari ${total} ${benda}`}</span>
        {s.aktif && <button type="button" onClick={s.bersih}><X size={16} />Hapus filter</button>}</div>
    </div>
  );
}

/** Draws long lists in steps; a new search starts again from the top. */
export function Bertahap<T>({ baris, kunci, langkah = 50, children }: { baris: T[]; kunci: string; langkah?: number; children: (baris: T[]) => ReactNode }) {
  const [t, setT] = useState({ kunci, n: langkah });
  const n = t.kunci === kunci ? t.n : langkah;
  return <>{children(baris.slice(0, n))}{baris.length > n && <button className="tombol garis" onClick={() => setT({ kunci, n: n + langkah })}>Tampilkan lebih banyak</button>}</>;
}

export const PRODI = Object.fromEntries(['TI', 'RPL', 'SI', 'MI', 'KA'].map((p) => [p, p]));
export const URUT_SURAT: Opsi = { terbaru: 'Terbaru', terlama: 'Terlama', nama: 'Nama A–Z', nomor: 'Nomor surat' };
const kata = (a: string, b: string) => a.localeCompare(b, 'id', { numeric: true, sensitivity: 'base' });
export const banding = (k: string) => (a: any, b: any) => kata(String(a[k] ?? ''), String(b[k] ?? ''));
export function urutkanSurat(data: any[], urut: string) {
  const baru = (a: any, b: any) => Date.parse(b.dibuat) - Date.parse(a.dibuat);
  return data.toSorted((a, b) => urut === 'terlama' ? -baru(a, b) : urut === 'nama' ? banding('nama')(a, b) || baru(a, b)
    // Letters without a number go last.
    : urut === 'nomor' ? Number(!a.nomor) - Number(!b.nomor) || banding('nomor')(a, b) || baru(a, b) : baru(a, b));
}
const WAKTU: Opsi = { 7: '7 hari terakhir', 30: '30 hari terakhir', 365: '1 tahun terakhir' };
export const PILIH_JENIS = { label: 'Semua jenis', opsi: { aktif_kuliah: 'Aktif Kuliah', lulus: 'Lulus' } }, PILIH_WAKTU = { label: 'Semua waktu', opsi: WAKTU };
export const dalamWaktu = (dibuat: string, hari: string) => !hari || Date.now() - Date.parse(dibuat) < Number(hari) * 86_400_000;
