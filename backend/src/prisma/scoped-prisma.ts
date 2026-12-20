import { UnauthorizedException } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { TenantContext } from '../tenant/tenant-context';

/*
 * Prisma client yang dikunci ke usaha (businessId) di TenantContext.
 *
 * Yang dijaga (baca, ubah, hapus, hitung):
 * - Outlet, User, Product, Transaction lewat kolom `businessId`, yang selalu
 *   dari konteks; kiriman pemanggil ditimpa/diabaikan.
 * - OutletProduct & ProductImage lewat `product.businessId`, TransactionItem
 *   lewat `transaction.businessId`. Induknya tidak bisa diganti lewat update.
 * Apa pun yang tidak dikenal di sini ditolak, bukan diteruskan.
 *
 * Yang TIDAK dijaga, jadi tanggung jawab pemanggil:
 * - Create model anak, foreign key di `data` (mis. `outletId`, `userId`,
 *   `productId`), dan nested write pada relasi. Validasi dulu setiap induk
 *   lewat query scoped, mis. `scoped.outlet.findUnique({ where: { id } })`.
 * - Relasi yang dibaca lewat `include`/`select` tidak disaring. Foreign key
 *   yang lolos tanpa validasi akan membocorkan data usaha lain saat dibaca.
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

type ChildModel = {
  /** Relasi ke induk yang punya businessId. */
  parent: string;
  /** Kolom & relasi induk yang tidak boleh diubah lewat update. */
  locked: readonly string[];
};

const CHILD_MODELS: ReadonlyMap<string, ChildModel> = new Map<
  Prisma.ModelName,
  ChildModel
>([
  [
    'OutletProduct',
    {
      parent: 'product',
      locked: ['outletId', 'outlet', 'productId', 'product'],
    },
  ],
  ['ProductImage', { parent: 'product', locked: ['productId', 'product'] }],
  [
    'TransactionItem',
    {
      parent: 'transaction',
      locked: ['transactionId', 'transaction', 'productId', 'product'],
    },
  ],
]);

type Row = Record<string, unknown>;
type QueryArgs = { where?: Row; data?: Row | Row[] };

/** Cara satu model dikunci ke usaha di konteks. */
type Scope = {
  where: (where: Row | undefined) => Row;
  create: (row: Row) => Row;
  update: (data: Row) => Row;
};

function businessScope(businessId: number): Scope {
  const withoutBusiness = (data: Row): Row => {
    const rest = { ...data };
    delete rest.businessId;
    if (rest.business !== undefined) {
      throw new Error(
        'prisma.scoped: relasi `business` tidak boleh ditulis; businessId diisi dari konteks',
      );
    }
    return rest;
  };
  return {
    where: (where) => ({ ...where, businessId }),
    create: (row) => ({ ...withoutBusiness(row), businessId }),
    update: withoutBusiness,
  };
}

function childScope({ parent, locked }: ChildModel, businessId: number): Scope {
  return {
    // Di dalam AND, supaya filter pemanggil di relasi yang sama tetap berlaku.
    where: (where) => ({
      ...where,
      AND: [...[where?.AND ?? []].flat(), { [parent]: { businessId } }],
    }),
    create: (row) => row,
    update: (data) => {
      const key = locked.find((name) => data[name] !== undefined);
      if (key) {
        throw new Error(`prisma.scoped: \`${key}\` tidak boleh diubah`);
      }
      return data;
    },
  };
}

function scopeFor(model: string, businessId: number): Scope {
  if (SCOPED_MODELS.has(model)) {
    return businessScope(businessId);
  }
  const child = CHILD_MODELS.get(model);
  if (child) {
    return childScope(child, businessId);
  }
  throw new Error(
    `prisma.scoped: model ${model} tidak tersedia di client ter-scope`,
  );
}

function scopeArgs(
  scope: Scope,
  operation: string,
  args: QueryArgs,
): QueryArgs {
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
      return { ...args, where: scope.where(args.where) };
    case 'update':
    case 'updateMany':
      return {
        ...args,
        where: scope.where(args.where),
        data: scope.update(args.data as Row),
      };
    case 'create':
    case 'createMany':
    case 'createManyAndReturn':
      return {
        ...args,
        data: Array.isArray(args.data)
          ? args.data.map(scope.create)
          : scope.create(args.data as Row),
      };
    default:
      // Termasuk `upsert`: pakai findFirst lalu create/update.
      throw new Error(`prisma.scoped: operasi ${operation} tidak didukung`);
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
        const scope = scopeFor(model, businessId);
        return query(
          scopeArgs(scope, operation, (args ?? {}) as QueryArgs),
        ) as Promise<unknown>;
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
export type ScopedTransaction = ScopedModels & {
  outletProduct: Omit<PrismaClient['outletProduct'], 'upsert'>;
  transactionItem: Omit<PrismaClient['transactionItem'], 'upsert'>;
  productImage: Omit<PrismaClient['productImage'], 'upsert'>;
};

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
