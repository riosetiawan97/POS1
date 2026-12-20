'use client';

import { useState } from 'react';
import { User as UserIcon } from 'lucide-react';
import Alert, { type Notice } from '@/components/Alert';
import RowActions from '@/components/RowActions';
import TableCard from '@/components/TableCard';
import { useEditForm } from '@/components/useEditForm';
import UserForm from '@/components/users/UserForm';
import type { User } from '@/types/api';
import { apiFetch, errorMessage, refreshOutlets } from '@/utils/api';
import { ALL_OUTLETS, updateSessionUser, useSession } from '@/utils/auth';
import { useApi } from '@/utils/useApi';

export default function UsersPage() {
    const session = useSession();
    const { data: users, error, loading, reload } = useApi<User[]>('/users', ALL_OUTLETS);
    const form = useEditForm<User>();
    const [notice, setNotice] = useState<Notice | null>(null);
    const [busyId, setBusyId] = useState<number | null>(null);

    if (!session) return null;

    const handleSaved = ({ id, username, fullName, role, outletId }: User) => {
        setNotice({
            type: 'success',
            text: `Pengguna ${username} ${form.editing ? 'disimpan' : 'ditambahkan'}.`,
        });
        form.finish();
        if (id === session.user.id) {
            // Cabang dulu: bila kini kasir, namanya langsung cocok dengan cabangnya.
            refreshOutlets()
                .catch(() => undefined)
                .finally(() => updateSessionUser({ id, username, fullName, role, outletId }));
        }
        reload();
    };

    /** Aksi dari tabel: hasil atau penolakan server tampil di atas tabel. */
    const run = async (user: User, action: () => Promise<unknown>, success: string) => {
        setNotice(null);
        setBusyId(user.id);
        try {
            await action();
            setNotice({ type: 'success', text: success });
        } catch (e) {
            setNotice({ type: 'error', text: errorMessage(e) });
        }
        setBusyId(null);
        reload();
    };

    const handleToggle = (user: User) =>
        run(
            user,
            () => apiFetch(`/users/${user.id}`, { method: 'PATCH', json: { isActive: !user.isActive } }),
            `Pengguna ${user.username} ${user.isActive ? 'dinonaktifkan' : 'diaktifkan'}.`,
        );

    const handleDelete = (user: User) => {
        if (!confirm(`Hapus pengguna ${user.username}?`)) return;
        run(
            user,
            async () => {
                await apiFetch(`/users/${user.id}`, { method: 'DELETE' });
                form.discard(user.id);
            },
            `Pengguna ${user.username} dihapus.`,
        );
    };

    return (
        <div className="p-8 bg-gray-100 min-h-screen">
            <div className="max-w-5xl mx-auto">
                <h1 className="text-3xl font-bold mb-8 text-gray-800">Pengguna</h1>

                <UserForm
                    key={form.version}
                    user={form.editing}
                    outlets={session.outlets}
                    onSaved={handleSaved}
                    onCancel={() => form.open(null)}
                />

                <div className="space-y-4">
                    {notice && <Alert {...notice} onClose={() => setNotice(null)} />}
                    {error && <Alert type="error" text={`Gagal memuat pengguna: ${error}`} />}
                    <TableCard
                        headers={['Username', 'Nama', 'Peran', 'Cabang', 'Status', 'Aksi']}
                        loading={loading}
                        emptyText={users?.length ? null : 'Tidak ada data.'}
                    >
                        {users?.map((user) => (
                            <tr key={user.id} className="hover:bg-gray-50">
                                <td className="p-4 font-medium text-gray-800">
                                    <div className="flex items-center gap-2">
                                        <div className="bg-blue-100 p-2 rounded-full text-blue-600">
                                            <UserIcon size={16} />
                                        </div>
                                        {user.username}
                                    </div>
                                </td>
                                <td className="p-4 text-gray-600">{user.fullName || '-'}</td>
                                <td className="p-4">
                                    <span className={`px-2 py-1 rounded text-xs font-semibold ${user.role === 'OWNER' ? 'bg-purple-100 text-purple-800' : 'bg-green-100 text-green-800'}`}>
                                        {user.role === 'OWNER' ? 'Pemilik' : 'Kasir'}
                                    </span>
                                </td>
                                <td className="p-4 text-gray-600">{user.outlet?.name ?? 'Semua cabang'}</td>
                                <td className="p-4">
                                    <button
                                        type="button"
                                        role="switch"
                                        aria-checked={user.isActive}
                                        aria-label={`Status aktif ${user.username}`}
                                        title={user.isActive ? 'Klik untuk menonaktifkan' : 'Klik untuk mengaktifkan'}
                                        disabled={busyId !== null}
                                        onClick={() => handleToggle(user)}
                                        className="flex items-center gap-2 text-sm text-gray-600 disabled:opacity-50"
                                    >
                                        <span className={`w-9 h-5 rounded-full p-0.5 transition-colors ${user.isActive ? 'bg-green-500' : 'bg-gray-300'}`}>
                                            <span className={`block w-4 h-4 rounded-full bg-white transition-transform ${user.isActive ? 'translate-x-4' : ''}`} />
                                        </span>
                                        {user.isActive ? 'Aktif' : 'Nonaktif'}
                                    </button>
                                </td>
                                <td className="p-4">
                                    <RowActions
                                        name={user.username}
                                        onEdit={() => {
                                            setNotice(null);
                                            form.open(user);
                                        }}
                                        onDelete={() => handleDelete(user)}
                                    />
                                </td>
                            </tr>
                        ))}
                    </TableCard>
                </div>
            </div>
        </div>
    );
}
