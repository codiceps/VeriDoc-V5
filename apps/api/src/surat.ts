import { createHash, randomBytes } from 'node:crypto';
import type pg from 'pg';
import { aksiTersedia, AWAL, langkah, type Aksi } from './alur.ts';
import { Galat, type Pengguna } from './auth.ts';
import { config } from './config.ts';
import { checkPdf, signPdf } from './crypto/pades.ts';
import { one, pool, tx, type Db } from './db.ts';
import { catat, dorong } from './notifikasi.ts';
import { bukaKunci, caPem } from './sertifikat.ts';
import { buatPdf, JUDUL, type DataSurat } from './template.ts';

export const tokenBaru = () => randomBytes(24).toString('base64url');
const RINGKAS = `s.id, s.jenis, s.nim, s.prodi, s.status, s.nomor, s.dibuat, s.diterbitkan_pada, s.data->>'nama' AS nama, s.data->>'keperluan' AS keperluan`;

/** SQL condition for the letters a role may see. $1 is always the user's id. */
const LINGKUP: Record<Pengguna['peran'], string> = {
  mahasiswa: 's.nim = (SELECT nim FROM mahasiswa WHERE pengguna_id = $1)',
  baak: '$1::uuid IS NOT NULL',
  kaprodi: `s.jenis = 'lulus' AND s.prodi = (SELECT prodi FROM pengguna WHERE id = $1)`,
  wk1: '$1::uuid IS NOT NULL AND s.nomor IS NOT NULL',
  admin: '$1::uuid IS NULL',
};

export async function daftar(u: Pengguna, status?: string) {
  const r = await pool.query(
    `SELECT ${RINGKAS} FROM surat s WHERE ${LINGKUP[u.peran]} AND ($2::text IS NULL OR s.status = $2) ORDER BY s.dibuat DESC`,
    [u.id, status ?? null],
  );
  return r.rows.map((s) => ({ ...s, aksi: aksiTersedia(s, u) }));
}

export async function ambil(u: Pengguna, id: string) {
  const s = await one(pool, `SELECT s.* FROM surat s WHERE ${LINGKUP[u.peran]} AND s.id = $2`, [u.id, id]);
  if (!s) throw new Galat(404, 'Surat tidak ditemukan');
  return s;
}

export async function rincian(u: Pengguna, id: string) {
  const s = await ambil(u, id);
  const riwayat = await pool.query(
    `SELECT r.aksi, r.ke, r.alasan, r.pada, p.nama, p.peran FROM riwayat r JOIN pengguna p ON p.id = r.pengguna_id WHERE surat_id = $1 ORDER BY r.id`, [id]);
  const { pdf, bukti, token, sertifikat_id, ...aman } = s;
  return {
    ...aman,
    whatsapp: u.peran === 'baak' || u.peran === 'mahasiswa' ? s.whatsapp : undefined,
    nama: s.data.nama,
    ada_bukti: !!bukti && (u.peran === 'baak' || u.peran === 'mahasiswa'),
    url_verifikasi: pdf ? `${config.PUBLIC_WEB_URL}/verifikasi/${token}` : null,
    aksi: aksiTersedia(s, u),
    riwayat: riwayat.rows,
  };
}

async function gambar(db: Db) {
  const r = await db.query('SELECT nama, png FROM gambar');
  return Object.fromEntries(r.rows.map((g) => [g.nama, g.png])) as { ttd?: Buffer; stempel?: Buffer };
}

export async function pdfSurat(u: Pengguna, id: string): Promise<Buffer> {
  const s = await ambil(u, id);
  if (s.pdf) return s.pdf;
  const wk = await one(pool, `SELECT nama, nip FROM pengguna WHERE peran='wk1' AND aktif ORDER BY nama LIMIT 1`);
  const pdf = await buatPdf({ ...s, tanggal: new Date(), penanda: wk ?? { nama: 'Wakil Ketua Bidang 1', nip: null }, url: null, gambar: {} });
  return Buffer.from(await pdf.save());
}

