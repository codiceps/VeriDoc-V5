export type Jenis = 'aktif_kuliah' | 'lulus';
export const JENIS: Record<string, string> = { aktif_kuliah: 'Surat Keterangan Aktif Kuliah', lulus: 'Surat Keterangan Lulus' };
export const STATUS: Record<string, string> = {
  menunggu_baak: 'Menunggu BAAK', menunggu_kaprodi: 'Menunggu Kaprodi',
  menunggu_ttd: 'Menunggu tanda tangan', diterbitkan: 'Diterbitkan', ditolak: 'Ditolak', dibatalkan: 'Dibatalkan',
};
export const AKSI: Record<string, string> = { ajukan: 'Diajukan', setujui: 'Disetujui', tanda_tangan: 'Ditandatangani', tolak: 'Ditolak', batalkan: 'Dibatalkan' };
export const PERAN: Record<string, string> = { mahasiswa: 'Mahasiswa', baak: 'BAAK', kaprodi: 'Kaprodi', wk1: 'Wakil Ketua Bidang 1', admin: 'Admin' };

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
/** Always shown in WIB. Written by hand because phone JavaScript engines differ in Indonesian date support. */
const wib = (v: string) => new Date(new Date(v).getTime() + 7 * 3_600_000);
export const tanggal = (v: string) => { const d = wib(v); return `${d.getUTCDate()} ${BULAN[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
export const waktu = (v: string) => `${tanggal(v)}, ${wib(v).toISOString().slice(11, 16).replace(':', '.')}`;

export interface Langkah { nama: string; keadaan: 'selesai' | 'kini' | 'nanti' | 'gagal' }
/** Where a letter stands on its approval path. The list has no history, so a rejected letter there shows no failed step. */
export function langkahSurat(s: { jenis: string; status: string; riwayat?: { ke: string }[] }): Langkah[] {
  const jalur = [['', 'Diajukan'], ...(s.jenis === 'lulus' ? [['menunggu_kaprodi', 'Kaprodi']] : []), ['menunggu_baak', 'BAAK'], ['menunggu_ttd', 'Tanda tangan'], ['diterbitkan', 'Terbit']] as [string, string][];
  if (s.status === 'dibatalkan') return [...jalur.slice(0, -1).map(([, nama]) => ({ nama, keadaan: 'selesai' as const })), { nama: 'Dibatalkan', keadaan: 'gagal' }];
  const ditolak = s.status === 'ditolak';
  const kini = jalur.findIndex(([k]) => k === (ditolak ? s.riwayat?.at(-2)?.ke : s.status));
  return jalur.map(([, nama], i) => ({ nama, keadaan: i < kini || s.status === 'diterbitkan' ? 'selesai' : i > kini ? 'nanti' : ditolak ? 'gagal' : 'kini' }));
}

export const SEDANG: Record<string, string> = {
  menunggu_kaprodi: 'Kaprodi sedang memeriksa pengajuan Anda.',
  menunggu_baak: 'BAAK sedang memeriksa data Anda dan akan memberi nomor surat.',
  menunggu_ttd: 'Surat sudah bernomor. Tinggal ditandatangani Wakil Ketua Bidang 1.',
};

export interface PilihanSurat { jenis: Jenis; boleh: boolean; ket: string; id?: string }
/** Both kinds of letter are always shown. One that cannot be requested says why. */
export function pilihanSurat(status: 'aktif' | 'lulus' | 'nonaktif', surat: { id: string; jenis: string; status: string }[] = []): PilihanSurat[] {
  return (['aktif_kuliah', 'lulus'] as const).map((jenis) => {
    const proses = surat.find((s) => s.jenis === jenis && s.status.startsWith('menunggu'));
    if (proses) return { jenis, boleh: false, id: proses.id, ket: 'Pengajuan Anda masih diproses.' };
    if (status === 'nonaktif') return { jenis, boleh: false, ket: 'Anda tercatat nonaktif. Hubungi BAAK jika ini keliru.' };
    if (jenis === 'aktif_kuliah') return status === 'lulus' ? { jenis, boleh: false, ket: 'Hanya untuk mahasiswa aktif. Anda sudah tercatat lulus.' }
      : { jenis, boleh: true, ket: 'Untuk beasiswa, tunjangan orang tua, dan keperluan lain selama kuliah.' };
    return status === 'lulus' ? { jenis, boleh: true, ket: 'Untuk melamar kerja atau melanjutkan studi.' }
      : { jenis, boleh: false, ket: 'Terbuka setelah Anda tercatat lulus di data kampus. Sudah lulus? Hubungi BAAK.' };
  });
}
