import * as DocumentPicker from 'expo-document-picker';
import { bytes } from './api';

export interface Bukti { nama: string; mime: string; base64: string }
export async function bukaPdf(url: string, _nama: string) {
  const u = URL.createObjectURL(new Blob([(await bytes(url)) as BlobPart], { type: 'application/pdf' }));
  window.open(u, '_blank');
  setTimeout(() => URL.revokeObjectURL(u), 60_000);
}
export const bagikanPdf = bukaPdf;
export function hapusUnduhan() {}
export async function pilihBukti(): Promise<Bukti | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/jpeg', 'image/png'], base64: true });
  if (r.canceled) return null;
  const a = r.assets[0]!;
  if ((a.size ?? 0) > 5 * 1024 * 1024) throw new Error('Bukti maksimal 5 MB');
  return { nama: a.name, mime: a.mimeType ?? '', base64: (a.base64 ?? '').replace(/^data:[^,]*,/, '') };
}