export async function ajukan(
  u: Pengguna,
  isi: { jenis: 'aktif_kuliah' | 'lulus'; keperluan: string; ditujukan_kepada?: string; orang_tua?: DataSurat['orang_tua']; whatsapp?: string; bukti?: { mime: string; isi: Buffer } },
) {
  return tx(async (db) => {
    const m = await one(db, 'SELECT * FROM mahasiswa WHERE pengguna_id = $1 FOR UPDATE', [u.id]);
    if (!m) throw new Galat(409, 'Data mahasiswa belum ada. Hubungi BAAK');
    if (m.status !== (isi.jenis === 'lulus' ? 'lulus' : 'aktif')) {
      throw new Galat(409, isi.jenis === 'lulus' ? 'Anda belum tercatat lulus' : 'Anda tidak tercatat sebagai mahasiswa aktif');
    }
    if (await one(db, `SELECT 1 FROM surat WHERE nim=$1 AND jenis=$2 AND status LIKE 'menunggu%'`, [m.nim, isi.jenis])) {
      throw new Galat(409, `Pengajuan ${JUDUL[isi.jenis]} Anda masih diproses`);
    }
    const { pengguna_id, status, ...akademik } = m;
    const data: DataSurat = { ...akademik, keperluan: isi.keperluan, ditujukan_kepada: isi.ditujukan_kepada, orang_tua: isi.orang_tua };
    // Prove now that the letter fits its page, instead of failing at signing time.
    await buatPdf({ jenis: isi.jenis, data, nomor: null, tanggal: new Date(), penanda: { nama: '-', nip: null }, url: null, gambar: {} }).catch(() => {
      throw new Galat(400, 'Isian terlalu panjang untuk satu halaman surat');
    });
    const s = await one(
      db,
      `INSERT INTO surat (jenis, nim, prodi, status, data, whatsapp, bukti, bukti_mime, token) VALUES ($1,$2,$3,$9,$4,$5,$6,$7,$8) RETURNING id`,
      [isi.jenis, m.nim, m.prodi, data, isi.whatsapp ?? null, isi.bukti?.isi ?? null, isi.bukti?.mime ?? null, tokenBaru(), AWAL[isi.jenis]],
    );
    await db.query(`INSERT INTO riwayat (surat_id, pengguna_id, aksi, ke) VALUES ($1,$2,'ajukan',$3)`, [s.id, u.id, AWAL[isi.jenis]]);
    await catat(db, { id: s.id, jenis: isi.jenis, nim: m.nim, prodi: m.prodi, nama: m.nama, ke: AWAL[isi.jenis], aksi: 'ajukan' });
    return s.id as string;
  });
}

async function nomorBaru(db: pg.PoolClient) {
  const tahun = Number(new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'Asia/Jakarta' }).format(new Date()));
  const r = await one(db, `INSERT INTO nomor_surat VALUES ($1, 1) ON CONFLICT (tahun) DO UPDATE SET terakhir = nomor_surat.terakhir + 1 RETURNING terakhir`, [tahun]);
  return `B/${String(r.terakhir).padStart(4, '0')}/STMIK-IKMI/KM/${tahun}`;
}

export async function lakukan(u: Pengguna, id: string, p: { aksi: Aksi; alasan?: string; passphrase?: string }) {
  const awal = await ambil(u, id);
  const boleh = () => new Galat(409, 'Tindakan ini tidak tersedia untuk status surat sekarang');
  if (!langkah(awal, u, p.aksi)) throw boleh();
  if ((p.aksi === 'tolak' || p.aksi === 'batalkan') && !p.alasan) throw new Galat(400, 'Alasan wajib diisi');
  if (p.aksi === 'tanda_tangan' && !p.passphrase) throw new Galat(400, 'Passphrase wajib diisi');
  // Outside the transaction: a wrong passphrase must stay counted even though nothing else is saved.
  const kunci = p.aksi === 'tanda_tangan' ? await bukaKunci(u, p.passphrase!) : null;

  const hasil = await tx(async (db) => {
    const s = await one(db, 'SELECT * FROM surat WHERE id = $1 FOR UPDATE', [id]);
    const l = langkah(s, u, p.aksi);
    if (!l) throw boleh();
    if (l.beriNomor) s.nomor = await nomorBaru(db);
    if (l.beriNomor) await db.query('UPDATE surat SET nomor = $2 WHERE id = $1', [id, s.nomor]);
    if (kunci) {
      const aktif = await one(db, 'SELECT 1 FROM sertifikat WHERE id=$1 AND dicabut_pada IS NULL FOR SHARE', [kunci.id]);
      if (!aktif) throw new Galat(409, 'Sertifikat Anda sudah dicabut');
      const signedAt = new Date();
      const pdf = await buatPdf({
        jenis: s.jenis, data: s.data, nomor: s.nomor, tanggal: signedAt, penanda: u,
        url: `${config.PUBLIC_WEB_URL}/verifikasi/${s.token}`, gambar: await gambar(db),
      });
      const ca = await caPem();
      const file = await signPdf({
        pdf, privateKey: kunci.key, certPem: kunci.certPem, caPem: ca, signerName: u.nama,
        reason: `Penerbitan ${JUDUL[s.jenis as 'lulus']}`, location: 'Cirebon', signedAt,
      });
      const cek = checkPdf(file, ca);
      if (!cek.intact || !cek.signatureValid || !cek.trustedCa) throw new Error('A new signature failed its own check');
      await db.query('UPDATE surat SET pdf=$2, pdf_sha256=$3, sertifikat_id=$4, diterbitkan_pada=$5 WHERE id=$1', [
        id, file, createHash('sha256').update(file).digest('hex'), kunci.id, signedAt,
      ]);
    }
    await db.query('UPDATE surat SET status = $2 WHERE id = $1', [id, l.ke]);
    await db.query('INSERT INTO riwayat (surat_id, pengguna_id, aksi, dari, ke, alasan) VALUES ($1,$2,$3,$4,$5,$6)', [id, u.id, p.aksi, s.status, l.ke, p.alasan ?? null]);
    const judul = await catat(db, { id, jenis: s.jenis, nim: s.nim, prodi: s.prodi, nama: s.data.nama, ke: l.ke, aksi: p.aksi, alasan: p.alasan, nomor: s.nomor });
    return { nim: s.nim as string, judul };
  });
  if (hasil.judul) void dorong(hasil.nim, hasil.judul, id);
}

