import { Image as ImageIcon } from 'lucide-react';
import ProductImage from '@/components/ProductImage';
import RowActions from '@/components/RowActions';
import type { Product } from '@/types/api';
import { apiFetch, outletHeader } from '@/utils/api';
import { formatNumber, formatRupiah, parseNumber, PRICE_HINT } from '@/utils/format';
import InlineNumber from './InlineNumber';

interface Props {
    product: Product;
    outletId: string;
    onOutletSaved: (product: Product) => void;
    onEdit: () => void;
    onDelete: () => void;
}

function parseStock(text: string): number {
    const stock = parseNumber(text);
    if (stock === null || !Number.isInteger(stock)) {
        throw new Error('Stok harus bilangan bulat, minimal 0');
    }
    return stock;
}

/** Kosong berarti kembali ke harga default. */
function parseOutletPrice(text: string): number | null {
    if (text.trim() === '') return null;
    const price = parseNumber(text);
    if (price === null) throw new Error(PRICE_HINT);
    return price;
}

export default function ProductRow({ product, outletId, onOutletSaved, onEdit, onDelete }: Props) {
    // Hanya yang diubah yang dikirim, supaya menyimpan harga tidak menimpa
    // stok yang sementara itu berkurang karena penjualan.
    const save = async (change: { stock: number } | { price: number | null }) => {
        onOutletSaved(
            await apiFetch<Product>(`/products/${product.id}/outlet`, {
                method: 'PUT',
                headers: outletHeader(outletId),
                json: change,
            }),
        );
    };

    return (
        <tr className="hover:bg-gray-50">
            <td className="p-4">
                <div className="w-12 h-12 bg-gray-100 rounded-lg overflow-hidden flex items-center justify-center relative">
                    <ProductImage
                        product={product}
                        fallback={<ImageIcon className="text-gray-400" size={20} />}
                    />
                </div>
            </td>
            <td className="p-4 font-medium text-gray-800">{product.name}</td>
            <td className="p-4 text-gray-600">{product.category}</td>
            <td className="p-4 text-gray-800 font-mono whitespace-nowrap">
                {formatRupiah(product.defaultPrice)}
            </td>
            <td className="p-4">
                <InlineNumber
                    label={`Harga cabang ${product.name}`}
                    value={product.priceOverride === null ? '' : formatNumber(product.priceOverride)}
                    placeholder="Pakai harga default"
                    className="w-44 text-gray-800"
                    onSave={(text) => save({ price: parseOutletPrice(text) })}
                />
            </td>
            <td className="p-4">
                {product.trackStock ? (
                    <InlineNumber
                        label={`Stok ${product.name}`}
                        value={formatNumber(product.stock)}
                        className={`w-24 font-medium ${product.stock < 5 ? 'text-red-600' : 'text-green-600'}`}
                        onSave={(text) => save({ stock: parseStock(text) })}
                    />
                ) : (
                    <span className="text-sm text-gray-400">Tidak dilacak</span>
                )}
            </td>
            <td className="p-4">
                <RowActions name={product.name} onEdit={onEdit} onDelete={onDelete} />
            </td>
        </tr>
    );
}
