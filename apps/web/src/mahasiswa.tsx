import { ArrowLeft, ChevronRight, FileText, GraduationCap, RefreshCw, School, Search } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { JENIS, kirim, langkahSurat, pilihanSurat, SEDANG, STATUS, tanggal, useData, waktu, type Mahasiswa } from './api.ts';
import { BilahSaring, dalamWaktu, PILIH_WAKTU, urutkanSurat, useSaring } from './saring.tsx';
import { Baris } from './surat.tsx';
import { Alur, Form, Galat, Isian, Kosong, Lencana, Memuat } from './ui.tsx';

export const DataKampus = ({ m }: { m: Mahasiswa }) => (
  <dl>
    <Baris k="Nama" v={m.nama} /><Baris k="NIM" v={m.nim} /><Baris k="Prodi" v={m.prodi} />
    <Baris k="Lahir" v={`${m.tempat_lahir}, ${tanggal(m.tanggal_lahir)}`} />
    {m.status === 'lulus'
      ? <><Baris k="Tanggal lulus" v={m.tanggal_lulus && tanggal(m.tanggal_lulus)} /><Baris k="IPK" v={m.ipk?.toFixed(2).replace('.', ',')} /></>
      : <><Baris k="Semester" v={m.semester} /><Baris k="Tahun akademik" v={m.tahun_akademik} /></>}
  </dl>
);

const IKON = { aktif_kuliah: School, lulus: GraduationCap };

function PilihSurat({ m, surat }: { m: Mahasiswa; surat?: any[] }) {
  return (
    <ul className="pilih-surat">{pilihanSurat(m, surat).map((p) => {
      const I = IKON[p.jenis];
      const isi = <><I size={30} strokeWidth={1.7} /><span><strong>{JENIS[p.jenis]}</strong><span>{p.ket}</span><b>{p.boleh ? 'Ajukan' : p.id ? 'Lihat pengajuan' : 'Tidak tersedia'}{(p.boleh || p.id) && <ChevronRight size={18} />}</b></span></>;
      return <li key={p.jenis}>{p.boleh || p.id ? <Link to={p.id ? `/surat/${p.id}` : `/ajukan/${p.jenis}`}>{isi}</Link> : <div>{isi}</div>}</li>;
    })}</ul>
  );
}

export function BerandaMahasiswa({ m }: { m: Mahasiswa }) {
  const { data, error, muat } = useData<any[]>('/surat');
  const f = useSaring('terbaru');
  const baris = data && urutkanSurat(data.filter((s) => f.cocok(JENIS[s.jenis], s.nomor, s.keperluan) && dalamWaktu(s.dibuat, f.nilai('waktu')) && (!f.nilai('status') || s.status === f.nilai('status'))), f.urut);
  const proses = data?.filter((s) => s.status.startsWith('menunggu')) ?? [];
  return (
    <main>
      <div className="judul"><div><h1>Halo, {m.nama}</h1><p className="redup">{m.nim}, {m.prodi}</p></div><button className="tombol garis" onClick={muat}><RefreshCw size={17} />Muat ulang</button></div>
      <Galat e={error} />
      {!data && !error && <Memuat />}
      {proses.map((s) => (
        <section key={s.id} className="kartu proses" aria-label={`${JENIS[s.jenis]} sedang diproses`}>
          <div className="judul"><div><h2>{JENIS[s.jenis]}</h2><p>{SEDANG[s.status]}</p></div><Link className="tombol garis" to={`/surat/${s.id}`}>Lihat detail</Link></div>
          <Alur langkah={langkahSurat({ ...s, riwayat: [] })} />
        </section>))}
      {data && <section className="tumpuk"><h2>Ajukan surat</h2><PilihSurat m={m} surat={data} /></section>}
      {data && <section className="tumpuk"><h2>Surat saya</h2>
        {!data.length && <Kosong ikon={FileText} judul="Belum ada surat">Pilih salah satu surat di atas untuk mulai.</Kosong>}
        {!!data.length && <BilahSaring s={f} cari="Cari nomor atau keperluan" pilihan={{ status: { label: 'Semua status', opsi: STATUS }, waktu: PILIH_WAKTU }}
          urutan={{ terbaru: 'Terbaru', terlama: 'Terlama', nomor: 'Nomor surat' }} jumlah={baris!.length} total={data.length} benda="surat" />}
        {!!data.length && !baris?.length && <Kosong ikon={Search} judul="Tidak ada surat yang cocok">Ubah kata pencarian, atau hapus filter.</Kosong>}
        {!!baris?.length && <ul className="daftar surat-saya">{baris.map((s) => (
          <li key={s.id}><Link to={`/surat/${s.id}`} state={{ dari: f.kunci }}>
            <span><strong>{JENIS[s.jenis]}</strong><small>{s.keperluan}</small><small>{s.nomor ?? 'Belum bernomor'}, {waktu(s.dibuat)}</small></span><Lencana status={s.status} /><ChevronRight size={19} />
          </Link></li>))}
        </ul>}
      </section>}
    </main>
  );
}

