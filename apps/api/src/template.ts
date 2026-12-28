import { readFileSync } from 'node:fs';
import { degrees, PDFDocument, rgb, StandardFonts, type PDFFont } from 'pdf-lib';
import QRCode from 'qrcode';
import type { Jenis } from './alur.ts';
import { ORG } from './config.ts';

const KOP = readFileSync(new URL('../assets/kop-surat.jpg', import.meta.url));
export const JUDUL: Record<Jenis, string> = {
  aktif_kuliah: 'Surat Keterangan Aktif Kuliah',
  lulus: 'Surat Keterangan Lulus',
};

export interface OrangTua { nama: string; pekerjaan: string; nip?: string; pangkat?: string; instansi?: string }
export interface DataSurat {
  nama: string; nim: string; prodi: string; tempat_lahir: string; tanggal_lahir: string;
  semester: number; tahun_akademik: string; ipk: number | null; tanggal_lulus: string | null;
  keperluan: string; ditujukan_kepada?: string; orang_tua?: OrangTua;
}
export interface IsiSurat {
  jenis: Jenis; data: DataSurat; nomor: string | null; tanggal: Date;
  penanda: { nama: string; nip: string | null };
  /** Verification address for the QR code. Null makes a watermarked draft. */
  url: string | null;
  gambar: { ttd?: Buffer; stempel?: Buffer };
}

const fmt = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'Asia/Jakarta' });
const tgl = (iso: string) => fmt.format(new Date(`${iso}T12:00:00+07:00`));

