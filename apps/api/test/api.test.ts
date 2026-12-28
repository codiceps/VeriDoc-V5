import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import pg from 'pg';

const BASE = process.env.TEST_DATABASE_SERVER ?? 'postgres://veridoc:veridoc-dev@localhost:5433';
const NAME = `veridoc_test_${process.pid}`;
Object.assign(process.env, { DATABASE_URL: `${BASE}/${NAME}`, PUBLIC_WEB_URL: 'https://veridoc.test', CORS_ORIGINS: '', MASTER_KEY: 'x'.repeat(64) });

const root = new pg.Client(`${BASE}/postgres`);
let app: Awaited<ReturnType<typeof import('../src/app.ts')['buildApp']>>;
let pool: pg.Pool;
const tok: Record<string, string> = {};
let ip = 0;

const call = async (who: string | null, method: string, url: string, payload?: any, type?: string) => {
  const r = await app.inject({
    method: method as 'GET', url: `/api${url}`, payload, remoteAddress: `10.0.${ip >> 8}.${ip++ & 255}`,
    headers: { ...(who && { authorization: `Bearer ${tok[who]}` }), ...(type && { 'content-type': type }) },
  });
  return { code: r.statusCode, raw: r.rawPayload, get body() { return r.json(); } };
};
const ok = async (...a: Parameters<typeof call>) => {
  const r = await call(...a);
  assert.ok(r.code < 300, `${a[1]} ${a[2]} -> ${r.code} ${r.raw}`);
  return r;
};
const act = (who: string, id: string, aksi: string, extra = {}) => call(who, 'POST', `/surat/${id}/aksi`, { aksi, ...extra });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const AKTIF = {
  jenis: 'aktif_kuliah', keperluan: 'Pengajuan beasiswa', ditujukan_kepada: 'Dinas Pendidikan', whatsapp: '081234567890', setuju: true,
  orang_tua: { nama: 'Orang Tua', pekerjaan: 'PNS', nip: '1978', pangkat: 'III/c', instansi: 'Pemkot' }, bukti: { mime: 'image/png', base64: PNG.toString('base64') },
};
const LULUS = { jenis: 'lulus', keperluan: 'Melamar kerja', setuju: true };

before(async () => {
  await root.connect();
  await root.query(`CREATE DATABASE ${NAME}`);
  const db = await import('../src/db.ts');
  pool = db.pool;
  await db.migrate();
  await (await import('../src/sertifikat.ts')).siapkanCa();
  const { hashPassword } = await import('../src/auth.ts');
  app = await (await import('../src/app.ts')).buildApp();
  await pool.query(`INSERT INTO pengguna (username,nama,peran,password_hash,wajib_ganti_password) VALUES ('admin','Admin','admin',$1,false)`, [await hashPassword('password-uji')]);
  tok.admin = (await ok(null, 'POST', '/login', { username: 'admin', password: 'password-uji' })).body.token;
  const masuk = async (username: string, awal: string) => {
    tok[username] = (await ok(null, 'POST', '/login', { username, password: awal })).body.token;
    assert.equal((await call(username, 'GET', '/surat')).code, 403, 'first password must be changed');
    tok[username] = (await ok(username, 'POST', '/saya/password', { lama: awal, baru: `${awal}-baru` })).body.token;
  };
  for (const [username, peran, prodi] of [['baak', 'baak'], ['ti', 'kaprodi', 'TI'], ['si', 'kaprodi', 'SI'], ['wk1', 'wk1']]) {
    await masuk(username!, (await ok('admin', 'POST', '/admin/pengguna', { username, nama: `Nama ${username}`, peran, prodi })).body.password_awal);
  }
  const csv = 'nim;nama;prodi;tempat_lahir;tanggal_lahir;semester;tahun_akademik;status;ipk;tanggal_lulus\n'
    + '100;Aktif;TI;Cirebon;2004-05-17;7;2026/2027;aktif;;\n200;Lulus;TI;Cirebon;2003-02-09;8;2026/2027;lulus;3,72;2026-10-24\n300;Lain;SI;Cirebon;2003-02-09;5;2026/2027;aktif;;\n';
  for (const a of (await ok('admin', 'POST', '/admin/mahasiswa/impor', csv, 'text/csv')).body.akun) await masuk(a.username, a.password_awal);
});
after(async () => {
  await app?.close();
  await pool?.end();
  await root.query(`DROP DATABASE IF EXISTS ${NAME} WITH (FORCE)`);
  await root.end();
});

