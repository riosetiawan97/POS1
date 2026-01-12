import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Product } from '@prisma/client';

@Injectable()
export class ProductsService {
    constructor(private prisma: PrismaService) { }

    async create(data: any, files?: Array<Express.Multer.File>) {
        // Check for duplicate name
        const existing = await this.prisma.product.findFirst({
            where: { name: data.name }
        });
        if (existing) {
            throw new BadRequestException('Product Name already exists');
        }

        const { images, ...productData } = data; // Remove images text field if present

        let imageConnectData: { url: string }[] = [];
        if (files && files.length > 0) {
            imageConnectData = files.map(file => ({ url: `/uploads/${file.filename}` }));
        }

        // Use the first image as the main image fallback
        const mainImage = imageConnectData.length > 0 ? imageConnectData[0].url : (data.image || null);

        return this.prisma.product.create({
            data: {
                ...productData,
                price: Number(productData.price),
                stock: Number(productData.stock),
                image: mainImage,
                images: {
                    create: imageConnectData
                }
            },
            include: { images: true }
        });
    }

    async findAll(): Promise<Product[]> {
        return this.prisma.product.findMany({
            orderBy: { createdAt: 'desc' },
            include: { images: true }
        });
    }

    async findOne(id: number): Promise<Product | null> {
        return this.prisma.product.findUnique({
            where: { id },
            include: { images: true }
        });
    }

    async update(id: number, data: any, files?: Array<Express.Multer.File>): Promise<Product> {
        // Check for duplicate name if name is being updated
        if (data.name) {
            const existing = await this.prisma.product.findFirst({ where: { name: data.name } });
            if (existing && existing.id !== id) {
                throw new BadRequestException('Product with this name already exists');
            }
        }

        const { images, ...productData } = data; // Remove images text field if present

        let imageConnectData: { url: string }[] = [];
        if (files && files.length > 0) {
            imageConnectData = files.map(file => ({ url: `/uploads/${file.filename}` }));
        }

        const updateData: any = { ...productData };

        if (productData.price !== undefined) {
            updateData.price = Number(productData.price);
        }
        if (productData.stock !== undefined) {
            updateData.stock = Number(productData.stock);
        }

        // If new files are provided, create new image records
        if (imageConnectData.length > 0) {
            updateData.images = {
                create: imageConnectData
            };
            // Optionally, update the main image if new images are uploaded
            if (!updateData.image) { // Only if image field is not explicitly set in data
                updateData.image = imageConnectData[0].url;
            }
        }

        return this.prisma.product.update({
            where: { id },
            data: updateData,
            include: { images: true }
        });
    }

    async remove(id: number): Promise<Product> {
        return this.prisma.product.delete({ where: { id } });
    }
}
