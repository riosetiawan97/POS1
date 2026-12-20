import { useRef } from 'react';
import { Printer, X } from 'lucide-react';
import type { Transaction } from '@/types/api';
import { formatDateTime, formatNumber, formatRupiah } from '@/utils/format';

interface Props {
    transaction: Transaction;
    businessName: string;
    address?: string | null;
    onClose: () => void;
}

// Jendela cetak tidak memuat Tailwind, jadi isi struk juga memakai kelas ini.
const PRINT_STYLE =
    'body { font-family: monospace; padding: 20px; } .header { text-align: center; margin-bottom: 20px; } .item { display: flex; justify-content: space-between; gap: 12px; } .divider { border-top: 1px dashed #000; margin: 10px 0; } .total { font-weight: bold; margin-top: 10px; }';

export default function ReceiptModal({ transaction, businessName, address, onClose }: Props) {
    const content = useRef<HTMLDivElement>(null);

    const handlePrint = () => {
        const win = content.current && window.open('', '', 'height=600,width=400');
        if (!win || !content.current) return;
        win.document.write(`<html><head><title>Struk</title><style>${PRINT_STYLE}</style></head><body>`);
        win.document.write(content.current.innerHTML);
        win.document.write('</body></html>');
        win.document.close();
        win.focus();
        win.print();
    };

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm max-h-full flex flex-col overflow-hidden">
                <div className="p-4 border-b flex justify-between items-center bg-gray-50">
                    <h3 className="font-bold text-gray-700">Detail Struk</h3>
                    <button type="button" onClick={onClose} aria-label="Tutup" className="text-gray-400 hover:text-gray-600">
                        <X size={20} />
                    </button>
                </div>

                <div ref={content} className="p-6 bg-white text-gray-800 overflow-y-auto">
                    <div className="header text-center mb-6">
                        <h2 className="text-xl font-bold uppercase tracking-wider">{businessName}</h2>
                        <p className="text-sm text-gray-500">{transaction.outlet.name}</p>
                        {address && <p className="text-sm text-gray-500">{address}</p>}
                    </div>

                    <div className="item text-xs text-gray-500 flex justify-between">
                        <span>No: #{transaction.id}</span>
                        <span>{formatDateTime(transaction.createdAt)}</span>
                    </div>
                    <div className="text-xs text-gray-500 mb-4">
                        Kasir: {transaction.user.fullName || transaction.user.username}
                    </div>

                    <div className="divider border-t border-dashed border-gray-300 my-4"></div>

                    <div className="space-y-2 text-sm">
                        {transaction.items.map((item) => (
                            <div key={item.id} className="item flex justify-between gap-3">
                                <span>{item.product.name} x{item.quantity}</span>
                                <span className="font-mono text-gray-600">
                                    {formatNumber(item.price * item.quantity)}
                                </span>
                            </div>
                        ))}
                    </div>

                    <div className="divider border-t border-dashed border-gray-300 my-4"></div>

                    <div className="item total flex justify-between font-bold text-lg mb-2">
                        <span>TOTAL</span>
                        <span>{formatRupiah(transaction.totalAmount)}</span>
                    </div>
                    <div className="item flex justify-between text-sm text-gray-500">
                        <span>Pembayaran</span>
                        <span>{transaction.paymentMethod === 'CASH' ? 'Tunai' : transaction.paymentMethod}</span>
                    </div>

                    <div className="header mt-8 text-center text-xs text-gray-400">
                        <p>Terima kasih atas pembelian Anda!</p>
                    </div>
                </div>

                <div className="p-4 border-t bg-gray-50 flex gap-2">
                    <button
                        type="button"
                        onClick={handlePrint}
                        className="flex-1 bg-gray-800 text-white py-2 rounded-lg hover:bg-gray-900 transition-colors flex items-center justify-center gap-2"
                    >
                        <Printer size={16} /> Cetak Struk
                    </button>
                </div>
            </div>
        </div>
    );
}
