'use client';

import { useState, useEffect } from 'react';
import { Plus, Trash2, Edit2, X, Image as ImageIcon } from 'lucide-react';
import { getToken } from '@/utils/auth';

export default function ProductsPage() {
    const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
    const [products, setProducts] = useState([]);
    const [form, setForm] = useState({ name: '', price: '', stock: '', category: '' });
    const [files, setFiles] = useState<FileList | null>(null);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        fetchProducts();
    }, []);

    const fetchProducts = async () => {
        try {
            const res = await fetch(`${API_URL}/products`);
            const data = await res.json();
            setProducts(data);
        } catch (err) {
            console.error(err);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            const url = editingId ? `${API_URL}/products/${editingId}` : `${API_URL}/products`;
            const method = editingId ? 'PATCH' : 'POST';
            const token = getToken();

            const formData = new FormData();
            formData.append('name', form.name);
            formData.append('price', form.price);
            formData.append('stock', form.stock);
            formData.append('category', form.category);

            if (files) {
                Array.from(files).forEach((file) => {
                    formData.append('files', file);
                });
            }

            const res = await fetch(url, {
                method,
                headers: {
                    'Authorization': `Bearer ${token}`
                    // Content-Type is inferred by browser for FormData (multipart/form-data)
                },
                body: formData,
            });

            if (!res.ok) {
                const err = await res.json();
                alert(err.message);
                setLoading(false);
                return;
            }

            setForm({ name: '', price: '', stock: '', category: '' });
            setFiles(null);
            setEditingId(null);

            // clear file input manually if needed, or by key
            // simple way: 
            (document.getElementById('fileInput') as HTMLInputElement).value = '';

            fetchProducts();
        } catch (err) {
            console.error(err);
            alert('Something went wrong');
        }
        setLoading(false);
    };

    const handleEdit = (product: any) => {
        setForm({
            name: product.name,
            price: product.price,
            stock: product.stock,
            category: product.category
        });
        setEditingId(product.id);
        setFiles(null); // Reset files
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const cancelEdit = () => {
        setForm({ name: '', price: '', stock: '', category: '' });
        setFiles(null);
        setEditingId(null);
        (document.getElementById('fileInput') as HTMLInputElement).value = '';
    };

    const handleDelete = async (id: number) => {
        if (!confirm('Are you sure?')) return;
        const token = getToken();
        try {
            await fetch(`${API_URL}/products/${id}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            fetchProducts();
        } catch (err) {
            console.error(err);
        }
    };

    return (
        <div className="p-8 bg-gray-100 min-h-screen">
            <div className="max-w-6xl mx-auto">
                <h1 className="text-3xl font-bold mb-8 text-gray-800">Inventory Management</h1>

                <div className="bg-white p-6 rounded-xl shadow-sm mb-8">
                    <div className="flex justify-between items-center mb-4">
                        <h2 className="text-xl font-semibold text-gray-700">{editingId ? 'Edit Product' : 'Add New Product'}</h2>
                        {editingId && (
                            <button onClick={cancelEdit} className="text-gray-500 hover:text-gray-700 flex items-center gap-1 text-sm">
                                <X size={16} /> Cancel Edit
                            </button>
                        )}
                    </div>
                    <form onSubmit={handleSubmit} className="flex gap-4 items-end flex-wrap">
                        <div className="flex-1 min-w-[200px]">
                            <label className="block text-sm font-medium mb-1 text-gray-600">Name</label>
                            <input
                                required
                                className="w-full border p-2 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                                value={form.name}
                                onChange={e => setForm({ ...form, name: e.target.value })}
                                placeholder="Product Name"
                            />
                        </div>
                        <div className="w-32">
                            <label className="block text-sm font-medium mb-1 text-gray-600">Price</label>
                            <input
                                required
                                type="number"
                                className="w-full border p-2 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                                value={form.price}
                                onChange={e => setForm({ ...form, price: e.target.value })}
                                placeholder="0"
                            />
                        </div>
                        <div className="w-24">
                            <label className="block text-sm font-medium mb-1 text-gray-600">Stock</label>
                            <input
                                required
                                type="number"
                                className="w-full border p-2 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                                value={form.stock}
                                onChange={e => setForm({ ...form, stock: e.target.value })}
                                placeholder="0"
                            />
                        </div>
                        <div className="w-40">
                            <label className="block text-sm font-medium mb-1 text-gray-600">Category</label>
                            <input
                                className="w-full border p-2 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                                value={form.category}
                                onChange={e => setForm({ ...form, category: e.target.value })}
                                placeholder="Category"
                            />
                        </div>
                        <div className="w-64">
                            <label className="block text-sm font-medium mb-1 text-gray-600">Images</label>
                            <input
                                id="fileInput"
                                type="file"
                                multiple
                                accept="image/*"
                                className="w-full border p-2 rounded-lg bg-gray-50 text-sm"
                                onChange={e => setFiles(e.target.files)}
                            />
                        </div>
                        <button
                            type="submit"
                            disabled={loading}
                            className={`px-6 py-2 rounded-lg flex items-center gap-2 transition-colors disabled:opacity-50 text-white ${editingId ? 'bg-orange-600 hover:bg-orange-700' : 'bg-blue-600 hover:bg-blue-700'}`}
                        >
                            {editingId ? <Edit2 size={20} /> : <Plus size={20} />}
                            {editingId ? 'Update' : 'Add'}
                        </button>
                    </form>
                </div>

                <div className="bg-white rounded-xl shadow-sm overflow-hidden">
                    <table className="w-full text-left">
                        <thead className="bg-gray-50 border-b">
                            <tr>
                                <th className="p-4 font-semibold text-gray-600">Image</th>
                                <th className="p-4 font-semibold text-gray-600">Name</th>
                                <th className="p-4 font-semibold text-gray-600">Category</th>
                                <th className="p-4 font-semibold text-gray-600">Price</th>
                                <th className="p-4 font-semibold text-gray-600">Stock</th>
                                <th className="p-4 font-semibold text-gray-600">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {products.map((product: any) => (
                                <tr key={product.id} className="hover:bg-gray-50">
                                    <td className="p-4">
                                        <div className="w-12 h-12 bg-gray-100 rounded-lg overflow-hidden flex items-center justify-center">
                                            {product.images && product.images.length > 0 ? (
                                                <img src={`${API_URL}${product.images[0].url}`} alt={product.name} className="w-full h-full object-cover" />
                                            ) : (
                                                <ImageIcon className="text-gray-400" size={20} />
                                            )}
                                        </div>
                                    </td>
                                    <td className="p-4 font-medium text-gray-800">{product.name}</td>
                                    <td className="p-4 text-gray-600">{product.category}</td>
                                    <td className="p-4 text-gray-800 font-mono">Rp {product.price.toLocaleString()}</td>
                                    <td className={`p-4 font-medium ${product.stock < 5 ? 'text-red-600' : 'text-green-600'}`}>{product.stock}</td>
                                    <td className="p-4 flex gap-2">
                                        <button
                                            onClick={() => handleEdit(product)}
                                            className="p-2 text-orange-500 hover:bg-orange-50 rounded-lg transition-colors"
                                            title="Edit"
                                        >
                                            <Edit2 size={18} />
                                        </button>
                                        <button
                                            onClick={() => handleDelete(product.id)}
                                            className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                                            title="Delete"
                                        >
                                            <Trash2 size={18} />
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
