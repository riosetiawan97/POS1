/** Kelas Tailwind yang dipakai bersama oleh form dan tabel di halaman kelola. */
export const INPUT =
    'w-full border p-2 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-white text-gray-800 disabled:opacity-50';
export const LABEL = 'block text-sm font-medium mb-1 text-gray-600';

export const submitButton = (editing: boolean) =>
    `px-6 py-2 rounded-lg flex items-center gap-2 transition-colors disabled:opacity-50 text-white ${
        editing ? 'bg-orange-600 hover:bg-orange-700' : 'bg-blue-600 hover:bg-blue-700'
    }`;
