'use client';

import { useState } from 'react';
import { Store } from 'lucide-react';
import Alert, { type Notice } from '@/components/Alert';
import OutletForm from '@/components/outlets/OutletForm';
import RowActions from '@/components/RowActions';
import TableCard from '@/components/TableCard';
import type { Outlet } from '@/types/api';
import { refreshOutlets } from '@/utils/api';
import { ALL_OUTLETS } from '@/utils/auth';
import { useApi } from '@/utils/useApi';

export default function OutletsPage() {
    const { data: outlets, error, loading, reload } = useApi<Outlet[]>('/outlets', ALL_OUTLETS);
    const [editing, setEditing] = useState<Outlet | null>(null);
    const [formVersion, setFormVersion] = useState(0);
    const [notice, setNotice] = useState<Notice | null>(null);

    const openForm = (outlet: Outlet | null) => {
        setEditing(outlet);
        setFormVersion((v) => v + 1);
    };

    const handleSaved = (outlet: Outlet) => {
        setNotice({
            type: 'success',
            text: editing
                ? `${outlet.name} disimpan.`
                : `${outlet.name} ditambahkan. Stok awal semua produk di cabang ini 0.`,
        });
        openForm(null);
        reload();
        // Pemilih cabang di sidebar. Bila gagal, disegarkan lagi saat halaman dimuat.
        refreshOutlets().catch(() => undefined);
    };

    return (
        <div className="p-8 bg-gray-100 min-h-screen">
            <div className="max-w-4xl mx-auto">
                <h1 className="text-3xl font-bold mb-8 text-gray-800">Cabang</h1>

                <OutletForm
                    key={formVersion}
                    outlet={editing}
                    onSaved={handleSaved}
                    onCancel={() => openForm(null)}
                />

                <div className="space-y-4">
                    {notice && <Alert {...notice} onClose={() => setNotice(null)} />}
                    {error && <Alert type="error" text={`Gagal memuat cabang: ${error}`} />}
                    <TableCard
                        headers={['Nama', 'Alamat', 'Aksi']}
                        loading={loading}
                        emptyText={outlets?.length ? null : 'Tidak ada data.'}
                    >
                        {outlets?.map((outlet) => (
                            <tr key={outlet.id} className="hover:bg-gray-50">
                                <td className="p-4 font-medium text-gray-800">
                                    <div className="flex items-center gap-2">
                                        <div className="bg-blue-100 p-2 rounded-full text-blue-600">
                                            <Store size={16} />
                                        </div>
                                        {outlet.name}
                                    </div>
                                </td>
                                <td className="p-4 text-gray-600">{outlet.address || '-'}</td>
                                <td className="p-4">
                                    <RowActions
                                        name={outlet.name}
                                        onEdit={() => {
                                            setNotice(null);
                                            openForm(outlet);
                                        }}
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
