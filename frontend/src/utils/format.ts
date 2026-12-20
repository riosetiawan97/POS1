export const formatNumber = (value: number) =>
    value.toLocaleString('id-ID', { maximumFractionDigits: 2 });

export const formatRupiah = (value: number) => `Rp ${formatNumber(value)}`;

export const formatDateTime = (iso: string) => new Date(iso).toLocaleString('id-ID');

/**
 * Membaca angka gaya Indonesia: "18000", "18.000", "1.500,50".
 * null bila bukan angka, termasuk "18.5" yang artinya meragukan.
 */
export function parseNumber(text: string): number | null {
    const trimmed = text.trim();
    if (!/^(\d+|\d{1,3}(\.\d{3})+)(,\d{1,2})?$/.test(trimmed)) return null;
    return Number(trimmed.replace(/\./g, '').replace(',', '.'));
}

export const PRICE_HINT = 'Harga tidak valid. Contoh: 18000 atau 18.000';
