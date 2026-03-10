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
        // Allow unauthenticated access to /login and /register
        const isPublicRoute = pathname === '/login' || pathname === '/register';

        if (!token && !isPublicRoute) {
            router.push('/login');
        } else {
            setAuthorized(true);
        }
    }, [pathname, router]);

    const isPublicRoute = pathname === '/login' || pathname === '/register';

    if (!authorized && !isPublicRoute) {
        return <div className="min-h-screen flex items-center justify-center">Loading...</div>;
    }

    return (
        <div className="flex">
            {!isPublicRoute && <Sidebar />}
            <main className={`flex-1 min-h-screen bg-gray-100 ${!isPublicRoute ? 'ml-64' : ''}`}>
                {children}
            </main>
        </div>
    );
}
