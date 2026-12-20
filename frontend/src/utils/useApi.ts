import { useCallback, useEffect, useState } from 'react';
import { apiFetch, errorMessage, outletHeader } from './api';

interface Result<T> {
    key: string;
    data: T | null;
    error: string | null;
}

/**
 * GET `path` untuk satu cabang. Jawaban yang terlambat (cabang sudah diganti
 * atau sudah dimuat ulang) dibuang, dan data cabang lain tidak pernah
 * dikembalikan. Saat memuat ulang gagal, data terakhir tetap ada.
 */
export function useApi<T>(path: string, outletId: string) {
    const key = `${outletId} ${path}`;
    const [result, setResult] = useState<Result<T>>({ key, data: null, error: null });
    const [version, setVersion] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;
        apiFetch<T>(path, { signal, headers: outletHeader(outletId) }).then(
            (data) => {
                if (!signal.aborted) setResult({ key, data, error: null });
            },
            (error: unknown) => {
                if (signal.aborted) return;
                setResult((previous) => ({
                    key,
                    data: previous.key === key ? previous.data : null,
                    error: errorMessage(error),
                }));
            },
        );
        return () => controller.abort();
    }, [key, path, outletId, version]);

    const reload = useCallback(() => setVersion((v) => v + 1), []);

    /** Memasang hasil simpan tanpa menunggu muat ulang. */
    const update = useCallback(
        (change: (data: T) => T) =>
            setResult((previous) =>
                previous.key === key && previous.data !== null
                    ? { ...previous, data: change(previous.data) }
                    : previous,
            ),
        [key],
    );

    const { data, error } = result.key === key ? result : { data: null, error: null };
    return { data, error, loading: data === null && error === null, reload, update };
}
