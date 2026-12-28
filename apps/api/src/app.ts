import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import { parse } from 'csv-parse/sync';
import Fastify from 'fastify';
import { z, ZodError } from 'zod';
import { PRODI } from './alur.ts';
import { cekPassword, Galat, hashPassword, login, logout, passwordAwal, wajibMasuk } from './auth.ts';
import { config } from './config.ts';
import { one, pool, tx } from './db.ts';
import { daftarNotifikasi, tandaiDibaca } from './notifikasi.ts';
import { aktivasi, caPem } from './sertifikat.ts';
import * as surat from './surat.ts';

const teks = (max: number) => z.string().trim().min(1).max(max);
const opsional = (max: number) => z.string().trim().max(max).optional().transform((v) => v || undefined);
// NFC, so the same words typed on different keyboards or systems give the same key.
const Passphrase = z.string().min(1).max(200).transform((v) => v.normalize('NFC'));
const PassphraseBaru = Passphrase.refine((v) => v.length >= 12 && v.trim() === v, 'Passphrase minimal 12 karakter, tanpa spasi di awal atau akhir')
  .refine((v) => new Set(v.toLowerCase()).size >= 6, 'Passphrase terlalu mudah ditebak. Gunakan beberapa kata yang berbeda');
const Id = z.object({ id: z.uuid() });
const PasswordBaru = z.string().min(8, 'Password minimal 8 karakter').max(200);

const Bukti = z
  .object({ mime: z.enum(['application/pdf', 'image/jpeg', 'image/png']), base64: z.base64().max(7_000_000, 'Bukti maksimal 5 MB') })
  .transform((b) => ({ mime: b.mime, isi: Buffer.from(b.base64, 'base64') }))
  .refine(({ mime, isi }) => {
    const magic = { 'application/pdf': '25504446', 'image/jpeg': 'ffd8ff', 'image/png': '89504e47' }[mime];
    return isi.subarray(0, 4).toString('hex').startsWith(magic);
  }, 'Isi file bukti tidak sesuai jenisnya');

const Dasar = {
  keperluan: teks(200),
  whatsapp: opsional(20).refine((v) => !v || /^(\+?62|0)8\d{7,12}$/.test(v), 'Nomor WhatsApp tidak valid'),
  setuju: z.literal(true, 'Persetujuan penggunaan data wajib diberikan'),
};
const Pengajuan = z.discriminatedUnion('jenis', [
  z.object({
    ...Dasar, jenis: z.literal('aktif_kuliah'), ditujukan_kepada: teks(120), bukti: Bukti,
    orang_tua: z.object({ nama: teks(100), pekerjaan: teks(100), nip: opsional(30), pangkat: opsional(60), instansi: opsional(120) }),
  }),
  z.object({ ...Dasar, jenis: z.literal('lulus'), ditujukan_kepada: opsional(120) }),
]);

const tanggal = z.iso.date('Tanggal harus YYYY-MM-DD');
const kosong = <T extends z.ZodType>(t: T) => z.preprocess((v) => (v === '' ? null : v), t.nullable());
const BarisCsv = z
  .object({
    nim: teks(20), nama: teks(100), prodi: z.enum(PRODI), tempat_lahir: teks(60), tanggal_lahir: tanggal,
    semester: z.coerce.number().int().min(1).max(20), tahun_akademik: teks(20), status: z.enum(['aktif', 'lulus', 'nonaktif']),
    ipk: kosong(z.preprocess((v) => (typeof v === 'string' ? Number(v.replace(',', '.')) : v), z.number().min(0).max(4))),
    tanggal_lulus: kosong(tanggal),
  })
  .refine((m) => m.status !== 'lulus' || (m.ipk !== null && m.tanggal_lulus !== null), 'Status lulus memerlukan ipk dan tanggal_lulus');

