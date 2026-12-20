import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { errorMessage } from '@/utils/api';

interface Props {
    label: string;
    /** Nilai tersimpan, sudah diformat. */
    value: string;
    placeholder?: string;
    className: string;
    /** Error-nya (isian tidak valid atau ditolak server) ditampilkan di bawah isian. */
    onSave: (text: string) => Promise<void>;
}

/** Isian di dalam tabel; tombol simpan dan batal muncul setelah diubah. */
export default function InlineNumber({ label, value, placeholder, className, onSave }: Props) {
    const [draft, setDraft] = useState<string | null>(null); // null: belum diubah
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const isChanged = draft !== null && draft !== value;

    const reset = () => {
        setDraft(null);
        setError('');
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!isChanged || saving) return;
        setSaving(true);
        try {
            await onSave(draft);
            reset();
        } catch (err) {
            setError(errorMessage(err));
        }
        setSaving(false);
    };

    return (
        <form onSubmit={handleSubmit}>
            <div className="flex items-center gap-1">
                <input
                    aria-label={label}
                    inputMode="decimal"
                    disabled={saving}
                    value={draft ?? value}
                    placeholder={placeholder}
                    onChange={(e) => setDraft(e.target.value)}
                    className={`border p-2 rounded-lg text-sm bg-white focus:ring-2 focus:ring-blue-500 outline-none disabled:opacity-50 ${className}`}
                />
                {isChanged && (
                    <>
                        <button
                            type="submit"
                            disabled={saving}
                            title="Simpan"
                            aria-label={`Simpan ${label}`}
                            className="p-1 text-green-600 hover:bg-green-50 rounded disabled:opacity-50"
                        >
                            <Check size={18} />
                        </button>
                        <button
                            type="button"
                            disabled={saving}
                            onClick={reset}
                            title="Batal"
                            aria-label={`Batal ubah ${label}`}
                            className="p-1 text-gray-500 hover:bg-gray-100 rounded disabled:opacity-50"
                        >
                            <X size={18} />
                        </button>
                    </>
                )}
            </div>
            {error && <p role="alert" className="mt-1 text-xs text-red-600">{error}</p>}
        </form>
    );
}
