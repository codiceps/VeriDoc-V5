// Demo accounts for local use. Refuses to run on a database that already has users.
import { hashPassword } from './auth.ts';
import { migrate, one, pool } from './db.ts';
import { siapkanCa } from './sertifikat.ts';

await migrate();
await siapkanCa();
if (await one(pool, 'SELECT 1 FROM pengguna')) {
  console.log('Database already has users. Nothing was changed.');
} else {
  const hash = await hashPassword('veridoc123');
  const add = async (username: string, nama: string, peran: string, prodi: string | null = null) =>
    (await one(pool, 'INSERT INTO pengguna (username, nama, peran, prodi, password_hash, wajib_ganti_password) VALUES ($1,$2,$3,$4,$5,false) RETURNING id', [username, nama, peran, prodi, hash])).id;
  await add('admin', 'Admin Demo', 'admin');
  await add('baak', 'Petugas BAAK Demo', 'baak');
  for (const p of ['TI', 'RPL', 'SI', 'MI', 'KA']) await add(`kaprodi.${p.toLowerCase()}`, `Kaprodi ${p} Demo`, 'kaprodi', p);
  const wk1 = await add('wk1', 'Wakil Ketua 1 Demo', 'wk1');
  await pool.query('INSERT INTO sertifikat (pengguna_id) VALUES ($1)', [wk1]);
  const mhs = `INSERT INTO mahasiswa VALUES ($1,$2,$3,'TI','Cirebon',$4,$5,'2026/2027',$6,$7,$8)`;
  await pool.query(mhs, ['41230001', await add('41230001', 'Mahasiswa Aktif Demo', 'mahasiswa'), 'Mahasiswa Aktif Demo', '2004-05-17', 7, 'aktif', 3.5, null]);
  await pool.query(mhs, ['41220001', await add('41220001', 'Mahasiswa Lulus Demo', 'mahasiswa'), 'Mahasiswa Lulus Demo', '2003-02-09', 8, 'lulus', 3.72, '2026-10-24']);
  console.log('Demo accounts ready. Password for all: veridoc123\nadmin, baak, kaprodi.ti, wk1, 41230001 (aktif), 41220001 (lulus)');
}
await pool.end();
