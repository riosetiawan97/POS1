import { useState } from 'react';
import { Edit2, Plus } from 'lucide-react';
import Alert from '@/components/Alert';
import FormCard from '@/components/FormCard';
import { INPUT, LABEL, submitButton } from '@/components/ui';
import type { Outlet } from '@/types/api';
import { apiFetch, errorMessage } from '@/utils/api';

interface Props {
    /** null: cabang baru. */
    outlet: Outlet | null;
    onSaved: (outlet: Outlet) => void;
    onCancel: () => void;
}

export default function OutletForm({ outlet, onSaved, onCancel }: Props) {
    const [name, setName] = useState(outlet?.name ?? '');
    const [address, setAddress] = useState(outlet?.address ?? '');
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        setError('');
        try {
            const saved = await apiFetch<Outlet>(outlet ? `/outlets/${outlet.id}` : '/outlets', {
                method: outlet ? 'PATCH' : 'POST',
                json: { name, address },
            });
            onSaved(saved);
        } catch (err) {
            setError(errorMessage(err));
            setSaving(false);
        }
    };

    return (
        <FormCard title={outlet ? 'Ubah Cabang' : 'Tambah Cabang'} onCancel={outlet ? onCancel : undefined}>
            <form onSubmit={handleSubmit} className="flex gap-4 items-end flex-wrap">
                <div className="flex-1 min-w-[200px]">
                    <label htmlFor="outlet-name" className={LABEL}>Nama Cabang</label>
                    <input
                        id="outlet-name"
                        required
                        maxLength={100}
                        className={INPUT}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Nama cabang"
                    />
                </div>
                <div className="flex-[2] min-w-[200px]">
                    <label htmlFor="outlet-address" className={LABEL}>Alamat (opsional)</label>
                    <input
                        id="outlet-address"
                        maxLength={255}
                        className={INPUT}
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Alamat cabang"
                    />
                </div>
                <button type="submit" disabled={saving} className={submitButton(outlet !== null)}>
                    {outlet ? <Edit2 size={20} /> : <Plus size={20} />}
                    {saving ? 'Menyimpan...' : outlet ? 'Simpan' : 'Tambah'}
                </button>
            </form>
            {error && <div className="mt-4"><Alert type="error" text={error} /></div>}
        </FormCard>
    );
}
