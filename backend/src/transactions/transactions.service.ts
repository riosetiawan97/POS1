import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { MAX_ID } from '../common/id';
import { PrismaService } from '../prisma/prisma.service';
import { ScopedTransaction } from '../prisma/scoped-prisma';
import { TenantContext } from '../tenant/tenant-context';
import {
  CreateTransactionDto,
  TransactionLineDto,
} from './dto/create-transaction.dto';

/** Batas kolom Decimal(14,2) di PostgreSQL. */
const MAX_TOTAL = '999999999999.99';

/** Checkout bersamaan untuk produk yang sama saling menunggu giliran. */
const CHECKOUT_LIMITS = { maxWait: 10_000, timeout: 20_000 };

const transactionFields = {
  id: true,
  totalAmount: true,
  paymentMethod: true,
  createdAt: true,
  outlet: { select: { id: true, name: true } },
  user: { select: { id: true, username: true, fullName: true } },
  items: {
    select: {
      id: true,
      productId: true,
      quantity: true,
      price: true,
      product: { select: { name: true } },
    },
    orderBy: { id: 'asc' },
  },
} satisfies Prisma.TransactionSelect;

type TransactionRow = Prisma.TransactionGetPayload<{
  select: typeof transactionFields;
}>;

const toResponse = (row: TransactionRow) => ({
  ...row,
  totalAmount: Number(row.totalAmount),
  items: row.items.map((item) => ({ ...item, price: Number(item.price) })),
});

/** Satu baris per produk, urut sesuai kemunculan pertama. */
function mergeLines(items: TransactionLineDto[]): TransactionLineDto[] {
  const quantities = new Map<number, number>();
  for (const { productId, quantity } of items) {
    quantities.set(productId, (quantities.get(productId) ?? 0) + quantity);
  }
  return [...quantities].map(([productId, quantity]) => ({
    productId,
    quantity,
  }));
}

const productNotFound = () => new BadRequestException('Produk tidak ditemukan');

const isMissingProduct = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError &&
  e.code === 'P2003' &&
  String(e.meta?.field_name).includes('productId');

@Injectable()
export class TransactionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: TenantContext,
  ) {}

  /** Stok dan transaksi tersimpan bersama, atau tidak sama sekali. */
  async create(dto: CreateTransactionDto) {
    const outletId = this.tenant.requireOutlet();
    const { userId } = this.tenant.get();
    const lines = mergeLines(dto.items);
    try {
      const row = await this.prisma.scoped.$transaction(async (tx) => {
        const items = await this.priceLines(tx, outletId, lines);
        const totalAmount = items.reduce(
          (sum, { price, quantity }) => sum.plus(price.times(quantity)),
          new Prisma.Decimal(0),
        );
        if (totalAmount.greaterThan(MAX_TOTAL)) {
          throw new BadRequestException('Total transaksi terlalu besar');
        }
        await this.takeStock(tx, outletId, items);
        return tx.transaction.create({
          data: {
            outletId,
            userId,
            totalAmount,
            paymentMethod: dto.paymentMethod,
            items: {
              create: items.map(({ productId, quantity, price }) => ({
                productId,
                quantity,
                price,
              })),
            },
          },
          select: transactionFields,
        });
      }, CHECKOUT_LIMITS);
      return toResponse(row);
    } catch (e) {
      // Produk dihapus request lain setelah dibaca.
      throw isMissingProduct(e) ? productNotFound() : e;
    }
  }

  /** Di cabang aktif; tanpa cabang aktif (hanya owner): semua cabang. */
  async findAll() {
    const { outletId } = this.tenant.get();
    const rows = await this.prisma.scoped.transaction.findMany({
      where: outletId === null ? {} : { outletId },
      select: transactionFields,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return rows.map(toResponse);
  }

  /** Melengkapi tiap baris dengan data produk & harga efektif di cabang. */
  private async priceLines(
    tx: ScopedTransaction,
    outletId: number,
    lines: TransactionLineDto[],
  ) {
    const ids = lines.map((line) => line.productId);
    if (ids.some((id) => id < 1 || id > MAX_ID)) {
      throw productNotFound();
    }
    const products = await tx.product.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        name: true,
        price: true,
        trackStock: true,
        outletProducts: { where: { outletId }, select: { price: true } },
      },
    });
    const byId = new Map(products.map((product) => [product.id, product]));
    return lines.map((line) => {
      const product = byId.get(line.productId);
      if (!product) {
        throw productNotFound();
      }
      return {
        ...line,
        name: product.name,
        trackStock: product.trackStock,
        price: product.outletProducts.at(0)?.price ?? product.price,
      };
    });
  }

  private async takeStock(
    tx: ScopedTransaction,
    outletId: number,
    items: (TransactionLineDto & { name: string; trackStock: boolean })[],
  ) {
    // Selalu urut productId, supaya dua checkout tidak saling mengunci.
    const tracked = items
      .filter((item) => item.trackStock)
      .sort((x, y) => x.productId - y.productId);
    for (const { productId, quantity, name } of tracked) {
      const { count } = await tx.outletProduct.updateMany({
        where: { outletId, productId, stock: { gte: quantity } },
        data: { stock: { decrement: quantity } },
      });
      if (count === 0) {
        throw new BadRequestException(`Stok tidak cukup untuk ${name}`);
      }
    }
  }
}
