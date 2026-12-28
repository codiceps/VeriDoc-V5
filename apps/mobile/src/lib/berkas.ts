import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { bytes } from './api';

const folder = () => new Directory(Paths.cache, 'surat');

async function unduh(url: string, nama: string) {
  const isi = await bytes(url);
  const d = folder();
  if (!d.exists) d.create();
  const f = new File(d, `${nama.replace(/[^\w-]+/g, '-')}.pdf`);
  if (f.exists) f.delete();
  f.create();
  await f.write(isi);
  return f;
}
export async function bukaPdf(url: string, nama: string) {
  const f = await unduh(url, nama);
  if (await File.canPreview(f)) await File.preview(f, { title: nama });
  else await Sharing.shareAsync(f.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
}
export async function bagikanPdf(url: string, nama: string) {
  await Sharing.shareAsync((await unduh(url, nama)).uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
}
/** Letters hold personal data, so none stay on the phone after signing out. */
export function hapusUnduhan() {
  const d = folder();
  if (d.exists) d.delete();
}
export interface Bukti { nama: string; mime: string; base64: string }
export async function pilihBukti(): Promise<Bukti | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/jpeg', 'image/png'], copyToCacheDirectory: true });
  if (r.canceled) return null;
  const a = r.assets[0]!;
  const f = new File(a.uri);
  if ((a.size ?? f.size ?? 0) > 5 * 1024 * 1024) throw new Error('Bukti maksimal 5 MB');
  return { nama: a.name, mime: a.mimeType ?? '', base64: await f.base64() };
}
