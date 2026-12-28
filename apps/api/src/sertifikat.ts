import { config, ORG } from './config.ts';
import { createCa, decryptKey, encryptKey, issueSignerCert } from './crypto/pki.ts';
import { Galat, type Pengguna } from './auth.ts';
import { one, pool } from './db.ts';

const CA_SECRET = 'ca-kampus';

export async function siapkanCa() {
  if (await one(pool, 'SELECT 1 FROM ca')) return;
  const ca = await createCa('CA Kampus STMIK IKMI Cirebon', ORG);
  await pool.query('INSERT INTO ca (cert_pem, kunci) VALUES ($1, $2) ON CONFLICT DO NOTHING', [
    ca.certPem, encryptKey(ca.privateKey, CA_SECRET, config.MASTER_KEY),
  ]);
}
export const caPem = async (): Promise<string> => (await one(pool, 'SELECT cert_pem FROM ca')).cert_pem;

/** Admin only authorises. The signer picks the passphrase here, so nobody else ever knows it. */
export async function aktivasi(u: Pengguna, passphrase: string) {
  const menunggu = await one(pool, 'SELECT id FROM sertifikat WHERE pengguna_id = $1 AND dicabut_pada IS NULL AND serial IS NULL', [u.id]);
  if (!menunggu) throw new Galat(409, 'Belum ada izin sertifikat dari Admin, atau sertifikat sudah aktif');
  const ca = await one(pool, 'SELECT * FROM ca');
  const caKey = decryptKey(ca.kunci, CA_SECRET, config.MASTER_KEY);
  if (!caKey) throw new Error('MASTER_KEY does not match this database');
  const k = await issueSignerCert({ certPem: ca.cert_pem, privateKey: caKey }, { name: u.nama, title: 'Wakil Ketua Bidang 1', organization: ORG });
  const r = await pool.query(
    `UPDATE sertifikat SET serial=$2, cert_pem=$3, kunci=$4, berlaku_dari=$5, berlaku_sampai=$6 WHERE id=$1 AND serial IS NULL AND dicabut_pada IS NULL`,
    [menunggu.id, k.serial, k.certPem, encryptKey(k.privateKey, passphrase, config.MASTER_KEY), k.notBefore, k.notAfter],
  );
  if (!r.rowCount) throw new Galat(409, 'Sertifikat sudah berubah, muat ulang');
}

/** Opens the signer's key. Five wrong passphrases lock it for 15 minutes. */
export async function bukaKunci(u: Pengguna, passphrase: string) {
  const s = await one(
    pool,
    `SELECT id FROM sertifikat WHERE pengguna_id=$1 AND dicabut_pada IS NULL AND serial IS NOT NULL AND now() BETWEEN berlaku_dari AND berlaku_sampai`,
    [u.id],
  );
  if (!s) throw new Galat(409, 'Anda belum memiliki sertifikat aktif');
  // Count the attempt before checking it, so parallel guesses cannot slip past the limit.
  const c = await one(
    pool,
    `UPDATE sertifikat SET
       passphrase_gagal = CASE WHEN terkunci_sampai <= now() THEN 1 ELSE passphrase_gagal + 1 END,
       terkunci_sampai = CASE WHEN (CASE WHEN terkunci_sampai <= now() THEN 1 ELSE passphrase_gagal + 1 END) >= 5 THEN now() + interval '15 minutes' END
     WHERE id=$1 AND (terkunci_sampai IS NULL OR terkunci_sampai <= now()) RETURNING *`,
    [s.id],
  );
  if (!c) throw new Galat(423, 'Passphrase terkunci karena terlalu banyak percobaan. Coba lagi 15 menit kemudian');
  const key = decryptKey(c.kunci, passphrase, config.MASTER_KEY);
  if (!key) throw new Galat(422, c.terkunci_sampai ? 'Passphrase salah dan dikunci 15 menit' : `Passphrase salah. Sisa ${5 - c.passphrase_gagal} percobaan`);
  await pool.query('UPDATE sertifikat SET passphrase_gagal=0, terkunci_sampai=NULL WHERE id=$1', [c.id]);
  return { id: c.id as string, certPem: c.cert_pem as string, key };
}