export async function buatPdf(isi: IsiSurat): Promise<PDFDocument> {
  const pdf = await PDFDocument.create();
  const judul = JUDUL[isi.jenis];
  pdf.setTitle(`${judul}${isi.nomor ? ` ${isi.nomor}` : ''}`);
  pdf.setAuthor(ORG);
  pdf.setCreator('Veridoc');
  const page = pdf.addPage([595.28, 841.89]);
  const reg = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const charset = new Set(reg.getCharacterSet());
  // The built-in PDF fonts only cover Latin text: strip accents they lack rather than fail.
  const aman = (s: string) =>
    [...s.replace(/\s+/g, ' ')].map((c) => (charset.has(c.codePointAt(0)!) ? c : c.normalize('NFD').replace(/[^\x20-\x7e]/g, '') || '?')).join('');
  const L = 52, R = 543, INK = rgb(0.1, 0.1, 0.12), ABU = rgb(0.4, 0.4, 0.44);

  const baris = (s: string, font: PDFFont, size: number, lebar: number) => {
    const out: string[] = [];
    let cur = '';
    for (let kata of aman(s).split(' ')) {
      while (font.widthOfTextAtSize(kata, size) > lebar) {
        let n = kata.length;
        while (font.widthOfTextAtSize(kata.slice(0, n), size) > lebar - 4) n--;
        if (cur) out.push(cur);
        cur = '';
        out.push(kata.slice(0, n));
        kata = kata.slice(n);
      }
      const coba = cur ? `${cur} ${kata}` : kata;
      if (font.widthOfTextAtSize(coba, size) > lebar) { out.push(cur); cur = kata; } else cur = coba;
    }
    return cur ? [...out, cur] : out;
  };

  const kop = await pdf.embedJpg(KOP);
  const kopH = ((R - L + 14) / kop.width) * kop.height;
  page.drawImage(kop, { x: L - 7, y: 822 - kopH, width: R - L + 14, height: kopH });
  let y = 822 - kopH - 20;

  const para = (s: string, x = L, gap = 14) => {
    for (const b of baris(s, reg, 10, R - x)) { page.drawText(b, { x, y, size: 10, font: reg, color: INK }); y -= gap; }
  };
  const kolom = (rows: [string, string | undefined | null][], x: number, xv: number, step: number) => {
    for (const [k, v] of rows) {
      if (!v) continue;
      page.drawText(k, { x, y, size: 10, font: reg, color: INK });
      page.drawText(':', { x: xv - 9, y, size: 10, font: reg, color: INK });
      baris(v, reg, 10, R - xv).forEach((b, i) => { if (i) y -= 13; page.drawText(b, { x: xv, y, size: 10, font: reg, color: INK }); });
      y -= step;
    }
  };

  const d = isi.data;
  kolom([['Nomor', isi.nomor ?? '(belum ada)'], ['Lampiran', '-'], ['Perihal', judul], ['Kepada', d.ditujukan_kepada]], L, 126, 14);
  y -= 14;
  const T = judul.toUpperCase();
  const tw = bold.widthOfTextAtSize(T, 12.5);
  page.drawText(T, { x: (595.28 - tw) / 2, y, size: 12.5, font: bold, color: INK });
  page.drawLine({ start: { x: (595.28 - tw) / 2, y: y - 3 }, end: { x: (595.28 + tw) / 2, y: y - 3 }, thickness: 0.8, color: INK });
  y -= 26;
  para(`Wakil Ketua Bidang 1 ${ORG} dengan ini menerangkan bahwa:`);
  y -= 6;
  kolom([
    ['Nama Lengkap', d.nama],
    ['Nomor Induk Mahasiswa (NIM)', d.nim],
    ['Tempat, Tanggal Lahir', `${d.tempat_lahir}, ${tgl(d.tanggal_lahir)}`],
    ['Program Studi', d.prodi],
    ...(isi.jenis === 'aktif_kuliah'
      ? ([['Semester', String(d.semester)], ['Tahun Akademik', d.tahun_akademik]] as [string, string][])
      : ([['Tanggal Lulus', d.tanggal_lulus && tgl(d.tanggal_lulus)], ['Indeks Prestasi Kumulatif (IPK)', d.ipk?.toFixed(2).replace('.', ',')]] as [string, string][])),
  ], L + 20, 245, 17);
  if (isi.jenis === 'aktif_kuliah' && d.orang_tua) {
    const o = d.orang_tua;
    y -= 4;
    para('Adalah anak dari orang tua/wali:');
    y -= 4;
    kolom([['Nama', o.nama], ['Pekerjaan', o.pekerjaan], ['NIP', o.nip], ['Pangkat/Golongan', o.pangkat], ['Instansi', o.instansi]], L + 20, 245, 17);
  }
  y -= 6;
  para(isi.jenis === 'aktif_kuliah'
    ? `Adalah benar mahasiswa yang bersangkutan tercatat aktif mengikuti kegiatan perkuliahan di ${ORG} pada semester dan tahun akademik yang tertera di atas.`
    : `Adalah benar yang bersangkutan telah menyelesaikan seluruh persyaratan akademik dan dinyatakan lulus dari ${ORG} pada tanggal yang tertera di atas.`);
  y -= 6;
  para(`Surat keterangan ini dibuat untuk keperluan: ${d.keperluan}.`);
  y -= 6;
  para('Demikian surat keterangan ini dibuat dengan sebenar-benarnya untuk dapat dipergunakan sebagaimana mestinya oleh pihak yang berkepentingan.');

  const x = 365, by = 190;
  page.drawText(`Cirebon, ${fmt.format(isi.tanggal)}`, { x, y: by, size: 10, font: reg, color: INK });
  page.drawText('Wakil Ketua Bidang 1,', { x, y: by - 14, size: 10, font: reg, color: INK });
  if (isi.url) {
    for (const [buf, bx, w, h] of [[isi.gambar.stempel, x - 42, 80, 80], [isi.gambar.ttd, x, 130, 56]] as const) {
      if (!buf) continue;
      const img = await pdf.embedPng(buf);
      const s = img.scaleToFit(w, h);
      page.drawImage(img, { x: bx, y: by - 48 - s.height / 2, ...s });
    }
  }
  const nama = baris(isi.penanda.nama, bold, 10, R - x);
  nama.forEach((b, i) => page.drawText(b, { x, y: by - 90 - i * 12, size: 10, font: bold, color: INK }));
  if (isi.penanda.nip) page.drawText(aman(`NIP. ${isi.penanda.nip}`), { x, y: by - 91 - nama.length * 12, size: 9, font: reg, color: ABU });

  if (isi.url) {
    const qr = await pdf.embedPng(await QRCode.toBuffer(isi.url, { errorCorrectionLevel: 'M', margin: 2, width: 480 }));
    page.drawImage(qr, { x: L - 4, y: by - 88, width: 88, height: 88 });
    page.drawText('Pindai untuk Verifikasi Keaslian Surat', { x: L + 92, y: by - 28, size: 8.5, font: bold, color: rgb(0.07, 0.15, 0.4) });
    page.drawText('Ditandatangani secara digital', { x: L + 92, y: by - 41, size: 7.5, font: reg, color: ABU });
    page.drawText('PAdES, RSA-2048 (PSS), SHA-256', { x: L + 92, y: by - 52, size: 7.5, font: reg, color: ABU });
  } else {
    page.drawText('DRAF', { x: 150, y: 300, size: 130, font: bold, color: rgb(0.8, 0.1, 0.1), opacity: 0.12, rotate: degrees(40) });
  }
  page.drawLine({ start: { x: L, y: 56 }, end: { x: R, y: 56 }, thickness: 0.5, color: ABU });
  page.drawText(isi.url ? 'Surat ini diterbitkan melalui Veridoc. Keasliannya dapat diperiksa siapa saja melalui QR Code di atas.' : 'Draf untuk diperiksa. Bukan surat resmi.', { x: L, y: 45, size: 7.5, font: reg, color: ABU });
  if (y < by + 14) throw new Error('Isi surat terlalu panjang untuk satu halaman');
  return pdf;
}
