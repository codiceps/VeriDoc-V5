import Constants from 'expo-constants';
import { fetch } from 'expo/fetch';

const host = Constants.expoConfig?.hostUri?.split(':')[0] ?? 'localhost';
export const API = (process.env.EXPO_PUBLIC_API_URL || `http://${host}:3000`).replace(/\/+$/, '');

let token: string | null = null;
let saatKeluar = () => {};
export const aturToken = (t: string | null) => { token = t; };
export const adaToken = () => token !== null;
export const saatSesiHabis = (fn: () => void) => { saatKeluar = fn; };

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

async function kirim(method: 'GET' | 'POST', url: string, body?: unknown) {
  let r: Awaited<ReturnType<typeof fetch>>;
  const dipakai = token;
  try {
    r = await fetch(`${API}/api${url}`, {
      method,
      headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError(0, 'Server tidak dapat dihubungi. Periksa koneksi Anda');
  }
  if (!r.ok) {
    const pesan = await r.json().then((j: any) => j.pesan as string, () => null);
    if (r.status === 401 && dipakai && dipakai === token) saatKeluar();
    throw new ApiError(r.status, pesan ?? 'Terjadi kesalahan pada server');
  }
  return r;
}
export const get = async <T = any>(url: string): Promise<T> => (await kirim('GET', url)).json();
export const post = async <T = any>(url: string, body: unknown = {}): Promise<T> => (await kirim('POST', url, body)).json();
export const bytes = async (url: string) => (await kirim('GET', url)).bytes();
