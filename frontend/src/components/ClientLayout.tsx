'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { getToken } from '../utils/auth';
import Sidebar from './Sidebar';

export default function ClientLayout({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const router = useRouter();
    const [authorized, setAuthorized] = useState(false);

    useEffect(() => {
        const token = getToken();
        if (!token && pathname !== '/login') {
            router.push('/login');
        } else {
            setAuthorized(true);
        }
    }, [pathname, router]);

    if (!authorized && pathname !== '/login') {
        return <div className="min-h-screen flex items-center justify-center">Loading...</div>;
    }

    const isLoginPage = pathname === '/login';

    return (
        <div className="flex">
            {!isLoginPage && <Sidebar />}
            <main className={`flex-1 min-h-screen bg-gray-100 ${!isLoginPage ? 'ml-64' : ''}`}>
                {children}
            </main>
        </div>
    );
}
