// Bentuk respons backend (lihat backend/src/*/*.service.ts).

export type Role = 'OWNER' | 'CASHIER';

export interface SessionUser {
    id: number;
    username: string;
    fullName: string | null;
    role: Role;
    businessId: number;
    businessName: string;
    outletId: number | null;
}

/** Respons login/register tidak memuat alamat; GET /outlets memuatnya. */
export interface Outlet {
    id: number;
    name: string;
    address?: string | null;
}

export interface AuthResponse {
    access_token: string;
    user: SessionUser;
    outlets: Outlet[];
}

export interface Product {
    id: number;
    name: string;
    category: string;
    /** Harga yang berlaku di cabang aktif. */
    price: number;
    defaultPrice: number;
    /** Harga khusus cabang aktif; null berarti memakai harga default. */
    priceOverride: number | null;
    stock: number;
    trackStock: boolean;
    images: { id: number; url: string }[];
}

export interface TransactionItem {
    id: number;
    productId: number;
    quantity: number;
    price: number;
    product: { name: string };
}

export interface Transaction {
    id: number;
    totalAmount: number;
    paymentMethod: string;
    createdAt: string;
    outlet: { id: number; name: string };
    user: { id: number; username: string; fullName: string | null };
    items: TransactionItem[];
}

export interface User {
    id: number;
    username: string;
    fullName: string | null;
    email: string | null;
    role: Role;
    outletId: number | null;
    outlet: { name: string } | null;
    isActive: boolean;
}