export async function buildApp(opts: { logger?: boolean } = {}) {
  // The QR token is a secret in the URL, so request URLs stay out of the logs.
  const app = Fastify({ trustProxy: (_address, hop) => hop < config.TRUST_PROXY, bodyLimit: 8 * 1024 * 1024, logger: opts.logger ? { serializers: { req: (r) => ({ method: r.method, route: r.routeOptions?.url }) } } : false });
  await app.register(cors, { origin: config.CORS_ORIGINS, methods: ['GET', 'POST', 'PUT', 'PATCH'] });
  await app.register(rateLimit, { max: 300, timeWindow: '1 minute' });
  for (const t of ['application/pdf', 'image/png']) app.addContentTypeParser(t, { parseAs: 'buffer' }, (_r, b, done) => done(null, b));
  app.addContentTypeParser('text/csv', { parseAs: 'string' }, (_r, b, done) => done(null, b));

  app.setErrorHandler((e: Error & { statusCode?: number }, req, reply) => {
    if (e instanceof Galat) return reply.code(e.status).send({ pesan: e.message });
    if (e instanceof ZodError) return reply.code(400).send({ pesan: e.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') });
    if (e.statusCode === 429) return reply.code(429).send({ pesan: 'Terlalu banyak permintaan. Coba lagi sebentar' });
    if (e.statusCode && e.statusCode < 500) return reply.code(e.statusCode).send({ pesan: e.message });
    req.log.error(e);
    if (!opts.logger) console.error(e);
    return reply.code(500).send({ pesan: 'Terjadi kesalahan pada server' });
  });
  app.addHook('onSend', async (_req, reply) => {
    reply.header('X-Robots-Tag', 'noindex, nofollow').header('X-Content-Type-Options', 'nosniff').header('Cache-Control', 'no-store').header('Referrer-Policy', 'no-referrer');
  });
  const ketat = (max: number) => ({ config: { rateLimit: { max, timeWindow: '1 minute' } } });

  // --- Account
  app.get('/api/sehat', async () => { await pool.query('SELECT 1'); return { ok: true }; });
  // The mobile scanner opens only QR links that point here.
  app.get('/api/info', async () => ({ web: config.PUBLIC_WEB_URL }));
  app.post('/api/login', ketat(10), async (req) => {
    const b = z.object({ username: teks(100), password: z.string().min(1).max(200) }).parse(req.body);
    return { token: await login(b.username, b.password) };
  });
  app.post('/api/logout', async (req) => { await logout(req); return { ok: true }; });
  app.get('/api/saya', async (req) => {
    const u = await wajibMasuk(req, [], true);
    const mahasiswa = u.peran === 'mahasiswa'
      ? await one(pool, 'SELECT nim, nama, prodi, tempat_lahir, tanggal_lahir, semester, tahun_akademik, status, ipk, tanggal_lulus FROM mahasiswa WHERE pengguna_id=$1', [u.id]) : undefined;
    return { ...u, mahasiswa };
  });
  app.post('/api/saya/password', ketat(10), async (req) => {
    const u = await wajibMasuk(req, [], true);
    const b = z.object({ lama: z.string().max(200), baru: PasswordBaru }).parse(req.body);
    const { password_hash } = await one(pool, 'SELECT password_hash FROM pengguna WHERE id=$1', [u.id]);
    if (!(await cekPassword(b.lama, password_hash))) throw new Galat(422, 'Password lama salah');
    if (b.lama === b.baru) throw new Galat(400, 'Password baru harus berbeda');
    const hash = await hashPassword(b.baru);
    await tx(async (db) => {
      await db.query('UPDATE pengguna SET password_hash=$2, wajib_ganti_password=false WHERE id=$1', [u.id, hash]);
      await db.query('DELETE FROM sesi WHERE pengguna_id=$1', [u.id]);
    });
    return { token: await login(u.username, b.baru) };
  });
  app.post('/api/saya/push', async (req) => {
    const u = await wajibMasuk(req);
    const b = z.object({ token: z.string().regex(/^Expo(nent)?PushToken\[[\w-]+\]$/) }).parse(req.body);
    await pool.query('UPDATE pengguna SET push_token = CASE WHEN id=$1 THEN $2 END WHERE id=$1 OR push_token=$2', [u.id, b.token]);
    return { ok: true };
  });

  // --- Surat
  app.get('/api/surat', async (req) => {
    const u = await wajibMasuk(req);
    return surat.daftar(u, z.object({ status: z.string().optional() }).parse(req.query).status);
  });
  app.post('/api/surat', ketat(20), async (req, reply) => {
    const u = await wajibMasuk(req, ['mahasiswa']);
    return reply.code(201).send({ id: await surat.ajukan(u, Pengajuan.parse(req.body)) });
  });
  app.get('/api/surat/:id', async (req) => surat.rincian(await wajibMasuk(req), Id.parse(req.params).id));
  app.get('/api/surat/:id/pdf', async (req, reply) => {
    const pdf = await surat.pdfSurat(await wajibMasuk(req), Id.parse(req.params).id);
    return reply.type('application/pdf').send(pdf);
  });
  app.get('/api/surat/:id/bukti', async (req, reply) => {
    const s = await surat.ambil(await wajibMasuk(req, ['baak', 'mahasiswa']), Id.parse(req.params).id);
    if (!s.bukti) throw new Galat(404, 'Tidak ada bukti');
    return reply.type(s.bukti_mime).send(s.bukti);
  });
  app.post('/api/surat/:id/aksi', ketat(60), async (req) => {
    const u = await wajibMasuk(req);
    const { id } = Id.parse(req.params);
    const b = z.object({ aksi: z.enum(['setujui', 'tanda_tangan', 'tolak', 'batalkan']), alasan: opsional(500), passphrase: Passphrase.optional() }).parse(req.body);
    await surat.lakukan(u, id, b);
    return surat.rincian(u, id);
  });

  // --- Notifications
  app.get('/api/notifikasi', async (req) => daftarNotifikasi(await wajibMasuk(req)));
  app.post('/api/notifikasi/baca', async (req) => {
    const u = await wajibMasuk(req);
    await tandaiDibaca(u, z.object({ surat_id: z.uuid().optional() }).parse(req.body).surat_id);
    return { ok: true };
  });

  // --- Signer certificate
  app.get('/api/sertifikat/saya', async (req) => {
    const u = await wajibMasuk(req, ['wk1']);
    const s = await one(pool, 'SELECT serial, berlaku_dari, berlaku_sampai FROM sertifikat WHERE pengguna_id=$1 AND dicabut_pada IS NULL', [u.id]);
    return { status: !s ? 'belum_diizinkan' : !s.serial ? 'menunggu_aktivasi' : s.berlaku_sampai < new Date() ? 'kedaluwarsa' : 'aktif', ...s };
  });
  app.post('/api/sertifikat/aktivasi', ketat(10), async (req) => {
    const u = await wajibMasuk(req, ['wk1']);
    await aktivasi(u, z.object({ passphrase: PassphraseBaru }).parse(req.body).passphrase);
    return { ok: true };
  });

  // --- Admin
  const admin = (req: Parameters<typeof wajibMasuk>[0]) => wajibMasuk(req, ['admin']);
  app.get('/api/admin/pengguna', async (req) => {
    await admin(req);
    return (await pool.query('SELECT id, username, nama, peran, prodi, nip, aktif FROM pengguna ORDER BY peran, nama')).rows;
  });
  app.post('/api/admin/pengguna', async (req, reply) => {
    await admin(req);
    const b = z.object({ username: teks(50), nama: teks(100), peran: z.enum(['baak', 'kaprodi', 'wk1', 'admin']), prodi: z.enum(PRODI).optional(), nip: opsional(30) })
      .refine((v) => (v.peran === 'kaprodi') === !!v.prodi, 'Prodi wajib untuk Kaprodi, dan hanya untuk Kaprodi').parse(req.body);
    const password = passwordAwal();
    const r = await pool.query('INSERT INTO pengguna (username, nama, peran, prodi, nip, password_hash) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (username) DO NOTHING',
      [b.username, b.nama, b.peran, b.prodi ?? null, b.nip ?? null, await hashPassword(password)]);
    if (!r.rowCount) throw new Galat(409, 'Username sudah dipakai');
    return reply.code(201).send({ username: b.username, password_awal: password });
  });
  app.patch('/api/admin/pengguna/:id', async (req) => {
    const u = await admin(req);
    const { id } = Id.parse(req.params);
    const { aktif } = z.object({ aktif: z.boolean() }).parse(req.body);
    if (id === u.id) throw new Galat(409, 'Anda tidak dapat menonaktifkan akun sendiri');
    await pool.query('UPDATE pengguna SET aktif=$2 WHERE id=$1', [id, aktif]);
    if (!aktif) await pool.query('DELETE FROM sesi WHERE pengguna_id=$1', [id]);
    return { ok: true };
  });
  app.post('/api/admin/pengguna/:id/reset', async (req) => {
    await admin(req);
    const { id } = Id.parse(req.params);
    const password = passwordAwal();
    const r = await pool.query('UPDATE pengguna SET password_hash=$2, wajib_ganti_password=true WHERE id=$1 RETURNING username', [id, await hashPassword(password)]);
    if (!r.rowCount) throw new Galat(404, 'Pengguna tidak ditemukan');
    await pool.query('DELETE FROM sesi WHERE pengguna_id=$1', [id]);
    return { username: r.rows[0].username, password_awal: password };
  });
  app.post('/api/admin/mahasiswa/impor', async (req) => {
    await admin(req);
    let mentah: unknown[];
    try {
      const csv = z.string().min(1).parse(req.body);
      // Indonesian Excel separates with ";" and writes decimals as "3,72", so take the separator from the header.
      const delimiter = csv.split('\n', 1)[0]!.includes(';') ? ';' : ',';
      mentah = parse(csv, { columns: (h: string[]) => h.map((c) => c.trim().toLowerCase()), delimiter, bom: true, trim: true, skip_empty_lines: true });
    } catch (e) {
      throw new Galat(400, `CSV tidak dapat dibaca: ${(e as Error).message}`);
    }
    const salah: string[] = [];
    const baris = mentah.flatMap((m, i) => {
      const r = BarisCsv.safeParse(m);
      if (r.success) return [r.data];
      salah.push(`Baris ${i + 2}: ${r.error.issues.map((x) => `${x.path.join('.')} ${x.message}`).join(', ')}`);
      return [];
    });
    if (new Set(baris.map((b) => b.nim)).size !== baris.length) salah.push('Ada NIM yang muncul lebih dari sekali');
    if (salah.length) throw new Galat(400, `Tidak ada data yang disimpan. ${salah.slice(0, 10).join('. ')}`);
    const ada = new Set((await pool.query('SELECT nim FROM mahasiswa WHERE nim = ANY($1)', [baris.map((b) => b.nim)])).rows.map((r) => r.nim));
    const akun: { username: string; nama: string; password_awal: string }[] = [];
    const hashes = new Map<string, string>();
    for (const b of baris.filter((x) => !ada.has(x.nim))) {
      const p = passwordAwal();
      hashes.set(b.nim, await hashPassword(p));
      akun.push({ username: b.nim, nama: b.nama, password_awal: p });
    }
    await tx(async (db) => {
      for (const b of baris) {
        const h = hashes.get(b.nim);
        if (h) {
          const u = await one(db, `INSERT INTO pengguna (username, nama, peran, password_hash) VALUES ($1,$2,'mahasiswa',$3) ON CONFLICT (username) DO NOTHING RETURNING id`, [b.nim, b.nama, h]);
          if (!u) throw new Galat(409, `Username ${b.nim} sudah dipakai akun lain`);
          await db.query('INSERT INTO mahasiswa (nim, pengguna_id, nama, prodi, tempat_lahir, tanggal_lahir, semester, tahun_akademik, status, ipk, tanggal_lulus) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',
            [b.nim, u.id, b.nama, b.prodi, b.tempat_lahir, b.tanggal_lahir, b.semester, b.tahun_akademik, b.status, b.ipk, b.tanggal_lulus]);
        } else {
          await db.query('UPDATE mahasiswa SET nama=$2, prodi=$3, tempat_lahir=$4, tanggal_lahir=$5, semester=$6, tahun_akademik=$7, status=$8, ipk=$9, tanggal_lulus=$10 WHERE nim=$1',
            [b.nim, b.nama, b.prodi, b.tempat_lahir, b.tanggal_lahir, b.semester, b.tahun_akademik, b.status, b.ipk, b.tanggal_lulus]);
          await db.query('UPDATE pengguna SET nama=$2 WHERE username=$1', [b.nim, b.nama]);
        }
      }
    });
    return { baru: akun.length, diperbarui: baris.length - akun.length, akun };
  });
  app.get('/api/admin/sertifikat', async (req) => {
    await admin(req);
    return (await pool.query(`SELECT s.id, p.nama, p.username, serial, berlaku_dari, berlaku_sampai, dicabut_pada, alasan_cabut,
      (SELECT count(*)::int FROM surat WHERE sertifikat_id = s.id) AS jumlah_surat FROM sertifikat s JOIN pengguna p ON p.id=s.pengguna_id ORDER BY s.dibuat DESC`)).rows;
  });
  app.post('/api/admin/sertifikat', async (req, reply) => {
    await admin(req);
    const { pengguna_id } = z.object({ pengguna_id: z.uuid() }).parse(req.body);
    const r = await pool.query(`INSERT INTO sertifikat (pengguna_id) SELECT id FROM pengguna WHERE id=$1 AND peran='wk1' AND aktif ON CONFLICT DO NOTHING`, [pengguna_id]);
    if (!r.rowCount) throw new Galat(409, 'Bukan Wakil Ketua 1 yang aktif, atau masih memiliki sertifikat');
    return reply.code(201).send({ ok: true });
  });
  app.post('/api/admin/sertifikat/:id/cabut', async (req) => {
    await admin(req);
    const { alasan } = z.object({ alasan: teks(300) }).parse(req.body);
    // The private key is erased as well, so a revoked certificate can never sign again.
    const r = await pool.query('UPDATE sertifikat SET dicabut_pada=now(), alasan_cabut=$2, kunci=NULL WHERE id=$1 AND dicabut_pada IS NULL', [Id.parse(req.params).id, alasan]);
    if (!r.rowCount) throw new Galat(409, 'Sertifikat tidak ditemukan atau sudah dicabut');
    return { ok: true };
  });
  app.put('/api/admin/gambar/:nama', async (req) => {
    await admin(req);
    const { nama } = z.object({ nama: z.enum(['ttd', 'stempel']) }).parse(req.params);
    const b = req.body;
    if (!Buffer.isBuffer(b) || b.subarray(0, 4).toString('hex') !== '89504e47' || b.length > 1024 * 1024) throw new Galat(400, 'Gambar harus PNG, maksimal 1 MB');
    await pool.query('INSERT INTO gambar VALUES ($1,$2) ON CONFLICT (nama) DO UPDATE SET png=excluded.png', [nama, b]);
    return { ok: true };
  });

  // --- Public verification, no account needed
  const Token = z.object({ token: z.string().regex(/^[\w-]{32}$/) });
  const publik = async (params: unknown) => {
    const t = Token.safeParse(params);
    const s = t.success ? await one(pool, 'SELECT pdf FROM surat WHERE token=$1 AND pdf IS NOT NULL', [t.data.token]) : undefined;
    if (!s) throw new Galat(404, 'Surat tidak ditemukan. QR Code ini tidak berasal dari surat yang diterbitkan Veridoc');
    return s.pdf as Buffer;
  };
  app.get('/api/ca.pem', async (_req, reply) => reply.type('application/x-pem-file').header('Content-Disposition', 'attachment; filename="ca-kampus.pem"').send(await caPem()));
  app.get('/api/verifikasi/:token', ketat(30), async (req) => surat.verifikasi(await publik(req.params), 'qr'));
  app.get('/api/verifikasi/:token/pdf', ketat(30), async (req, reply) => reply.type('application/pdf').send(await publik(req.params)));
  app.post('/api/verifikasi', ketat(20), async (req) => {
    if (!Buffer.isBuffer(req.body)) throw new Galat(400, 'Unggah file PDF');
    return surat.verifikasi(req.body, 'unggah');
  });
  return app;
}
