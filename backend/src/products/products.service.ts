import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Product } from '@prisma/client';

@Injectable()
export class ProductsService {
    constructor(private prisma: PrismaService) { }

    async create(data: { name: string; price: number; stock: number; category?: string; image?: string }): Promise<Product> {
        return this.prisma.product.create({ data });
    }

    async findAll(): Promise<Product[]> {
        return this.prisma.product.findMany({ orderBy: { createdAt: 'desc' } });
    }

    async findOne(id: number): Promise<Product | null> {
        return this.prisma.product.findUnique({ where: { id } });
    }

    async update(id: number, data: Partial<{ name: string; price: number; stock: number; category: string; image: string }>): Promise<Product> {
        return this.prisma.product.update({ where: { id }, data });
    }

    async remove(id: number): Promise<Product> {
        return this.prisma.product.delete({ where: { id } });
    }
}
