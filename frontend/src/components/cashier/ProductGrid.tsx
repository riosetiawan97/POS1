import Link from 'next/link';
import ProductImage from '@/components/ProductImage';
import type { Product } from '@/types/api';
import { formatNumber, formatRupiah } from '@/utils/format';
import { maxQty } from './cart';

interface Props {
    products: Product[];
    isOwner: boolean;
    disabled: boolean;
    onSelect: (product: Product) => void;
}

export default function ProductGrid({ products, isOwner, disabled, onSelect }: Props) {
    if (products.length === 0) {
        return (
            <div className="text-center py-20 text-gray-400">
                <p>Belum ada produk.</p>
                {isOwner && (
                    <Link href="/products" className="text-blue-600 hover:underline">
                        Tambahkan lewat Inventaris
                    </Link>
                )}
            </div>
        );
    }

    return (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
            {products.map((product) => {
                const soldOut = maxQty(product) <= 0;
                return (
                    <button
                        key={product.id}
                        type="button"
                        disabled={disabled || soldOut}
                        onClick={() => onSelect(product)}
                        className={`text-left bg-white p-4 rounded-xl shadow-sm border border-transparent hover:border-blue-500 cursor-pointer transition-all group ${soldOut ? 'opacity-50 grayscale pointer-events-none' : ''}`}
                    >
                        <div className="aspect-square bg-gray-100 rounded-lg mb-4 flex items-center justify-center text-4xl overflow-hidden relative">
                            <ProductImage
                                product={product}
                                fallback={<span>☕</span>}
                                className="group-hover:scale-110 transition-transform duration-300"
                            />
                        </div>
                        <h3 className="font-semibold text-gray-800 mb-1">{product.name}</h3>
                        <div className="flex justify-between items-center gap-2">
                            <span className="text-blue-600 font-bold">{formatRupiah(product.price)}</span>
                            {product.trackStock && (
                                <span className="text-xs text-gray-500">
                                    {soldOut ? 'Habis' : `Sisa ${formatNumber(product.stock)}`}
                                </span>
                            )}
                        </div>
                    </button>
                );
            })}
        </div>
    );
}
