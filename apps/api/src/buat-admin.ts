// Creates the first Admin on a real server: npm run admin -- <username> "<name>"
import { hashPassword, passwordAwal } from './auth.ts';
import { migrate, pool } from './db.ts';
import { siapkanCa } from './sertifikat.ts';

const [username, nama] = process.argv.slice(2);
if (!username || !nama) {
  console.error('Usage: npm run admin -- <username> "<name>"');
  process.exit(1);
}
await migrate();
await siapkanCa();
const password = passwordAwal();
const r = await pool.query(`INSERT INTO pengguna (username, nama, peran, password_hash) VALUES ($1,$2,'admin',$3) ON CONFLICT (username) DO NOTHING`, [username, nama, await hashPassword(password)]);
console.log(r.rowCount ? `Admin ${username} created. First password: ${password}` : `Username ${username} is already taken. Nothing was changed.`);
await pool.end();
