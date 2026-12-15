// Klien API. Token disimpan di localStorage (cukup untuk MVP; pertimbangkan cookie httpOnly untuk produksi).
const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
export const API_BASE = BASE;
const KEY = "supplymate_token";

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export const tokenStore = {
  get: () => (typeof window === "undefined" ? null : localStorage.getItem(KEY)),
  set: (t: string) => localStorage.setItem(KEY, t),
  clear: () => localStorage.removeItem(KEY),
};

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = tokenStore.get();
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers },
    });
  } catch {
    throw new ApiError(0, "Tidak dapat terhubung ke server. Pastikan backend berjalan.");
  }
  if (!res.ok) {
    let msg = "Terjadi kesalahan.";
    try {
      const d = await res.json();
      msg = typeof d.detail === "string" ? d.detail : "Data yang dikirim belum valid. Periksa kembali isian Anda.";
    } catch { /* abaikan */ }
    throw new ApiError(res.status, msg);
  }
  return res.json() as Promise<T>;
}

export type Me = {
  user: { id: number; name: string; email: string; role: string };
  business: { id: number; business_name: string; business_type: string; is_demo: boolean };
  can_approve: boolean;
};
export type TokenOut = { access_token: string; me: Me };

export async function downloadFile(path: string, filename: string) {
  const res = await fetch(`${BASE}${path}`, { headers: { Authorization: `Bearer ${tokenStore.get() ?? ""}` } });
  if (!res.ok) throw new ApiError(res.status, "Gagal mengunduh file.");
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}
