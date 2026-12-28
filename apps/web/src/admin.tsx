import { BadgeCheck, Download, Search, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Navigate, useLocation } from 'react-router';
import { kirim, PERAN, tanggal, useData, type Saya } from './api.ts';
import { banding, BilahSaring, Bertahap, PRODI, useSaring } from './saring.tsx';
import { Dialog, Form, Galat, Isian, Kosong, Memuat, teks } from './ui.tsx';

type Akun = { username: string; nama?: string; password_awal: string };
const KOLOM = 'nim,nama,prodi,tempat_lahir,tanggal_lahir,semester,tahun_akademik,status,ipk,tanggal_lulus';
const unduh = (nama: string, isi: string) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff', isi], { type: 'text/csv' }));
  a.download = nama;
  a.click();
  URL.revokeObjectURL(a.href);
};
// Quote every cell, and stop spreadsheets from running a cell as a formula.
const sel = (v: string) => `"${v.replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;

const JUDUL: Record<string, string> = { '/': 'Pengguna', '/mahasiswa': 'Impor mahasiswa', '/sertifikat': 'Sertifikat', '/gambar': 'Gambar surat' };

export function Admin({ saya }: { saya: Saya }) {
  const { pathname } = useLocation();
  const [akun, setAkun] = useState<Akun[]>([]);
  if (!JUDUL[pathname]) return <Navigate to="/" replace />;
  return (
    <main>
      <h1>{JUDUL[pathname]}</h1>
      {akun.length > 0 && <section className="kartu rahasia">
        <h2>Password awal</h2>
        <p>Hanya ditampilkan sekali. Berikan kepada pemilik akun, yang wajib menggantinya saat pertama masuk.</p>
        {akun.length <= 5 && <dl>{akun.map((a) => <div key={a.username}><dt>{a.username}</dt><dd><code>{a.password_awal}</code></dd></div>)}</dl>}
        <div className="kaki">
          {akun.length > 5 && <button className="tombol" onClick={() => unduh('password-awal.csv', ['username,nama,password_awal', ...akun.map((a) => [a.username, a.nama ?? '', a.password_awal].map(sel).join(','))].join('\n'))}><Download size={17} />Unduh {akun.length} password</button>}
          <button className="tombol garis" onClick={() => setAkun([])}>Sudah saya catat</button>
        </div>
      </section>}
      {pathname === '/' && <Pengguna saya={saya} tampil={(a) => setAkun([a])} />}
      {pathname === '/mahasiswa' && <Impor tampil={setAkun} />}
      {pathname === '/sertifikat' && <Sertifikat />}
      {pathname === '/gambar' && <Gambar />}
    </main>
  );
}

function Pengguna({ saya, tampil }: { saya: Saya; tampil: (a: Akun) => void }) {
  const { data, error, muat } = useData<any[]>('/admin/pengguna');
  const [peran, setPeran] = useState('baak');
  const f = useSaring('peran');
  const [tambah, setTambah] = useState(false);
  const [reset, setReset] = useState<any>(null);
  const [e, setE] = useState<Error | null>(null);
  const aktifkan = async (p: any) => { setE(null); try { await kirim('PATCH', `/admin/pengguna/${p.id}`, { aktif: !p.aktif }); await muat(); } catch (x) { setE(x as Error); } };
  const urut = f.urut;
  const cocok = data?.filter((p) => f.cocok(p.nama, p.username, p.nip) && (!f.nilai('peran') || p.peran === f.nilai('peran')) && (!f.nilai('prodi') || p.prodi === f.nilai('prodi'))
    && (!f.nilai('aktif') || String(p.aktif) === f.nilai('aktif')))
    .sort((a, b) => (urut === 'peran' ? banding('peran')(a, b) : 0) || banding(urut === 'username' ? 'username' : 'nama')(a, b) * (urut === 'nama-turun' ? -1 : 1)) ?? [];
  return (
    <>
      <div className="alat">
        <p className="redup">Akun mahasiswa dibuat lewat impor.</p>
        <button className="tombol" onClick={() => setTambah(true)}><UserPlus size={18} />Tambah petugas</button>
      </div>
      {data && <BilahSaring s={f} cari="Cari nama, username, atau NIP" jumlah={cocok.length} total={data.length} benda="akun"
        pilihan={{ peran: { label: 'Semua peran', opsi: PERAN }, prodi: { label: 'Semua prodi', opsi: PRODI }, aktif: { label: 'Aktif dan nonaktif', opsi: { true: 'Aktif', false: 'Nonaktif' } } }}
        urutan={{ peran: 'Peran', nama: 'Nama A–Z', 'nama-turun': 'Nama Z–A', username: 'Username' }} />}
      <Galat e={error ?? e} />
      {!data && !error && <Memuat />}
      {data && !cocok.length && <Kosong ikon={Search} judul="Tidak ada akun yang cocok">Ubah kata pencarian, atau hapus filter.</Kosong>}
      {!!cocok.length && <Bertahap baris={cocok} kunci={f.kunci}>{(tampil) => <ul className="daftar akun">{tampil.map((p) => (
        <li key={p.id} className={p.aktif ? '' : 'mati'}>
          <span className="inisial" aria-hidden="true">{p.nama.charAt(0).toUpperCase()}</span>
          <span className="utama"><strong>{p.nama}</strong><small>{p.username}{p.nip && `, NIP ${p.nip}`}</small></span>
          <span className="peran">{PERAN[p.peran]}{p.prodi && ` ${p.prodi}`}{!p.aktif && ', nonaktif'}</span>
          <span className="kanan">{p.id === saya.id ? <small>Akun Anda</small> : <>
            <button className="tombol garis kecil" onClick={() => setReset(p)}>Reset password</button>
            <button className="tombol garis kecil" onClick={() => aktifkan(p)}>{p.aktif ? 'Nonaktifkan' : 'Aktifkan'}</button></>}
          </span>
        </li>))}</ul>}</Bertahap>}
      {tambah && <Dialog judul="Tambah petugas" tutup={() => setTambah(false)}>
        <Form tombol="Buat akun" batal={() => setTambah(false)} aksi={async (f) => {
          tampil(await kirim('POST', '/admin/pengguna', { username: teks(f, 'username'), nama: teks(f, 'nama'), peran, nip: teks(f, 'nip'), prodi: peran === 'kaprodi' ? teks(f, 'prodi') : undefined }));
          setTambah(false);
          await muat();
        }}>
          <div className="isian"><label htmlFor="peran">Peran</label><select id="peran" value={peran} onChange={(x) => setPeran(x.target.value)}>{['baak', 'kaprodi', 'wk1', 'admin'].map((p) => <option key={p} value={p}>{PERAN[p]}</option>)}</select></div>
          {peran === 'kaprodi' && <div className="isian"><label htmlFor="prodi">Prodi</label><select id="prodi" name="prodi">{['TI', 'RPL', 'SI', 'MI', 'KA'].map((p) => <option key={p}>{p}</option>)}</select></div>}
          <Isian label="Nama lengkap dan gelar" name="nama" bantuan={peran === 'wk1' ? 'Dicetak pada surat dan sertifikat.' : undefined} required maxLength={100} />
          <Isian label="Username" name="username" required maxLength={50} autoCapitalize="none" />
          <Isian label="NIP (opsional)" name="nip" maxLength={30} />
        </Form></Dialog>}
      {reset && <Dialog judul="Reset password" tutup={() => setReset(null)}>
        <p>Buat password baru untuk <strong>{reset.nama}</strong>? Password lama langsung tidak berlaku.</p>
        <Form tombol="Buat password baru" batal={() => setReset(null)} aksi={async () => { tampil(await kirim('POST', `/admin/pengguna/${reset.id}/reset`)); setReset(null); }} />
      </Dialog>}
    </>
  );
}

function Impor({ tampil }: { tampil: (a: Akun[]) => void }) {
  const [hasil, setHasil] = useState('');
  return (
    <section className="kartu sedang">
      <p>NIM yang sudah ada akan diperbarui, NIM baru dibuatkan akun. Jika ada satu baris yang salah, tidak ada data yang disimpan.</p>
      <p>Tanggal ditulis YYYY-MM-DD. Status: aktif, lulus, atau nonaktif. Baris lulus wajib memiliki ipk dan tanggal_lulus.</p>
      <p><button className="tombol garis" type="button" onClick={() => unduh('contoh-mahasiswa.csv', `${KOLOM}\n41230001,Nama Contoh,TI,Cirebon,2004-05-17,7,2026/2027,aktif,,\n`)}><Download size={17} />Unduh contoh CSV</button></p>
      <Form tombol="Impor" aksi={async (f) => {
        setHasil('');
        const r = await kirim('POST', '/admin/mahasiswa/impor', await (f.get('csv') as File).text(), 'text/csv');
        setHasil(`${r.baru} mahasiswa baru, ${r.diperbarui} diperbarui.`);
        if (r.akun.length) tampil(r.akun);
      }}><Isian label="File CSV" name="csv" type="file" accept=".csv,text/csv" required /></Form>
      {hasil && <p className="sukses" role="status">{hasil}</p>}
    </section>
  );
}

function Sertifikat() {
  const { data, error, muat } = useData<any[]>('/admin/sertifikat');
  const { data: orang } = useData<any[]>('/admin/pengguna');
  const [cabut, setCabut] = useState<string | null>(null);
  const calon = orang?.filter((p) => p.peran === 'wk1' && p.aktif && !data?.some((s) => s.username === p.username && !s.dicabut_pada)) ?? [];
  const dicabut = data?.find((s) => s.id === cabut);
  return (
    <>
      <section className="kartu sedang"><h2>Izinkan sertifikat baru</h2>
        <p className="redup">Setelah diizinkan, penanda tangan mengaktifkan sertifikat dan memilih passphrase sendiri setelah masuk ke halaman web ini.</p>
        {calon.length ? <Form tombol="Izinkan" aksi={async (f) => { await kirim('POST', '/admin/sertifikat', { pengguna_id: f.get('id') }); await muat(); }}>
          <div className="isian"><label htmlFor="penanda">Penanda tangan</label><select id="penanda" name="id">{calon.map((p) => <option key={p.id} value={p.id}>{p.nama}</option>)}</select></div>
        </Form> : <p>Tidak ada Wakil Ketua Bidang 1 yang memerlukan sertifikat.</p>}
      </section>
      <div className="judul"><h2>Semua sertifikat</h2><a className="tombol garis kecil" href="/api/ca.pem"><Download size={17} />Sertifikat CA Kampus</a></div>
      <Galat e={error} />
      {data?.length === 0 && <Kosong ikon={BadgeCheck} judul="Belum ada sertifikat" />}
      {!!data?.length && <ul className="daftar akun">{data.map((s) => (
        <li key={s.id} className={s.dicabut_pada ? 'mati' : ''}>
          <span className="inisial" aria-hidden="true"><BadgeCheck size={20} /></span>
          <span className="utama"><strong>{s.nama}</strong><small>{s.dicabut_pada ? `Dicabut ${tanggal(s.dicabut_pada)}: ${s.alasan_cabut}` : s.serial ? `Aktif sampai ${tanggal(s.berlaku_sampai)}` : 'Menunggu aktivasi oleh penanda tangan'}</small>
            {s.serial && <small className="seri">Nomor seri {s.serial}</small>}</span>
          <span className="peran">{s.jumlah_surat} surat</span>
          <span className="kanan">{!s.dicabut_pada && <button className="tombol garis kecil" onClick={() => setCabut(s.id)}>Cabut…</button>}</span>
        </li>))}</ul>}
      {dicabut && <Dialog judul="Cabut sertifikat" tutup={() => setCabut(null)}>
        <p>Sertifikat <strong>{dicabut.nama}</strong> tidak akan dapat dipakai lagi. Surat yang sudah ditandatangani tetap sah.</p>
        <Form bahaya tombol="Cabut sertifikat" batal={() => setCabut(null)} aksi={async (f) => { await kirim('POST', `/admin/sertifikat/${dicabut.id}/cabut`, { alasan: teks(f, 'alasan') }); setCabut(null); await muat(); }}>
          <Isian label="Alasan" name="alasan" required maxLength={300} autoFocus />
        </Form></Dialog>}
    </>
  );
}

function Gambar() {
  const [ok, setOk] = useState('');
  return (
    <section className="kartu sedang">
      <p>Gambar tanda tangan dan stempel hanya tampilan. Keaslian surat dibuktikan oleh tanda tangan digital di dalam PDF. Gunakan PNG transparan, maksimal 1 MB.</p>
      {[['ttd', 'Gambar tanda tangan'], ['stempel', 'Gambar stempel']].map(([k, l]) => (
        <Form key={k} tombol="Simpan gambar" aksi={async (f) => { await kirim('PUT', `/admin/gambar/${k}`, f.get('png'), 'image/png'); setOk(`${l} tersimpan. Berlaku untuk surat berikutnya.`); }}>
          <Isian label={l!} name="png" type="file" accept="image/png" required />
        </Form>))}
      {ok && <p className="sukses" role="status">{ok}</p>}
    </section>
  );
}
