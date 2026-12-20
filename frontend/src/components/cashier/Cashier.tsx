import { useRef, useState } from 'react';
import Alert, { type Notice } from '@/components/Alert';
import type { Outlet, Product, Transaction } from '@/types/api';
import { ApiError, apiFetch, errorMessage, outletHeader } from '@/utils/api';
import { formatRupiah } from '@/utils/format';
import { useApi } from '@/utils/useApi';
import { addItem, removeOne, toLines, type CartItem } from './cart';
import CartPanel from './CartPanel';
import ProductGrid from './ProductGrid';

interface Props {
    outlet: Outlet;
    isOwner: boolean;
    notice: Notice | null;
    onNotice: (notice: Notice | null) => void;
}

/** Tanpa jawaban yang jelas dari server, transaksinya mungkin sudah tersimpan. */
const isUncertain = (error: unknown) =>
    error instanceof ApiError && (error.status === 0 || error.status >= 500);

export default function Cashier({ outlet, isOwner, notice, onNotice }: Props) {
    const outletId = String(outlet.id);
    const { data: products, error, loading, reload } = useApi<Product[]>('/products', outletId);
    const [cart, setCart] = useState<CartItem[]>([]);
    const [submitting, setSubmitting] = useState(false);
    // State baru berlaku setelah render; ref menahan klik kedua sebelum itu.
    const inFlight = useRef(false);

    const lines = products ? toLines(cart, products) : [];

    const handleCheckout = async () => {
        if (cart.length === 0 || inFlight.current) return;
        inFlight.current = true;
        setSubmitting(true);
        onNotice(null);
        try {
            const transaction = await apiFetch<Transaction>('/transactions', {
                method: 'POST',
                headers: outletHeader(outletId),
                json: {
                    paymentMethod: 'CASH',
                    items: cart.map(({ product, qty }) => ({ productId: product.id, quantity: qty })),
                },
            });
            setCart([]);
            onNotice({
                type: 'success',
                text: `Transaksi #${transaction.id} di ${transaction.outlet.name} berhasil. Total ${formatRupiah(transaction.totalAmount)}.`,
            });
        } catch (e) {
            const hint = isUncertain(e)
                ? ' Periksa Riwayat Transaksi sebelum mengulang, transaksi ini mungkin sudah tercatat.'
                : '';
            onNotice({
                type: 'error',
                text: `Transaksi di ${outlet.name} gagal: ${errorMessage(e)}${hint}`,
            });
        } finally {
            inFlight.current = false;
            setSubmitting(false);
            reload(); // stok & harga terbaru, baik berhasil maupun gagal
        }
    };

    return (
        <div className="flex h-screen bg-gray-100 overflow-hidden font-sans">
            <div className="flex-1 p-8 overflow-y-auto">
                <header className="flex justify-between items-center mb-8">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-800">{outlet.name}</h1>
                        <p className="text-gray-500">Pilih produk untuk dimasukkan ke keranjang</p>
                    </div>
                    <div className="text-sm text-gray-500">
                        {new Date().toLocaleDateString('id-ID')}
                    </div>
                </header>

                {error && (
                    <div className="mb-6">
                        <Alert type="error" text={`Gagal memuat produk: ${error}`} />
                        <button onClick={reload} className="mt-2 text-sm text-blue-600 hover:underline">
                            Coba lagi
                        </button>
                    </div>
                )}
                {loading && <p className="text-center py-20 text-gray-400">Memuat...</p>}
                {products && (
                    <ProductGrid
                        products={products}
                        isOwner={isOwner}
                        disabled={submitting}
                        onSelect={(product) => setCart((current) => addItem(current, product))}
                    />
                )}
            </div>

            <CartPanel
                lines={lines}
                submitting={submitting}
                notice={notice}
                onCloseNotice={() => onNotice(null)}
                onAdd={(product) => setCart((current) => addItem(current, product))}
                onRemove={(product) => setCart((current) => removeOne(current, product.id))}
                onCheckout={handleCheckout}
            />
        </div>
    );
}
