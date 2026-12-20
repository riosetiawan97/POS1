import { useState } from 'react';

/** Form tambah/ubah di atas tabel. `version` dipakai sebagai key form-nya. */
export function useEditForm<T extends { id: number }>() {
    const [form, setForm] = useState<{ item: T | null; version: number }>({ item: null, version: 0 });

    /** null: form tambah yang kosong. */
    const open = (item: T | null) => setForm(({ version }) => ({ item, version: version + 1 }));

    /**
     * Mengosongkan form setelah disimpan. Tidak berbuat apa-apa bila selama
     * menyimpan pengguna sudah membuka form lain.
     */
    const finish = () =>
        setForm((current) =>
            current.version === form.version ? { item: null, version: current.version + 1 } : current,
        );

    /** Menutup form bila sedang mengubah data yang baru saja dihapus. */
    const discard = (id: number) =>
        setForm((current) =>
            current.item?.id === id ? { item: null, version: current.version + 1 } : current,
        );

    return { editing: form.item, version: form.version, open, finish, discard };
}
