import { UnauthorizedException } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { TenantContext } from '../tenant/tenant-context';

/*
 * Prisma client yang dikunci ke usaha (businessId) di TenantContext.
 *
 * Yang dijaga: operasi langsung pada Outlet, User, Product, Transaction.
 * `businessId` selalu dari konteks; kiriman pemanggil ditimpa/diabaikan.
 * Apa pun yang tidak dikenal di sini ditolak, bukan diteruskan.
 *
 * Yang TIDAK dijaga, jadi tanggung jawab pemanggil:
 * - Model anak (OutletProduct, TransactionItem, ProductImage) tidak punya
 *   businessId dan diteruskan apa adanya.
 * - Nested write / relasi (`connect`, `create`, `update` di dalam `data`) dan
 *   foreign key di `data` (mis. `outletId`, `userId`, `productId`).
 * Untuk keduanya: pastikan dulu induknya milik usaha ini lewat query scoped,
 * mis. `scoped.product.findUnique({ where: { id } })`, atau saring lewat relasi
 * (`where: { product: { businessId } }`).
 *
 * Query mentah ($queryRaw, $executeRaw, dst.) diblokir karena tidak bisa
 * disaring. Konteks dibaca saat query di-await, bukan saat dibuat.
 */

const SCOPED_MODELS: ReadonlySet<string> = new Set<Prisma.ModelName>([
  'Outlet',
  'User',
  'Product',
  'Transaction',
]);

const CHILD_MODELS: ReadonlySet<string> = new Set<Prisma.ModelName>([
  'OutletProduct',
  'TransactionItem',
  'ProductImage',
]);

type Row = Record<string, unknown>;
type QueryArgs = { where?: Row; data?: Row | Row[] };

/** Buang businessId dari data pemanggil; tolak jalur lewat relasi `business`. */
function withoutBusiness(data: Row): Row {
  const rest = { ...data };
  delete rest.businessId;
  if (rest.business !== undefined) {
    throw new Error(
      'prisma.scoped: relasi `business` tidak boleh ditulis; businessId diisi dari konteks',
    );
  }
  return rest;
}

function scopeArgs(
  model: string,
  operation: string,
  args: QueryArgs,
  businessId: number,
): QueryArgs {
  const where = { ...args.where, businessId };
  const fill = (row: Row) => ({ ...withoutBusiness(row), businessId });

  switch (operation) {
    case 'findUnique':
    case 'findUniqueOrThrow':
    case 'findFirst':
    case 'findFirstOrThrow':
    case 'findMany':
    case 'count':
    case 'aggregate':
    case 'groupBy':
    case 'delete':
    case 'deleteMany':
      return { ...args, where };
    case 'update':
    case 'updateMany':
      return { ...args, where, data: withoutBusiness(args.data as Row) };
    case 'create':
    case 'createMany':
    case 'createManyAndReturn':
      return {
        ...args,
        data: Array.isArray(args.data)
          ? args.data.map(fill)
          : fill(args.data as Row),
      };
    default:
      // Termasuk `upsert`: pakai findFirst lalu create/update.
      throw new Error(
        `prisma.scoped: operasi ${model}.${operation} tidak didukung`,
      );
  }
}

export function createScopedPrisma(
  prisma: PrismaClient,
  tenant: TenantContext,
): ScopedPrisma {
  const scoped = prisma.$extends({
    name: 'tenant-scope',
    query: {
      async $allOperations({ model, operation, args, query }) {
        if (!model) {
          throw new Error(`prisma.scoped: ${operation} diblokir`);
        }
        const { businessId } = tenant.get();
        // Prisma mengabaikan filter `undefined`, yang berarti semua data terbuka.
        if (!Number.isInteger(businessId)) {
          throw new UnauthorizedException();
        }
        if (SCOPED_MODELS.has(model)) {
          return query(
            scopeArgs(model, operation, (args ?? {}) as QueryArgs, businessId),
          ) as Promise<unknown>;
        }
        if (CHILD_MODELS.has(model)) {
          return query(args) as Promise<unknown>;
        }
        throw new Error(
          `prisma.scoped: model ${model} tidak tersedia di client ter-scope`,
        );
      },
    },
  });
  return scoped as unknown as ScopedPrisma;
}

// --- Tipe: sama dengan PrismaClient, tetapi `create*` tanpa businessId dan
// tanpa operasi yang diblokir di atas.

type ScopedDelegate<Delegate, CreateInput> = Omit<
  Delegate,
  'create' | 'createMany' | 'createManyAndReturn' | 'upsert'
> & {
  create<T extends CreateArgs<Delegate, 'create', CreateInput>>(
    args: Prisma.Exact<T, CreateArgs<Delegate, 'create', CreateInput>>,
  ): Prisma.PrismaPromise<Prisma.Result<Delegate, T, 'create'>>;
  createMany(
    args: CreateArgs<Delegate, 'createMany', CreateInput | CreateInput[]>,
  ): Prisma.PrismaPromise<Prisma.BatchPayload>;
  createManyAndReturn<
    T extends CreateArgs<
      Delegate,
      'createManyAndReturn',
      CreateInput | CreateInput[]
    >,
  >(
    args: T,
  ): Prisma.PrismaPromise<Prisma.Result<Delegate, T, 'createManyAndReturn'>>;
};

type CreateArgs<
  Delegate,
  Operation extends 'create' | 'createMany' | 'createManyAndReturn',
  Data,
> = Omit<Prisma.Args<Delegate, Operation>, 'data'> & { data: Data };

type NoBusiness<T> = Omit<T, 'businessId'>;

type ScopedModels = {
  outlet: ScopedDelegate<
    PrismaClient['outlet'],
    NoBusiness<Prisma.OutletUncheckedCreateInput>
  >;
  user: ScopedDelegate<
    PrismaClient['user'],
    NoBusiness<Prisma.UserUncheckedCreateInput>
  >;
  product: ScopedDelegate<
    PrismaClient['product'],
    NoBusiness<Prisma.ProductUncheckedCreateInput>
  >;
  transaction: ScopedDelegate<
    PrismaClient['transaction'],
    NoBusiness<Prisma.TransactionUncheckedCreateInput>
  >;
};

/** Tipe `tx` di dalam `scoped.$transaction(async (tx) => ...)`. */
export type ScopedTransaction = ScopedModels &
  Pick<PrismaClient, 'outletProduct' | 'transactionItem' | 'productImage'>;

type TransactionOptions = {
  maxWait?: number;
  timeout?: number;
  isolationLevel?: Prisma.TransactionIsolationLevel;
};

export type ScopedPrisma = ScopedTransaction & {
  $transaction<P extends Prisma.PrismaPromise<any>[]>(
    queries: [...P],
    options?: Pick<TransactionOptions, 'isolationLevel'>,
  ): Promise<{ [K in keyof P]: Awaited<P[K]> }>;
  $transaction<R>(
    fn: (tx: ScopedTransaction) => Promise<R>,
    options?: TransactionOptions,
  ): Promise<R>;
};
