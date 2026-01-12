'use client';
import { Home, Package, LogOut, User, ClipboardList } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { logout, getUser } from '../utils/auth';
import { useState, useEffect } from 'react';

export default function Sidebar() {
    const pathname = usePathname();
    const [user, setUser] = useState<any>(null);

    useEffect(() => {
        setUser(getUser());
    }, []);

    if (pathname === '/login') return null;

    return (
        <div className="w-64 bg-slate-900 min-h-screen text-white flex flex-col fixed left-0 top-0">
            <div className="p-6 border-b border-slate-700">
                <h1 className="text-2xl font-bold bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
                    Warung POS
                </h1>
                {user && (
                    <div className="mt-4 flex items-center gap-3 bg-slate-800 p-3 rounded-lg">
                        <div className="bg-blue-600 p-2 rounded-full">
                            <User size={16} />
                        </div>
                        <div>
                            <p className="text-sm font-semibold">{user.username}</p>
                            <p className="text-xs text-slate-400">{user.role}</p>
                        </div>
                    </div>
                )}
            </div>

            <nav className="flex-1 p-4 space-y-2">
                <Link href="/" className={`flex items-center gap-3 p-3 rounded-lg transition-colors ${pathname === '/' ? 'bg-blue-600' : 'hover:bg-slate-800'}`}>
                    <Home size={20} />
                    <span>POS / Kasir</span>
                </Link>

                <Link href="/transactions" className={`flex items-center gap-3 p-3 rounded-lg transition-colors ${pathname === '/transactions' ? 'bg-blue-600' : 'hover:bg-slate-800'}`}>
                    <ClipboardList size={20} />
                    <span>History Transaksi</span>
                </Link>

                {user?.role === 'ADMIN' && (
                    <>
                        <Link href="/products" className={`flex items-center gap-3 p-3 rounded-lg transition-colors ${pathname === '/products' ? 'bg-blue-600' : 'hover:bg-slate-800'}`}>
                            <Package size={20} />
                            <span>Inventory</span>
                        </Link>
                        <Link href="/users" className={`flex items-center gap-3 p-3 rounded-lg transition-colors ${pathname === '/users' ? 'bg-blue-600' : 'hover:bg-slate-800'}`}>
                            <User size={20} />
                            <span>Users</span>
                        </Link>
                    </>
                )}
            </nav>

            <div className="p-4 border-t border-slate-700">
                <button
                    onClick={logout}
                    className="flex w-full items-center gap-3 p-3 rounded-lg hover:bg-red-500/10 text-red-400 hover:text-red-300 transition-colors"
                >
                    <LogOut size={20} />
                    <span>Logout</span>
                </button>
            </div>
        </div>
    );
}
