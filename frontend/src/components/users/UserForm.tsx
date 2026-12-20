import { useState } from 'react';
import { Edit2, Plus } from 'lucide-react';
import Alert from '@/components/Alert';
import FormCard from '@/components/FormCard';
import { INPUT, LABEL, submitButton } from '@/components/ui';
import type { Outlet, Role, User } from '@/types/api';
import { apiFetch, errorMessage } from '@/utils/api';

interface Props {
    /** null: pengguna baru. */
    user: User | null;
    outlets: Outlet[];
    onSaved: (user: User) => void;
    onCancel: () => void;
}

export default function UserForm({ user, outlets, onSaved, onCancel }: Props) {
    const [username, setUsername] = useState(user?.username ?? '');
    const [fullName, setFullName] = useState(user?.fullName ?? '');
    const [password, setPassword] = useState('');
    const [role, setRole] = useState<Role>(user?.role ?? 'CASHIER');
    const [outletId, setOutletId] = useState(user?.outletId ? String(user.outletId) : '');
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        setError('');
        try {
            const saved = await apiFetch<User>(user ? `/users/${user.id}` : '/users', {
                method: user ? 'PATCH' : 'POST',
                json: {
                    username,
                    fullName,
                    role,
                    outletId: role === 'CASHIER' ? Number(outletId) : null,
                    // Kosong saat mengubah: password lama tetap dipakai.
                    ...(password && { password }),
                },
            });
            onSaved(saved);
        } catch (err) {
            setError(errorMessage(err));
            setSaving(false);
        }
    };

    return (
        <FormCard title={user ? 'Ubah Pengguna' : 'Tambah Pengguna'} onCancel={user ? onCancel : undefined}>
            <form onSubmit={handleSubmit} className="flex gap-4 items-end flex-wrap">
                <div className="flex-1 min-w-[180px]">
                    <label htmlFor="user-username" className={LABEL}>Username</label>
                    <input
                        id="user-username"
                        maxLength={50}
                        required
                        autoComplete="off"
                        className={INPUT}
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="Username"
                    />
                </div>
                <div className="flex-1 min-w-[180px]">
                    <label htmlFor="user-full-name" className={LABEL}>Nama Lengkap (opsional)</label>
                    <input
                        id="user-full-name"
                        maxLength={100}
                        className={INPUT}
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Nama lengkap"
                    />
                </div>
                <div className="flex-1 min-w-[180px]">
                    <label htmlFor="user-password" className={LABEL}>
                        {user ? 'Password Baru (opsional)' : 'Password'}
                    </label>
                    <input
                        id="user-password"
                        type="password"
                        required={!user}
                        minLength={6}
                        autoComplete="new-password"
                        className={INPUT}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={user ? 'Kosongkan bila tidak diganti' : 'Minimal 6 karakter'}
                    />
                </div>
                <div className="w-40">
                    <label htmlFor="user-role" className={LABEL}>Peran</label>
                    <select
                        id="user-role"
                        className={INPUT}
                        value={role}
                        onChange={(e) => setRole(e.target.value as Role)}
                    >
                        <option value="CASHIER">Kasir</option>
                        <option value="OWNER">Pemilik</option>
                    </select>
                </div>
                {role === 'CASHIER' && (
                    <div className="w-48">
                        <label htmlFor="user-outlet" className={LABEL}>Cabang</label>
                        <select
                            id="user-outlet"
                            required
                            className={INPUT}
                            value={outletId}
                            onChange={(e) => setOutletId(e.target.value)}
                        >
                            <option value="">Pilih cabang</option>
                            {outlets.map((outlet) => (
                                <option key={outlet.id} value={outlet.id}>{outlet.name}</option>
                            ))}
                        </select>
                    </div>
                )}
                <button type="submit" disabled={saving} className={submitButton(user !== null)}>
                    {user ? <Edit2 size={20} /> : <Plus size={20} />}
                    {saving ? 'Menyimpan...' : user ? 'Simpan' : 'Tambah'}
                </button>
            </form>
            {error && <div className="mt-4"><Alert type="error" text={error} /></div>}
        </FormCard>
    );
}
