interface Props {
    headers: string[];
    loading: boolean;
    /** Teks pengganti baris bila tabel kosong; null bila ada baris. */
    emptyText: string | null;
    children: React.ReactNode;
}

export default function TableCard({ headers, loading, emptyText, children }: Props) {
    const placeholder = loading ? 'Memuat...' : emptyText;
    return (
        <div className="bg-white rounded-xl shadow-sm overflow-x-auto">
            <table className="w-full text-left">
                <thead className="bg-gray-50 border-b">
                    <tr>
                        {headers.map((header) => (
                            <th key={header} className="p-4 font-semibold text-gray-600">{header}</th>
                        ))}
                    </tr>
                </thead>
                <tbody className="divide-y">
                    {placeholder === null ? children : (
                        <tr>
                            <td colSpan={headers.length} className="p-8 text-center text-gray-400">
                                {placeholder}
                            </td>
                        </tr>
                    )}
                </tbody>
            </table>
        </div>
    );
}
