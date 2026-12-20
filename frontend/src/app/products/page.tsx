'use client';

import Inventory from '@/components/products/Inventory';
import { useSession } from '@/utils/auth';

export default function ProductsPage() {
    const session = useSession();
    const outlet = session?.outlets.find(({ id }) => String(id) === session.activeOutlet);
    if (!outlet) return null;

    // key: ganti cabang membuang isian stok & harga yang belum disimpan.
    return <Inventory key={outlet.id} outlet={outlet} />;
}
