import { X } from 'lucide-react';

interface Props {
    title: string;
    /** Diisi saat mengubah data: menampilkan tombol batal. */
    onCancel?: () => void;
    children: React.ReactNode;
}

export default function FormCard({ title, onCancel, children }: Props) {
    return (
        <div className="bg-white p-6 rounded-xl shadow-sm mb-8">
            <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-semibold text-gray-700">{title}</h2>
                {onCancel && (
                    <button
                        type="button"
                        onClick={onCancel}
                        className="text-gray-500 hover:text-gray-700 flex items-center gap-1 text-sm"
                    >
                        <X size={16} /> Batal Ubah
                    </button>
                )}
            </div>
            {children}
        </div>
    );
}
