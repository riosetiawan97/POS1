import { X } from 'lucide-react';

export interface Notice {
    type: 'success' | 'error';
    text: string;
}

const COLORS = {
    success: 'bg-green-50 border-green-200 text-green-700',
    error: 'bg-red-50 border-red-200 text-red-600',
};

export default function Alert({ type, text, onClose }: Notice & { onClose?: () => void }) {
    return (
        <div
            role={type === 'error' ? 'alert' : 'status'}
            className={`border px-4 py-3 rounded-xl text-sm flex justify-between items-start gap-3 ${COLORS[type]}`}
        >
            <span>{text}</span>
            {onClose && (
                <button type="button" onClick={onClose} aria-label="Tutup pesan">
                    <X size={16} />
                </button>
            )}
        </div>
    );
}