export function PilihAjukan({ m }: { m: Mahasiswa }) {
  const { data, error } = useData<any[]>('/surat');
  return (
    <main className="sedang">
      <Link className="balik" to="/"><ArrowLeft size={18} />Kembali ke beranda</Link>
      <h1>Surat apa yang Anda perlukan?</h1>
      <Galat e={error} />
      {data ? <PilihSurat m={m} surat={data} /> : !error && <Memuat />}
    </main>
  );
}

const keBase64 = (f: File) => new Promise<string>((ya, tidak) => {
  const r = new FileReader();
  r.onload = () => ya(String(r.result).replace(/^data:[^,]*,/, ''));
  r.onerror = () => tidak(new Error('File bukti tidak dapat dibaca'));
  r.readAsDataURL(f);
});

interface Isi { keperluan: string; kepada: string; wa: string; ortu: string; pekerjaan: string; nip: string; pangkat: string; instansi: string; pns: boolean; bukti: File | null }
const KOSONG: Isi = { keperluan: '', kepada: '', wa: '', ortu: '', pekerjaan: '', nip: '', pangkat: '', instansi: '', pns: false, bukti: null };

const Bagian = ({ judul, ubah, children }: { judul: string; ubah?: () => void; children: ReactNode }) => (
  <section className="kartu"><div className="judul"><h2>{judul}</h2>{ubah && <button type="button" className="tautan" onClick={ubah}>Ubah<span className="tak-tampak"> {judul.toLowerCase()}</span></button>}</div>{children}</section>
);

