'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { refreshOutlets } from '@/utils/api';
import { ALL_OUTLETS, clearSession, setActiveOutlet, useSession } from '@/utils/auth';
import Sidebar from './Sidebar';

const PUBLIC_ROUTES = ['/login', '/register'];
const OWNER_ROUTES = ['/products', '/users', '/outlets'];
/** Satu-satunya halaman yang bisa menampilkan semua cabang sekaligus. */
const ALL_OUTLETS_ROUTE = '/transactions';

const Loading = () => (
    <div className="min-h-screen flex items-center justify-center text-gray-500">Memuat...</div>
);

export default function ClientLayout({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const router = useRouter();
    const session = useSession();

    const isPublic = PUBLIC_ROUTES.includes(pathname);
    const allowAll = pathname === ALL_OUTLETS_ROUTE;
    const needsLogin = session === null && !isPublic;
    const isForbidden = session?.user.role === 'CASHIER' && OWNER_ROUTES.includes(pathname);
    const needsOneOutlet = session?.activeOutlet === ALL_OUTLETS && !allowAll && !isPublic;
    const firstOutletId = session?.outlets[0].id;
    const token = session?.token;

    useEffect(() => {
        if (needsLogin) {
            clearSession(); // sisa sesi versi lama
            router.replace('/login');
        } else if (isForbidden) {
            router.replace('/');
        }
    }, [needsLogin, isForbidden, router]);

    useEffect(() => {
        if (needsOneOutlet) setActiveOutlet(String(firstOutletId));
    }, [needsOneOutlet, firstOutletId]);

    useEffect(() => {
        if (token && !isPublic) {
            // Bila gagal, daftar yang tersimpan tetap dipakai.
            refreshOutlets().catch(() => undefined);
        }
    }, [token, isPublic]);

    if (isPublic) {
        return <main className="min-h-screen bg-gray-100">{children}</main>;
    }
    if (!session) return <Loading />;

    return (
        <div className="flex">
            <Sidebar session={session} pathname={pathname} allowAllOutlets={allowAll} />
            {/* key: login ulang (mis. dari tab lain) membuang semua state dan data halaman. */}
            <main key={session.token} className="flex-1 min-w-0 min-h-screen bg-gray-100 ml-64">
                {isForbidden || needsOneOutlet ? <Loading /> : children}
            </main>
        </div>
    );
}
