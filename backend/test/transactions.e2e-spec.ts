import { INestApplication } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types';
import { createTestApp, Fixture, resetDb, seedTwoBusinesses } from './helpers';

type Line = { productId: number; quantity: number };
type Sale = {
  id: number;
  totalAmount: number;
  paymentMethod: string;
  createdAt: string;
  outlet: { id: number; name: string };
  user: { id: number; username: string; fullName: string | null };
  items: (Line & { id: number; price: number; product: { name: string } })[];
};

const MAX_PRICE = '999999999999.99';
const MAX_INT = 2147483647;

describe('Transactions (e2e)', () => {
  let app: INestApplication<App>;
  let db: PrismaClient;
  let a: Fixture;
  let b: Fixture;
  /** Produk usaha A: lacak stok dan tidak lacak stok. */
  let tracked: number;
  let untracked: number;

  beforeAll(async () => {
    app = await createTestApp();
    db = new PrismaClient({ datasourceUrl: process.env.DATABASE_URL });
  });

  afterAll(async () => {
    await db.$disconnect();
    await app.close();
  });

  beforeEach(async () => {
    await resetDb();
    ({ a, b } = await seedTwoBusinesses());
    [tracked, untracked] = a.productIds;
  });

  const post = (token: string, body: object, outlet?: number | 'all') => {
    const req = request(app.getHttpServer())
      .post('/transactions')
      .set('Authorization', `Bearer ${token}`)
      .send(body);
    return outlet === undefined ? req : req.set('X-Outlet-Id', String(outlet));
  };
  /** Checkout tunai oleh kasir cabang pertama usaha A. */
  const checkout = (...items: Line[]) =>
    post(a.cashierTokens[0], { items, paymentMethod: 'CASH' });
  const list = async (
    token: string,
    outlet?: number | 'all',
  ): Promise<Sale[]> => {
    const req = request(app.getHttpServer())
      .get('/transactions')
      .set('Authorization', `Bearer ${token}`);
    if (outlet !== undefined) void req.set('X-Outlet-Id', String(outlet));
    return (await req.expect(200)).body as Sale[];
  };
  const ids = async (...args: Parameters<typeof list>) =>
    (await list(...args)).map((sale) => sale.id);
  const message = (res: request.Response) =>
    (res.body as { message: string | string[] }).message;

  const stockOf = async (productId: number, outletId = a.outlets[0]) =>
    (
      await db.outletProduct.findUniqueOrThrow({
        where: { outletId_productId: { outletId, productId } },
      })
    ).stock;
  const setAtOutlet = (
    productId: number,
    data: { stock?: number; price?: Prisma.Decimal.Value },
    outletId = a.outlets[0],
  ) => db.outletProduct.updateMany({ where: { outletId, productId }, data });
  /** Produk lacak stok tambahan; id-nya lebih besar dari produk lain. */
  const addTracked = async (stock: number) =>
    (
      await db.product.create({
        data: {
          businessId: a.businessId,
          name: 'Produk a3',
          price: 500,
          outletProducts: { create: { outletId: a.outlets[0], stock } },
        },
      })
    ).id;
  const expectNothingSold = async () => {
    expect(await db.transaction.count()).toBe(0);
    expect(await db.transactionItem.count()).toBe(0);
  };
  const recordSale = (f: Fixture, i: 0 | 1, createdAt?: Date) =>
    db.transaction.create({
      data: {
        businessId: f.businessId,
        outletId: f.outlets[i],
        userId: f.cashierIds[i],
        totalAmount: 10000,
        createdAt,
        items: {
          create: { productId: f.productIds[0], quantity: 1, price: 10000 },
        },
      },
    });

  it.each(['get', 'post'] as const)('%s requires login', async (method) => {
    await request(app.getHttpServer())[method]('/transactions').expect(401);
  });

  describe('POST', () => {
    it('sells at the cashier outlet and returns the documented shape', async () => {
      const res = await post(
        a.cashierTokens[0],
        {
          items: [
            { productId: untracked, quantity: 1 },
            { productId: tracked, quantity: 3 },
          ],
          paymentMethod: 'QRIS',
        },
        a.outlets[1], // diabaikan untuk kasir
      ).expect(201);

      const line = { id: expect.any(Number) as number, price: 10000 };
      expect(res.body).toEqual({
        id: expect.any(Number) as number,
        totalAmount: 40000,
        paymentMethod: 'QRIS',
        createdAt: expect.any(String) as string,
        outlet: { id: a.outlets[0], name: 'Cabang a1' },
        user: {
          id: a.cashierIds[0],
          username: a.cashierUsernames[0],
          fullName: null,
        },
        items: [
          {
            ...line,
            productId: untracked,
            quantity: 1,
            product: { name: 'Produk a2' },
          },
          {
            ...line,
            productId: tracked,
            quantity: 3,
            product: { name: 'Produk a1' },
          },
        ],
      });
      expect(await stockOf(tracked)).toBe(7);
      expect(await stockOf(tracked, a.outlets[1])).toBe(10);
      expect(await stockOf(untracked)).toBe(10);
      expect(await db.transaction.findMany()).toMatchObject([
        { businessId: a.businessId, outletId: a.outlets[0] },
      ]);
      expect(await list(a.cashierTokens[0])).toEqual([res.body]);
    });

    it('owner sells at the active outlet', async () => {
      const res = await post(
        a.ownerToken,
        {
          items: [{ productId: tracked, quantity: 10 }],
          paymentMethod: 'CASH',
        },
        a.outlets[1],
      ).expect(201);
      expect(res.body).toMatchObject({
        outlet: { id: a.outlets[1] },
        user: { id: a.ownerId },
      });
      expect(await stockOf(tracked)).toBe(10);
      expect(await stockOf(tracked, a.outlets[1])).toBe(0);
    });

    it.each(['all' as const, undefined])(
      'owner with X-Outlet-Id %s gets 400',
      async (outlet) => {
        const res = await post(
          a.ownerToken,
          {
            items: [{ productId: tracked, quantity: 1 }],
            paymentMethod: 'CASH',
          },
          outlet,
        ).expect(400);
        expect(message(res)).toBe('Pilih cabang terlebih dahulu');
        await expectNothingSold();
      },
    );

    it('uses the outlet price and ignores price, total, outlet and user from the body', async () => {
      await setAtOutlet(tracked, { price: 12500.5 });
      await setAtOutlet(untracked, { price: 0 });
      await setAtOutlet(tracked, { price: 1 }, a.outlets[1]);
      const res = await post(a.cashierTokens[0], {
        items: [
          { productId: tracked, quantity: 2, price: 5 },
          { productId: untracked, quantity: 1, price: 5 },
        ],
        paymentMethod: 'CASH',
        totalAmount: 5,
        outletId: a.outlets[1],
        userId: a.ownerId,
        businessId: b.businessId,
      }).expect(201);
      expect(res.body).toMatchObject({
        totalAmount: 25001,
        outlet: { id: a.outlets[0] },
        user: { id: a.cashierIds[0] },
        items: [{ price: 12500.5 }, { price: 0 }],
      });
      expect(await db.transaction.findMany()).toMatchObject([
        { businessId: a.businessId, outletId: a.outlets[0] },
      ]);
    });

    it('a later price change does not alter past sales', async () => {
      await checkout({ productId: tracked, quantity: 1 }).expect(201);
      await setAtOutlet(tracked, { price: 99 });
      expect(await list(a.cashierTokens[0])).toMatchObject([
        { totalAmount: 10000, items: [{ price: 10000 }] },
      ]);
    });

    it('adds up money exactly', async () => {
      await setAtOutlet(tracked, { price: 0.1 });
      await setAtOutlet(untracked, { price: 0.2 });
      const res = await checkout(
        { productId: tracked, quantity: 1 },
        { productId: untracked, quantity: 1 },
      ).expect(201);
      expect((res.body as Sale).totalAmount).toBe(0.3);
    });

    it('rejects more than the stock', async () => {
      const res = await checkout({ productId: tracked, quantity: 11 }).expect(
        400,
      );
      expect(message(res)).toBe('Stok tidak cukup untuk Produk a1');
      expect(await stockOf(tracked)).toBe(10);
      await expectNothingSold();
    });

    it('rolls back earlier lines when a later one fails', async () => {
      const last = await addTracked(1);
      const res = await checkout(
        { productId: tracked, quantity: 2 },
        { productId: last, quantity: 2 },
      ).expect(400);
      expect(message(res)).toBe('Stok tidak cukup untuk Produk a3');
      expect(await stockOf(tracked)).toBe(10);
      expect(await stockOf(last)).toBe(1);
      await expectNothingSold();
    });

    it('trackStock=false sells with stock 0 and leaves it at 0', async () => {
      await setAtOutlet(untracked, { stock: 0 });
      await checkout({ productId: untracked, quantity: 5 }).expect(201);
      expect(await stockOf(untracked)).toBe(0);
    });

    it('without an OutletProduct row: tracked is rejected, untracked sells at the default price', async () => {
      await db.outletProduct.deleteMany({
        where: { outletId: a.outlets[0] },
      });
      const res = await checkout({ productId: tracked, quantity: 1 }).expect(
        400,
      );
      expect(message(res)).toBe('Stok tidak cukup untuk Produk a1');
      const ok = await checkout({ productId: untracked, quantity: 2 }).expect(
        201,
      );
      expect((ok.body as Sale).totalAmount).toBe(20000);
      expect(
        await db.outletProduct.count({ where: { outletId: a.outlets[0] } }),
      ).toBe(0);
    });

    it('merges repeated products before checking stock', async () => {
      const line = { productId: tracked, quantity: 6 };
      const res = await checkout(line, line).expect(400);
      expect(message(res)).toBe('Stok tidak cukup untuk Produk a1');
      expect(await stockOf(tracked)).toBe(10);

      const ok = await checkout(line, {
        productId: tracked,
        quantity: 4,
      }).expect(201);
      expect((ok.body as Sale).items).toHaveLength(1);
      expect(ok.body).toMatchObject({
        totalAmount: 100000,
        items: [{ productId: tracked, quantity: 10 }],
      });
      expect(await stockOf(tracked)).toBe(0);
    });

    it('unknown or other-business products are 400 and sell nothing', async () => {
      for (const productId of [b.productIds[0], MAX_INT, 99999999999, 0, -1]) {
        const res = await checkout(
          { productId: tracked, quantity: 1 },
          { productId, quantity: 1 },
        ).expect(400);
        expect(message(res)).toBe('Produk tidak ditemukan');
      }
      expect(await stockOf(tracked)).toBe(10);
      expect(await stockOf(b.productIds[0], b.outlets[0])).toBe(10);
      await expectNothingSold();
    });

    it('a product deleted during checkout is 400, not 500', async () => {
      let pending!: Promise<request.Response>;
      await db.$transaction(async (tx) => {
        await tx.product.delete({ where: { id: untracked } });
        pending = checkout({ productId: untracked, quantity: 1 }).then(
          (res) => res,
        );
        await waitForBlockedQuery();
      });
      const res = await pending;
      expect(res.status).toBe(400);
      expect(message(res)).toBe('Produk tidak ditemukan');
      await expectNothingSold();
    });

    it('a total above Decimal(14,2) is 400, the maximum itself is fine', async () => {
      await setAtOutlet(untracked, { price: MAX_PRICE });
      await setAtOutlet(tracked, { price: 0.01 });
      const res = await checkout(
        { productId: tracked, quantity: 1 },
        { productId: untracked, quantity: 1 },
      ).expect(400);
      expect(message(res)).toBe('Total transaksi terlalu besar');
      await checkout({ productId: untracked, quantity: 100000 }).expect(400);
      expect(await stockOf(tracked)).toBe(10);
      await expectNothingSold();

      const ok = await checkout({ productId: untracked, quantity: 1 }).expect(
        201,
      );
      expect((ok.body as Sale).totalAmount).toBe(Number(MAX_PRICE));
    });

    it('rejects invalid bodies', async () => {
      const good = { productId: untracked, quantity: 1 };
      const bodies: object[] = [
        {},
        { items: [good] },
        { items: [good], paymentMethod: 'DEBT' },
        { items: [good], paymentMethod: null },
        { items: [good], paymentMethod: ['CASH'] },
        ...[
          undefined,
          null,
          [],
          'x',
          good,
          [null],
          [5],
          [[good]],
          [[]],
          [{}],
          [{ productId: untracked }],
          [{ quantity: 1 }],
          [{ ...good, productId: 'x' }],
          [{ ...good, productId: 1.5 }],
          ...[0, -1, 1.5, '1', null, 100001].map((quantity) => [
            { ...good, quantity },
          ]),
          Array<Line>(201).fill(good),
        ].map((items) => ({ items, paymentMethod: 'CASH' })),
      ];
      for (const body of bodies) {
        const { status } = await post(a.cashierTokens[0], body);
        expect({ body, status }).toEqual({ body, status: 400 });
      }
      await expectNothingSold();
    });

    it('accepts 200 lines and quantity 100000', async () => {
      const line = { productId: untracked, quantity: 100000 };
      await setAtOutlet(untracked, { price: 1 });
      const res = await checkout(...Array<Line>(200).fill(line)).expect(201);
      expect((res.body as Sale).totalAmount).toBe(20000000);
    });

    it('two parallel checkouts of the last item: exactly one wins', async () => {
      await setAtOutlet(tracked, { stock: 1 });
      const line = { productId: tracked, quantity: 1 };
      const results = await Promise.all([checkout(line), checkout(line)]);
      expect(results.map((r) => r.status).sort()).toEqual([201, 400]);
      expect(message(results.find((r) => r.status === 400)!)).toBe(
        'Stok tidak cukup untuk Produk a1',
      );
      expect(await stockOf(tracked)).toBe(0);
      expect(await db.transaction.count()).toBe(1);
    });

    it('parallel checkouts in opposite order do not deadlock', async () => {
      const other = await addTracked(100);
      await setAtOutlet(tracked, { stock: 100 });
      const lines = [tracked, other].map((productId) => ({
        productId,
        quantity: 1,
      }));
      const reversed = [...lines].reverse();
      const results = await Promise.all(
        Array.from({ length: 30 }, (_, i) =>
          checkout(...(i % 2 ? lines : reversed)),
        ),
      );
      expect(results.map((r) => r.status)).toEqual(Array(30).fill(201));
      expect(await stockOf(tracked)).toBe(70);
      expect(await stockOf(other)).toBe(70);
    });
  });

  describe('GET', () => {
    it('cashier sees own outlet only, whatever the header says', async () => {
      const first = await recordSale(a, 0);
      const second = await recordSale(a, 1);
      await recordSale(b, 0);
      for (const outlet of [undefined, 'all' as const, a.outlets[1]]) {
        expect(await ids(a.cashierTokens[0], outlet)).toEqual([first.id]);
      }
      expect(await ids(a.cashierTokens[1])).toEqual([second.id]);
    });

    it('owner sees the active outlet, or every own outlet, never another business', async () => {
      const first = await recordSale(a, 0);
      const second = await recordSale(a, 1);
      const foreign = await recordSale(b, 0);
      expect(await ids(a.ownerToken, a.outlets[0])).toEqual([first.id]);
      for (const outlet of [undefined, 'all' as const]) {
        expect(await ids(a.ownerToken, outlet)).toEqual([second.id, first.id]);
        expect(await ids(b.ownerToken, outlet)).toEqual([foreign.id]);
      }
    });

    it('is newest first, by createdAt then id', async () => {
      const at = (day: number) => new Date(Date.UTC(2026, 0, day));
      const newest = await recordSale(a, 0, at(3));
      const oldest = await recordSale(a, 0, at(1));
      const tie1 = await recordSale(a, 0, at(2));
      const tie2 = await recordSale(a, 0, at(2));
      expect(await ids(a.ownerToken)).toEqual(
        [newest, tie2, tie1, oldest].map((sale) => sale.id),
      );
    });
  });

  /** Tunggu sampai ada query di database tes yang tertahan lock. */
  async function waitForBlockedQuery() {
    for (let i = 0; i < 150; i++) {
      const [{ n }] = await db.$queryRaw<{ n: number }[]>`
        SELECT count(*)::int AS n FROM pg_stat_activity
        WHERE datname = current_database() AND wait_event_type = 'Lock'`;
      if (n > 0) return;
      await new Promise((done) => setTimeout(done, 20));
    }
    throw new Error('tidak ada query yang tertahan');
  }
});
