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
    return { businessId, outlet, user, product, transaction };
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
        await prisma.scoped.transaction.deleteMany();
        await product.delete({ where });
      });
      expect(await rawProduct(a.product.id)).toBeNull();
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
      ).rejects.toThrow('upsert');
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
