import type { Product } from '@/types/api';

export interface CartItem {
    product: Product;
    qty: number;
}

/** Baris keranjang dengan data produk terbaru dari server. */
export interface CartLine extends CartItem {
    /** Masalah yang membuat checkout akan ditolak; null bila tidak ada. */
    warning: string | null;
}

/** Stok hanya membatasi produk yang dilacak. */
export const maxQty = (product: Product) => (product.trackStock ? product.stock : Infinity);

export function toLines(cart: CartItem[], products: Product[]): CartLine[] {
    return cart.map(({ product, qty }) => {
        const latest = products.find(({ id }) => id === product.id);
        if (!latest) return { product, qty, warning: 'Produk sudah tidak tersedia' };
        const warning = qty > maxQty(latest) ? `Stok tersisa ${latest.stock}` : null;
        return { product: latest, qty, warning };
    });
}

export function addItem(cart: CartItem[], product: Product): CartItem[] {
    const existing = cart.find((item) => item.product.id === product.id);
    if ((existing?.qty ?? 0) >= maxQty(product)) return cart;
    if (!existing) return [...cart, { product, qty: 1 }];
    return cart.map((item) => (item === existing ? { product, qty: item.qty + 1 } : item));
}

/** Jumlah 1 dikurangi lagi berarti produk dikeluarkan dari keranjang. */
export const removeOne = (cart: CartItem[], productId: number): CartItem[] =>
    cart
        .map((item) => (item.product.id === productId ? { ...item, qty: item.qty - 1 } : item))
        .filter((item) => item.qty > 0);
