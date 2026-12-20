'use client';

import { useState } from 'react';
import { FileText } from 'lucide-react';
import Alert from '@/components/Alert';
import TableCard from '@/components/TableCard';
import ReceiptModal from '@/components/transactions/ReceiptModal';
import type { Transaction } from '@/types/api';
import { ALL_OUTLETS, useSession, type Session } from '@/utils/auth';
import { formatDateTime, formatRupiah } from '@/utils/format';
import { useApi } from '@/utils/useApi';

export default function TransactionsPage() {
    const session = useSession();
    return session ? <History key={session.activeOutlet} session={session} /> : null;
}

function History({ session }: { session: Session }) {
    const { user, outlets, activeOutlet } = session;
    const { data: transactions, error, loading } = useApi<Transaction[]>('/transactions', activeOutlet);
    const [selected, setSelected] = useState<Transaction | null>(null);

    const scope =
        activeOutlet === ALL_OUTLETS
            ? 'Semua cabang'
            : outlets.find(({ id }) => String(id) === activeOutlet)?.name;

    return (
        <div className="p-8 bg-gray-100 min-h-screen">
            <h1 className="text-3xl font-bold mb-2 text-gray-800">Riwayat Transaksi</h1>
            <p className="mb-8 text-gray-500">{scope}</p>

            <div className="space-y-4">
                {error && <Alert type="error" text={`Gagal memuat transaksi: ${error}`} />}
                <TableCard
                    headers={['No', 'Tanggal', 'Cabang', 'Kasir', 'Total', 'Pembayaran', 'Aksi']}
                    loading={loading}
                    emptyText={transactions?.length ? null : transactions ? 'Belum ada transaksi.' : 'Tidak ada data.'}
                >
                    {transactions?.map((tx) => (
                        <tr key={tx.id} className="hover:bg-gray-50">
                            <td className="p-4 text-gray-500">#{tx.id}</td>
                            <td className="p-4 text-gray-800">{formatDateTime(tx.createdAt)}</td>
                            <td className="p-4 text-gray-800">{tx.outlet.name}</td>
                            <td className="p-4 text-gray-800">{tx.user.fullName || tx.user.username}</td>
                            <td className="p-4 font-bold text-gray-800 whitespace-nowrap">
                                {formatRupiah(tx.totalAmount)}
                            </td>
                            <td className="p-4">
                                <span className="bg-blue-100 text-blue-800 px-2 py-1 rounded text-xs font-semibold">
                                    {tx.paymentMethod === 'CASH' ? 'Tunai' : tx.paymentMethod}
                                </span>
                            </td>
                            <td className="p-4">
                                <button
                                    type="button"
                                    onClick={() => setSelected(tx)}
                                    className="flex items-center gap-1 text-blue-600 hover:text-blue-800"
                                >
                                    <FileText size={16} /> Struk
                                </button>
                            </td>
                        </tr>
                    ))}
                </TableCard>
            </div>

            {selected && (
                <ReceiptModal
                    transaction={selected}
                    businessName={user.businessName}
                    address={outlets.find(({ id }) => id === selected.outlet.id)?.address}
                    onClose={() => setSelected(null)}
                />
            )}
        </div>
    );
}
