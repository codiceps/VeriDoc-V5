import { ArrowLeft, ArrowRight, BadgeCheck, Ban, Check, ChevronRight, CircleCheck, ExternalLink, Inbox, Paperclip, PenLine, RefreshCw, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { AKSI, file, get, JENIS, kirim, langkahSurat, PERAN, SEDANG, STATUS, tanggal, useData, waktu, type Saya } from './api.ts';
import { useNotifikasi } from './notifikasi.tsx';
import { BilahSaring, Bertahap, dalamWaktu, PILIH_JENIS, PILIH_WAKTU, PRODI, URUT_SURAT, urutkanSurat, useSaring, type Pilihan } from './saring.tsx';
import { Alur, Dialog, Form, Galat, IsianSandi, Kosong, Lencana, Memuat, Pdf, teks } from './ui.tsx';

/** The signer picks the passphrase here, so nobody else, Admin included, ever knows it. */
export function Aktivasi() {
  const pergi = useNavigate();
  return (
    <main className="sempit">
      <Link className="balik" to="/"><ArrowLeft size={18} />Kembali</Link>
      <h1>Buat passphrase tanda tangan</h1>
      <p>Gunakan beberapa kata yang mudah Anda ingat tetapi sulit ditebak, minimal 12 karakter. Passphrase diminta setiap kali Anda menandatangani surat. Jangan berikan kepada siapa pun, termasuk Admin.</p>
      <div className="kartu">
        <Form tombol="Aktifkan sertifikat" aksi={async (f) => {
          const passphrase = String(f.get('passphrase'));
          if (passphrase !== f.get('ulang')) throw new Error('Kedua passphrase tidak sama');
          await kirim('POST', '/sertifikat/aktivasi', { passphrase });
          pergi('/');
        }}>
          <IsianSandi label="Passphrase baru" name="passphrase" minLength={12} autoComplete="off" autoFocus />
          <IsianSandi label="Ulangi passphrase" name="ulang" minLength={12} autoComplete="off" />
          <p className="redup">Passphrase yang lupa tidak dapat dipulihkan. Admin harus mencabut sertifikat ini dan mengizinkan yang baru.</p>
        </Form>
      </div>
    </main>
  );
}

function StatusSertifikat() {
  const { data, error } = useData<{ status: string }>('/sertifikat/saya');
  if (error) return <Galat e={error} />;
  if (!data || data.status === 'aktif') return null;
  const siap = data.status === 'menunggu_aktivasi';
  return (
    <div className="ajakan"><BadgeCheck size={30} />
      <div><strong>{siap ? 'Aktifkan sertifikat Anda' : 'Anda belum memiliki sertifikat yang berlaku'}</strong>
        <p>{siap ? 'Sertifikat diperlukan sebelum Anda dapat menandatangani surat.' : 'Minta Admin mengizinkan sertifikat baru.'}</p></div>
      {siap && <Link className="tombol" to="/sertifikat">Aktifkan sertifikat</Link>}
    </div>
  );
}

const lama = (v: string) => { const h = Math.floor((Date.now() - Date.parse(v)) / 86_400_000); return h < 1 ? 'hari ini' : `${h} hari lalu`; };
const TAB = { tugas: 'Perlu tindakan', proses: 'Dalam proses', semua: 'Semua surat' };

export function Antrean({ saya }: { saya: Saya }) {
  const { data, error, muat } = useData<any[]>('/surat');
  const [q] = useSearchParams();
  const tab = (q.get('tab') || 'tugas') as keyof typeof TAB;
  // Work is first come, first served, so tasks start with the oldest.
  const f = useSaring(tab === 'tugas' ? 'terlama' : 'terbaru');
  const perlu = (s: any) => s.aksi.includes('setujui') || s.aksi.includes('tanda_tangan');
  const pilih = (s: any, t: string) => t === 'tugas' ? perlu(s) : t === 'proses' ? s.status.startsWith('menunggu') && !perlu(s) : true;
  const isiTab = data?.filter((s) => pilih(s, tab));
  // A Kaprodi only ever sees graduation letters of one Prodi, and only "Semua surat" mixes every status.
  const pilihan: Pilihan = {
    ...(saya.peran !== 'kaprodi' && { jenis: PILIH_JENIS, prodi: { label: 'Semua prodi', opsi: PRODI } }),
    ...(tab === 'semua' && { status: { label: 'Semua status', opsi: STATUS } }), waktu: PILIH_WAKTU,
  };
  const baris = isiTab && urutkanSurat(isiTab.filter((s) => f.cocok(s.nama, s.nim, s.nomor, s.keperluan) && dalamWaktu(s.dibuat, f.nilai('waktu'))
    && ['jenis', 'prodi', 'status'].every((k) => !pilihan[k] || !f.nilai(k) || s[k] === f.nilai(k))), f.urut);
  return (
    <main>
      <div className="judul"><h1>Surat</h1><button className="tombol garis" onClick={muat}><RefreshCw size={17} />Muat ulang</button></div>
      {saya.peran === 'wk1' && <StatusSertifikat />}
      <div className="alat"><div className="tab">{Object.entries(TAB).map(([k, v]) => (
        <button key={k} aria-pressed={tab === k} onClick={() => { f.ubah('tab', k); }}>{v}{data && <b>{data.filter((s) => pilih(s, k)).length}</b>}</button>))}
      </div></div>
      {!!isiTab?.length && <BilahSaring s={f} cari="Cari nama, NIM, nomor, atau keperluan" pilihan={pilihan} urutan={URUT_SURAT} jumlah={baris!.length} total={isiTab.length} benda="surat" />}
      <Galat e={error} />
      {!data && !error && <Memuat />}
      {baris?.length === 0 && (isiTab?.length ? <Kosong ikon={Search} judul="Tidak ada surat yang cocok">Ubah kata pencarian, atau hapus filter.</Kosong>
        : tab === 'tugas' ? <Kosong ikon={Check} judul="Semua sudah selesai">Surat yang menunggu tindakan Anda akan muncul di sini.</Kosong>
        : <Kosong ikon={Inbox} judul="Belum ada surat" />)}
      {!!baris?.length && <Bertahap baris={baris} kunci={f.kunci}>{(tampil) => <ul className="daftar surat">
        <li className="kepala" aria-hidden="true"><span>Mahasiswa</span><span>Jenis surat</span><span>Nomor</span><span>Status</span></li>
        {tampil.map((s) => (
          <li key={s.id}><Link to={`/surat/${s.id}`} state={{ dari: f.kunci }}>
            <span><strong>{s.nama}</strong><small>{s.nim}, {s.prodi}</small></span>
            <span>{JENIS[s.jenis]}<small>{s.status.startsWith('menunggu') ? `Diajukan ${lama(s.dibuat)}` : waktu(s.dibuat)}</small></span>
            <span className={s.nomor ? '' : 'redup'}>{s.nomor ?? 'Belum bernomor'}</span>
            <span><Lencana status={s.status} /></span><ChevronRight size={19} />
          </Link></li>))}
      </ul>}</Bertahap>}
    </main>
  );
}

export const Baris = ({ k, v }: { k: string; v?: string | number | null }) => (v ? <div><dt>{k}</dt><dd>{v}</dd></div> : null);

const HASIL_AKSI: Record<string, string> = { setujui: 'Surat disetujui', tanda_tangan: 'Surat ditandatangani dan terbit', tolak: 'Pengajuan ditolak', batalkan: 'Surat dibatalkan' };

export function DetailSurat({ saya }: { saya: Saya }) {
  const { id } = useParams();
  const { state } = useLocation();
  const { baca, muat: muatNotif, isi: notif } = useNotifikasi();
  const { data: s, error, setData } = useData<any>(`/surat/${id}`);
  const [pdf, setPdf] = useState<Blob>();
  const [ePdf, setEPdf] = useState<Error | null>(null);
  const [eBukti, setEBukti] = useState<Error | null>(null);
  const [mode, setMode] = useState<'tolak' | 'batalkan' | 'tanda_tangan' | null>(null);
  const [usai, setUsai] = useState<{ id: string; aksi: string; berikut?: any } | null>(null);
  const status = s?.status;
  useEffect(() => {
    if (!status) return;
    let batal = false;
    setPdf(undefined); setEPdf(null);
    file(`/surat/${id}/pdf`).then((b) => !batal && setPdf(b), (e) => !batal && setEPdf(e));
    return () => { batal = true; };
  }, [id, status]);
  // Seeing the letter counts as reading what was said about it.
  const belumDibaca = !!notif?.daftar.some((n) => n.surat_id === id && !n.dibaca);
  useEffect(() => { if (belumDibaca) void baca(id); }, [belumDibaca, id, baca]);
  const balik = <Link className="balik" to={state?.asal ?? { pathname: '/', search: state?.dari ?? '' }}><ArrowLeft size={18} />{state?.asal ? 'Kembali ke notifikasi' : 'Kembali ke daftar'}</Link>;
  if (error && !s) return <main>{balik}<Galat e={error} /></main>;
  if (!s) return <main>{balik}<Memuat /></main>;
  const d = s.data, o = d.orang_tua;
  const lakukan = async (aksi: string, isi: { alasan?: string; passphrase?: string } = {}) => {
    setData(await kirim('POST', `/surat/${id}/aksi`, { aksi, ...isi }));
    setMode(null);
    const sisa = (await get<any[]>('/surat').catch(() => [])).filter((x) => x.id !== id && (x.aksi.includes('setujui') || x.aksi.includes('tanda_tangan')));
    setUsai({ id: id!, aksi, berikut: sisa.at(-1) });
    scrollTo({ top: 0 });
    void muatNotif();
  };
  const bukti = async () => {
    setEBukti(null);
    const tab = window.open('', '_blank');
    try {
      const url = URL.createObjectURL(await file(`/surat/${id}/bukti`));
      if (tab) tab.location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) { tab?.close(); setEBukti(e as Error); }
  };
  const mhs = saya.peran === 'mahasiswa';
  const labelSetuju = s.status === 'menunggu_kaprodi' ? 'Setujui, teruskan ke BAAK' : 'Setujui dan beri nomor';
  const alasan = ['ditolak', 'dibatalkan'].includes(s.status) && s.riwayat.at(-1)?.alasan;
  const bisa = (a: string) => s.aksi.includes(a);
  const tugas = bisa('setujui') || bisa('tanda_tangan');
  return (
    <main className={tugas ? 'ada-aksi' : ''}>
      {balik}
      {usai && usai.id === id && <div className="usai" role="status"><CircleCheck size={24} /><div><strong>{HASIL_AKSI[usai.aksi]}</strong><p>{usai.aksi === 'setujui' && s.nomor ? `Nomor surat: ${s.nomor}. ` : ''}Mahasiswa sudah diberi tahu.</p></div>
        {usai.berikut ? <Link className="tombol" to={`/surat/${usai.berikut.id}`} state={state}>Berikutnya: {usai.berikut.nama}<ArrowRight size={18} /></Link> : ['setujui', 'tanda_tangan', 'tolak'].includes(usai.aksi) && <span>Tidak ada tugas lain.</span>}</div>}
      {state?.kabar === 'terkirim' && <div className="usai" role="status"><CircleCheck size={24} /><div><strong>Pengajuan terkirim</strong><p>{SEDANG[s.status]} Anda akan mendapat notifikasi setiap ada perkembangan.</p></div></div>}
      <div className="judul"><div><h1>{JENIS[s.jenis]}</h1><p className="redup">{d.nama}, {d.nim}</p></div><Lencana status={s.status} /></div>
      <Alur langkah={langkahSurat(s)} />
      {mhs && SEDANG[s.status] && state?.kabar !== 'terkirim' && <p>{SEDANG[s.status]}</p>}
      {alasan && <Galat e={{ message: `Alasan: ${alasan}` }} />}
      {mhs && s.status === 'ditolak' && <Link className="tombol" to={`/ajukan/${s.jenis}`}>Ajukan lagi</Link>}
      <div className="dua">
        <div className="tumpuk">
          <section className="kartu"><h2>Data surat</h2>
            <dl>
              <Baris k="Nomor" v={s.nomor ?? 'Belum ada'} /><Baris k="Nama" v={d.nama} /><Baris k="NIM" v={d.nim} /><Baris k="Prodi" v={d.prodi} />
              <Baris k="Lahir" v={`${d.tempat_lahir}, ${tanggal(d.tanggal_lahir)}`} />
              {s.jenis === 'lulus'
                ? <><Baris k="Tanggal lulus" v={tanggal(d.tanggal_lulus)} /><Baris k="IPK" v={d.ipk?.toFixed(2).replace('.', ',')} /></>
                : <><Baris k="Semester" v={d.semester} /><Baris k="Tahun akademik" v={d.tahun_akademik} /></>}
              <Baris k="Keperluan" v={d.keperluan} /><Baris k="Ditujukan kepada" v={d.ditujukan_kepada} /><Baris k="WhatsApp" v={s.whatsapp} />
            </dl>
            {s.url_verifikasi && <a className="tombol garis" href={s.url_verifikasi} target="_blank" rel="noreferrer"><ExternalLink size={17} />Buka halaman verifikasi</a>}
          </section>
          {o && <section className="kartu"><h2>Data orang tua</h2>
            {s.ada_bukti && !mhs && <p className="redup">Diisi mahasiswa. Cocokkan dengan bukti sebelum menyetujui.</p>}
            <dl><Baris k="Nama" v={o.nama} /><Baris k="Pekerjaan" v={o.pekerjaan} /><Baris k="NIP" v={o.nip} /><Baris k="Pangkat" v={o.pangkat} /><Baris k="Instansi" v={o.instansi} /></dl>
            {s.ada_bukti && <button className="tombol garis" onClick={bukti}><Paperclip size={17} />Buka bukti</button>}<Galat e={eBukti} />
          </section>}
          <section className="kartu"><h2>Riwayat</h2>
            <ol className="riwayat">{s.riwayat.map((r: any, i: number) => (
              <li key={i} className={r.alasan ? 'gagal' : ''}><strong>{AKSI[r.aksi]}</strong> {r.nama}<small>{PERAN[r.peran]}, {waktu(r.pada)}</small>{r.alasan && <q>{r.alasan}</q>}</li>))}
            </ol>
          </section>
        </div>
        <div className="lekat"><Galat e={ePdf} />{!ePdf && <Pdf blob={pdf} nama={`${JENIS[s.jenis]} ${d.nim}`} />}</div>
      </div>
      {s.aksi.length > 0 && <div className={tugas ? 'aksi' : 'kaki'}>
        {tugas && <p>{bisa('tanda_tangan') ? 'Periksa draf, lalu tandatangani.' : 'Periksa data dan draf sebelum memutuskan.'}</p>}
        {bisa('tolak') && <button className="tombol garis" onClick={() => setMode('tolak')}><X size={18} />Tolak…</button>}
        {bisa('setujui') && <Form tombol={labelSetuju} aksi={() => lakukan('setujui')} />}
        {bisa('tanda_tangan') && <button className="tombol" onClick={() => setMode('tanda_tangan')}><PenLine size={18} />Tandatangani…</button>}
        {bisa('batalkan') && <button className="tombol garis" onClick={() => setMode('batalkan')}><Ban size={18} />Batalkan surat…</button>}
      </div>}
      {mode === 'tanda_tangan' && <Dialog judul="Tandatangani surat" tutup={() => setMode(null)}>
        <p>Surat untuk <strong>{d.nama}</strong> langsung diterbitkan setelah ditandatangani.</p>
        <Form tombol="Tandatangani dan terbitkan" batal={() => setMode(null)} aksi={(f) => lakukan('tanda_tangan', { passphrase: String(f.get('passphrase')) })}>
          <IsianSandi label="Passphrase" name="passphrase" autoComplete="off" autoFocus />
        </Form></Dialog>}
      {(mode === 'tolak' || mode === 'batalkan') && <Dialog judul={mode === 'tolak' ? 'Tolak pengajuan' : 'Batalkan surat'} tutup={() => setMode(null)}>
        {mode === 'batalkan' && <p>Halaman verifikasi akan menyatakan surat ini dibatalkan. Tindakan ini tidak dapat diurungkan.</p>}
        <Form bahaya tombol={mode === 'tolak' ? 'Tolak pengajuan' : 'Batalkan surat'} batal={() => setMode(null)} aksi={(f) => lakukan(mode, { alasan: teks(f, 'alasan') })}>
          <div className="isian"><label htmlFor="alasan">Alasan, akan dibaca mahasiswa</label><textarea id="alasan" name="alasan" rows={3} maxLength={500} required autoFocus /></div>
        </Form></Dialog>}
    </main>
  );
}