const SANDI = 'kopi hitam di teras';
let aktifId = '', url = '', token = '', file: Buffer;

test('the signer activates a certificate only after Admin allows it', async () => {
  assert.equal((await call('wk1', 'POST', '/sertifikat/aktivasi', { passphrase: SANDI })).code, 409);
  const wk = (await ok('admin', 'GET', '/admin/pengguna')).body.find((p: any) => p.peran === 'wk1');
  await ok('admin', 'POST', '/admin/sertifikat', { pengguna_id: wk.id });
  for (const lemah of ['482915', 'aaaaaaaaaaaaaaaa', ' kopi hitam di teras']) assert.equal((await call('wk1', 'POST', '/sertifikat/aktivasi', { passphrase: lemah })).code, 400);
  await ok('wk1', 'POST', '/sertifikat/aktivasi', { passphrase: SANDI });
  assert.equal((await ok('wk1', 'GET', '/sertifikat/saya')).body.status, 'aktif');
});

test('Surat Keterangan Aktif Kuliah goes from request to a verified PDF', async () => {
  aktifId = (await ok('100', 'POST', '/surat', AKTIF)).body.id;
  assert.equal((await call('100', 'POST', '/surat', AKTIF)).code, 409, 'no second request while one is open');
  assert.equal((await call('300', 'GET', `/surat/${aktifId}`)).code, 404, 'other students cannot see it');
  assert.equal((await call('admin', 'GET', `/surat/${aktifId}`)).code, 404, 'Admin cannot see letters');
  assert.equal((await act('wk1', aktifId, 'tanda_tangan', { passphrase: SANDI })).code, 404);
  const s = (await act('baak', aktifId, 'setujui')).body;
  assert.match(s.nomor, /^B\/0001\/STMIK-IKMI\/KM\/\d{4}$/);
  assert.equal((await act('wk1', aktifId, 'tanda_tangan', { passphrase: 'salah sekali ini' })).code, 422);
  const t = (await act('wk1', aktifId, 'tanda_tangan', { passphrase: SANDI })).body;
  assert.equal(t.status, 'diterbitkan');
  assert.equal(t.whatsapp, undefined, 'the signer does not see the WhatsApp number');
  url = t.url_verifikasi;
  assert.match(url, /^https:\/\/veridoc\.test\/verifikasi\/[\w-]{32}$/);
  token = url.split('/').pop()!;
  file = (await ok('100', 'GET', `/surat/${aktifId}/pdf`)).raw;
  if (process.env.KEEP_LETTER) (await import('node:fs')).writeFileSync(process.env.KEEP_LETTER, file);
  const v = (await ok(null, 'GET', `/verifikasi/${token}`)).body;
  assert.equal(v.hasil, 'sah');
  assert.deepEqual(v.pemeriksaan, { terdaftar: true, utuh: true, tanda_tangan: true, sertifikat: true });
  assert.ok(!JSON.stringify(v).includes('081234567890'));
  assert.ok((await ok(null, 'GET', `/verifikasi/${token}/pdf`)).raw.equals(file));
});

test('upload check: the real file passes, a changed file fails', async () => {
  const up = async (b: Buffer) => (await ok(null, 'POST', '/verifikasi', b, 'application/pdf')).body;
  assert.equal((await up(file)).hasil, 'sah');
  const bad = Buffer.from(file);
  bad[100]! ^= 1;
  const r = await up(bad);
  assert.equal(r.hasil, 'tidak_sah');
  assert.equal(r.surat, undefined);
  assert.equal((await up(Buffer.from('not a pdf'))).hasil, 'tidak_sah');
  assert.equal((await call(null, 'GET', `/verifikasi/${'a'.repeat(32)}`)).code, 404);
});

