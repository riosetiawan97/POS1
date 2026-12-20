import { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types';
import { createTestApp, Fixture, resetDb, seedTwoBusinesses } from './helpers';

describe('Outlets (e2e)', () => {
  let app: INestApplication<App>;
  let db: PrismaClient;
  let a: Fixture;
  let b: Fixture;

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
  });

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
  const get = (token: string) =>
    request(app.getHttpServer()).get('/outlets').set(auth(token));
  const post = (token: string, body: object) =>
    request(app.getHttpServer()).post('/outlets').set(auth(token)).send(body);
  const patch = (token: string, id: number | string, body: object) =>
    request(app.getHttpServer())
      .patch(`/outlets/${id}`)
      .set(auth(token))
      .send(body);

  it('requires login', async () => {
    await request(app.getHttpServer()).get('/outlets').expect(401);
  });

  describe('GET /outlets', () => {
    it('owner gets all outlets of own business ordered by id, regardless of X-Outlet-Id', async () => {
      const res = await get(a.ownerToken)
        .set('X-Outlet-Id', String(a.outlets[1]))
        .expect(200);
      expect(res.body).toEqual([
        { id: a.outlets[0], name: 'Cabang a1', address: null },
        { id: a.outlets[1], name: 'Cabang a2', address: null },
      ]);
    });

    it('cashier gets only own outlet', async () => {
      const res = await get(a.cashierTokens[1])
        .set('X-Outlet-Id', String(a.outlets[0]))
        .expect(200);
      expect(res.body).toEqual([
        { id: a.outlets[1], name: 'Cabang a2', address: null },
      ]);
    });
  });

  describe('POST /outlets', () => {
    it('creates outlet visible only to own business, with OutletProduct for every product', async () => {
      const res = await post(a.ownerToken, {
        name: '  Cabang Baru  ',
        address: ' Jl. Mawar 1 ',
      }).expect(201);
      expect(res.body).toEqual({
        id: expect.any(Number),
        name: 'Cabang Baru',
        address: 'Jl. Mawar 1',
      });

      const listA = await get(a.ownerToken).expect(200);
      expect(listA.body.map((o: { id: number }) => o.id)).toContain(
        res.body.id,
      );
      const listB = await get(b.ownerToken).expect(200);
      expect(listB.body.map((o: { id: number }) => o.id)).not.toContain(
        res.body.id,
      );

      const rows = await db.outletProduct.findMany({
        where: { outletId: res.body.id },
      });
      expect(rows.map((r) => r.productId).sort()).toEqual(
        [...a.productIds].sort(),
      );
      for (const row of rows) {
        expect(row.stock).toBe(0);
        expect(row.price).toBeNull();
      }
      const stored = await db.outlet.findUnique({ where: { id: res.body.id } });
      expect(stored?.businessId).toBe(a.businessId);
    });

    it('address is optional; empty or null address is stored as null', async () => {
      const r1 = await post(a.ownerToken, { name: 'Tanpa alamat' }).expect(201);
      expect(r1.body.address).toBeNull();
      const r2 = await post(a.ownerToken, {
        name: 'Kosong',
        address: '',
      }).expect(201);
      expect(r2.body.address).toBeNull();
      const r3 = await post(a.ownerToken, {
        name: 'Null',
        address: null,
      }).expect(201);
      expect(r3.body.address).toBeNull();
    });

    it('ignores businessId sent by the client', async () => {
      const res = await post(a.ownerToken, {
        name: 'Nakal',
        businessId: b.businessId,
      }).expect(201);
      expect(res.body).toEqual({
        id: expect.any(Number),
        name: 'Nakal',
        address: null,
      });
      const stored = await db.outlet.findUnique({ where: { id: res.body.id } });
      expect(stored?.businessId).toBe(a.businessId);
    });

    it.each([
      ['missing name', {}],
      ['empty name', { name: '' }],
      ['blank name', { name: '   ' }],
      ['non-string name', { name: 5 }],
      ['null name', { name: null }],
      ['name over 100', { name: 'x'.repeat(101) }],
      ['address over 255', { name: 'ok', address: 'x'.repeat(256) }],
      ['non-string address', { name: 'ok', address: 5 }],
      ['NUL in name', { name: 'a\u0000b' }],
      ['NUL in address', { name: 'ok', address: 'a\u0000b' }],
    ])('rejects %s with 400', async (_label, body) => {
      const res = await post(a.ownerToken, body).expect(400);
      expect(JSON.stringify(res.body.message)).toMatch(/nama|alamat/);
      expect(
        await db.outlet.count({ where: { businessId: a.businessId } }),
      ).toBe(2);
    });

    it('accepts name of exactly 100 and address of exactly 255', async () => {
      await post(a.ownerToken, {
        name: 'x'.repeat(100),
        address: 'y'.repeat(255),
      }).expect(201);
    });

    it('cashier gets 403 and nothing is created', async () => {
      await post(a.cashierTokens[0], { name: 'Tidak boleh' }).expect(403);
      expect(
        await db.outlet.count({ where: { businessId: a.businessId } }),
      ).toBe(2);
    });
  });

  describe('PATCH /outlets/:id', () => {
    it('updates name and address', async () => {
      const res = await patch(a.ownerToken, a.outlets[0], {
        name: ' Nama Baru ',
        address: 'Alamat Baru',
      }).expect(200);
      expect(res.body).toEqual({
        id: a.outlets[0],
        name: 'Nama Baru',
        address: 'Alamat Baru',
      });
    });

    it('omitted fields stay unchanged', async () => {
      await patch(a.ownerToken, a.outlets[0], { address: 'Jl. Satu' }).expect(
        200,
      );
      const res = await patch(a.ownerToken, a.outlets[0], {
        name: 'Hanya nama',
      }).expect(200);
      expect(res.body).toEqual({
        id: a.outlets[0],
        name: 'Hanya nama',
        address: 'Jl. Satu',
      });
      const empty = await patch(a.ownerToken, a.outlets[0], {}).expect(200);
      expect(empty.body).toEqual(res.body);
    });

    it('empty string or null clears the address', async () => {
      await patch(a.ownerToken, a.outlets[0], { address: 'Jl. Satu' }).expect(
        200,
      );
      const r1 = await patch(a.ownerToken, a.outlets[0], {
        address: '',
      }).expect(200);
      expect(r1.body.address).toBeNull();
      await patch(a.ownerToken, a.outlets[0], { address: 'Jl. Dua' }).expect(
        200,
      );
      const r2 = await patch(a.ownerToken, a.outlets[0], {
        address: null,
      }).expect(200);
      expect(r2.body.address).toBeNull();
    });

    it.each([
      ['null name', { name: null }],
      ['empty name', { name: '' }],
      ['blank name', { name: '  ' }],
      ['name over 100', { name: 'x'.repeat(101) }],
      ['address over 255', { address: 'x'.repeat(256) }],
      ['NUL in name', { name: 'a\u0000b' }],
      ['NUL in address', { address: 'a\u0000b' }],
    ])('rejects %s with 400 and leaves row unchanged', async (_label, body) => {
      await patch(a.ownerToken, a.outlets[0], body).expect(400);
      const row = await db.outlet.findUnique({ where: { id: a.outlets[0] } });
      expect(row?.name).toBe('Cabang a1');
    });

    it('non-integer id is 400', async () => {
      await patch(a.ownerToken, 'abc', { name: 'x' }).expect(400);
      await patch(a.ownerToken, '1.5', { name: 'x' }).expect(400);
    });

    it('unknown or out-of-range id is 404', async () => {
      for (const id of [999999999, 99999999999, 0, -1]) {
        const res = await patch(a.ownerToken, id, { name: 'x' }).expect(404);
        expect(res.body.message).toBe('Cabang tidak ditemukan');
      }
    });

    it('other business outlet is 404 and row is unchanged', async () => {
      const before = await db.outlet.findUnique({
        where: { id: b.outlets[0] },
      });
      await patch(a.ownerToken, b.outlets[0], {
        name: 'Dibajak',
        address: 'Dibajak',
      }).expect(404);
      const after = await db.outlet.findUnique({ where: { id: b.outlets[0] } });
      expect(after).toEqual(before);
    });

    it('cashier gets 403 and row is unchanged', async () => {
      await patch(a.cashierTokens[0], a.outlets[0], { name: 'Dibajak' }).expect(
        403,
      );
      const row = await db.outlet.findUnique({ where: { id: a.outlets[0] } });
      expect(row?.name).toBe('Cabang a1');
    });
  });
});
