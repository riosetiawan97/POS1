'use client';

import { useState, useEffect } from 'react';
import { getToken } from '@/utils/auth';
import { FileText, X, Printer } from 'lucide-react';

export default function TransactionsPage() {
    const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
    const [transactions, setTransactions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedTx, setSelectedTx] = useState<any>(null);

    useEffect(() => {
        const fetchTransactions = async () => {
            const token = getToken();
            try {
                const res = await fetch(`${API_URL}/transactions`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                if (res.ok) {
                    const data = await res.json();
                    setTransactions(data);
                }
            } catch (error) {
                console.error('Failed to fetch transactions', error);
            } finally {
                setLoading(false);
            }
        };

        fetchTransactions();
    }, []);

    const handlePrint = () => {
        const printContent = document.getElementById('receipt-content');
        if (!printContent) return;

        const win = window.open('', '', 'height=600,width=400');
        if (win) {
            win.document.write('<html><head><title>Receipt</title>');
            win.document.write('<style>body { font-family: monospace; padding: 20px; } .header { text-align: center; margin-bottom: 20px; } .item { display: flex; justify-content: space-between; } .divider { border-top: 1px dashed #000; margin: 10px 0; } .total { font-weight: bold; text-align: right; margin-top: 10px; }</style>');
            win.document.write('</head><body>');
            win.document.write(printContent.innerHTML);
            win.document.write('</body></html>');
            win.document.close();
            win.focus();
            win.print();
        }
    };

    if (loading) return <div className="p-8">Loading...</div>;

    return (
        <div className="p-8 bg-gray-100 min-h-screen">
            <h1 className="text-3xl font-bold mb-8 text-gray-800">Transaction History</h1>

            <div className="bg-white rounded-xl shadow-sm overflow-hidden">
                <table className="w-full text-left">
                    <thead className="bg-gray-50 border-b">
                        <tr>
                            <th className="p-4 font-semibold text-gray-600">ID</th>
                            <th className="p-4 font-semibold text-gray-600">Date</th>
                            <th className="p-4 font-semibold text-gray-600">Total</th>
                            <th className="p-4 font-semibold text-gray-600">Payment</th>
                            <th className="p-4 font-semibold text-gray-600">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y">
                        {transactions.map((tx: any) => (
                            <tr key={tx.id} className="hover:bg-gray-50">
                                <td className="p-4 text-gray-500">#{tx.id}</td>
                                <td className="p-4 text-gray-800">
                                    {new Date(tx.createdAt).toLocaleString()}
                                </td>
                                <td className="p-4 font-bold text-gray-800">
                                    Rp {tx.totalAmount.toLocaleString()}
                                </td>
                                <td className="p-4">
                                    <span className="bg-blue-100 text-blue-800 px-2 py-1 rounded text-xs font-semibold">
                                        {tx.paymentMethod}
                                    </span>
                                </td>
                                <td className="p-4">
                                    <button
                                        onClick={() => setSelectedTx(tx)}
                                        className="flex items-center gap-1 text-blue-600 hover:text-blue-800"
                                    >
                                        <FileText size={16} /> Receipt
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* Receipt Modal */}
            {selectedTx && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm overflow-hidden">
                        <div className="p-4 border-b flex justify-between items-center bg-gray-50">
                            <h3 className="font-bold text-gray-700">Receipt Details</h3>
                            <button onClick={() => setSelectedTx(null)} className="text-gray-400 hover:text-gray-600">
                                <X size={20} />
                            </button>
                        </div>

                        <div className="p-6 bg-white" id="receipt-content">
                            <div className="text-center mb-6">
                                <h2 className="text-xl font-bold uppercase tracking-wider">Warung POS</h2>
                                <p className="text-sm text-gray-500">Jl. Contoh No. 123, Jakarta</p>
                                <p className="text-sm text-gray-500">Telp: 0812-3456-7890</p>
                            </div>

                            <div className="text-xs text-gray-500 mb-4 flex justify-between">
                                <span>No: #{selectedTx.id}</span>
                                <span>{new Date(selectedTx.createdAt).toLocaleString()}</span>
                            </div>

                            <div className="border-t border-dashed border-gray-300 my-4"></div>

                            <div className="space-y-2 text-sm">
                                {selectedTx.items.map((item: any) => (
                                    <div key={item.id} className="flex justify-between">
                                        <span className="text-gray-800">{item.product.name} x{item.quantity}</span>
                                        <span className="font-mono text-gray-600">
                                            {(item.price * item.quantity).toLocaleString()}
                                        </span>
                                    </div>
                                ))}
                            </div>

                            <div className="border-t border-dashed border-gray-300 my-4"></div>

                            <div className="flex justify-between font-bold text-lg mb-2">
                                <span>TOTAL</span>
                                <span>Rp {selectedTx.totalAmount.toLocaleString()}</span>
                            </div>
                            <div className="flex justify-between text-sm text-gray-500">
                                <span>Payment</span>
                                <span>{selectedTx.paymentMethod}</span>
                            </div>

                            <div className="mt-8 text-center text-xs text-gray-400">
                                <p>Thank you for your purchase!</p>
                                <p>Please come again.</p>
                            </div>
                        </div>

                        <div className="p-4 border-t bg-gray-50 flex gap-2">
                            <button
                                onClick={handlePrint}
                                className="flex-1 bg-gray-800 text-white py-2 rounded-lg hover:bg-gray-900 transition-colors flex items-center justify-center gap-2"
                            >
                                <Printer size={16} /> Print Receipt
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
