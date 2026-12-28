import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PDFDocument } from 'pdf-lib';
import { checkPdf, signPdf } from '../src/crypto/pades.ts';
import { createCa, decryptKey, encryptKey, issueSignerCert } from '../src/crypto/pki.ts';

const ORG = 'STMIK IKMI Cirebon';
const make = async () => {
  const ca = await createCa('CA Uji', ORG);
  const signer = await issueSignerCert(ca, { name: 'Dr. Uji, M.Kom', title: 'Wakil Ketua Bidang 1', organization: ORG });
  const pdf = await PDFDocument.create();
  pdf.addPage().drawText('IPK 3.50');
  const file = await signPdf({
    pdf, privateKey: signer.privateKey, certPem: signer.certPem, caPem: ca.certPem,
    signerName: 'Dr. Uji, M.Kom', reason: 'Penerbitan', location: 'Cirebon', signedAt: new Date(),
  });
  return { ca, signer, file };
};

test('a signed PDF verifies', async () => {
  const { ca, signer, file } = await make();
  if (process.env.KEEP_PDF) (await import('node:fs')).writeFileSync(process.env.KEEP_PDF, file);
  const r = checkPdf(file, ca.certPem);
  assert.deepEqual([r.hasSignature, r.intact, r.signatureValid, r.trustedCa], [true, true, true, true]);
  assert.equal(r.serial, signer.serial);
  assert.equal(r.signer, 'Dr. Uji, M.Kom');
});

test('changing one byte breaks integrity', async () => {
  const { ca, file } = await make();
  file[40]! ^= 1;
  assert.equal(checkPdf(file, ca.certPem).intact, false);
});

test('content appended after signing is detected', async () => {
  const { ca, file } = await make();
  assert.equal(checkPdf(Buffer.concat([file, Buffer.from('\n% extra')]), ca.certPem).intact, false);
});

test('a certificate from another CA is not trusted', async () => {
  const { file } = await make();
  const other = await createCa('CA Uji', ORG);
  assert.equal(checkPdf(file, other.certPem).trustedCa, false);
});

test('an unsigned PDF has no signature', async () => {
  const { ca } = await make();
  const pdf = await PDFDocument.create();
  pdf.addPage();
  assert.equal(checkPdf(Buffer.from(await pdf.save()), ca.certPem).hasSignature, false);
});

test('a private key opens only with the right passphrase and master key', () => {
  const key = Buffer.from('secret key');
  const blob = encryptKey(key, '123456', 'master');
  assert.deepEqual(decryptKey(blob, '123456', 'master'), key);
  assert.equal(decryptKey(blob, '123457', 'master'), null);
  assert.equal(decryptKey(blob, '123456', 'other'), null);
});
