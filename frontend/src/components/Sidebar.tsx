import { ClipboardList, Home, LogOut, Package, Store, User, Users } from 'lucide-react';
import Link from 'next/link';
import { logout, type Session } from '@/utils/auth';
import OutletSwitcher from './OutletSwitcher';

const MENU = [
    { href: '/', label: 'Kasir', icon: Home, ownerOnly: false },
    { href: '/transactions', label: 'Riwayat Transaksi', icon: ClipboardList, ownerOnly: false },
    { href: '/products', label: 'Inventaris', icon: Package, ownerOnly: true },
    { href: '/outlets', label: 'Cabang', icon: Store, ownerOnly: true },
    { href: '/users', label: 'Pengguna', icon: Users, ownerOnly: true },
];

interface Props {
    session: Session;
    pathname: string;
    allowAllOutlets: boolean;
}

export default function Sidebar({ session, pathname, allowAllOutlets }: Props) {
    const { user } = session;
    const isOwner = user.role === 'OWNER';

    return (
        <div className="w-64 bg-slate-900 h-screen overflow-y-auto text-white flex flex-col fixed left-0 top-0">
            <div className="p-6 border-b border-slate-700">
                <h1 className="text-2xl font-bold bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
                    Warung POS
                </h1>
                <p className="mt-1 text-sm text-slate-300 break-words">{user.businessName}</p>
                <div className="mt-4 flex items-center gap-3 bg-slate-800 p-3 rounded-lg">
                    <div className="bg-blue-600 p-2 rounded-full">
                        <User size={16} />
                    </div>
                    <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{user.username}</p>
                        <p className="text-xs text-slate-400">{isOwner ? 'Pemilik' : 'Kasir'}</p>
                    </div>
                </div>
                <OutletSwitcher session={session} allowAll={allowAllOutlets} />
            </div>

            <nav className="flex-1 p-4 space-y-2">
                {MENU.filter((item) => isOwner || !item.ownerOnly).map(({ href, label, icon: Icon }) => (
                    <Link
                        key={href}
                        href={href}
                        className={`flex items-center gap-3 p-3 rounded-lg transition-colors ${pathname === href ? 'bg-blue-600' : 'hover:bg-slate-800'}`}
                    >
                        <Icon size={20} />
                        <span>{label}</span>
                    </Link>
                ))}
            </nav>

            <div className="p-4 border-t border-slate-700">
                <button
                    onClick={logout}
                    className="flex w-full items-center gap-3 p-3 rounded-lg hover:bg-red-500/10 text-red-400 hover:text-red-300 transition-colors"
                >
                    <LogOut size={20} />
                    <span>Keluar</span>
                </button>
            </div>
        </div>
    );
}
