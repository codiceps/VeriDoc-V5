import '@fontsource-variable/plus-jakarta-sans';
import { ArrowLeft, BadgeCheck, Bell, ChevronRight, CircleUser, FilePlus2, House, Image, Inbox, KeyRound, LogIn, LogOut, ShieldCheck, Upload, Users, type LucideIcon } from 'lucide-react';
import { StrictMode, useCallback, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useParams } from 'react-router';
import { Admin } from './admin.tsx';
import { ApiError, get, kirim, PERAN, token, type Saya } from './api.ts';
import { Ajukan, BerandaMahasiswa, DataKampus, PilihAjukan } from './mahasiswa.tsx';
import { Notifikasi, PenyediaNotifikasi, useNotifikasi } from './notifikasi.tsx';
import { Aktivasi, Antrean, DetailSurat } from './surat.tsx';
import { Form, Galat, Isian, IsianSandi, Memuat, Merek, teks, TombolTema } from './ui.tsx';
import { Verifikasi } from './verifikasi.tsx';
import './gaya.css';

/** A letter with its QR code and seal: what the product makes. */
const Ilustrasi = () => (
  <svg viewBox="0 0 420 400" aria-hidden="true">
    <g transform="rotate(-5 210 200)">
      <rect x="78" y="34" width="264" height="342" rx="10" fill="#075985" opacity=".22" transform="translate(14 16)" />
      <rect x="78" y="34" width="264" height="342" rx="10" fill="#fff" />
      <path d="M78 44a10 10 0 0 1 10-10h244a10 10 0 0 1 10 10v34H78z" fill="#0284c7" /><circle cx="108" cy="56" r="11" fill="#fff" /><path d="M130 51h92M130 62h60" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
      <path d="M148 106h124" stroke="#0b2436" strokeWidth="8" strokeLinecap="round" />
      <path d="M106 138h54M184 138h122M106 160h40M184 160h84M106 182h60M184 182h104M106 214h208M106 232h208M106 250h132" stroke="#c3dcea" strokeWidth="7" strokeLinecap="round" />
      <g fill="#0b2436"><path d="M106 288h26v26h-26zm6 6v14h14v-14z" fillRule="evenodd" /><path d="M146 288h26v26h-26zm6 6v14h14v-14z" fillRule="evenodd" /><path d="M106 328h26v26h-26zm6 6v14h14v-14z" fillRule="evenodd" /><path d="M115 297h8v8h-8zM155 297h8v8h-8zM115 337h8v8h-8zM137 290h5v9h-5zM138 306h6v6h-6zM108 319h9v5h-9zM124 319h14v5h-14zM146 320h7v8h-7zM159 319h13v6h-13zM138 332h8v7h-8zM152 334h7v7h-7zM165 332h7v10h-7zM140 346h11v8h-11zM158 347h14v7h-14z" /></g>
    </g>
    <circle cx="312" cy="306" r="58" fill="#075985" opacity=".22" transform="translate(8 9)" /><circle cx="312" cy="306" r="58" fill="#fff" /><circle cx="312" cy="306" r="47" fill="#0284c7" />
    <path d="M290 307l15 15 29-31" fill="none" stroke="#fff" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

function Masuk({ selesai }: { selesai: () => void }) {
  return (
    <div className="masuk">
      <div className="langit"><Ilustrasi /><p>Surat akademik yang keasliannya dapat diperiksa siapa saja.</p></div>
      <main>
        <h1>Masuk ke Veridoc</h1>
        <p className="redup">Mahasiswa masuk dengan NIM. Petugas kampus masuk dengan username.</p>
        <Form tombol="Masuk" aksi={async (f) => {
          token.set((await kirim('POST', '/login', { username: teks(f, 'username'), password: f.get('password') })).token);
          selesai();
        }}>
          <Isian label="NIM atau username" name="username" autoComplete="username" autoCapitalize="none" required autoFocus />
          <IsianSandi label="Password" name="password" autoComplete="current-password" />
        </Form>
        <Link className="pintas" to="/verifikasi"><ShieldCheck size={22} /><span><strong>Menerima surat dari kampus?</strong>Periksa keasliannya tanpa masuk</span></Link>
      </main>
    </div>
  );
}

function GantiPassword({ awal, selesai }: { awal?: boolean; selesai: () => Promise<void> }) {
  const [ok, setOk] = useState(false);
  return (
    <main className="sempit">
      {!awal && <Link className="balik" to="/akun"><ArrowLeft size={18} />Kembali ke akun</Link>}
      <h1>{awal ? 'Buat password Anda sendiri' : 'Ganti password'}</h1>
      <p className="redup">{awal ? 'Password awal hanya untuk masuk pertama kali.' : 'Perangkat lain yang sedang masuk akan dikeluarkan.'}</p>
      <div className="kartu">
        <Form tombol="Simpan password" aksi={async (f) => {
          setOk(false);
          if (f.get('baru') !== f.get('ulang')) throw new Error('Kedua password baru tidak sama');
          token.set((await kirim('POST', '/saya/password', { lama: f.get('lama'), baru: f.get('baru') })).token);
          setOk(true);
          await selesai();
        }}>
          <IsianSandi label="Password sekarang" name="lama" autoComplete="current-password" />
          <IsianSandi label="Password baru, minimal 8 karakter" name="baru" autoComplete="new-password" minLength={8} />
          <IsianSandi label="Ulangi password baru" name="ulang" autoComplete="new-password" minLength={8} />
        </Form>
        {ok && <p className="sukses" role="status">Password sudah diganti.</p>}
      </div>
    </main>
  );
}

const Umum = ({ children, masuk }: { children: ReactNode; masuk?: string }) => (
  <div className="umum">
    <header><Link to="/" className="merek"><Merek /></Link><nav>{masuk && <Link className="tombol garis kecil" to="/"><LogIn size={17} />{masuk}</Link>}<TombolTema /></nav></header>
    {children}
  </div>
);

type Menu = { ke: string; nama: string; pendek?: string; ikon: LucideIcon; hitung?: 'belum' | 'tugas'; /** Left out of the phone's bottom bar, but linked from Akun. */ sisi?: true };
const VERIF: Menu = { ke: '/verifikasi', nama: 'Verifikasi surat', pendek: 'Verifikasi', ikon: ShieldCheck };
const NOTIF: Menu = { ke: '/notifikasi', nama: 'Notifikasi', ikon: Bell, hitung: 'belum' };
const AKUN: Menu = { ke: '/akun', nama: 'Akun', ikon: CircleUser };
const PETUGAS: Menu[] = [{ ke: '/', nama: 'Surat', ikon: Inbox, hitung: 'tugas' }, NOTIF, VERIF, AKUN];
/** At most five items on a phone, so every one stays visible and easy to hit. */
const MENU: Record<Saya['peran'], Menu[]> = {
  mahasiswa: [{ ke: '/', nama: 'Beranda', ikon: House }, { ke: '/ajukan', nama: 'Ajukan surat', pendek: 'Ajukan', ikon: FilePlus2 }, NOTIF, VERIF, AKUN],
  baak: PETUGAS, kaprodi: PETUGAS, wk1: PETUGAS,
  admin: [{ ke: '/', nama: 'Pengguna', ikon: Users }, { ke: '/mahasiswa', nama: 'Impor mahasiswa', pendek: 'Impor', ikon: Upload }, { ke: '/sertifikat', nama: 'Sertifikat', ikon: BadgeCheck }, { ke: '/gambar', nama: 'Gambar surat', pendek: 'Gambar', ikon: Image }, { ...VERIF, sisi: true }, AKUN],
};

function Kerangka({ saya, children }: { saya: Saya; children: ReactNode }) {
  const { pathname } = useLocation();
  const { isi } = useNotifikasi();
  // Pages inside a section keep that section marked, so people always see where they are.
  const diBagian = (ke: string) => (ke === '/' ? pathname === '/' || (saya.peran !== 'admin' && /^\/(surat|sertifikat)/.test(pathname)) : ke === '/akun' ? /^\/(akun|password)/.test(pathname) : pathname.startsWith(ke));
  const judul = MENU[saya.peran].find((x) => diBagian(x.ke))?.nama;
  useEffect(() => { document.title = `${isi?.belum ? `(${isi.belum}) ` : ''}${judul ? `${judul} – ` : ''}Veridoc`; }, [judul, isi?.belum]);
  useEffect(() => { scrollTo(0, 0); }, [pathname]);
  return (
    <div className="app">
      <a className="lewati" href="#isi">Langsung ke isi</a>
      <div className="samping">
      <header className="atas"><Link to="/" className="merek"><Merek /></Link><TombolTema /></header>
      <nav aria-label="Menu utama">{MENU[saya.peran].map(({ ke, nama, pendek, ikon: I, hitung, sisi }) => {
        const n = hitung ? isi?.[hitung] ?? 0 : 0;
        return (
          <Link key={ke} to={ke} className={`${diBagian(ke) ? 'active' : ''}${sisi ? ' sisi' : ''}`} aria-current={diBagian(ke) ? 'page' : undefined}>
            <I size={21} /><span className="panjang">{nama}</span><span className="pendek" aria-hidden="true">{pendek ?? nama}</span>
            {n > 0 && <b>{n > 99 ? '99+' : n}<span className="tak-tampak">{hitung === 'tugas' ? ' perlu tindakan' : ' belum dibaca'}</span></b>}
          </Link>);
      })}</nav>
      <Link to="/akun" className="orang"><Inisial nama={saya.nama} /><span><strong>{saya.nama}</strong><small>{PERAN[saya.peran]}</small></span></Link>
      </div>
      <div className="isi" id="isi" tabIndex={-1}>{children}</div>
    </div>
  );
}

const Inisial = ({ nama }: { nama: string }) => <span className="inisial" aria-hidden="true">{nama.replace(/^((dr|prof|ir|h|hj)\.?\s+)+/i, '').charAt(0).toUpperCase()}</span>;

function Akun({ saya, keluar }: { saya: Saya; keluar: () => void }) {
  return (
    <main className="sedang">
      <h1>Akun</h1>
      <section className="kartu"><div className="profil"><Inisial nama={saya.nama} /><div><h2>{saya.nama}</h2><p className="redup">{PERAN[saya.peran]}, {saya.username}</p></div></div>
        {saya.mahasiswa && <><DataKampus m={saya.mahasiswa} /><p className="redup">Data ini berasal dari kampus. Hubungi BAAK jika ada yang salah.</p></>}</section>
      <section className="kartu baris-atur"><div><h2>Mode gelap</h2><p className="redup">Mengikuti perangkat sampai Anda mengubahnya.</p></div><TombolTema /></section>
      <ul className="daftar">
        <li><Link to="/password"><KeyRound size={20} /><strong>Ganti password</strong><ChevronRight size={19} /></Link></li>
        <li><Link to="/verifikasi"><ShieldCheck size={20} /><strong>Verifikasi surat</strong><ChevronRight size={19} /></Link></li>
      </ul>
      <button className="tombol garis" onClick={keluar}><LogOut size={18} />Keluar</button>
    </main>
  );
}

function App() {
  const [saya, setSaya] = useState<Saya | null>();
  const [galat, setGalat] = useState<Error | null>(null);
  const muat = useCallback(async () => {
    setGalat(null);
    if (!token.get()) return setSaya(null);
    try { setSaya(await get<Saya>('/saya')); } catch (e) {
      if ((e as ApiError).status === 401) { token.set(null); setSaya(null); } else setGalat(e as Error);
    }
  }, []);
  useEffect(() => { void muat(); }, [muat]);
  const keluar = async () => { await kirim('POST', '/logout').catch(() => {}); token.set(null); setSaya(null); };

  const dalam = () => {
    if (galat) return <Umum><main className="sempit"><Galat e={galat} /><button className="tombol" onClick={muat}>Coba lagi</button></main></Umum>;
    if (saya === undefined) return <Umum><main className="sempit"><Memuat /></main></Umum>;
    if (!saya) return <Umum><Masuk selesai={muat} /></Umum>;
    if (saya.wajib_ganti_password) return <Umum><GantiPassword awal selesai={muat} /></Umum>;
    return (
      <PenyediaNotifikasi key={saya.id}><Kerangka saya={saya}>
        <Routes>
          <Route path="/akun" element={<Akun saya={saya} keluar={keluar} />} />
          <Route path="/password" element={<GantiPassword selesai={muat} />} />
          <Route path="/verifikasi" element={<Verifikasi key="file" />} />
          <Route path="/verifikasi/:token" element={<Verifikasi key="qr" />} />
          {saya.peran !== 'admin' && <><Route path="/notifikasi" element={<Notifikasi />} /><Route path="/surat/:id" element={<SuratIni saya={saya} />} /></>}
          {['baak', 'kaprodi', 'wk1'].includes(saya.peran) && <Route path="/" element={<Antrean saya={saya} />} />}
          {saya.peran === 'wk1' && <Route path="/sertifikat" element={<Aktivasi />} />}
          {saya.mahasiswa && <><Route path="/" element={<BerandaMahasiswa m={saya.mahasiswa} />} /><Route path="/ajukan" element={<PilihAjukan m={saya.mahasiswa} />} /><Route path="/ajukan/:jenis" element={<Ajukan m={saya.mahasiswa} />} /></>}
          <Route path="*" element={saya.peran === 'admin' ? <Admin saya={saya} /> : <Navigate to="/" replace />} />
        </Routes>
      </Kerangka></PenyediaNotifikasi>
    );
  };
  // Verifying needs no account. Someone signed in keeps their menu while doing it.
  const verifikasi = saya && !saya.wajib_ganti_password ? dalam() : <Umum masuk="Masuk"><Verifikasi /></Umum>;
  return (
    <Routes>
      <Route path="/verifikasi/:token?" element={verifikasi} />
      <Route path="*" element={dalam()} />
    </Routes>
  );
}
// A fresh page per letter: "Berikutnya" must not carry over an open dialog or the last letter's data.
const SuratIni = ({ saya }: { saya: Saya }) => <DetailSurat key={useParams().id} saya={saya} />;

createRoot(document.getElementById('root')!).render(<StrictMode><BrowserRouter><App /></BrowserRouter></StrictMode>);