/** One topic per step, then a review. The step is in the address, so the browser's Back button goes one step back. */
export function Ajukan({ m }: { m: Mahasiswa }) {
  const jenis = useParams().jenis as 'aktif_kuliah' | 'lulus';
  const pergi = useNavigate();
  const [q] = useSearchParams();
  const [v, setV] = useState(KOSONG);
  if (!pilihanSurat(m).some((p) => p.jenis === jenis && p.boleh)) return <Navigate to="/ajukan" replace />;
  const aktif = jenis === 'aktif_kuliah';
  const langkah = aktif ? ['Isi surat', 'Data orang tua', 'Periksa dan kirim'] : ['Isi surat', 'Periksa dan kirim'];
  // After a reload the answers are gone, so start from the first step that still needs one.
  const maks = !v.keperluan ? 0 : aktif && !v.bukti ? 1 : langkah.length - 1;
  const n = Math.min(Math.max(Number(q.get('langkah') ?? 1) - 1, 0), maks);
  const ke = (i: number) => pergi(`?langkah=${i + 1}`);
  const isian = (k: 'keperluan' | 'kepada' | 'wa' | 'ortu' | 'pekerjaan' | 'nip' | 'pangkat' | 'instansi') => ({ name: k, value: v[k], onChange: (x: { target: { value: string } }) => setV({ ...v, [k]: x.target.value }) });
  const nama = langkah[n];
  const tombolBalik = n > 0 ? { batal: () => pergi(-1) } : {};
  return (
    <main className="sedang">
      <Link className="balik" to="/ajukan"><ArrowLeft size={18} />Ganti jenis surat</Link>
      <div><p className="redup">{JENIS[jenis]}</p><h1>{nama}</h1></div>
      <ol className="tahap" aria-label="Tahap pengajuan">{langkah.map((l, i) => <li key={l} className={i <= n ? 'ya' : ''} aria-current={i === n ? 'step' : undefined}>{i + 1}. {l}</li>)}</ol>

      {nama === 'Isi surat' && <Form key="isi" tombol="Lanjutkan" aksi={async () => ke(1)}><section className="kartu">
        <div className="isian"><label htmlFor="keperluan">Keperluan surat</label><small id="keperluanb">Dicetak pada surat. Contoh: pengajuan beasiswa.</small><textarea id="keperluan" aria-describedby="keperluanb" rows={2} maxLength={200} required {...isian('keperluan')} /></div>
        <Isian label={aktif ? 'Ditujukan kepada' : 'Ditujukan kepada (opsional)'} maxLength={120} required={aktif} {...isian('kepada')} />
        <Isian label="Nomor WhatsApp aktif (opsional)" type="tel" maxLength={20} bantuan="Hanya dilihat BAAK, tidak dicetak pada surat." {...isian('wa')} />
      </section></Form>}

      {nama === 'Data orang tua' && <Form key="ortu" tombol="Lanjutkan" {...tombolBalik} aksi={async (f) => {
        const b = f.get('bukti') as File | null;
        if (b?.size) {
          if (b.size > 5 * 1024 * 1024) throw new Error('Bukti lebih dari 5 MB. Pilih file yang lebih kecil');
          setV({ ...v, bukti: b });
        }
        ke(2);
      }}><section className="kartu">
        <Isian label="Nama orang tua" maxLength={100} required {...isian('ortu')} />
        <Isian label="Pekerjaan" maxLength={100} required {...isian('pekerjaan')} />
        <label className="centang"><input type="checkbox" checked={v.pns} onChange={(x) => setV({ ...v, pns: x.target.checked })} />Orang tua adalah PNS</label>
        {v.pns && <><Isian label="NIP (opsional)" maxLength={30} {...isian('nip')} /><Isian label="Pangkat/Golongan (opsional)" maxLength={60} {...isian('pangkat')} /><Isian label="Instansi (opsional)" maxLength={120} {...isian('instansi')} /></>}
        <Isian label="Bukti data orang tua" bantuan={v.bukti ? `Terpilih: ${v.bukti.name}. Pilih file lain hanya jika ingin menggantinya.` : 'Misalnya Kartu Keluarga. PDF, JPG, atau PNG, maksimal 5 MB.'} name="bukti" type="file" accept="application/pdf,image/jpeg,image/png" required={!v.bukti} />
      </section></Form>}

      {nama === 'Periksa dan kirim' && <>
        <Bagian judul="Isi surat" ubah={() => ke(0)}><dl><Baris k="Keperluan" v={v.keperluan} /><Baris k="Ditujukan kepada" v={v.kepada || 'Tidak diisi'} /><Baris k="WhatsApp" v={v.wa || 'Tidak diisi'} /></dl></Bagian>
        {aktif && <Bagian judul="Data orang tua" ubah={() => ke(1)}><dl><Baris k="Nama" v={v.ortu} /><Baris k="Pekerjaan" v={v.pekerjaan} />{v.pns && <><Baris k="NIP" v={v.nip} /><Baris k="Pangkat" v={v.pangkat} /><Baris k="Instansi" v={v.instansi} /></>}<Baris k="Bukti" v={v.bukti?.name} /></dl></Bagian>}
        <Bagian judul="Data dari kampus"><DataKampus m={m} />
          <p className="redup">Jika ada yang salah, hubungi BAAK sebelum mengirim.</p></Bagian>
        <Form tombol="Kirim pengajuan" {...tombolBalik} aksi={async (f) => {
          const { id } = await kirim('POST', '/surat', {
            jenis, setuju: f.get('setuju') === 'on', keperluan: v.keperluan, ditujukan_kepada: v.kepada, whatsapp: v.wa.replace(/[\s-]/g, ''),
            ...(aktif && { orang_tua: { nama: v.ortu, pekerjaan: v.pekerjaan, ...(v.pns && { nip: v.nip, pangkat: v.pangkat, instansi: v.instansi }) }, bukti: { mime: v.bukti!.type, base64: await keBase64(v.bukti!) } }),
          });
          pergi(`/surat/${id}`, { replace: true, state: { kabar: 'terkirim' } });
        }}>
          <label className="centang"><input type="checkbox" name="setuju" required />Saya setuju data pada surat ini dapat dilihat oleh siapa saja yang memiliki surat atau tautan QR Code-nya</label>
        </Form>
      </>}
    </main>
  );
}
