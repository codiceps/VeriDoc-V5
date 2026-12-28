import { Check, FileCheck2, ShieldAlert, ShieldCheck, ShieldX, X } from 'lucide-react';
import { useEffect, useState, type DragEvent } from 'react';
import { Link, useParams } from 'react-router';
import { file, kirim, tanggal, useData } from './api.ts';
import { Baris } from './surat.tsx';
import { Galat, Memuat, Pdf } from './ui.tsx';

const HASIL: Record<string, [string, string]> = {
  sah: ['Surat ini asli', 'Diterbitkan oleh STMIK IKMI Cirebon dan tidak berubah sejak ditandatangani.'],
  dibatalkan: ['Surat ini sudah dibatalkan', ''],
  tidak_sah: ['Surat ini tidak dapat dipercaya', ''],
};
const CEK: [string, string, string][] = [
  ['terdaftar', 'Terdaftar di Veridoc', 'Tidak terdaftar di Veridoc'],
  ['utuh', 'Isi file tidak berubah', 'Isi file berubah atau tidak dapat diperiksa'],
  ['tanda_tangan', 'Tanda tangan digital cocok', 'Tanda tangan digital tidak cocok'],
  ['sertifikat', 'Sertifikat penanda tangan dipercaya', 'Sertifikat penanda tangan tidak dipercaya'],
];

export function Verifikasi() {
  const { token } = useParams();
  return token ? <LewatQr token={token} /> : <LewatFile />;
}

const IKON = { sah: ShieldCheck, dibatalkan: ShieldAlert, tidak_sah: ShieldX };

function Hasil({ v }: { v: any }) {
  const [judul, isi] = HASIL[v.hasil]!;
  const I = IKON[v.hasil as keyof typeof IKON];
  return (
    <section className="kartu vonis" aria-live="polite">
      <div className={`hasil ${v.hasil}`}><I size={52} strokeWidth={1.7} /><div><h1>{judul}</h1><p>{v.alasan ?? isi}</p></div></div>
      {v.surat && <dl>
        <Baris k="Jenis" v={v.surat.jenis} /><Baris k="Nomor" v={v.surat.nomor} /><Baris k="Atas nama" v={v.surat.nama} />
        <Baris k="Ditandatangani" v={`${v.surat.penanda_tangan}, ${tanggal(v.surat.diterbitkan_pada)}`} />
      </dl>}
      <ul className="cek">{CEK.map(([k, ya, tidak]) => <li key={k} className={v.pemeriksaan[k] ? 'ya' : 'tidak'}>{v.pemeriksaan[k] ? <Check size={18} strokeWidth={3} /> : <X size={18} strokeWidth={3} />}{v.pemeriksaan[k] ? ya : tidak}</li>)}</ul>
    </section>
  );
}

function LewatQr({ token }: { token: string }) {
  const url = `/verifikasi/${encodeURIComponent(token)}`;
  const { data: v, error } = useData<any>(url);
  const [pdf, setPdf] = useState<Blob>();
  const [ePdf, setEPdf] = useState<Error>();
  useEffect(() => { file(`${url}/pdf`).then(setPdf, setEPdf); }, [url]);
  if (error) return (
    <main className="sedang"><section className="kartu vonis"><div className="hasil tidak_sah"><ShieldX size={52} strokeWidth={1.7} /><div><h1>{error.status === 404 ? 'Surat tidak ditemukan' : 'Pemeriksaan gagal'}</h1><p>{error.message}</p></div></div></section>
      <Link className="tombol garis" to="/verifikasi">Periksa file PDF</Link></main>
  );
  if (!v) return <main className="sedang"><p className="redup">Memeriksa surat…</p><Memuat /></main>;
  return (
    <main className="dua">
      <div className="tumpuk">
        <Hasil v={v} />
        <div className="kartu banding">
          <h2>Bandingkan dengan surat yang Anda pegang</h2>
          <p>QR Code dapat disalin ke surat palsu. Pastikan nama, nomor, dan seluruh isi surat Anda sama persis dengan surat di halaman ini.</p>
          <p>Punya file PDF-nya? <Link to="/verifikasi">Periksa file itu langsung</Link>.</p>
        </div>
      </div>
      <div><Galat e={ePdf} />{!ePdf && <Pdf blob={pdf} nama={v.surat ? `${v.surat.jenis} ${v.surat.nomor}` : 'Surat'} />}</div>
    </main>
  );
}

function LewatFile() {
  const [v, setV] = useState<any>();
  const [pdf, setPdf] = useState<File>();
  const [nama, setNama] = useState('');
  const [e, setE] = useState<Error | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const periksa = async (f?: File) => {
    if (!f || sibuk) return;
    setV(undefined); setPdf(undefined); setE(null); setNama(f.name);
    if (f.size > 8 * 1024 * 1024) return setE(new Error('File lebih dari 8 MB. Surat Veridoc selalu lebih kecil dari itu'));
    setPdf(f);
    setSibuk(true);
    try { setV(await kirim('POST', '/verifikasi', f, 'application/pdf')); } catch (x) { setE(x as Error); } finally { setSibuk(false); }
  };
  const dropzone = (
    <label className="jatuh" onDragOver={(ev: DragEvent) => ev.preventDefault()} onDrop={(ev: DragEvent) => { ev.preventDefault(); void periksa(ev.dataTransfer.files[0]); }}>
      <FileCheck2 size={40} strokeWidth={1.5} /><strong>{sibuk ? 'Memeriksa…' : v ? 'Periksa file lain' : 'Pilih atau letakkan file PDF'}</strong>
      <span>{nama || 'File hanya diperiksa, tidak disimpan'}</span>
      <input type="file" accept="application/pdf,.pdf" onChange={(ev) => { void periksa(ev.target.files?.[0]); ev.target.value = ''; }} />
    </label>
  );
  if (!v && !pdf) {
    return (
      <main className="sedang">
        <h1>Periksa keaslian surat</h1>
        <p className="redup">Pilih file PDF asli yang Anda terima. Hasil cetak yang dipindai tidak bisa diperiksa di sini: pindai QR Code pada suratnya.</p>
        {dropzone}
        <Galat e={e} />
      </main>
    );
  }
  return (
    <main className="dua">
      <div className="tumpuk">
        {v && <Hasil v={v} />}
        {dropzone}
        <Galat e={e} />
      </div>
      <div><Pdf blob={pdf} nama={v?.surat ? `${v.surat.jenis} ${v.surat.nomor}` : nama.replace(/\.pdf$/i, '') || 'Surat'} /></div>
    </main>
  );
}
