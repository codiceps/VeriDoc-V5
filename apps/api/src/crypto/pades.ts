import * as asn1js from 'asn1js';
import * as pkijs from 'pkijs';
import { PDFArray, PDFDocument, PDFHexString, PDFName, PDFNumber, PDFString } from 'pdf-lib';
import { constants, createHash, verify as rsaVerify, webcrypto, X509Certificate } from 'node:crypto';

const crypto = webcrypto as unknown as Crypto;
pkijs.setEngine('node', new pkijs.CryptoEngine({ name: 'node', crypto }));

const OID = {
  data: '1.2.840.113549.1.7.1',
  signedData: '1.2.840.113549.1.7.2',
  contentType: '1.2.840.113549.1.9.3',
  messageDigest: '1.2.840.113549.1.9.4',
  signingCertificateV2: '1.2.840.113549.1.9.16.2.47',
  rsaPss: '1.2.840.113549.1.1.10',
  sha256: '2.16.840.1.101.3.4.2.1',
};
const CONTENTS_BYTES = 8192;
const RANGE_SLOT = 9_999_999_999;
const PEM = /-----[^-]+-----|\s/g;

const sha256 = (...parts: Uint8Array[]) => {
  const h = createHash('sha256');
  for (const p of parts) h.update(p);
  return h.digest();
};
const ab = (b: Uint8Array): ArrayBuffer => new Uint8Array(b).buffer as ArrayBuffer;
const pemToCert = (pem: string) => pkijs.Certificate.fromBER(ab(Buffer.from(pem.replace(PEM, ''), 'base64')));

export interface SignInput {
  pdf: PDFDocument;
  privateKey: Buffer;
  certPem: string;
  caPem: string;
  signerName: string;
  reason: string;
  location: string;
  signedAt: Date;
}

/** Signs a finished PDF as PAdES B-B (RSA-PSS, SHA-256). Nothing may be added to the file afterwards. */
export async function signPdf(input: SignInput): Promise<Buffer> {
  const { pdf } = input;
  const ctx = pdf.context;
  const range = PDFArray.withContext(ctx);
  range.push(PDFNumber.of(0));
  for (let i = 0; i < 3; i++) range.push(PDFNumber.of(RANGE_SLOT));
  const page = pdf.getPages()[0]!;
  const sig = ctx.register(
    ctx.obj({
      Type: 'Sig',
      Filter: 'Adobe.PPKLite',
      SubFilter: 'ETSI.CAdES.detached',
      ByteRange: range,
      Contents: PDFHexString.of('0'.repeat(CONTENTS_BYTES * 2)),
      M: PDFString.fromDate(input.signedAt),
      Name: PDFHexString.fromText(input.signerName),
      Reason: PDFHexString.fromText(input.reason),
      Location: PDFHexString.fromText(input.location),
    }),
  );
  const widget = ctx.register(
    ctx.obj({
      Type: 'Annot', Subtype: 'Widget', FT: 'Sig', Rect: [0, 0, 0, 0],
      V: sig, T: PDFString.of('TandaTangan1'), F: 132, P: page.ref,
    }),
  );
  page.node.addAnnot(widget);
  pdf.catalog.set(PDFName.of('AcroForm'), ctx.obj({ SigFlags: 3, Fields: [widget] }));

  const out = Buffer.from(await pdf.save({ useObjectStreams: false, addDefaultPage: false, updateFieldAppearances: false }));

  const open = out.indexOf('<' + '0'.repeat(CONTENTS_BYTES * 2) + '>');
  const close = open + CONTENTS_BYTES * 2 + 2;
  const slot = Buffer.from(`${RANGE_SLOT} ${RANGE_SLOT} ${RANGE_SLOT}`);
  const slotAt = out.indexOf(slot);
  if (open < 0 || slotAt < 0) throw new Error('Signature placeholder not found');
  out.write(`${open} ${close} ${out.length - close}`.padEnd(slot.length), slotAt, 'latin1');

  const cms = await buildCms(sha256(out.subarray(0, open), out.subarray(close)), input);
  if (cms.length > CONTENTS_BYTES) throw new Error('Signature is larger than its placeholder');
  out.write(cms.toString('hex'), open + 1, 'latin1');
  return out;
}