export interface HasilVerifikasi {
  hasil: 'sah' | 'dibatalkan' | 'tidak_sah';
  alasan?: string;
  pemeriksaan: { terdaftar: boolean; utuh: boolean; tanda_tangan: boolean; sertifikat: boolean };
  surat?: { jenis: string; nomor: string; nama: string; diterbitkan_pada: Date; penanda_tangan: string; token: string };
}

/** Checks a file against its cryptography first, then against what Veridoc knows about it. */
export async function verifikasi(file: Buffer, cara: 'qr' | 'unggah'): Promise<HasilVerifikasi> {
  const c = checkPdf(file, await caPem());
  const s = await one(
    pool,
    `SELECT s.*, p.nama AS penanda, c.serial, c.berlaku_dari, c.berlaku_sampai, c.dicabut_pada
     FROM surat s JOIN sertifikat c ON c.id = s.sertifikat_id JOIN pengguna p ON p.id = c.pengguna_id WHERE pdf_sha256 = $1`,
    [createHash('sha256').update(file).digest('hex')],
  );
  const t = s?.diterbitkan_pada as Date | undefined;
  const certOk = !!s && !!t && c.trustedCa && c.serial === s.serial && t >= s.berlaku_dari && t <= s.berlaku_sampai && (!s.dicabut_pada || t < s.dicabut_pada);
  const pemeriksaan = { terdaftar: !!s, utuh: c.intact, tanda_tangan: c.signatureValid, sertifikat: s ? certOk : c.trustedCa };
  const lolos = c.intact && c.signatureValid && certOk;
  const hasil = !lolos ? 'tidak_sah' : s.status === 'dibatalkan' ? 'dibatalkan' : 'sah';
  const alasan = hasil === 'sah' ? undefined
    : hasil === 'dibatalkan' ? 'Surat ini pernah diterbitkan, tetapi sudah dibatalkan oleh BAAK.'
    : !c.hasSignature ? 'File ini tidak memiliki tanda tangan digital Veridoc.'
    : !c.trustedCa ? 'Sertifikat penanda tangan tidak diterbitkan oleh CA Kampus.'
    : !c.intact ? 'Isi file sudah berubah setelah ditandatangani.'
    : !c.signatureValid ? 'Tanda tangan digital tidak cocok.'
    : !s ? 'Surat ini tidak terdaftar di Veridoc.'
    : 'Sertifikat tidak berlaku saat surat ditandatangani.';
  await pool.query('INSERT INTO log_verifikasi (surat_id, cara, hasil) VALUES ($1,$2,$3)', [s?.id ?? null, cara, hasil]);
  return {
    hasil, alasan, pemeriksaan,
    surat: s && { jenis: JUDUL[s.jenis as 'lulus'], nomor: s.nomor, nama: s.data.nama, diterbitkan_pada: s.diterbitkan_pada, penanda_tangan: s.penanda, token: s.token },
  };
}
