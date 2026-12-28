export const PRODI = ['TI', 'RPL', 'SI', 'MI', 'KA'] as const;
export type Prodi = (typeof PRODI)[number];
export type Peran = 'mahasiswa' | 'baak' | 'kaprodi' | 'wk1' | 'admin';
export type Jenis = 'aktif_kuliah' | 'lulus';
export type Status =
  | 'menunggu_baak' | 'menunggu_kaprodi' | 'menunggu_ttd'
  | 'diterbitkan' | 'ditolak' | 'dibatalkan';
export type Aksi = 'setujui' | 'tanda_tangan' | 'tolak' | 'batalkan';

interface Langkah { peran: Peran; aksi: 'setujui' | 'tanda_tangan'; ke: Status; beriNomor?: true }

export const AWAL: Record<Jenis, Status> = { aktif_kuliah: 'menunggu_baak', lulus: 'menunggu_kaprodi' };

/** The approval path of each kind of Surat. Every waiting status has exactly one responsible role. */
const ALUR: Record<Jenis, Partial<Record<Status, Langkah>>> = {
  aktif_kuliah: {
    menunggu_baak: { peran: 'baak', aksi: 'setujui', ke: 'menunggu_ttd', beriNomor: true },
    menunggu_ttd: { peran: 'wk1', aksi: 'tanda_tangan', ke: 'diterbitkan' },
  },
  lulus: {
    menunggu_kaprodi: { peran: 'kaprodi', aksi: 'setujui', ke: 'menunggu_baak' },
    menunggu_baak: { peran: 'baak', aksi: 'setujui', ke: 'menunggu_ttd', beriNomor: true },
    menunggu_ttd: { peran: 'wk1', aksi: 'tanda_tangan', ke: 'diterbitkan' },
  },
};

export interface Pelaku { peran: Peran; prodi: string | null }
export interface Posisi { jenis: Jenis; status: Status; prodi: string }

/** Returns the resulting step, or null when this person may not take this action now. */
export function langkah(s: Posisi, oleh: Pelaku, aksi: Aksi): { ke: Status; beriNomor: boolean } | null {
  if (aksi === 'batalkan') {
    return s.status === 'diterbitkan' && oleh.peran === 'baak' ? { ke: 'dibatalkan', beriNomor: false } : null;
  }
  const l = ALUR[s.jenis][s.status];
  if (!l || l.peran !== oleh.peran) return null;
  if (l.peran === 'kaprodi' && oleh.prodi !== s.prodi) return null;
  if (aksi === 'tolak') return { ke: 'ditolak', beriNomor: false };
  return l.aksi === aksi ? { ke: l.ke, beriNomor: l.beriNomor ?? false } : null;
}

export const aksiTersedia = (s: Posisi, oleh: Pelaku): Aksi[] =>
  (['setujui', 'tanda_tangan', 'tolak', 'batalkan'] as const).filter((a) => langkah(s, oleh, a));