test('Surat Keterangan Lulus needs its own Kaprodi, then BAAK', async () => {
  assert.equal((await call('100', 'POST', '/surat', LULUS)).code, 409, 'an active student has not graduated');
  assert.equal((await call('200', 'POST', '/surat', AKTIF)).code, 409, 'a graduate is not an active student');
  const id = (await ok('200', 'POST', '/surat', LULUS)).body.id;
  assert.equal((await act('baak', id, 'setujui')).code, 409, 'BAAK waits for the Kaprodi');
  assert.equal((await act('si', id, 'setujui')).code, 404, 'wrong study program');
  assert.equal((await act('ti', id, 'setujui')).body.status, 'menunggu_baak');
  assert.match((await act('baak', id, 'setujui')).body.nomor, /^B\/0002\//);
  assert.equal((await act('wk1', id, 'tanda_tangan', { passphrase: SANDI })).body.status, 'diterbitkan');
  if (process.env.KEEP_LETTER) (await import('node:fs')).writeFileSync(`${process.env.KEEP_LETTER}.lulus.pdf`, (await ok('200', 'GET', `/surat/${id}/pdf`)).raw);
});

test('notifications reach the person whose turn it is, and the student', async () => {
  const lihat = async (who: string) => (await ok(who, 'GET', '/notifikasi')).body;
  for (const w of ['200', 'baak', 'ti', 'si', 'wk1']) await ok(w, 'POST', '/notifikasi/baca', {});
  const id = (await ok('200', 'POST', '/surat', LULUS)).body.id;
  const milik = async (w: string) => (await lihat(w)).daftar.filter((n: any) => n.surat_id === id && !n.dibaca).length;
  assert.deepEqual([await milik('ti'), await milik('si'), await milik('baak'), await milik('200')], [1, 0, 0, 0]);
  assert.equal((await lihat('ti')).tugas, 1);
  await act('ti', id, 'setujui');
  assert.deepEqual([await milik('ti'), await milik('baak'), await milik('200')], [0, 1, 1], 'a finished task is no longer unread');
  await act('baak', id, 'tolak', { alasan: 'Data keliru' });
  const s = await lihat('200');
  assert.match(s.daftar[0].judul, /ditolak$/);
  assert.match(s.daftar[0].isi, /Data keliru/);
  await ok('200', 'POST', '/notifikasi/baca', { surat_id: id });
  assert.equal((await lihat('200')).belum, 0);
});

test('rejecting needs a reason and allows a new request', async () => {
  const id = (await ok('300', 'POST', '/surat', AKTIF)).body.id;
  assert.equal((await act('baak', id, 'tolak')).code, 400);
  assert.equal((await act('baak', id, 'tolak', { alasan: 'Bukti tidak jelas' })).body.status, 'ditolak');
  assert.equal((await act('baak', id, 'setujui')).code, 409);
  await ok('300', 'POST', '/surat', AKTIF);
});

test('cancelling keeps the PDF but changes the verdict', async () => {
  assert.equal((await act('wk1', aktifId, 'batalkan', { alasan: 'x' })).code, 409);
  await act('baak', aktifId, 'batalkan', { alasan: 'Data salah' });
  const v = (await ok(null, 'GET', `/verifikasi/${token}`)).body;
  assert.equal(v.hasil, 'dibatalkan');
  assert.equal(v.pemeriksaan.tanda_tangan, true);
  assert.ok((await ok(null, 'GET', `/verifikasi/${token}/pdf`)).raw.equals(file));
});

test('five wrong passphrases lock the key, even for the right one', async () => {
  const id = (await ok('baak', 'GET', '/surat?status=menunggu_baak')).body[0].id;
  await act('baak', id, 'setujui');
  const codes = [];
  for (let i = 0; i < 5; i++) codes.push((await act('wk1', id, 'tanda_tangan', { passphrase: 'salah sekali ini' })).code);
  assert.deepEqual(codes, [422, 422, 422, 422, 422]);
  assert.equal((await act('wk1', id, 'tanda_tangan', { passphrase: SANDI })).code, 423);
  await pool.query(`UPDATE sertifikat SET terkunci_sampai = now() - interval '1 second'`);
  assert.equal((await act('wk1', id, 'tanda_tangan', { passphrase: SANDI })).body.status, 'diterbitkan');
});

test('revoking a certificate stops signing, but earlier letters stay valid', async () => {
  const cert = (await ok('admin', 'GET', '/admin/sertifikat')).body[0];
  await ok('admin', 'POST', `/admin/sertifikat/${cert.id}/cabut`, { alasan: 'Passphrase lupa' });
  const lulus = (await ok('200', 'GET', '/surat?status=diterbitkan')).body[0];
  const t = (await ok('200', 'GET', `/surat/${lulus.id}`)).body.url_verifikasi.split('/').pop();
  assert.equal((await ok(null, 'GET', `/verifikasi/${t}`)).body.hasil, 'sah');
  const id = (await ok('100', 'POST', '/surat', AKTIF)).body.id;
  await act('baak', id, 'setujui');
  assert.equal((await act('wk1', id, 'tanda_tangan', { passphrase: SANDI })).code, 409);
  // A signature dated after revocation must fail.
  await pool.query(`UPDATE sertifikat SET dicabut_pada = berlaku_dari`);
  assert.equal((await ok(null, 'GET', `/verifikasi/${t}`)).body.hasil, 'tidak_sah');
});

test('two simultaneous approvals give one number, and different letters get different numbers', async () => {
  const wk = (await ok('admin', 'GET', '/admin/pengguna')).body.find((p: any) => p.peran === 'wk1');
  await ok('admin', 'POST', '/admin/sertifikat', { pengguna_id: wk.id });
  await ok('wk1', 'POST', '/sertifikat/aktivasi', { passphrase: SANDI });
  const a = (await ok('300', 'POST', '/surat', AKTIF)).body.id;
  const b = (await ok('200', 'POST', '/surat', LULUS)).body.id;
  await act('ti', b, 'setujui');
  const r = await Promise.all([act('baak', a, 'setujui'), act('baak', a, 'setujui'), act('baak', b, 'setujui')]);
  assert.deepEqual(r.slice(0, 2).map((x) => x.code).sort(), [200, 409]);
  const nomor = (await pool.query('SELECT nomor FROM surat WHERE nomor IS NOT NULL')).rows.map((x) => x.nomor);
  assert.equal(new Set(nomor).size, nomor.length);
  const t = await Promise.all([1, 2].map(() => act('wk1', a, 'tanda_tangan', { passphrase: SANDI })));
  assert.deepEqual(t.map((x) => x.code).sort(), [200, 409], 'a letter is signed only once');
});

test('the list holds every letter, so search in the apps misses none', async () => {
  await pool.query(`INSERT INTO surat (jenis, nim, prodi, data, status, token) SELECT jenis, nim, prodi, data, 'ditolak', 'uji-' || generate_series FROM (SELECT * FROM surat LIMIT 1) s, generate_series(1, 600)`);
  const r = (await ok('baak', 'GET', '/surat')).body;
  assert.equal(r.length, (await pool.query('SELECT count(*)::int AS n FROM surat')).rows[0].n);
  assert.ok(r[0].keperluan);
});

test('the API survives losing its database connections', async () => {
  await root.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1', [NAME]);
  await new Promise((r) => setTimeout(r, 200));
  assert.equal((await call(null, 'GET', '/sehat')).code, 200);
});

test('a bad CSV row saves nothing', async () => {
  const r = await call('admin', 'POST', '/admin/mahasiswa/impor', 'nim,nama,prodi\n900,Baru,TI\n', 'text/csv');
  assert.equal(r.code, 400);
  assert.equal((await call('baak', 'GET', '/admin/pengguna')).code, 403);
});
