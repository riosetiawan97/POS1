import Image from 'next/image';
import type { Product } from '@/types/api';
import { API_URL } from '@/utils/api';

interface Props {
    product: Product;
    fallback: React.ReactNode;
    className?: string;
}

/** Mengisi elemen induknya, yang harus `relative`. */
export default function ProductImage({ product, fallback, className = '' }: Props) {
    const image = product.images.at(0);
    if (!image) return fallback;
    return (
        <Image
            src={`${API_URL}${image.url}`}
            alt={product.name}
            fill
            unoptimized
            className={`object-cover ${className}`}
        />
    );
}
