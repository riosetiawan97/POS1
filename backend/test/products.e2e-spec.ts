import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { basename, join } from 'path';
import { INestApplication, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types';
import { UPLOADS_DIR } from '../src/uploads-dir';
import { createTestApp, Fixture, resetDb, seedTwoBusinesses } from './helpers';

// Folder sementara, supaya tes tidak menyentuh backend/uploads.
jest.mock('../src/uploads-dir', () => ({
  UPLOADS_DIR: mkdtempSync(join(tmpdir(), 'pos1-uploads-')),
}));

type Item = {
  id: number;
  name: string;
  category: string;
  price: number;
  defaultPrice: number;
  priceOverride: number | null;
  stock: number;
  trackStock: boolean;
  images: { id: number; url: string }[];
};
type Method = 'get' | 'post' | 'patch' | 'put' | 'delete';

const MAX_PRICE = 999999999999.99;
const MAX_INT = 2147483647;
const MB = 1024 * 1024;
const PNG = Buffer.from('89504e470d0a1a0a00000000', 'hex');
const PNG_INFO = { filename: 'a.png', contentType: 'image/png' };

describe('Products (e2e)', () => {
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
    rmSync(UPLOADS_DIR, { recursive: true, force: true });
  });

  beforeEach(async () => {
    for (const file of uploads()) rmSync(join(UPLOADS_DIR, file));
    await resetDb();
    ({ a, b } = await seedTwoBusinesses());
  });

  const call = (
    method: Method,
    token: string,
    path = '',
    outlet?: number | 'all',
  ) => {
    const req = request(app.getHttpServer())
      [method](`/products${path}`)
      .set('Authorization', `Bearer ${token}`);
    return outlet === undefined ? req : req.set('X-Outlet-Id', String(outlet));
  };
  const list = async (token: string, outlet?: number): Promise<Item[]> =>
    (await call('get', token, '', outlet).expect(200)).body;
  const one = async (
    token: string,
    id: number,
    outlet?: number,
  ): Promise<Item> =>
    (await call('get', token, `/${id}`, outlet).expect(200)).body;
  const countProducts = (businessId: number) =>
    db.product.count({ where: { businessId } });
  const uploads = () => readdirSync(UPLOADS_DIR);
  /** Produk beserta semua baris anaknya. */
  const snapshot = (id: number) =>
    db.product.findUnique({
      where: { id },
      include: { images: true, outletProducts: { orderBy: { id: 'asc' } } },
    });
  const sell = (f: Fixture, productId: number) =>
    db.transaction.create({
      data: {
        businessId: f.businessId,
        outletId: f.outlets[0],
        userId: f.ownerId,
        totalAmount: 10000,
        items: { create: { productId, quantity: 1, price: 10000 } },
      },
    });

  describe('access', () => {
    it.each<[Method, string]>([
      ['get', ''],
      ['get', '/1'],
      ['post', ''],
      ['patch', '/1'],
      ['put', '/1/outlet'],
      ['delete', '/1'],
    ])('%s /products%s requires login', async (method, path) => {
      await request(app.getHttpServer())
        [method](`/products${path}`)
        .expect(401);
    });

    it('cashier can read, but gets 403 on every write', async () => {
      const token = a.cashierTokens[0];
      const id = a.productIds[0];
      const before = await snapshot(id);
      expect(await list(token)).toHaveLength(2);
      expect((await one(token, id)).id).toBe(id);

      await call('post', token)
        .field('name', 'Tidak boleh')
        .field('price', '1')
        .attach('files', PNG, PNG_INFO)
        .expect(403);
      await call('patch', token, `/${id}`).send({ name: 'x' }).expect(403);
      await call('put', token, `/${id}/outlet`).send({ stock: 1 }).expect(403);
      await call('delete', token, `/${id}`).expect(403);

      expect(await snapshot(id)).toEqual(before);
      expect(await countProducts(a.businessId)).toBe(2);
      expect(uploads()).toEqual([]);
    });
  });

  describe('GET', () => {
    it('lists only own products in the documented shape, newest first', async () => {
      const res = await list(a.ownerToken, a.outlets[0]);
      const common = {
        category: 'Food',
        price: 10000,
        defaultPrice: 10000,
        priceOverride: null,
        stock: 10,
        images: [],
      };
      expect(res).toEqual([
        {
          ...common,
          id: a.productIds[1],
          name: 'Produk a2',
          trackStock: false,
        },
        { ...common, id: a.productIds[0], name: 'Produk a1', trackStock: true },
      ]);
      expect(await one(a.ownerToken, a.productIds[0], a.outlets[0])).toEqual(
        res[1],
      );
    });

    it.each(['all' as const, undefined])(
      'owner with X-Outlet-Id %s gets 400',
      async (outlet) => {
        for (const path of ['', `/${a.productIds[0]}`]) {
          const res = await call('get', a.ownerToken, path, outlet).expect(400);
          expect(res.body.message).toBe('Pilih cabang terlebih dahulu');
        }
      },
    );

    it('cashier sees own outlet even when asking for another one', async () => {
      await db.outletProduct.updateMany({
        where: { outletId: a.outlets[1], productId: a.productIds[0] },
        data: { stock: 3, price: 12500.5 },
      });
      expect(
        await one(a.cashierTokens[1], a.productIds[0], a.outlets[0]),
      ).toMatchObject({
        price: 12500.5,
        defaultPrice: 10000,
        priceOverride: 12500.5,
        stock: 3,
      });
    });

    it('a price override of 0 is effective, not ignored', async () => {
      await db.outletProduct.updateMany({
        where: { outletId: a.outlets[0], productId: a.productIds[0] },
        data: { price: 0 },
      });
      expect(
        await one(a.ownerToken, a.productIds[0], a.outlets[0]),
      ).toMatchObject({ price: 0, priceOverride: 0, defaultPrice: 10000 });
    });

    it('a missing OutletProduct row means stock 0 without override', async () => {
      await db.outletProduct.deleteMany({
        where: { productId: a.productIds[0] },
      });
      expect(
        await one(a.ownerToken, a.productIds[0], a.outlets[0]),
      ).toMatchObject({ price: 10000, priceOverride: null, stock: 0 });
    });

    it('invalid id is 400, unknown id is 404', async () => {
      await call('get', a.ownerToken, '/abc', a.outlets[0]).expect(400);
      for (const id of [999999999, 99999999999, 0, -1]) {
        const res = await call(
          'get',
          a.ownerToken,
          `/${id}`,
          a.outlets[0],
        ).expect(404);
        expect(res.body.message).toBe('Produk tidak ditemukan');
      }
    });
  });

  describe('POST', () => {
    it('creates the product with stock 0 in every outlet of own business only', async () => {
      const res = await call('post', a.ownerToken)
        .send({ name: '  Kopi  ', category: ' Minuman ', price: 15000.25 })
        .expect(201);
      const item = {
        id: expect.any(Number),
        name: 'Kopi',
        category: 'Minuman',
        price: 15000.25,
        defaultPrice: 15000.25,
        priceOverride: null,
        stock: 0,
        trackStock: true,
        images: [],
      };
      expect(res.body).toEqual(item);

      const rows = await db.outletProduct.findMany({
        where: { productId: res.body.id },
        orderBy: { outletId: 'asc' },
      });
      expect(rows.map((r) => [r.outletId, r.stock, r.price])).toEqual(
        a.outlets.map((outletId) => [outletId, 0, null]),
      );
      for (const outlet of a.outlets) {
        expect(await one(a.ownerToken, res.body.id, outlet)).toEqual(item);
      }
      await call('get', b.ownerToken, `/${res.body.id}`, b.outlets[0]).expect(
        404,
      );
    });

    it('category defaults to the schema default; businessId and stock are ignored', async () => {
      const res = await call('post', a.ownerToken, '', a.outlets[0])
        .send({ name: 'Nakal', price: 0, businessId: b.businessId, stock: 99 })
        .expect(201);
      expect(res.body).toMatchObject({ category: 'Food', price: 0, stock: 0 });
      expect((await snapshot(res.body.id))?.businessId).toBe(a.businessId);
    });

    it('accepts the maximum lengths and price', async () => {
      const res = await call('post', a.ownerToken)
        .send({
          name: 'x'.repeat(100),
          category: 'y'.repeat(50),
          price: MAX_PRICE,
        })
        .expect(201);
      expect(res.body.price).toBe(MAX_PRICE);
    });

    it.each([
      ['missing name', { name: undefined }],
      ['blank name', { name: '   ' }],
      ['non-string name', { name: 5 }],
      ['name over 100', { name: 'x'.repeat(101) }],
      ['blank category', { category: ' ' }],
      ['null category', { category: null }],
      ['NUL in name', { name: 'a\u0000b' }],
      ['NUL in category', { category: 'a\u0000b' }],
      ['category over 50', { category: 'x'.repeat(51) }],
      ['missing price', { price: undefined }],
      ['null price', { price: null }],
      ['empty price', { price: '' }],
      ['blank price', { price: '  ' }],
      ['text price', { price: 'abc' }],
      ['hex price', { price: '0x10' }],
      ['infinite price', { price: 'Infinity' }],
      ['negative price', { price: -1 }],
      ['price with 3 decimals', { price: 1.234 }],
      ['very small price', { price: 1e-7 }],
      ['price over the maximum', { price: 1000000000000 }],
      ['text trackStock', { trackStock: 'mungkin' }],
      ['null trackStock', { trackStock: null }],
    ])('rejects %s with 400', async (_label, override) => {
      const res = await call('post', a.ownerToken)
        .send({ name: 'Baru', price: 1, ...override })
        .expect(400);
      expect(JSON.stringify(res.body.message)).toMatch(
        /nama|kategori|harga|trackStock/,
      );
      expect(await countProducts(a.businessId)).toBe(2);
    });

    it('duplicate name is 409 within the business, but fine across businesses', async () => {
      const res = await call('post', a.ownerToken)
        .field('name', ' Produk a1 ')
        .field('price', '1')
        .attach('files', PNG, PNG_INFO)
        .expect(409);
      expect(res.body.message).toBe('Nama produk sudah dipakai');
      expect(await countProducts(a.businessId)).toBe(2);
      expect(uploads()).toEqual([]);
      await call('post', a.ownerToken)
        .send({ name: 'Produk b1', price: 1 })
        .expect(201);
    });
  });

  describe('multipart', () => {
    const create = (token: string, name: string, price = '1') =>
      call('post', token).field('name', name).field('price', price);

    it.each([
      ['true', true],
      ['false', false],
    ])('trackStock "%s" becomes %s', async (text, expected) => {
      const res = await create(a.ownerToken, 'Form', '2500.50')
        .field('trackStock', text)
        .expect(201);
      expect(res.body).toMatchObject({ price: 2500.5, trackStock: expected });
      expect((await snapshot(res.body.id))?.trackStock).toBe(expected);
      const patched = await call('patch', a.ownerToken, `/${res.body.id}`)
        .field('trackStock', String(!expected))
        .expect(200);
      expect(patched.body.trackStock).toBe(!expected);
    });

    it('empty price is 400 on POST and PATCH, and leaves no file', async () => {
      await create(a.ownerToken, 'Form', '')
        .attach('files', PNG, PNG_INFO)
        .expect(400);
      await call('patch', a.ownerToken, `/${a.productIds[0]}`)
        .field('price', '')
        .attach('files', PNG, PNG_INFO)
        .expect(400);
      expect(await countProducts(a.businessId)).toBe(2);
      expect((await snapshot(a.productIds[0]))?.price.toNumber()).toBe(10000);
      expect(uploads()).toEqual([]);
    });

    it('stores images under random names, with the extension taken from the mimetype, and serves them', async () => {
      const req = create(a.ownerToken, 'Bergambar');
      for (const type of ['jpeg', 'png', 'webp', 'gif']) {
        req.attach('files', Buffer.from(`isi ${type}`), {
          filename: '../../jahat.html',
          contentType: `image/${type}`,
        });
      }
      const { body } = await req.expect(201);
      const urls = (body as Item).images.map((image) => image.url);
      expect(urls).toEqual(
        ['jpg', 'png', 'webp', 'gif'].map((ext) =>
          expect.stringMatching(new RegExp(`^/uploads/[0-9a-f]{32}\\.${ext}$`)),
        ),
      );
      expect(uploads().sort()).toEqual(urls.map((u) => basename(u)).sort());
      const served = await request(app.getHttpServer())
        .get(urls[1])
        .expect(200)
        .expect('Content-Type', /image\/png/);
      expect(served.body.toString()).toBe('isi png');
      expect(await one(a.ownerToken, body.id, a.outlets[0])).toEqual(body);
    });

    it.each(['image/svg+xml', 'text/html'])('rejects %s', async (type) => {
      const res = await create(a.ownerToken, 'X')
        .attach('files', PNG, PNG_INFO)
        .attach('files', PNG, { filename: 'b.png', contentType: type })
        .expect(400);
      expect(res.body.message).toBe(
        'Gambar harus berformat JPG, PNG, WEBP, atau GIF',
      );
      expect(await countProducts(a.businessId)).toBe(2);
      expect(uploads()).toEqual([]);
    });

    it('rejects an 11th file, a file over 5 MB and an unknown file field', async () => {
      const eleven = create(a.ownerToken, 'Sebelas');
      for (let i = 0; i < 11; i++) eleven.attach('files', PNG, PNG_INFO);
      const tooMany = await eleven.expect(400);
      expect(tooMany.body.message).toBe('Maksimal 10 gambar');
      const tooBig = await create(a.ownerToken, 'Besar')
        .attach('files', Buffer.alloc(5 * MB + 1), PNG_INFO)
        .expect(400);
      expect(tooBig.body.message).toBe('Ukuran gambar maksimal 5 MB');
      const wrongField = await create(a.ownerToken, 'X')
        .attach('foto', PNG, PNG_INFO)
        .expect(400);
      expect(wrongField.body.message).toBe(
        'Gambar harus dikirim di kolom "files"',
      );
      expect(await countProducts(a.businessId)).toBe(2);
      expect(uploads()).toEqual([]);
    });

    it('accepts exactly 10 files and exactly 5 MB', async () => {
      const ten = create(a.ownerToken, 'Sepuluh');
      for (let i = 0; i < 10; i++) ten.attach('files', PNG, PNG_INFO);
      await ten.expect(201);
      await create(a.ownerToken, 'Pas')
        .attach('files', Buffer.alloc(5 * MB), PNG_INFO)
        .expect(201);
      expect(uploads()).toHaveLength(11);
    });

    it('keeps the tenant context with parallel uploads from two businesses', async () => {
      const jobs = Array.from({ length: 12 }, (_, i) => {
        const owner = i % 2 === 0 ? a : b;
        return create(owner.ownerToken, `Paralel ${i}`)
          .attach('files', Buffer.alloc(200_000 * (i % 4) + 1, i), PNG_INFO)
          .expect(201)
          .then((res) => ({ owner, i, item: res.body as Item }));
      });
      for (const { owner, i, item } of await Promise.all(jobs)) {
        const row = await snapshot(item.id);
        expect(row).toMatchObject({
          name: `Paralel ${i}`,
          businessId: owner.businessId,
        });
        expect(row?.outletProducts.map((r) => r.outletId).sort()).toEqual(
          [...owner.outlets].sort(),
        );
        const file = join(UPLOADS_DIR, basename(item.images[0].url));
        expect(readFileSync(file)[0]).toBe(i);
      }
    });

    it('a database failure rolls everything back and leaves no file', async () => {
      const log = jest.spyOn(Logger.prototype, 'error').mockImplementation();
      const before = await snapshot(a.productIds[0]);
      await db.$executeRaw`ALTER TABLE "ProductImage" ADD CONSTRAINT "tes_gagal" CHECK (false)`;
      try {
        await create(a.ownerToken, 'Gagal')
          .attach('files', PNG, PNG_INFO)
          .expect(500);
        await call('patch', a.ownerToken, `/${a.productIds[0]}`)
          .field('name', 'Gagal')
          .attach('files', PNG, PNG_INFO)
          .expect(500);
      } finally {
        await db.$executeRaw`ALTER TABLE "ProductImage" DROP CONSTRAINT "tes_gagal"`;
        log.mockRestore();
      }
      expect(await countProducts(a.businessId)).toBe(2);
      expect(await snapshot(a.productIds[0])).toEqual(before);
      expect(uploads()).toEqual([]);
    });
  });

  describe('PATCH', () => {
    it('updates only the fields sent, and works without an outlet', async () => {
      const id = a.productIds[0];
      const res = await call('patch', a.ownerToken, `/${id}`)
        .send({ name: ' Baru ', price: 500 })
        .expect(200);
      expect(res.body).toEqual({
        id,
        name: 'Baru',
        category: 'Food',
        price: 500,
        defaultPrice: 500,
        priceOverride: null,
        stock: 0,
        trackStock: true,
        images: [],
      });
      const empty = await call('patch', a.ownerToken, `/${id}`)
        .send({})
        .expect(200);
      expect(empty.body).toEqual(res.body);
    });

    it('with an active outlet returns that outlet price and stock', async () => {
      const id = a.productIds[0];
      await call('put', a.ownerToken, `/${id}/outlet`, a.outlets[1])
        .send({ price: 700 })
        .expect(200);
      const res = await call('patch', a.ownerToken, `/${id}`, a.outlets[1])
        .send({ price: 500 })
        .expect(200);
      expect(res.body).toMatchObject({
        price: 700,
        defaultPrice: 500,
        priceOverride: 700,
        stock: 10,
      });
    });

    it('adds images to the existing ones', async () => {
      const add = () =>
        call('patch', a.ownerToken, `/${a.productIds[0]}`)
          .attach('files', PNG, PNG_INFO)
          .expect(200);
      const first = await add();
      const second = await add();
      expect(second.body.images).toEqual([
        first.body.images[0],
        { id: expect.any(Number), url: expect.any(String) },
      ]);
      expect(uploads()).toHaveLength(2);
    });

    it('keeping the own name is fine, the name of another product is 409', async () => {
      const path = `/${a.productIds[0]}`;
      await call('patch', a.ownerToken, path)
        .send({ name: 'Produk a1' })
        .expect(200);
      await call('patch', a.ownerToken, path)
        .field('name', 'Produk a2')
        .attach('files', PNG, PNG_INFO)
        .expect(409);
      expect((await snapshot(a.productIds[0]))?.name).toBe('Produk a1');
      expect(uploads()).toEqual([]);
    });

    it.each([
      { name: null },
      { name: ' ' },
      { name: 'a\u0000b' },
      { category: 'a\u0000b' },
      { price: null },
      { price: -1 },
    ])('rejects %j with 400', async (body) => {
      const before = await snapshot(a.productIds[0]);
      await call('patch', a.ownerToken, `/${a.productIds[0]}`)
        .send(body)
        .expect(400);
      expect(await snapshot(a.productIds[0])).toEqual(before);
    });
  });

  describe('PUT /:id/outlet', () => {
    const put = (
      id: number,
      outlet: number | 'all' | undefined,
      body: object,
    ) => call('put', a.ownerToken, `/${id}/outlet`, outlet).send(body);

    it('sets and clears the price override of the active outlet only', async () => {
      const id = a.productIds[0];
      const res = await put(id, a.outlets[1], { price: 12000.5 }).expect(200);
      expect(res.body).toEqual(await one(a.ownerToken, id, a.outlets[1]));
      expect(res.body).toMatchObject({
        price: 12000.5,
        defaultPrice: 10000,
        priceOverride: 12000.5,
        stock: 10,
      });
      expect(await one(a.ownerToken, id, a.outlets[0])).toMatchObject({
        price: 10000,
        priceOverride: null,
      });

      const stock = await put(id, a.outlets[1], { stock: 7 }).expect(200);
      expect(stock.body).toMatchObject({ stock: 7, priceOverride: 12000.5 });
      const cleared = await put(id, a.outlets[1], { price: null }).expect(200);
      expect(cleared.body).toMatchObject({
        price: 10000,
        priceOverride: null,
        stock: 7,
      });
      expect((await one(a.ownerToken, id, a.outlets[0])).stock).toBe(10);
    });

    it('needs an active outlet', async () => {
      for (const outlet of ['all' as const, undefined]) {
        const res = await put(a.productIds[0], outlet, { stock: 1 }).expect(
          400,
        );
        expect(res.body.message).toBe('Pilih cabang terlebih dahulu');
      }
    });

    it('accepts the limits', async () => {
      const max = { stock: MAX_INT, price: MAX_PRICE };
      const min = { stock: 0, price: 0 };
      for (const body of [max, min]) {
        const res = await put(a.productIds[0], a.outlets[0], body).expect(200);
        expect(res.body).toMatchObject(body);
      }
    });

    it.each([
      {},
      { lain: 1 },
      { stock: null },
      { stock: -1 },
      { stock: 1.5 },
      { stock: '' },
      { stock: MAX_INT + 1 },
      { price: '' },
      { price: -1 },
      { price: 1.234 },
      { price: 1000000000000 },
      { stock: 5, price: -1 },
    ])('rejects %j with 400', async (body) => {
      const before = await snapshot(a.productIds[0]);
      await put(a.productIds[0], a.outlets[0], body).expect(400);
      expect(await snapshot(a.productIds[0])).toEqual(before);
    });

    it('rejects a request without any body', async () => {
      await call(
        'put',
        a.ownerToken,
        `/${a.productIds[0]}/outlet`,
        a.outlets[0],
      ).expect(400);
    });

    it('creates a missing row, also when requests race', async () => {
      const id = a.productIds[0];
      for (let round = 0; round < 5; round++) {
        await db.outletProduct.deleteMany({ where: { productId: id } });
        await Promise.all([
          put(id, a.outlets[0], { stock: 4 }).expect(200),
          put(id, a.outlets[0], { price: 900 }).expect(200),
          put(id, a.outlets[0], { stock: 4 }).expect(200),
        ]);
        const rows = await db.outletProduct.findMany({
          where: { productId: id },
        });
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({ outletId: a.outlets[0], stock: 4 });
        expect(rows[0].price?.toNumber()).toBe(900);
      }
    });
  });

  describe('DELETE', () => {
    it('removes rows, image records and files of that product only', async () => {
      const ids: number[] = [];
      for (const name of ['Satu', 'Dua']) {
        const res = await call('post', a.ownerToken)
          .field('name', name)
          .field('price', '1')
          .attach('files', PNG, PNG_INFO)
          .expect(201);
        ids.push(res.body.id);
      }
      const kept = await snapshot(ids[1]);
      await call('delete', a.ownerToken, `/${ids[0]}`).expect(200);
      expect(await snapshot(ids[0])).toBeNull();
      const where = { productId: ids[0] };
      expect(await db.outletProduct.count({ where })).toBe(0);
      expect(await db.productImage.count({ where })).toBe(0);
      expect(await snapshot(ids[1])).toEqual(kept);
      expect(uploads()).toEqual(kept?.images.map((i) => basename(i.url)));
      await call('delete', a.ownerToken, `/${ids[0]}`).expect(404);
    });

    it('succeeds when the file is already gone', async () => {
      const id = a.productIds[0];
      await db.productImage.create({
        data: { productId: id, url: '/uploads/tidak-ada.png' },
      });
      await call('delete', a.ownerToken, `/${id}`).expect(200);
    });

    it('product used in a transaction is 409 and nothing is removed', async () => {
      const id = a.productIds[0];
      await call('patch', a.ownerToken, `/${id}`)
        .attach('files', PNG, PNG_INFO)
        .expect(200);
      await sell(a, id);
      const before = await snapshot(id);
      const res = await call('delete', a.ownerToken, `/${id}`).expect(409);
      expect(res.body.message).toBe(
        'Produk sudah dipakai di transaksi, tidak bisa dihapus',
      );
      expect(await snapshot(id)).toEqual(before);
      expect(uploads()).toHaveLength(1);
    });
  });

  it('a product of another business is 404 everywhere and stays unchanged', async () => {
    const id = b.productIds[0];
    await sell(b, b.productIds[1]);
    const before = await Promise.all(b.productIds.map(snapshot));
    const outlet = a.outlets[0];
    await call('get', a.ownerToken, `/${id}`, outlet).expect(404);
    await call('get', a.cashierTokens[0], `/${id}`).expect(404);
    await call('patch', a.ownerToken, `/${id}`, outlet)
      .field('name', 'Dibajak')
      .attach('files', PNG, PNG_INFO)
      .expect(404);
    await call('put', a.ownerToken, `/${id}/outlet`, outlet)
      .send({ stock: 1, price: 1 })
      .expect(404);
    await call('delete', a.ownerToken, `/${id}`, outlet).expect(404);
    // Yang sudah terjual pun 404, bukan 409.
    await call('delete', a.ownerToken, `/${b.productIds[1]}`).expect(404);
    expect(await Promise.all(b.productIds.map(snapshot))).toEqual(before);
    expect(uploads()).toEqual([]);
  });
});
