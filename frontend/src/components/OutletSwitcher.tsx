import { Store } from 'lucide-react';
import { ALL_OUTLETS, setActiveOutlet, type Session } from '@/utils/auth';

interface Props {
    session: Session;
    /** Menawarkan "Semua cabang" (hanya halaman Riwayat). */
    allowAll: boolean;
}

export default function OutletSwitcher({ session, allowAll }: Props) {
    const { user, outlets, activeOutlet } = session;

    if (user.role !== 'OWNER') {
        return (
            <p className="mt-4 flex items-center gap-2 text-sm text-slate-300">
                <Store size={16} className="shrink-0" />
                {outlets[0].name}
            </p>
        );
    }

    return (
        <div className="mt-4">
            <label htmlFor="outlet-switcher" className="block text-xs text-slate-400 mb-1">
                Cabang aktif
            </label>
            <select
                id="outlet-switcher"
                value={activeOutlet}
                onChange={(e) => setActiveOutlet(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 text-white text-sm p-2 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
            >
                {allowAll && <option value={ALL_OUTLETS}>Semua cabang</option>}
                {outlets.map((outlet) => (
                    <option key={outlet.id} value={outlet.id}>{outlet.name}</option>
                ))}
            </select>
        </div>
    );
}
