import { Check, Download, Eye, EyeOff, Moon, Sun, TriangleAlert, X, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import * as pdfjs from 'pdfjs-dist';
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { STATUS, type Langkah } from './api.ts';

pdfjs.GlobalWorkerOptions.workerSrc = worker;

const akar = document.documentElement;
const pantau = (fn: () => void) => {
  const o = new MutationObserver(fn);
  o.observe(akar, { attributeFilter: ['data-theme'] });
  return () => o.disconnect();
};
export function TombolTema() {
  const gelap = useSyncExternalStore(pantau, () => akar.dataset.theme === 'dark');
  const ganti = () => {
    akar.dataset.theme = gelap ? 'light' : 'dark';
    try { localStorage.setItem('veridoc.tema', akar.dataset.theme); } catch { /* Private browsing: the choice lasts until the page closes. */ }
  };
  return (
    <button type="button" className="tema" role="switch" aria-checked={gelap} aria-label="Mode gelap" title={gelap ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'} onClick={ganti}>
      <Sun size={16} /><Moon size={16} />
    </button>
  );
}

export const Merek = () => <><img src="/logo.svg" alt="" width={38} height={38} /><span>Veridoc<small>STMIK IKMI Cirebon</small></span></>;

/** Draws the PDF itself, because phone browsers do not show PDFs inside a page. */
export function Pdf({ blob, nama }: { blob: Blob | undefined; nama: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [siap, setSiap] = useState(false);
  const [gagal, setGagal] = useState(false);
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) return;
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  useEffect(() => {
    let batal = false;
    setGagal(false); setSiap(false);
    if (blob) (async () => {
      const doc = await pdfjs.getDocument({ data: await blob.arrayBuffer() }).promise;
      const pages: HTMLCanvasElement[] = [];
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i);
        const viewport = page.getViewport({ scale: 2 });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', `${nama}, halaman ${i}`);
        await page.render({ canvas, viewport }).promise;
        pages.push(canvas);
      }
      if (!batal) { box.current?.replaceChildren(...pages); setSiap(true); }
    })().catch(() => !batal && setGagal(true));
    return () => { batal = true; };
  }, [blob, nama]);
  return (
    <div className="pdf">
      <div className="pdf-atas"><h2>Pratinjau surat</h2>
        {url && <a className="tombol garis kecil" href={url} download={`${nama.replace(/[^\w-]+/g, '-')}.pdf`}><Download size={17} />Unduh PDF</a>}</div>
      {gagal ? <p className="galat">Surat tidak dapat ditampilkan. Unduh file untuk melihatnya.</p>
        : <div className="kertas">{!siap && <div className="rangka" aria-label="Memuat surat" />}<div ref={box} hidden={!siap} /></div>}
    </div>
  );
}

export const Lencana = ({ status }: { status: string }) => <span className={`lencana ${status}`}>{STATUS[status] ?? status}</span>;
export const Galat = ({ e }: { e?: { message: string } | null }) => (e ? <p className="galat" role="alert"><TriangleAlert size={19} /><span>{e.message}</span></p> : null);
export const Kosong = ({ ikon: I, judul, children }: { ikon: LucideIcon; judul: string; children?: ReactNode }) => (
  <div className="kosong"><span><I size={28} /></span><strong>{judul}</strong>{children && <p>{children}</p>}</div>
);
export const Memuat = () => <div className="muat" role="status" aria-label="Memuat">{[0, 1, 2].map((i) => <div key={i} className="rangka" />)}</div>;

export const Alur = ({ langkah }: { langkah: Langkah[] }) => (
  <ol className="alur">{langkah.map((l, i) => (
    <li key={l.nama} className={l.keadaan} aria-current={l.keadaan === 'kini' ? 'step' : undefined}>
      <i>{l.keadaan === 'selesai' ? <Check size={16} strokeWidth={3} /> : l.keadaan === 'gagal' ? <X size={16} strokeWidth={3} /> : i + 1}</i><span>{l.nama}</span>
    </li>))}
  </ol>
);

/** A form that shows its own errors and cannot be submitted twice. */
export function Form({ aksi, tombol, bahaya, batal, batalLabel = 'Kembali', children }: { aksi: (f: FormData) => Promise<unknown>; tombol: string; bahaya?: boolean; batal?: () => void; batalLabel?: string; children?: ReactNode }) {
  const [e, setE] = useState<Error | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const submit = async (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const form = ev.currentTarget;
    setSibuk(true); setE(null);
    try { await aksi(new FormData(form)); form.reset(); } catch (x) { setE(x as Error); } finally { setSibuk(false); }
  };
  return (
    <form onSubmit={submit}>
      {children}
      <Galat e={e} />
      <div className="kaki">
        <button className={`tombol${bahaya ? ' bahaya' : ''}`} disabled={sibuk}>{sibuk ? 'Memproses…' : tombol}</button>
        {batal && <button type="button" className="tombol garis" onClick={batal}>{batalLabel}</button>}
      </div>
    </form>
  );
}

export function Dialog({ judul, tutup, children }: { judul: string; tutup: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); tutup(); }} onClick={(e) => e.target === ref.current && tutup()}>
      <div><h2 id={id}>{judul}</h2>{children}</div>
    </dialog>
  );
}

type Input = React.InputHTMLAttributes<HTMLInputElement>;
export function Isian({ label, bantuan, ...p }: { label: string; bantuan?: string } & Input) {
  const id = useId();
  return <div className="isian"><label htmlFor={id}>{label}</label><input id={id} aria-describedby={bantuan && `${id}b`} {...p} />{bantuan && <small id={`${id}b`}>{bantuan}</small>}</div>;
}
export function IsianSandi({ label, ...p }: { label: string } & Input) {
  const id = useId();
  const [tampak, setTampak] = useState(false);
  return (
    <div className="isian"><label htmlFor={id}>{label}</label>
      <div className="sandi">
        <input id={id} autoCapitalize="none" spellCheck={false} maxLength={200} required {...p} type={tampak ? 'text' : 'password'} />
        <button type="button" aria-label={tampak ? 'Sembunyikan isian' : 'Tampilkan isian'} onClick={() => setTampak(!tampak)}>{tampak ? <EyeOff size={19} /> : <Eye size={19} />}</button>
      </div>
    </div>
  );
}
export const teks = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