async function buildCms(digest: Buffer, input: SignInput): Promise<Buffer> {
  const cert = pemToCert(input.certPem);
  const ca = pemToCert(input.caPem);
  const certHash = sha256(new Uint8Array(cert.toSchema().toBER(false)));
  // ESS signingCertificateV2 (required by PAdES): binds this exact certificate to the signature.
  const essCert = new asn1js.Sequence({
    value: [new asn1js.Sequence({ value: [new asn1js.Sequence({ value: [new asn1js.OctetString({ valueHex: ab(certHash) })] })] })],
  });
  const attr = (type: string, value: unknown) => new pkijs.Attribute({ type, values: [value] });
  const signed = new pkijs.SignedData({
    version: 1,
    encapContentInfo: new pkijs.EncapsulatedContentInfo({ eContentType: OID.data }),
    certificates: [cert, ca],
    signerInfos: [
      new pkijs.SignerInfo({
        version: 1,
        sid: new pkijs.IssuerAndSerialNumber({ issuer: cert.issuer, serialNumber: cert.serialNumber }),
        signedAttrs: new pkijs.SignedAndUnsignedAttributes({
          type: 0,
          attributes: [
            attr(OID.contentType, new asn1js.ObjectIdentifier({ value: OID.data })),
            attr(OID.messageDigest, new asn1js.OctetString({ valueHex: ab(digest) })),
            attr(OID.signingCertificateV2, essCert),
          ],
        }),
      }),
    ],
  });
  const key = await crypto.subtle.importKey('pkcs8', new Uint8Array(input.privateKey), { name: 'RSA-PSS', hash: 'SHA-256' }, false, ['sign']);
  await signed.sign(key, 0, 'SHA-256', ab(digest));
  const info = new pkijs.ContentInfo({ contentType: OID.signedData, content: signed.toSchema(true) });
  return Buffer.from(info.toSchema().toBER(false));
}

export interface PdfCheck {
  /** The file has one readable Veridoc-style signature. */
  hasSignature: boolean;
  /** The signature covers the whole file and the SHA-256 digest matches. */
  intact: boolean;
  /** The RSA-PSS signature matches the certificate's public key. */
  signatureValid: boolean;
  /** The certificate was issued by the given CA. */
  trustedCa: boolean;
  serial: string | null;
  signer: string | null;
  digest: string | null;
}

const FAIL: PdfCheck = {
  hasSignature: false, intact: false, signatureValid: false, trustedCa: false, serial: null, signer: null, digest: null,
};

/** Purely cryptographic check. Validity dates, revocation and cancellation are the caller's job. */
export function checkPdf(file: Buffer, caPem: string): PdfCheck {
  try {
    const text = file.toString('latin1');
    const ranges = [...text.matchAll(/\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g)];
    if (ranges.length !== 1) return FAIL;
    const [start, len1, start2, len2] = ranges[0]!.slice(1).map(Number) as [number, number, number, number];
    const gap = text.slice(len1, start2);
    const hex = /^<([0-9a-fA-F]+)>$/.exec(gap)?.[1];
    if (!hex) return FAIL;
    // Anything outside the range, such as content appended later, is unsigned.
    const coversFile = start === 0 && start2 + len2 === file.length;

    const parsed = asn1js.fromBER(ab(Buffer.from(hex, 'hex')));
    if (parsed.offset === -1) return FAIL;
    const signed = new pkijs.SignedData({ schema: new pkijs.ContentInfo({ schema: parsed.result }).content });
    const info = signed.signerInfos[0];
    if (signed.signerInfos.length !== 1 || !info?.signedAttrs) return FAIL;

    const sid = info.sid as pkijs.IssuerAndSerialNumber;
    const pkiCert = signed.certificates?.find(
      (c): c is pkijs.Certificate => c instanceof pkijs.Certificate && c.serialNumber.isEqual(sid.serialNumber),
    );
    if (!pkiCert) return FAIL;
    const certDer = Buffer.from(pkiCert.toSchema().toBER(false));
    const cert = new X509Certificate(certDer);
    const ca = new X509Certificate(caPem);

    const attrs = info.signedAttrs.attributes;
    const digestAttr = attrs.find((a) => a.type === OID.messageDigest)?.values[0] as asn1js.OctetString | undefined;
    const essAttr = attrs.find((a) => a.type === OID.signingCertificateV2)?.values[0] as asn1js.Sequence | undefined;
    if (!digestAttr || !essAttr) return FAIL;
    const digest = sha256(file.subarray(0, len1), file.subarray(start2, start2 + len2));
    const digestMatches = digest.equals(Buffer.from(digestAttr.valueBlock.valueHexView));
    const boundToCert = Buffer.from(essAttr.toBER(false)).includes(sha256(certDer));

    const usesPss = info.signatureAlgorithm.algorithmId === OID.rsaPss && info.digestAlgorithm.algorithmId === OID.sha256;
    const signatureValid =
      usesPss &&
      boundToCert &&
      rsaVerify(
        'sha256',
        Buffer.from(info.signedAttrs.encodedValue),
        { key: cert.publicKey, padding: constants.RSA_PKCS1_PSS_PADDING, saltLength: constants.RSA_PSS_SALTLEN_AUTO },
        Buffer.from(info.signature.valueBlock.valueHexView),
      );

    return {
      hasSignature: true,
      intact: coversFile && digestMatches,
      signatureValid,
      trustedCa: cert.checkIssued(ca) && cert.verify(ca.publicKey),
      serial: cert.serialNumber.toLowerCase(),
      signer: /^CN=(.*)$/m.exec(cert.subject)?.[1]?.replace(/\\(.)/g, '$1') ?? null,
      digest: digest.toString('hex'),
    };
  } catch {
    return FAIL;
  }
}
