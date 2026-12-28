import type { Aksi, Jenis, Status } from './alur.ts';
import type { Pengguna } from './auth.ts';
import { one, pool, type Db } from './db.ts';
import { JUDUL } from './template.ts';

interface Kejadian { id: string; jenis: Jenis; nim: string; prodi: string; nama: string; ke: Status; aksi: Aksi | 'ajukan'; alasan?: string; nomor?: string | null }

/** Who must act while a letter waits in each status. $1 is always the letter's prodi. */
const GILIRAN: Partial<Record<Status, { siapa: string; tugas: string }>> = {
  menunggu_kaprodi: { siapa: `peran='kaprodi' AND prodi=$1`, tugas: 'perlu persetujuan Anda' },
  menunggu_baak: { siapa: `peran='baak' AND $1::text IS NOT NULL`, tugas: 'perlu diperiksa dan diberi nomor' },
  menunggu_ttd: { siapa: `peran='wk1' AND $1::text IS NOT NULL`, tugas: 'perlu tanda tangan Anda' },
};

const untukMahasiswa = (k: Kejadian): [string, string] | null => {
  const s = JUDUL[k.jenis];
  if (k.aksi === 'ajukan') return null;
  if (k.ke === 'ditolak') return [`${s} ditolak`, `Alasan: ${k.alasan}. Anda dapat mengajukan lagi.`];
  if (k.ke === 'dibatalkan') return [`${s} dibatalkan`, `Alasan: ${k.alasan}`];
  if (k.ke === 'diterbitkan') return [`${s} sudah terbit`, 'Surat sudah ditandatangani dan dapat diunduh.'];
  return k.ke === 'menunggu_ttd' ? [`${s} disetujui BAAK`, `Nomor ${k.nomor}. Sekarang menunggu tanda tangan.`] : [`${s} disetujui Kaprodi`, 'Sekarang diperiksa oleh BAAK.'];
};

/** Saves the notifications inside the same transaction as the change they report. Returns the student's title, for the phone push. */
export async function catat(db: Db, k: Kejadian) {
  await db.query('UPDATE notifikasi SET dibaca_pada = now() WHERE surat_id = $1 AND tugas AND dibaca_pada IS NULL', [k.id]);
  const g = GILIRAN[k.ke];
  if (g) {
    await db.query(
      `INSERT INTO notifikasi (pengguna_id, surat_id, tugas, judul, isi) SELECT id, $2, true, $3, $4 FROM pengguna WHERE aktif AND ${g.siapa}`,
      [k.prodi, k.id, `${JUDUL[k.jenis]} ${g.tugas}`, `${k.nama}, ${k.nim}`],
    );
  }
  const m = untukMahasiswa(k);
  if (m) {
    await db.query(
      'INSERT INTO notifikasi (pengguna_id, surat_id, tugas, judul, isi) SELECT pengguna_id, $2, false, $3, $4 FROM mahasiswa WHERE nim = $1',
      [k.nim, k.id, ...m],
    );
  }
  return m?.[0];
}

export async function daftarNotifikasi(u: Pengguna) {
  const g = Object.entries(GILIRAN).find(([, v]) => v!.siapa.startsWith(`peran='${u.peran}'`));
  const [daftar, belum, tugas] = await Promise.all([
    pool.query('SELECT id::int, surat_id, tugas, judul, isi, dibuat, dibaca_pada IS NOT NULL AS dibaca FROM notifikasi WHERE pengguna_id = $1 ORDER BY id DESC LIMIT 100', [u.id]),
    one(pool, 'SELECT count(*)::int AS n FROM notifikasi WHERE pengguna_id = $1 AND dibaca_pada IS NULL', [u.id]),
    g ? one(pool, 'SELECT count(*)::int AS n FROM surat WHERE status = $1 AND ($2::text IS NULL OR prodi = $2)', [g[0], u.peran === 'kaprodi' ? u.prodi : null]) : { n: 0 },
  ]);
  return { daftar: daftar.rows, belum: belum.n as number, tugas: tugas.n as number };
}

export const tandaiDibaca = (u: Pengguna, suratId?: string) =>
  pool.query('UPDATE notifikasi SET dibaca_pada = now() WHERE pengguna_id = $1 AND dibaca_pada IS NULL AND ($2::uuid IS NULL OR surat_id = $2)', [u.id, suratId ?? null]);

/** Phone push goes through Expo's servers, so it carries only the title: no name, number or reason. */
export async function dorong(nim: string, judul: string, id: string) {
  try {
    const p = await one(pool, 'SELECT push_token FROM pengguna WHERE id = (SELECT pengguna_id FROM mahasiswa WHERE nim = $1)', [nim]);
    if (!p?.push_token) return;
    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({ to: p.push_token, title: 'Veridoc', body: judul, data: { id } }),
    });
  } catch (e) {
    console.warn('Push notification failed:', (e as Error).message);
  }
}
