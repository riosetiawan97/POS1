import { useState } from 'react';
import { Edit2, Plus } from 'lucide-react';
import Alert from '@/components/Alert';
import FormCard from '@/components/FormCard';
import { INPUT, LABEL, submitButton } from '@/components/ui';
import type { Product } from '@/types/api';
import { apiFetch, errorMessage, outletHeader } from '@/utils/api';
import { formatNumber, parseNumber, PRICE_HINT } from '@/utils/format';

interface Props {
    /** null: produk baru. */
    product: Product | null;
    outletId: string;
    onSaved: (product: Product) => void;
    onCancel: () => void;
}

export default function ProductForm({ product, outletId, onSaved, onCancel }: Props) {
    const [name, setName] = useState(product?.name ?? '');
    const [category, setCategory] = useState(product?.category ?? '');
    const [price, setPrice] = useState(product ? formatNumber(product.defaultPrice) : '');
    const [trackStock, setTrackStock] = useState(product?.trackStock ?? true);
    const [files, setFiles] = useState<File[]>([]);
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const parsedPrice = parseNumber(price);
        if (parsedPrice === null) {
            setError(PRICE_HINT);
            return;
        }

        const body = new FormData();
        body.append('name', name);
        body.append('price', String(parsedPrice));
        body.append('trackStock', String(trackStock));
        // Produk baru tanpa kategori memakai kategori bawaan server.
        if (product || category.trim()) body.append('category', category);
        files.forEach((file) => body.append('files', file));

        setSaving(true);
        setError('');
        try {
            const saved = await apiFetch<Product>(product ? `/products/${product.id}` : '/products', {
                method: product ? 'PATCH' : 'POST',
                headers: outletHeader(outletId),
                body,
            });
            onSaved(saved);
        } catch (err) {
            setError(errorMessage(err));
            setSaving(false);
        }
    };

    return (
        <FormCard title={product ? 'Ubah Produk' : 'Tambah Produk'} onCancel={product ? onCancel : undefined}>
            <form onSubmit={handleSubmit} className="flex gap-4 items-end flex-wrap">
                <div className="flex-1 min-w-[200px]">
                    <label htmlFor="product-name" className={LABEL}>Nama</label>
                    <input
                        id="product-name"
                        required
                        maxLength={100}
                        className={INPUT}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Nama produk"
                    />
                </div>
                <div className="w-40">
                    <label htmlFor="product-category" className={LABEL}>Kategori</label>
                    <input
                        id="product-category"
                        required={product !== null}
                        maxLength={50}
                        className={INPUT}
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        placeholder="Kategori"
                    />
                </div>
                <div className="w-40">
                    <label htmlFor="product-price" className={LABEL}>Harga Default (Rp)</label>
                    <input
                        id="product-price"
                        required
                        inputMode="decimal"
                        className={INPUT}
                        value={price}
                        onChange={(e) => setPrice(e.target.value)}
                        placeholder="0"
                    />
                </div>
                <div className="w-64">
                    <label htmlFor="product-photos" className={LABEL}>
                        {product ? 'Tambah Foto' : 'Foto'}
                    </label>
                    <input
                        id="product-photos"
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        className="w-full border p-2 rounded-lg bg-gray-50 text-sm text-gray-800"
                        onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
                    />
                </div>
                <label className="flex items-center gap-2 py-2 text-sm font-medium text-gray-600">
                    <input
                        type="checkbox"
                        className="h-4 w-4"
                        checked={trackStock}
                        onChange={(e) => setTrackStock(e.target.checked)}
                    />
                    Lacak stok
                </label>
                <button type="submit" disabled={saving} className={submitButton(product !== null)}>
                    {product ? <Edit2 size={20} /> : <Plus size={20} />}
                    {saving ? 'Menyimpan...' : product ? 'Simpan' : 'Tambah'}
                </button>
            </form>
            {error && <div className="mt-4"><Alert type="error" text={error} /></div>}
        </FormCard>
    );
}
