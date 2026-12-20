'use client';

import { useState } from 'react';
import type { Notice } from '@/components/Alert';
import Cashier from '@/components/cashier/Cashier';
import { useSession } from '@/utils/auth';

export default function POSPage() {
    const session = useSession();
    // Di sini, bukan di Cashier: hasil checkout tetap tampil walau cabang diganti.
    const [notice, setNotice] = useState<Notice | null>(null);

    const outlet = session?.outlets.find(({ id }) => String(id) === session.activeOutlet);
    if (!session || !outlet) return null;

    return (
        <Cashier
            key={outlet.id} // ganti cabang mengosongkan keranjang
            outlet={outlet}
            isOwner={session.user.role === 'OWNER'}
            notice={notice}
            onNotice={setNotice}
        />
    );
}
