import 'reflect-metadata';
import * as x509 from '@peculiar/x509';
import { createCipheriv, createDecipheriv, createHmac, randomBytes, scryptSync, webcrypto } from 'node:crypto';

const crypto = webcrypto as unknown as Crypto;
x509.cryptoProvider.set(crypto);

const RSA = { modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' };
const CA_ALG = { name: 'RSASSA-PKCS1-v1_5', ...RSA };
const SIGNER_ALG = { name: 'RSA-PSS', ...RSA };
const DAY = 86_400_000;

export interface IssuedKey {
  certPem: string;
  serial: string;
  notBefore: Date;
  notAfter: Date;
  /** Unencrypted PKCS#8. Encrypt before storing. */
  privateKey: Buffer;
}

const serialNumber = () => {
  const b = randomBytes(16);
  b[0] = (b[0]! & 0x7f) | 0x40; // positive, fixed length
  return b.toString('hex');
};

const exportKey = async (k: CryptoKey) => Buffer.from(await crypto.subtle.exportKey('pkcs8', k));

export async function createCa(name: string, organization: string, years = 10): Promise<IssuedKey> {
  const keys = (await crypto.subtle.generateKey(CA_ALG, true, ['sign', 'verify'])) as CryptoKeyPair;
  const notBefore = new Date(Math.floor(Date.now() / 1000) * 1000);
  const notAfter = new Date(notBefore.getTime() + years * 365 * DAY);
  const serial = serialNumber();
  const cert = await x509.X509CertificateGenerator.createSelfSigned({
    serialNumber: serial,
    name: [{ CN: [name] }, { O: [organization] }, { C: ['ID'] }],
    notBefore,
    notAfter,
    signingAlgorithm: CA_ALG,
    keys,
    extensions: [
      new x509.BasicConstraintsExtension(true, 0, true),
      new x509.KeyUsagesExtension(x509.KeyUsageFlags.keyCertSign | x509.KeyUsageFlags.cRLSign, true),
      await x509.SubjectKeyIdentifierExtension.create(keys.publicKey),
    ],
  });
  return { certPem: cert.toString('pem'), serial, notBefore, notAfter, privateKey: await exportKey(keys.privateKey) };
}

export async function issueSignerCert(
  ca: { certPem: string; privateKey: Buffer },
  subject: { name: string; title: string; organization: string },
  validity: { notBefore?: Date; notAfter?: Date } = {},
): Promise<IssuedKey> {
  const caCert = new x509.X509Certificate(ca.certPem);
  const caKey = await crypto.subtle.importKey('pkcs8', new Uint8Array(ca.privateKey), CA_ALG, false, ['sign']);
  const keys = (await crypto.subtle.generateKey(SIGNER_ALG, true, ['sign', 'verify'])) as CryptoKeyPair;
  const notBefore = validity.notBefore ?? new Date(Math.floor(Date.now() / 1000) * 1000);
  const notAfter = validity.notAfter ?? new Date(notBefore.getTime() + 2 * 365 * DAY);
  const serial = serialNumber();
  const cert = await x509.X509CertificateGenerator.create({
    serialNumber: serial,
    subject: [{ CN: [subject.name] }, { T: [subject.title] }, { O: [subject.organization] }, { C: ['ID'] }],
    issuer: caCert.subjectName,
    notBefore,
    notAfter,
    signingAlgorithm: CA_ALG,
    publicKey: keys.publicKey,
    signingKey: caKey,
    extensions: [
      new x509.BasicConstraintsExtension(false, undefined, true),
      new x509.KeyUsagesExtension(x509.KeyUsageFlags.digitalSignature | x509.KeyUsageFlags.nonRepudiation, true),
      await x509.SubjectKeyIdentifierExtension.create(keys.publicKey),
      await x509.AuthorityKeyIdentifierExtension.create(caCert.publicKey),
    ],
  });
  return { certPem: cert.toString('pem'), serial, notBefore, notAfter, privateKey: await exportKey(keys.privateKey) };
}

/**
 * Encrypts a private key under secret + server master key. With both, a stolen database
 * alone is not enough to guess passphrases offline.
 */
const deriveKey = (secret: string, master: string, salt: Buffer) =>
  scryptSync(createHmac('sha256', master).update(secret).digest(), salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });

export function encryptKey(key: Buffer, secret: string, master: string): Buffer {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', deriveKey(secret, master, salt), iv);
  const body = Buffer.concat([c.update(key), c.final()]);
  return Buffer.concat([salt, iv, c.getAuthTag(), body]);
}

/** Returns null when the secret is wrong. */
export function decryptKey(blob: Buffer, secret: string, master: string): Buffer | null {
  const d = createDecipheriv('aes-256-gcm', deriveKey(secret, master, blob.subarray(0, 16)), blob.subarray(16, 28));
  d.setAuthTag(blob.subarray(28, 44));
  try {
    return Buffer.concat([d.update(blob.subarray(44)), d.final()]);
  } catch {
    return null;
  }
}
