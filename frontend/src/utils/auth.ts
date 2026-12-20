import { useSyncExternalStore } from 'react';
import type { AuthResponse, Outlet, SessionUser } from '@/types/api';

/** Nilai cabang aktif untuk "Semua cabang" (hanya owner, di halaman Riwayat). */
export const ALL_OUTLETS = 'all';

export interface Session {
    token: string;
    user: SessionUser;
    /** Selalu berisi minimal satu cabang. */
    outlets: Outlet[];
    /** Id salah satu `outlets`, atau ALL_OUTLETS. */
    activeOutlet: string;
}

const TOKEN = 'token';
const USER = 'user';
const OUTLETS = 'outlets';
const ACTIVE_OUTLET = 'activeOutlet';
const KEYS = [TOKEN, USER, OUTLETS, ACTIVE_OUTLET];

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

function subscribe(listener: () => void) {
    listeners.add(listener);
    // Perubahan dari tab lain.
    window.addEventListener('storage', listener);
    return () => {
        listeners.delete(listener);
        window.removeEventListener('storage', listener);
    };
}

function parseJson(text: string | null): unknown {
    try {
        return text === null ? null : JSON.parse(text);
    } catch {
        return null;
    }
}

const isUser = (value: unknown): value is SessionUser => {
    const user = value as Partial<SessionUser> | null;
    return (
        typeof user?.id === 'number' &&
        typeof user.businessName === 'string' &&
        (user.role === 'OWNER' || user.role === 'CASHIER')
    );
};

const isOutletList = (value: unknown): value is Outlet[] =>
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((outlet) => typeof outlet?.id === 'number' && typeof outlet.name === 'string');

/** null bila belum login, atau data tersimpan berasal dari versi lama. */
function parseSession([token, userText, outletsText, active]: (string | null)[]): Session | null {
    const user = parseJson(userText);
    const outlets = parseJson(outletsText);
    if (!token || !isUser(user) || !isOutletList(outlets)) return null;

    const isValid =
        (active === ALL_OUTLETS && user.role === 'OWNER') ||
        outlets.some((outlet) => String(outlet.id) === active);
    return {
        token,
        user,
        outlets,
        activeOutlet: active !== null && isValid ? active : String(outlets[0].id),
    };
}

let cache: { raw: string; session: Session | null } | null = null;

/** Objeknya sama selama isi localStorage tidak berubah. */
export function getSession(): Session | null {
    if (typeof window === 'undefined') return null;
    const values = KEYS.map((key) => localStorage.getItem(key));
    const raw = JSON.stringify(values);
    if (cache?.raw !== raw) {
        cache = { raw, session: parseSession(values) };
    }
    return cache.session;
}

/** undefined: belum diketahui (render di server dan hydration). */
export const useSession = (): Session | null | undefined =>
    useSyncExternalStore<Session | null | undefined>(subscribe, getSession, () => undefined);

export function login({ access_token, user, outlets }: AuthResponse) {
    if (outlets.length === 0) {
        throw new Error('Akun ini belum ditempatkan di cabang. Hubungi pemilik usaha.');
    }
    localStorage.setItem(USER, JSON.stringify(user));
    localStorage.setItem(OUTLETS, JSON.stringify(outlets));
    localStorage.setItem(ACTIVE_OUTLET, String(outlets[0].id));
    // Terakhir, supaya tab lain tidak melihat token tanpa data usernya.
    localStorage.setItem(TOKEN, access_token);
    notify();
}

export function clearSession() {
    KEYS.forEach((key) => localStorage.removeItem(key));
    notify();
}

export function logout() {
    clearSession();
    window.location.href = '/login';
}

export const getUser = () => getSession()?.user ?? null;
export const getToken = () => getSession()?.token ?? null;
export const getOutlets = () => getSession()?.outlets ?? [];
export const getActiveOutlet = () => getSession()?.activeOutlet ?? null;

export function setActiveOutlet(id: string) {
    localStorage.setItem(ACTIVE_OUTLET, id);
    notify();
}

export function setOutlets(outlets: Outlet[]) {
    localStorage.setItem(OUTLETS, JSON.stringify(outlets));
    notify();
}

/** Setelah user yang sedang login mengubah datanya sendiri. */
export function updateSessionUser(changes: Partial<SessionUser>) {
    const user = getUser();
    if (user) {
        localStorage.setItem(USER, JSON.stringify({ ...user, ...changes }));
        notify();
    }
}
