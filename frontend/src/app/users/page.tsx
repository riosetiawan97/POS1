'use client';

import { useState, useEffect } from 'react';
import { Plus, Trash2, Edit2, X, User } from 'lucide-react';
import { getToken } from '@/utils/auth';

export default function UsersPage() {
    const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
    const [users, setUsers] = useState([]);
    const [form, setForm] = useState({ username: '', password: '', role: 'CASHIER' });
    const [editingId, setEditingId] = useState<number | null>(null);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        fetchUsers();
    }, []);

    const fetchUsers = async () => {
        const token = getToken();
        try {
            const res = await fetch(`${API_URL}/users`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) {
                const data = await res.json();
                setUsers(data);
            }
        } catch (err) {
            console.error(err);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        const token = getToken();
        try {
            const url = editingId ? `${API_URL}/users/${editingId}` : `${API_URL}/users`;
            const method = editingId ? 'PATCH' : 'POST';

            // Don't send empty password on update
            const body: any = { ...form };
            if (editingId && !body.password) delete body.password;

            const res = await fetch(url, {
                method,
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(body),
            });

            if (!res.ok) {
                const err = await res.json();
                alert(err.message || 'Operation failed');
            } else {
                setForm({ username: '', password: '', role: 'CASHIER' });
                setEditingId(null);
                fetchUsers();
            }
        } catch (err) {
            console.error(err);
            alert('Something went wrong');
        }
        setLoading(false);
    };

    const handleEdit = (user: any) => {
        setForm({
            username: user.username,
            password: '', // Don't show password
            role: user.role
        });
        setEditingId(user.id);
    };

    const handleDelete = async (id: number) => {
        if (!confirm('Are you sure you want to delete this user?')) return;
        const token = getToken();
        try {
            await fetch(`${API_URL}/users/${id}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            fetchUsers();
        } catch (err) {
            console.error(err);
        }
    };

    const cancelEdit = () => {
        setForm({ username: '', password: '', role: 'CASHIER' });
        setEditingId(null);
    };

    return (
        <div className="p-8 bg-gray-100 min-h-screen">
            <div className="max-w-4xl mx-auto">
                <h1 className="text-3xl font-bold mb-8 text-gray-800">User Management</h1>

                <div className="bg-white p-6 rounded-xl shadow-sm mb-8">
                    <div className="flex justify-between items-center mb-4">
                        <h2 className="text-xl font-semibold text-gray-700">{editingId ? 'Edit User' : 'Add New User'}</h2>
                        {editingId && (
                            <button onClick={cancelEdit} className="text-gray-500 hover:text-gray-700 flex items-center gap-1 text-sm">
                                <X size={16} /> Cancel Edit
                            </button>
                        )}
                    </div>
                    <form onSubmit={handleSubmit} className="flex gap-4 items-end flex-wrap">
                        <div className="flex-1 min-w-[200px]">
                            <label className="block text-sm font-medium mb-1 text-gray-600">Username</label>
                            <input
                                required
                                className="w-full border p-2 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                                value={form.username}
                                onChange={e => setForm({ ...form, username: e.target.value })}
                                placeholder="Username"
                            />
                        </div>
                        <div className="flex-1 min-w-[200px]">
                            <label className="block text-sm font-medium mb-1 text-gray-600">
                                {editingId ? 'New Password (Optional)' : 'Password'}
                            </label>
                            <input
                                type="password"
                                required={!editingId}
                                className="w-full border p-2 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                                value={form.password}
                                onChange={e => setForm({ ...form, password: e.target.value })}
                                placeholder="******"
                            />
                        </div>
                        <div className="w-40">
                            <label className="block text-sm font-medium mb-1 text-gray-600">Role</label>
                            <select
                                className="w-full border p-2 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-white"
                                value={form.role}
                                onChange={e => setForm({ ...form, role: e.target.value })}
                            >
                                <option value="CASHIER">Cashier</option>
                                <option value="ADMIN">Admin</option>
                            </select>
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
                                <th className="p-4 font-semibold text-gray-600">Username</th>
                                <th className="p-4 font-semibold text-gray-600">Role</th>
                                <th className="p-4 font-semibold text-gray-600">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {users.map((user: any) => (
                                <tr key={user.id} className="hover:bg-gray-50">
                                    <td className="p-4 font-medium text-gray-800 flex items-center gap-2">
                                        <div className="bg-blue-100 p-2 rounded-full text-blue-600">
                                            <User size={16} />
                                        </div>
                                        {user.username}
                                    </td>
                                    <td className="p-4">
                                        <span className={`px-2 py-1 rounded text-xs font-semibold ${user.role === 'ADMIN' ? 'bg-purple-100 text-purple-800' : 'bg-green-100 text-green-800'}`}>
                                            {user.role}
                                        </span>
                                    </td>
                                    <td className="p-4 flex gap-2">
                                        <button
                                            onClick={() => handleEdit(user)}
                                            className="p-2 text-orange-500 hover:bg-orange-50 rounded-lg transition-colors"
                                            title="Edit"
                                        >
                                            <Edit2 size={18} />
                                        </button>
                                        <button
                                            onClick={() => handleDelete(user.id)}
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
