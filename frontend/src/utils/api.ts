import type { Outlet } from '@/types/api';
import { ALL_OUTLETS, getActiveOutlet, getToken, logout, setOutlets } from './auth';

export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

/** status 0: server tidak terjangkau atau jawabannya terputus. */
export class ApiError extends Error {
    readonly status: number;

    constructor(message: string, status: number) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
    }
}

export const errorMessage = (error: unknown) =>
    error instanceof Error ? error.message : 'Terjadi kesalahan. Coba lagi.';

/** Header untuk request yang cabangnya tidak mengikuti cabang aktif. */
export const outletHeader = (outletId: string) => ({ 'X-Outlet-Id': outletId });

function messageFrom(body: unknown, status: number): string {
    if (status >= 500) return 'Terjadi kesalahan di server. Coba lagi.';
    const message = (body as { message?: unknown } | null | undefined)?.message;
    if (Array.isArray(message) && message.length > 0) return message.join(', ');
    // Pesan bawaan Nest saat role tidak cocok.
    if (message === 'Forbidden resource') return 'Anda tidak punya akses untuk tindakan ini.';
    if (typeof message === 'string' && message) return message;
    return `Permintaan gagal (kode ${status}).`;
}

export async function apiFetch<T>(
    path: string,
    { json, ...init }: RequestInit & { json?: unknown } = {},
): Promise<T> {
    const isAuthCall = path.startsWith('/auth/');
    const token = isAuthCall ? null : getToken();
    const outletId = isAuthCall ? null : getActiveOutlet();

    const headers = new Headers(init.headers);
    if (token) headers.set('Authorization', `Bearer ${token}`);
    if (outletId && !headers.has('X-Outlet-Id')) headers.set('X-Outlet-Id', outletId);
    // FormData dikirim lewat `body`; Content-Type-nya diisi browser.
    if (json !== undefined) headers.set('Content-Type', 'application/json');

    let res: Response;
    let text: string;
    try {
        res = await fetch(`${API_URL}${path}`, {
            ...init,
            headers,
            body: json === undefined ? init.body : JSON.stringify(json),
        });
        text = await res.text();
    } catch {
        throw new ApiError('Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.', 0);
    }

    let body: unknown;
    let isJson = true;
    try {
        body = text ? JSON.parse(text) : undefined;
    } catch {
        isJson = false;
    }

    if (res.status === 401 && !isAuthCall) {
        // Jawaban terlambat untuk sesi lama tidak boleh mengeluarkan sesi baru.
        if (token === getToken()) logout();
        throw new ApiError('Sesi Anda sudah berakhir. Silakan masuk lagi.', 401);
    }
    if (!res.ok) throw new ApiError(messageFrom(body, res.status), res.status);
    if (!isJson) throw new ApiError('Jawaban server tidak dikenali.', res.status);
    return body as T;
}

let latestRefresh = 0;

/** Menyamakan daftar cabang yang tersimpan (pemilih cabang) dengan server. */
export async function refreshOutlets(): Promise<void> {
    const refresh = ++latestRefresh;
    const token = getToken();
    // Bukan cabang aktif: bila cabang itu sudah tidak ada, server menolaknya.
    const outlets = await apiFetch<Outlet[]>('/outlets', { headers: outletHeader(ALL_OUTLETS) });
    if (refresh === latestRefresh && token === getToken() && outlets.length > 0) {
        setOutlets(outlets);
    }
}
