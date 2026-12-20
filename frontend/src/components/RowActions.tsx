import { Edit2, Trash2 } from 'lucide-react';

interface Props {
    name: string;
    onEdit: () => void;
    onDelete?: () => void;
}

export default function RowActions({ name, onEdit, onDelete }: Props) {
    return (
        <div className="flex gap-2">
            <button
                type="button"
                onClick={onEdit}
                className="p-2 text-orange-500 hover:bg-orange-50 rounded-lg transition-colors"
                title="Ubah"
                aria-label={`Ubah ${name}`}
            >
                <Edit2 size={18} />
            </button>
            {onDelete && (
                <button
                    type="button"
                    onClick={onDelete}
                    className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                    title="Hapus"
                    aria-label={`Hapus ${name}`}
                >
                    <Trash2 size={18} />
                </button>
            )}
        </div>
    );
}
