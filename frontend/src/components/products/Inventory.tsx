import { useState } from 'react';
import Alert, { type Notice } from '@/components/Alert';
import TableCard from '@/components/TableCard';
import { useEditForm } from '@/components/useEditForm';
import type { Outlet, Product } from '@/types/api';
import { apiFetch, errorMessage, outletHeader } from '@/utils/api';
import { useApi } from '@/utils/useApi';
import ProductForm from './ProductForm';
import ProductRow from './ProductRow';

export default function Inventory({ outlet }: { outlet: Outlet }) {
    const outletId = String(outlet.id);
    const { data: products, error, loading, reload, update } = useApi<Product[]>('/products', outletId);
    const form = useEditForm<Product>();
    const [notice, setNotice] = useState<Notice | null>(null);

    const handleEdit = (product: Product) => {
        setNotice(null);
        form.open(product);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleSaved = (product: Product) => {
        setNotice({
            type: 'success',
            text: form.editing
                ? `${product.name} disimpan.`
                : `${product.name} ditambahkan. Isi stok tiap cabang di tabel.`,
        });
        form.finish();
        reload();
    };

    const handleOutletSaved = (saved: Product) => {
        update((list) => list.map((product) => (product.id === saved.id ? saved : product)));
        reload();
    };

    const handleDelete = async (product: Product) => {
        if (!confirm(`Hapus ${product.name} dari semua cabang?`)) return;
        setNotice(null);
        try {
            await apiFetch(`/products/${product.id}`, {
                method: 'DELETE',
                headers: outletHeader(outletId),
            });
            setNotice({ type: 'success', text: `${product.name} dihapus.` });
            form.discard(product.id);
        } catch (e) {
            setNotice({ type: 'error', text: errorMessage(e) });
        }
        reload();
    };

    return (
        <div className="p-8 bg-gray-100 min-h-screen">
            <div className="max-w-6xl mx-auto">
                <h1 className="text-3xl font-bold mb-2 text-gray-800">Inventaris</h1>
                <p className="mb-8 text-gray-500">
                    Stok dan harga cabang di tabel berlaku untuk {outlet.name}.
                </p>

                <ProductForm
                    key={form.version}
                    product={form.editing}
                    outletId={outletId}
                    onSaved={handleSaved}
                    onCancel={() => form.open(null)}
                />

                <div className="space-y-4">
                    {notice && <Alert {...notice} onClose={() => setNotice(null)} />}
                    {error && <Alert type="error" text={`Gagal memuat produk: ${error}`} />}
                    <TableCard
                        headers={['Foto', 'Nama', 'Kategori', 'Harga Default', 'Harga Cabang', 'Stok', 'Aksi']}
                        loading={loading}
                        emptyText={products?.length ? null : products ? 'Belum ada produk.' : 'Tidak ada data.'}
                    >
                        {products?.map((product) => (
                            <ProductRow
                                key={product.id}
                                product={product}
                                outletId={outletId}
                                onOutletSaved={handleOutletSaved}
                                onEdit={() => handleEdit(product)}
                                onDelete={() => handleDelete(product)}
                            />
                        ))}
                    </TableCard>
                </div>
            </div>
        </div>
    );
}
