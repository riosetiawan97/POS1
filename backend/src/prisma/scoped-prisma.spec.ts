import { UnauthorizedException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import { ClsService } from 'nestjs-cls';
import { TenantContext } from '../tenant/tenant-context';
import { PrismaModule } from './prisma.module';
import { PrismaService } from './prisma.service';

describe('PrismaService.scoped', () => {
  let module: TestingModule;
  let prisma: PrismaService;
  let cls: ClsService;
  let tenant: TenantContext;
  let a: Fixture;
  let b: Fixture;

  type Fixture = Awaited<ReturnType<typeof createFixture>>;

  // Semua data uji dibuat lewat client mentah (tanpa saringan).
  async function createFixture(name: string) {
    const business = await prisma.business.create({ data: { name } });
    const businessId = business.id;
    const outlet = await prisma.outlet.create({ data: { businessId, name } });
    const user = await prisma.user.create({
      data: {
        businessId,
        username: `scoped-spec-${name}-${businessId}`,
        password: 'x',
        role: 'OWNER',
      },
    });
    const product = await prisma.product.create({
      data: { businessId, name, price: 1000 },
    });
    const transaction = await prisma.transaction.create({
      data: {
        businessId,
        outletId: outlet.id,
        userId: user.id,
        totalAmount: 1000,
      },
    });
    const outletProduct = await prisma.outletProduct.create({
      data: { outletId: outlet.id, productId: product.id, stock: 5 },
    });
    const image = await prisma.productImage.create({
      data: { productId: product.id, url: name },
    });
    const item = await prisma.transactionItem.create({
      data: {
        transactionId: transaction.id,
        productId: product.id,
        quantity: 1,
        price: 1000,
      },
    });
    return {
      businessId,
      outlet,
      user,
      product,
      transaction,
      outletProduct,
      image,
      item,
    };
  }

  function as<T>(f: Fixture, fn: () => Promise<T>): Promise<T> {
    return cls.run(async () => {
      tenant.set({
        userId: f.user.id,
        businessId: f.businessId,
        role: 'OWNER',
        outletId: null,
      });
      return await fn();
    });
  }

  const rawProduct = (id: number) =>
    prisma.product.findUnique({ where: { id } });

  const notFound = { code: 'P2025' };

  beforeAll(async () => {
    module = await Test.createTestingModule({
      imports: [PrismaModule],
    }).compile();
    // Tes ini menulis & menghapus data: jangan pernah jalan di DB lain.
    const dbName = new URL(process.env.DATABASE_URL ?? '').pathname;
    if (!dbName.endsWith('_test')) {
      throw new Error('Jalankan lewat `npm test` (butuh DB berakhiran _test)');
    }
    await module.init();
    prisma = module.get(PrismaService);
    cls = module.get(ClsService);
    tenant = module.get(TenantContext);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await module?.close();
  });

  beforeEach(async () => {
    a = await createFixture('A');
    b = await createFixture('B');
  });

  afterEach(async () => {
    const where = { businessId: { in: [a.businessId, b.businessId] } };
    await prisma.transactionItem.deleteMany({ where: { transaction: where } });
    await prisma.transaction.deleteMany({ where });
    await prisma.outletProduct.deleteMany({ where: { product: where } });
    await prisma.product.deleteMany({ where });
    await prisma.user.deleteMany({ where });
    await prisma.outlet.deleteMany({ where });
    await prisma.business.deleteMany({ where: { id: where.businessId } });
  });

  describe('baca', () => {
    it('findMany hanya mengembalikan data usaha sendiri di semua model', async () => {
      await as(a, async () => {
        const ids = (rows: { id: number }[]) => rows.map((r) => r.id);
        const { scoped } = prisma;
        expect(ids(await scoped.product.findMany())).toEqual([a.product.id]);
        expect(ids(await scoped.outlet.findMany())).toEqual([a.outlet.id]);
        expect(ids(await scoped.user.findMany())).toEqual([a.user.id]);
        expect(ids(await scoped.transaction.findMany())).toEqual([
          a.transaction.id,
        ]);
      });
    });

    it('findUnique/findFirst tidak menemukan data usaha lain', async () => {
      const where = { id: b.product.id };
      await as(a, async () => {
        const { product } = prisma.scoped;
        expect(await product.findUnique({ where })).toBeNull();
        expect(await product.findFirst({ where })).toBeNull();
        await expect(product.findUniqueOrThrow({ where })).rejects.toThrow(
          Prisma.PrismaClientKnownRequestError,
        );
        await expect(product.findFirstOrThrow({ where })).rejects.toThrow(
          Prisma.PrismaClientKnownRequestError,
        );
        const own = { id: a.product.id };
        expect(await product.findUnique({ where: own })).toMatchObject(own);
        expect(await product.findUniqueOrThrow({ where: own })).toMatchObject(
          own,
        );
      });
    });

    it('findUnique lewat kolom unik lain juga disaring', async () => {
      const where = { username: b.user.username };
      expect(
        await as(a, () => prisma.scoped.user.findUnique({ where })),
      ).toBeNull();
    });

    it('where dari pemanggil tidak bisa menembus usaha lain', async () => {
      await as(a, async () => {
        const { product } = prisma.scoped;
        for (const where of [
          { businessId: b.businessId },
          { OR: [{ businessId: b.businessId }, { id: b.product.id }] },
          { NOT: { businessId: a.businessId } },
          { business: { id: b.businessId } },
        ] satisfies Prisma.ProductWhereInput[]) {
          const rows = await product.findMany({ where });
          expect(rows.every((r) => r.businessId === a.businessId)).toBe(true);
        }
        expect(
          await product.findUnique({
            where: { id: b.product.id, businessId: b.businessId },
          }),
        ).toBeNull();
      });
    });

    it('count, aggregate, dan groupBy hanya menghitung usaha sendiri', async () => {
      await as(a, async () => {
        const { product } = prisma.scoped;
        expect(await product.count()).toBe(1);
        expect((await product.aggregate({ _count: true }))._count).toBe(1);
        const groups = await product.groupBy({
          by: ['businessId'],
          _count: true,
        });
        expect(groups).toEqual([{ businessId: a.businessId, _count: 1 }]);
      });
    });

    it('request bersamaan dari dua usaha tidak bercampur', async () => {
      const where = { id: a.product.id };
      const find = () => prisma.scoped.product.findUnique({ where });
      const results = await Promise.all(
        Array.from({ length: 20 }, (_, i) => as(i % 2 ? b : a, find)),
      );
      results.forEach((row, i) => {
        expect(row?.id ?? null).toBe(i % 2 ? null : a.product.id);
      });
    });
  });

  describe('create', () => {
    it('mengisi businessId dari konteks', async () => {
      const created = await as(a, () =>
        prisma.scoped.product.create({ data: { name: 'X', price: 1 } }),
      );
      expect((await rawProduct(created.id))?.businessId).toBe(a.businessId);
    });

    it('mengabaikan businessId kiriman pemanggil', async () => {
      const data = { name: 'X', price: 1, businessId: b.businessId };
      await as(a, async () => {
        const { product } = prisma.scoped;
        const one = await product.create({ data });
        expect(one.businessId).toBe(a.businessId);
        await product.createMany({ data: [data, data] });
        await product.createMany({ data });
        const rows = await product.createManyAndReturn({ data: [data] });
        expect(rows.map((r) => r.businessId)).toEqual([a.businessId]);
      });
      const where = { businessId: a.businessId };
      expect(await prisma.product.count({ where })).toBe(6);
      where.businessId = b.businessId;
      expect(await prisma.product.count({ where })).toBe(1);
    });

    it('menolak relasi business', async () => {
      const business = { connect: { id: b.businessId } };
      await as(a, async () => {
        await expect(
          prisma.scoped.product.create({
            // @ts-expect-error relasi business memang tidak ada di tipe create
            data: { name: 'X', price: 1, business },
          }),
        ).rejects.toThrow('business');
      });
    });

    it('mendukung nested create dan include', async () => {
      const trx = await as(a, () =>
        prisma.scoped.transaction.create({
          data: {
            outletId: a.outlet.id,
            userId: a.user.id,
            totalAmount: 1,
            items: {
              create: [{ productId: a.product.id, quantity: 1, price: 1 }],
            },
          },
          include: { items: true },
        }),
      );
      expect(trx.businessId).toBe(a.businessId);
      expect(trx.items).toHaveLength(1);
    });
  });

  describe('update & delete', () => {
    it('update/delete data usaha lain melempar dan tidak mengubah apa pun', async () => {
      const where = { id: b.product.id };
      await as(a, async () => {
        const { product } = prisma.scoped;
        await expect(
          product.update({ where, data: { name: 'diretas' } }),
        ).rejects.toMatchObject(notFound);
        await expect(
          product.update({
            where: { ...where, businessId: b.businessId },
            data: { name: 'diretas' },
          }),
        ).rejects.toMatchObject(notFound);
        await expect(product.delete({ where })).rejects.toMatchObject(notFound);
      });
      expect(await rawProduct(b.product.id)).toEqual(b.product);
    });

    it('updateMany/deleteMany tanpa where hanya menyentuh usaha sendiri', async () => {
      await as(a, async () => {
        const { product } = prisma.scoped;
        expect(await product.updateMany({ data: { name: 'baru' } })).toEqual({
          count: 1,
        });
        expect((await rawProduct(a.product.id))?.name).toBe('baru');
        await prisma.scoped.transactionItem.deleteMany();
        await prisma.scoped.product.deleteMany();
      });
      expect(await rawProduct(a.product.id)).toBeNull();
      expect(await rawProduct(b.product.id)).toEqual(b.product);
    });

    it('update tidak bisa memindahkan data ke usaha lain', async () => {
      const where = { id: a.product.id };
      const data = { name: 'baru', businessId: b.businessId };
      await as(a, async () => {
        const { product } = prisma.scoped;
        await product.update({ where, data });
        await product.updateMany({ where, data });
        await product.update({
          where,
          data: { businessId: { set: b.businessId } },
        });
        await expect(
          product.update({
            where,
            data: { business: { connect: { id: b.businessId } } },
          }),
        ).rejects.toThrow('business');
      });
      expect(await rawProduct(a.product.id)).toMatchObject({
        name: 'baru',
        businessId: a.businessId,
      });
    });

    it('update & delete data sendiri berhasil', async () => {
      const where = { id: a.product.id };
      await as(a, async () => {
        const { product } = prisma.scoped;
        const row = await product.update({ where, data: { name: 'baru' } });
        expect(row.name).toBe('baru');
        await prisma.scoped.transactionItem.deleteMany();
        await prisma.scoped.transaction.deleteMany();
        await product.delete({ where });
      });
      expect(await rawProduct(a.product.id)).toBeNull();
    });
  });

  describe('model anak', () => {
    // Delegate ketiga model berbeda tipe; tes ini memakai bentuk yang sama.
    type AnyDelegate = Record<string, (args?: unknown) => Promise<any>>;
    const cases = [
      ['outletProduct', 'outletProduct', { stock: 99 }],
      ['productImage', 'image', { url: 'diretas' }],
      ['transactionItem', 'item', { quantity: 99 }],
    ] as const;

    describe.each(cases)('%s', (model, key, data) => {
      const scoped = () => prisma.scoped[model] as unknown as AnyDelegate;
      const raw = () => prisma[model] as unknown as AnyDelegate;

      it('tidak bisa membaca data usaha lain', async () => {
        const where = { id: b[key].id };
        await as(a, async () => {
          const d = scoped();
          const own = (await d.findMany()) as { id: number }[];
          expect(own.map((row) => row.id)).toEqual([a[key].id]);
          expect(await d.findUnique({ where: { id: a[key].id } })).toEqual(
            a[key],
          );
          expect(await d.findMany({ where })).toEqual([]);
          expect(await d.findFirst({ where })).toBeNull();
          expect(await d.findUnique({ where })).toBeNull();
          await expect(d.findUniqueOrThrow({ where })).rejects.toMatchObject(
            notFound,
          );
          await expect(d.findFirstOrThrow({ where })).rejects.toMatchObject(
            notFound,
          );
          expect(await d.count()).toBe(1);
          expect(await d.count({ where })).toBe(0);
          expect(await d.aggregate({ _count: true })).toEqual({ _count: 1 });
          expect(await d.groupBy({ by: ['id'] })).toEqual([{ id: a[key].id }]);
        });
      });

      it('tidak bisa mengubah atau menghapus data usaha lain', async () => {
        const where = { id: b[key].id };
        await as(a, async () => {
          const d = scoped();
          await expect(d.update({ where, data })).rejects.toMatchObject(
            notFound,
          );
          await expect(d.delete({ where })).rejects.toMatchObject(notFound);
          expect(await d.updateMany({ where, data })).toEqual({ count: 0 });
          expect(await d.deleteMany({ where })).toEqual({ count: 0 });
          expect(await d.updateMany({ data })).toEqual({ count: 1 });
          expect(await d.deleteMany()).toEqual({ count: 1 });
        });
        expect(await raw().findUnique({ where })).toEqual(b[key]);
      });

      it('wajib konteks tenant; upsert ditolak', async () => {
        await expect(scoped().findMany()).rejects.toThrow(
          UnauthorizedException,
        );
        await expect(scoped().create({ data: {} })).rejects.toThrow(
          UnauthorizedException,
        );
        await expect(
          as(a, () =>
            scoped().upsert({
              where: { id: a[key].id },
              update: data,
              create: {},
            }),
          ),
        ).rejects.toThrow('upsert tidak didukung');
      });
    });

    it('filter pemanggil di relasi yang sama digabung dengan AND', async () => {
      await as(a, async () => {
        const { outletProduct, productImage, transactionItem } = prisma.scoped;
        const count = (where: Prisma.OutletProductWhereInput) =>
          outletProduct.count({ where });
        expect(await count({ product: { name: 'A' } })).toBe(1);
        expect(await count({ product: { name: 'tidak ada' } })).toBe(0);
        expect(await count({ product: { name: 'B' } })).toBe(0);
        const other = { businessId: b.businessId };
        expect(await count({ product: other })).toBe(0);
        expect(await count({ AND: { product: other } })).toBe(0);
        expect(await count({ AND: [{ product: other }] })).toBe(0);
        expect(
          await count({ OR: [{ product: other }, { id: b.outletProduct.id }] }),
        ).toBe(0);
        expect(await productImage.count({ where: { product: other } })).toBe(0);
        expect(
          await transactionItem.count({ where: { transaction: other } }),
        ).toBe(0);
        expect(
          await transactionItem.count({
            where: { transaction: { userId: a.user.id } },
          }),
        ).toBe(1);
      });
    });

    it('update tidak bisa mengganti induk', async () => {
      const { outletProduct, productImage, transactionItem } = prisma.scoped;
      const connect = { connect: { id: b.product.id } };
      await as(a, async () => {
        const op = { id: a.outletProduct.id };
        for (const data of [
          { outletId: b.outlet.id },
          { productId: b.product.id },
          { productId: { set: b.product.id } },
          { product: connect },
          { outlet: { connect: { id: b.outlet.id } } },
        ]) {
          await expect(
            outletProduct.update({ where: op, data }),
          ).rejects.toThrow('tidak boleh diubah');
        }
        await expect(
          outletProduct.updateMany({ data: { productId: b.product.id } }),
        ).rejects.toThrow('tidak boleh diubah');
        await expect(
          productImage.update({
            where: { id: a.image.id },
            data: { productId: b.product.id },
          }),
        ).rejects.toThrow('tidak boleh diubah');
        await expect(
          transactionItem.update({
            where: { id: a.item.id },
            data: { transactionId: b.transaction.id },
          }),
        ).rejects.toThrow('tidak boleh diubah');
      });
      expect(
        await prisma.outletProduct.findUnique({
          where: { id: a.outletProduct.id },
        }),
      ).toEqual(a.outletProduct);
    });

    it('create tetap bisa, termasuk createMany', async () => {
      await as(a, async () => {
        const { productImage } = prisma.scoped;
        const data = { productId: a.product.id, url: 'baru' };
        await productImage.create({ data });
        await productImage.createMany({ data: [data] });
        expect(await productImage.count()).toBe(3);
      });
    });

    it('pengurangan stok bersyarat (checkout) atomik', async () => {
      const take = (f: Fixture, qty: number) =>
        prisma.scoped.$transaction((tx) =>
          tx.outletProduct.updateMany({
            where: {
              outletId: f.outlet.id,
              productId: f.product.id,
              stock: { gte: qty },
            },
            data: { stock: { decrement: qty } },
          }),
        );
      expect(await as(a, () => take(a, 6))).toEqual({ count: 0 });
      expect(await as(a, () => take(b, 1))).toEqual({ count: 0 });
      // Stok 5, dua checkout bersamaan @3: hanya satu yang boleh sukses.
      const results = await Promise.all([
        as(a, () => take(a, 3)),
        as(a, () => take(a, 3)),
      ]);
      expect(results.map((x) => x.count).sort()).toEqual([0, 1]);
      const stock = async (f: Fixture) =>
        (
          await prisma.outletProduct.findUniqueOrThrow({
            where: { id: f.outletProduct.id },
          })
        ).stock;
      expect(await stock(a)).toBe(2);
      expect(await stock(b)).toBe(5);
    });
  });

  describe('gagal tertutup', () => {
    it('tanpa konteks tenant melempar Unauthorized', async () => {
      const { product } = prisma.scoped;
      const data = { name: 'X', price: 1 };
      for (const run of [
        () => product.findMany(),
        () => product.create({ data }),
        () => product.deleteMany(),
      ]) {
        await expect(run()).rejects.toThrow(UnauthorizedException);
        await expect(cls.run(async () => await run())).rejects.toThrow(
          UnauthorizedException,
        );
      }
      expect(await rawProduct(b.product.id)).not.toBeNull();
    });

    it('businessId kosong di konteks melempar, bukan membuka semua data', async () => {
      const broken = { ...a, businessId: undefined as unknown as number };
      await expect(
        as(broken, () => prisma.scoped.product.findMany()),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('upsert ditolak', async () => {
      const scoped = prisma.scoped as unknown as PrismaService;
      await expect(
        as(a, () =>
          scoped.product.upsert({
            where: { id: b.product.id },
            update: { name: 'diretas' },
            create: { name: 'X', price: 1, businessId: a.businessId },
          }),
        ),
      ).rejects.toThrow('upsert tidak didukung');
      expect(await rawProduct(b.product.id)).toEqual(b.product);
    });

    it('model Business dan query mentah ditolak', async () => {
      const scoped = prisma.scoped as unknown as PrismaService;
      await as(a, async () => {
        await expect(scoped.business.findMany()).rejects.toThrow('Business');
        await expect(scoped.$queryRaw`SELECT 1`).rejects.toThrow('$queryRaw');
        await expect(scoped.$executeRawUnsafe('SELECT 1')).rejects.toThrow(
          '$executeRawUnsafe',
        );
      });
    });
  });

  describe('$transaction', () => {
    it('interaktif tetap ter-scope dan rollback saat gagal', async () => {
      const where = { id: b.product.id };
      await as(a, async () => {
        await prisma.scoped.$transaction(async (tx) => {
          expect(await tx.product.count()).toBe(1);
          expect(await tx.product.findUnique({ where })).toBeNull();
          const row = await tx.product.create({
            data: { name: 'X', price: 1 },
          });
          expect(row.businessId).toBe(a.businessId);
        });
        await expect(
          prisma.scoped.$transaction(async (tx) => {
            await tx.product.create({ data: { name: 'batal', price: 1 } });
            await tx.product.update({ where, data: { name: 'diretas' } });
          }),
        ).rejects.toMatchObject(notFound);
        await expect(
          prisma.scoped.$transaction(
            (tx) => (tx as unknown as PrismaService).$queryRaw`SELECT 1`,
          ),
        ).rejects.toThrow('$queryRaw');
        expect(await prisma.scoped.product.count()).toBe(2);
      });
      expect(await rawProduct(b.product.id)).toEqual(b.product);
    });

    it('interaktif tanpa konteks melempar', async () => {
      await expect(
        prisma.scoped.$transaction((tx) => tx.product.findMany()),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('bentuk array tetap ter-scope', async () => {
      const { product } = prisma.scoped;
      const [rows, count] = await as(a, () =>
        prisma.scoped.$transaction([product.findMany(), product.count()]),
      );
      expect(rows.map((r) => r.id)).toEqual([a.product.id]);
      expect(count).toBe(1);
    });
  });

  it('client mentah tetap tanpa saringan', async () => {
    const row = await as(a, () => rawProduct(b.product.id));
    expect(row?.id).toBe(b.product.id);
  });
});
