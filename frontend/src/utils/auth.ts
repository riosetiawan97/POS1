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
/** Sama untuk semua tab; tiap tab mengikuti perubahannya. */
const SHARED_KEYS = [TOKEN, USER, OUTLETS];

/*
 * Cabang aktif milik tiap tab (sessionStorage), supaya mengganti cabang di satu
 * tab tidak mengosongkan keranjang di tab lain. Salinan di localStorage hanya
 * nilai awal untuk tab baru. Keduanya berawalan id user: pilihan milik akun
 * sebelumnya diabaikan, juga di tab yang tidak ikut logout atau diduplikasi.
 */
const outletEntry = (user: SessionUser, outletId: string) => `${user.id}:${outletId}`;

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
function parseSession(
    [token, userText, outletsText]: (string | null)[],
    tabOutlet: string | null,
): Session | null {
    const user = parseJson(userText);
    const outlets = parseJson(outletsText);
    if (!token || !isUser(user) || !isOutletList(outlets)) return null;

    const choices = outlets.map((outlet) => String(outlet.id));
    if (user.role === 'OWNER') choices.push(ALL_OUTLETS);
    const find = (entry: string | null) => choices.find((id) => outletEntry(user, id) === entry);
    return {
        token,
        user,
        outlets,
        activeOutlet: find(tabOutlet) ?? find(localStorage.getItem(ACTIVE_OUTLET)) ?? choices[0],
    };
}

let cache: { raw: string; session: Session | null } | null = null;

/** Objeknya sama selama data bersama dan cabang tab ini tidak berubah. */
export function getSession(): Session | null {
    if (typeof window === 'undefined') return null;
    const shared = SHARED_KEYS.map((key) => localStorage.getItem(key));
    const tabOutlet = sessionStorage.getItem(ACTIVE_OUTLET);
    if (cache?.raw !== JSON.stringify([shared, tabOutlet])) {
        const session = parseSession(shared, tabOutlet);
        // Langsung disematkan ke tab ini, supaya tidak lagi mengikuti nilai awal.
        const pinned = session ? outletEntry(session.user, session.activeOutlet) : tabOutlet;
        if (pinned !== null && pinned !== tabOutlet) sessionStorage.setItem(ACTIVE_OUTLET, pinned);
        cache = { raw: JSON.stringify([shared, pinned]), session };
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
    const firstOutlet = outletEntry(user, String(outlets[0].id));
    localStorage.setItem(ACTIVE_OUTLET, firstOutlet);
    sessionStorage.setItem(ACTIVE_OUTLET, firstOutlet);
    // Terakhir, supaya tab lain tidak melihat token tanpa data usernya.
    localStorage.setItem(TOKEN, access_token);
    notify();
}

export function clearSession() {
    [...SHARED_KEYS, ACTIVE_OUTLET].forEach((key) => localStorage.removeItem(key));
    sessionStorage.removeItem(ACTIVE_OUTLET);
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

/** Hanya untuk tab ini. */
export function setActiveOutlet(id: string) {
    const user = getUser();
    if (!user) return;
    const entry = outletEntry(user, id);
    sessionStorage.setItem(ACTIVE_OUTLET, entry);
    if (id !== ALL_OUTLETS) localStorage.setItem(ACTIVE_OUTLET, entry);
    notify();
}

export function setOutlets(outlets: Outlet[]) {
    localStorage.setItem(OUTLETS, JSON.stringify(outlets));
    notify();
}

/** Setelah user yang sedang login mengubah datanya sendiri; id lain diabaikan. */
export function updateSessionUser(changes: Partial<SessionUser> & { id: number }) {
    const user = getUser();
    if (user?.id === changes.id) {
        localStorage.setItem(USER, JSON.stringify({ ...user, ...changes }));
        notify();
    }
}
