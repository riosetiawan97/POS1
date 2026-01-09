import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class TransactionsService {
    constructor(private prisma: PrismaService) { }

    async create(data: { items: { productId: number; quantity: number }[]; paymentMethod: string }) {
        const { items, paymentMethod } = data;

        // Use interactive transaction to ensure stock is checked and updated atomically
        return this.prisma.$transaction(async (tx) => {
            let totalAmount = 0;
            const transactionItems: { productId: number; quantity: number; price: number }[] = [];

            for (const item of items) {
                const product = await tx.product.findUnique({ where: { id: item.productId } });
                if (!product) {
                    throw new BadRequestException(`Product with ID ${item.productId} not found`);
                }
                if (product.stock < item.quantity) {
                    throw new BadRequestException(`Insufficient stock for product ${product.name}`);
                }

                const price = product.price; // Price at time of transaction
                totalAmount += price * item.quantity;

                transactionItems.push({
                    productId: item.productId,
                    quantity: item.quantity,
                    price: price,
                });

                // Decrement stock
                await tx.product.update({
                    where: { id: item.productId },
                    data: { stock: product.stock - item.quantity },
                });
            }

            // Create transaction record
            return tx.transaction.create({
                data: {
                    totalAmount,
                    paymentMethod,
                    items: {
                        create: transactionItems,
                    },
                },
                include: { items: { include: { product: true } } },
            });
        });
    }

    async findAll() {
        return this.prisma.transaction.findMany({
            include: { items: { include: { product: true } } },
            orderBy: { createdAt: 'desc' },
        });
    }
}
