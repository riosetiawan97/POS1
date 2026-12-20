import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ScopedTransaction } from '../prisma/scoped-prisma';
import { TenantContext } from '../tenant/tenant-context';
import {
  CreateProductDto,
  UpdateOutletProductDto,
  UpdateProductDto,
} from './dto/product.dto';
import { removeImages, withSavedImages } from './product-images';

/** Batas atas kolom Int di PostgreSQL. */
const MAX_ID = 2147483647;

/** Field produk, dengan baris OutletProduct milik satu cabang saja. */
const productFields = (outletId: number | null) =>
  ({
    id: true,
    name: true,
    category: true,
    price: true,
    trackStock: true,
    images: { select: { id: true, url: true }, orderBy: { id: 'asc' } },
    outletProducts: {
      where: { outletId: outletId ?? -1 },
      select: { price: true, stock: true },
    },
  }) satisfies Prisma.ProductSelect;

type ProductRow = Prisma.ProductGetPayload<{
  select: ReturnType<typeof productFields>;
}>;

/** Tanpa baris cabang (atau tanpa cabang aktif): harga default, stok 0. */
function toItem({ outletProducts, ...product }: ProductRow) {
  const atOutlet = outletProducts.at(0);
  const defaultPrice = Number(product.price);
  const priceOverride = atOutlet?.price == null ? null : Number(atOutlet.price);
  return {
    id: product.id,
    name: product.name,
    category: product.category,
    price: priceOverride ?? defaultPrice,
    defaultPrice,
    priceOverride,
    stock: atOutlet?.stock ?? 0,
    trackStock: product.trackStock,
    images: product.images,
  };
}

const isPrismaError = (e: unknown, ...codes: string[]) =>
  e instanceof Prisma.PrismaClientKnownRequestError && codes.includes(e.code);

const notFound = () => new NotFoundException('Produk tidak ditemukan');

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: TenantContext,
  ) {}

  async findAll() {
    const products = await this.prisma.scoped.product.findMany({
      select: productFields(this.tenant.requireOutlet()),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return products.map(toItem);
  }

  findOne(id: number) {
    this.tenant.requireOutlet();
    return this.readItem(this.prisma.scoped, id);
  }

  /** Produk baru langsung punya baris stok (0) & harga default di semua cabang. */
  async create(dto: CreateProductDto, files: Express.Multer.File[] = []) {
    await this.assertNameFree(dto.name);
    return withSavedImages(files, (urls) =>
      this.prisma.scoped.$transaction(async (tx) => {
        const { id } = await tx.product.create({
          data: {
            name: dto.name,
            category: dto.category,
            price: dto.price,
            trackStock: dto.trackStock,
          },
          select: { id: true },
        });
        const outlets = await tx.outlet.findMany({ select: { id: true } });
        await tx.outletProduct.createMany({
          data: outlets.map((outlet) => ({
            outletId: outlet.id,
            productId: id,
            stock: 0,
          })),
        });
        await this.addImages(tx, id, urls);
        // Dibaca di dalam transaksi: kegagalan setelah commit akan membuat
        // withSavedImages menghapus file milik produk yang sudah tersimpan.
        return this.readItem(tx, id);
      }),
    );
  }

  /** Gambar baru ditambahkan ke gambar yang sudah ada. */
  async update(
    id: number,
    dto: UpdateProductDto,
    files: Express.Multer.File[] = [],
  ) {
    await this.assertExists(id);
    if (dto.name !== undefined) {
      await this.assertNameFree(dto.name, id);
    }
    try {
      return await withSavedImages(files, (urls) =>
        this.prisma.scoped.$transaction(async (tx) => {
          await tx.product.update({
            where: { id },
            data: {
              name: dto.name,
              category: dto.category,
              price: dto.price,
              trackStock: dto.trackStock,
            },
            select: { id: true },
          });
          await this.addImages(tx, id, urls);
          return this.readItem(tx, id);
        }),
      );
    } catch (e) {
      // Produk dihapus request lain setelah dicek.
      throw isPrismaError(e, 'P2025', 'P2003') ? notFound() : e;
    }
  }

  /** Stok & harga khusus di cabang aktif. */
  async updateOutlet(id: number, dto: UpdateOutletProductDto) {
    const outletId = this.tenant.requireOutlet();
    if (dto.stock === undefined && dto.price === undefined) {
      throw new BadRequestException('Isi stok atau harga yang akan diubah');
    }
    await this.assertExists(id);

    const { outletProduct } = this.prisma.scoped;
    const data = { stock: dto.stock, price: dto.price };
    const updateRow = () =>
      outletProduct.updateMany({ where: { outletId, productId: id }, data });
    if ((await updateRow()).count === 0) {
      await this.assertOwnOutlet(outletId);
      try {
        await outletProduct.create({
          data: { outletId, productId: id, ...data },
        });
      } catch (e) {
        if (isPrismaError(e, 'P2003')) {
          throw notFound(); // produk dihapus request lain setelah dicek
        }
        if (!isPrismaError(e, 'P2002')) {
          throw e;
        }
        await updateRow(); // barisnya baru saja dibuat request lain
      }
    }
    return this.readItem(this.prisma.scoped, id);
  }

  async remove(id: number) {
    await this.assertExists(id);
    let images: { url: string }[];
    try {
      // Baris cabang & gambar ikut terhapus. Yang menolak produk terjual adalah
      // foreign key TransactionItem, jadi checkout yang bersamaan pun aman.
      ({ images } = await this.prisma.scoped.product.delete({
        where: { id },
        select: { images: { select: { url: true } } },
      }));
    } catch (e) {
      // Kode error-nya tidak bisa diandalkan: di PostgreSQL 18 pelanggaran ini
      // (23001) tidak dikenali Prisma 5 sebagai P2003.
      if (await this.isSold(id)) {
        throw new ConflictException(
          'Produk sudah dipakai di transaksi, tidak bisa dihapus',
        );
      }
      throw isPrismaError(e, 'P2025') ? notFound() : e;
    }
    await removeImages(images.map((image) => image.url));
    return { id };
  }

  private async readItem(db: ScopedTransaction, id: number) {
    const product =
      id <= MAX_ID
        ? await db.product.findUnique({
            where: { id },
            select: productFields(this.tenant.get().outletId),
          })
        : null;
    if (!product) {
      throw notFound();
    }
    return toItem(product);
  }

  private async addImages(tx: ScopedTransaction, id: number, urls: string[]) {
    if (urls.length > 0) {
      await tx.productImage.createMany({
        data: urls.map((url) => ({ url, productId: id })),
      });
    }
  }

  private async assertExists(id: number) {
    const count =
      id <= MAX_ID
        ? await this.prisma.scoped.product.count({ where: { id } })
        : 0;
    if (count === 0) {
      throw notFound();
    }
  }

  private async isSold(id: number) {
    const where = { productId: id };
    return (await this.prisma.scoped.transactionItem.count({ where })) > 0;
  }

  private async assertOwnOutlet(id: number) {
    if ((await this.prisma.scoped.outlet.count({ where: { id } })) === 0) {
      throw new NotFoundException('Cabang tidak ditemukan');
    }
  }

  private async assertNameFree(name: string, exceptId?: number) {
    const used = await this.prisma.scoped.product.findFirst({
      where: { name, id: { not: exceptId } },
      select: { id: true },
    });
    if (used) {
      throw new ConflictException('Nama produk sudah dipakai');
    }
  }
}
