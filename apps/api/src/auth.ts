import { createHash, randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { FastifyRequest } from 'fastify';
import type { Peran } from './alur.ts';
import { one, pool } from './db.ts';

const scrypt = promisify(scryptCb) as (p: string, s: Buffer, n: number) => Promise<Buffer>;

export class Galat extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export interface Pengguna {
  id: string; username: string; nama: string; peran: Peran; prodi: string | null; nip: string | null; wajib_ganti_password: boolean;
}

export async function hashPassword(p: string) {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${(await scrypt(p, salt, 32)).toString('hex')}`;
}
export async function cekPassword(p: string, stored: string) {
  const [salt, hash] = stored.split(':');
  return timingSafeEqual(await scrypt(p, Buffer.from(salt!, 'hex'), 32), Buffer.from(hash!, 'hex'));
}
/** A readable first password without look-alike characters. */
export const passwordAwal = () =>
  Array.from({ length: 10 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[randomInt(31)]).join('');

const hashToken = (t: string) => createHash('sha256').update(t).digest();
const DUMMY = hashPassword('tidak dipakai');

export async function login(username: string, password: string) {
  const u = await one(pool, 'SELECT id, password_hash FROM pengguna WHERE username = $1 AND aktif', [username]);
  // Always do the hash work, so response time does not reveal which usernames exist.
  const ok = await cekPassword(password, u?.password_hash ?? (await DUMMY));
  if (!u || !ok) throw new Galat(401, 'NIM/username atau password salah');
  const token = randomBytes(32).toString('base64url');
  await pool.query('DELETE FROM sesi WHERE kedaluwarsa < now()');
  await pool.query(`INSERT INTO sesi VALUES ($1, $2, now() + interval '7 days')`, [hashToken(token), u.id]);
  return token;
}

export const logout = (req: FastifyRequest) => pool.query('DELETE FROM sesi WHERE token_hash = $1', [hashToken(bearer(req))]);
const bearer = (req: FastifyRequest) => /^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1] ?? '';

export async function wajibMasuk(req: FastifyRequest, peran: Peran[] = [], bolehPasswordAwal = false): Promise<Pengguna> {
  const u = await one<Pengguna>(
    pool,
    `SELECT p.id, username, nama, peran, prodi, nip, wajib_ganti_password FROM sesi s JOIN pengguna p ON p.id = s.pengguna_id
     WHERE token_hash = $1 AND kedaluwarsa > now() AND aktif`,
    [hashToken(bearer(req))],
  );
  if (!u) throw new Galat(401, 'Silakan masuk kembali');
  if (u.wajib_ganti_password && !bolehPasswordAwal) throw new Galat(403, 'Ganti password awal terlebih dahulu');
  if (peran.length && !peran.includes(u.peran)) throw new Galat(403, 'Anda tidak memiliki akses');
  return u;
}
