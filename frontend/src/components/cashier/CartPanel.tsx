import { Minus, Plus, ShoppingCart } from 'lucide-react';
import Alert, { type Notice } from '@/components/Alert';
import ProductImage from '@/components/ProductImage';
import type { Product } from '@/types/api';
import { formatRupiah } from '@/utils/format';
import { maxQty, type CartLine } from './cart';

interface Props {
    lines: CartLine[];
    submitting: boolean;
    notice: Notice | null;
    onCloseNotice: () => void;
    onAdd: (product: Product) => void;
    onRemove: (product: Product) => void;
    onCheckout: () => void;
}

const QTY_BUTTON =
    'p-1 hover:bg-gray-100 rounded text-gray-600 disabled:opacity-30 disabled:cursor-not-allowed';

export default function CartPanel({
    lines,
    submitting,
    notice,
    onCloseNotice,
    onAdd,
    onRemove,
    onCheckout,
}: Props) {
    const total = lines.reduce((sum, { product, qty }) => sum + product.price * qty, 0);

    return (
        <div className="w-80 xl:w-[400px] shrink-0 bg-white border-l flex flex-col shadow-xl z-20">
            <div className="p-6 border-b">
                <h2 className="text-xl font-bold text-gray-800 flex items-center gap-2">
                    <ShoppingCart className="text-blue-600" />
                    Pesanan
                </h2>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {lines.length === 0 ? (
                    <div className="text-center text-gray-400 mt-20">
                        <ShoppingCart size={48} className="mx-auto mb-4 opacity-20" />
                        <p>Keranjang kosong</p>
                    </div>
                ) : (
                    lines.map(({ product, qty, warning }) => (
                        <div key={product.id} className="flex gap-4 items-center">
                            <div className="w-16 h-16 shrink-0 bg-gray-100 rounded-lg flex items-center justify-center text-xl overflow-hidden relative">
                                <ProductImage product={product} fallback={<span>☕</span>} />
                            </div>
                            <div className="flex-1 min-w-0">
                                <h4 className="font-medium text-gray-800 break-words">{product.name}</h4>
                                <p className="text-sm text-gray-500">{formatRupiah(product.price)}</p>
                                {warning && <p className="text-xs text-red-600">{warning}</p>}
                            </div>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => onRemove(product)}
                                    disabled={submitting}
                                    aria-label={`Kurangi ${product.name}`}
                                    className={QTY_BUTTON}
                                >
                                    <Minus size={16} />
                                </button>
                                <span className="font-medium min-w-6 text-center text-gray-800">{qty}</span>
                                <button
                                    type="button"
                                    onClick={() => onAdd(product)}
                                    disabled={submitting || warning !== null || qty >= maxQty(product)}
                                    aria-label={`Tambah ${product.name}`}
                                    className={QTY_BUTTON}
                                >
                                    <Plus size={16} />
                                </button>
                            </div>
                        </div>
                    ))
                )}
            </div>

            <div className="p-6 bg-gray-50 border-t">
                {notice && (
                    <div className="mb-4">
                        <Alert {...notice} onClose={onCloseNotice} />
                    </div>
                )}
                <div className="flex justify-between mb-2 text-gray-600">
                    <span>Subtotal</span>
                    <span>{formatRupiah(total)}</span>
                </div>
                <div className="flex justify-between mb-6 text-xl font-bold text-gray-800">
                    <span>Total</span>
                    <span>{formatRupiah(total)}</span>
                </div>
                <button
                    type="button"
                    onClick={onCheckout}
                    disabled={lines.length === 0 || submitting}
                    className="w-full bg-blue-600 text-white py-4 rounded-xl font-semibold hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors shadow-lg shadow-blue-200"
                >
                    {submitting ? 'Memproses...' : `Bayar ${formatRupiah(total)}`}
                </button>
            </div>
        </div>
    );
}
