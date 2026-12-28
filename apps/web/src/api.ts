import { useCallback, useEffect, useState } from 'react';

const KEY = 'veridoc.token';
export const token = {
  get: () => sessionStorage.getItem(KEY),
  set: (t: string | null) => (t ? sessionStorage.setItem(KEY, t) : sessionStorage.removeItem(KEY)),
};

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

async function send(method: string, url: string, body?: unknown, type = 'application/json') {
  const t = token.get();
  let r: Response;
  try {
    r = await fetch(`/api${url}`, {
      method,
      headers: { ...(t && { authorization: `Bearer ${t}` }), ...(body !== undefined && { 'content-type': type }) },
      body: body === undefined ? undefined : type === 'application/json' ? JSON.stringify(body) : (body as BodyInit),
    });
  } catch {
    throw new ApiError(0, 'Server tidak dapat dihubungi. Periksa koneksi Anda');
  }
  if (!r.ok) {
    const pesan = await r.json().then((j) => j.pesan, () => null);
    if (r.status === 401 && t && url !== '/login') {
      token.set(null);
      if (!location.pathname.startsWith('/verifikasi')) location.assign('/');
    }
    throw new ApiError(r.status, pesan ?? 'Terjadi kesalahan pada server');
  }
  return r;
}
export const get = async <T = any>(url: string): Promise<T> => (await send('GET', url)).json();
export const kirim = async <T = any>(method: 'POST' | 'PUT' | 'PATCH', url: string, body: unknown = {}, type?: string): Promise<T> =>
  (await send(method, url, body, type)).json();
export const file = async (url: string) => (await send('GET', url)).blob();

export function useData<T = any>(url: string | null) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<ApiError>();
  const muat = useCallback(async () => {
    if (!url) return;
    try { setData(await get<T>(url)); setError(undefined); } catch (e) { setError(e as ApiError); }
  }, [url]);
  useEffect(() => { setData(undefined); void muat(); }, [muat]);
  // A new notification means something changed on the server, so open pages refresh themselves.
  useEffect(() => { addEventListener('veridoc:baru', muat); return () => removeEventListener('veridoc:baru', muat); }, [muat]);
  return { data, error, muat, setData };
}

export interface Saya { id: string; username: string; nama: string; peran: 'mahasiswa' | 'baak' | 'kaprodi' | 'wk1' | 'admin'; wajib_ganti_password: boolean; mahasiswa?: Mahasiswa }
export interface Mahasiswa { nim: string; nama: string; prodi: string; status: 'aktif' | 'lulus' | 'nonaktif'; tempat_lahir: string; tanggal_lahir: string; semester: number; tahun_akademik: string; ipk: number | null; tanggal_lulus: string | null }

export const JENIS: Record<string, string> = { aktif_kuliah: 'Surat Keterangan Aktif Kuliah', lulus: 'Surat Keterangan Lulus' };
export const STATUS: Record<string, string> = {
  menunggu_baak: 'Menunggu BAAK', menunggu_kaprodi: 'Menunggu Kaprodi',
  menunggu_ttd: 'Menunggu tanda tangan', diterbitkan: 'Diterbitkan', ditolak: 'Ditolak', dibatalkan: 'Dibatalkan',
};
export const AKSI: Record<string, string> = {
  ajukan: 'Mengajukan', setujui: 'Menyetujui', tanda_tangan: 'Menandatangani', tolak: 'Menolak', batalkan: 'Membatalkan',
};
export const PERAN: Record<string, string> = { mahasiswa: 'Mahasiswa', baak: 'BAAK', kaprodi: 'Kaprodi', wk1: 'Wakil Ketua Bidang 1', admin: 'Admin' };
const f = (o: Intl.DateTimeFormatOptions) => (v: string) => new Intl.DateTimeFormat('id-ID', { ...o, timeZone: 'Asia/Jakarta' }).format(new Date(v));
export const waktu = f({ dateStyle: 'medium', timeStyle: 'short' });
export const tanggal = f({ dateStyle: 'long' });

export interface Langkah { nama: string; keadaan: 'selesai' | 'kini' | 'nanti' | 'gagal' }
/** Where a letter stands on its approval path. */
export function langkahSurat(s: { jenis: string; status: string; riwayat: { ke: string }[] }): Langkah[] {
  const jalur = [['', 'Diajukan'], ...(s.jenis === 'lulus' ? [['menunggu_kaprodi', 'Kaprodi']] : []), ['menunggu_baak', 'BAAK'], ['menunggu_ttd', 'Tanda tangan'], ['diterbitkan', 'Diterbitkan']] as [string, string][];
  if (s.status === 'dibatalkan') return [...jalur.map(([, nama]) => ({ nama, keadaan: 'selesai' as const })), { nama: 'Dibatalkan', keadaan: 'gagal' }];
  const ditolak = s.status === 'ditolak';
  const kini = jalur.findIndex(([k]) => k === (ditolak ? s.riwayat.at(-2)?.ke : s.status));
  return jalur.map(([, nama], i) => ({
    nama: ditolak && i === kini ? `Ditolak ${nama}` : nama,
    keadaan: i < kini || s.status === 'diterbitkan' ? 'selesai' : i > kini ? 'nanti' : ditolak ? 'gagal' : 'kini',
  }));
}

/** What happens while a letter waits, in words a student understands. */
export const SEDANG: Record<string, string> = {
  menunggu_kaprodi: 'Kaprodi sedang memeriksa pengajuan Anda.',
  menunggu_baak: 'BAAK sedang memeriksa data Anda dan akan memberi nomor surat.',
  menunggu_ttd: 'Surat sudah bernomor. Tinggal ditandatangani Wakil Ketua Bidang 1.',
};

export interface PilihanSurat { jenis: 'aktif_kuliah' | 'lulus'; boleh: boolean; ket: string; id?: string }
/** Both kinds of letter are always shown. One that cannot be requested says why. */
export function pilihanSurat(m: Mahasiswa, surat: { id: string; jenis: string; status: string }[] = []): PilihanSurat[] {
  return (['aktif_kuliah', 'lulus'] as const).map((jenis) => {
    const proses = surat.find((s) => s.jenis === jenis && s.status.startsWith('menunggu'));
    if (proses) return { jenis, boleh: false, id: proses.id, ket: 'Pengajuan Anda masih diproses.' };
    if (m.status === 'nonaktif') return { jenis, boleh: false, ket: 'Anda tercatat nonaktif. Hubungi BAAK jika ini keliru.' };
    if (jenis === 'aktif_kuliah') return m.status === 'lulus' ? { jenis, boleh: false, ket: 'Hanya untuk mahasiswa aktif. Anda sudah tercatat lulus.' }
      : { jenis, boleh: true, ket: 'Untuk beasiswa, tunjangan orang tua, dan keperluan lain selama kuliah. Siapkan Kartu Keluarga.' };
    return m.status === 'lulus' ? { jenis, boleh: true, ket: 'Untuk melamar kerja atau melanjutkan studi.' }
      : { jenis, boleh: false, ket: 'Terbuka setelah Anda tercatat lulus di data kampus. Sudah lulus? Hubungi BAAK.' };
  });
}
