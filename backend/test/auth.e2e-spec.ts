import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  createTestApp,
  emailOfLength,
  Fixture,
  resetDb,
  seedTwoBusinesses,
  TEST_PASSWORD,
} from './helpers';

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let a: Fixture;
  let b: Fixture;

  const validBody = {
    businessName: 'Toko Baru',
    fullName: 'Budi Santoso',
    email: 'budi@example.com',
    username: 'budi',
    password: 'rahasia1',
  };

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(async () => {
    await resetDb();
    ({ a, b } = await seedTwoBusinesses());
  });

  const register = (body: object) =>
    request(app.getHttpServer()).post('/auth/register').send(body);
  const login = (username: string, password: string) =>
    request(app.getHttpServer())
      .post('/auth/login')
      .send({ username, password });
  const counts = async () => ({
    business: await prisma.business.count(),
    outlet: await prisma.outlet.count(),
    user: await prisma.user.count(),
  });

  describe('register', () => {
    it('membuat usaha, Cabang Utama, dan owner; token berfungsi', async () => {
      const res = await register(validBody).expect(201);
      expect(res.body.access_token).toEqual(expect.any(String));
      expect(res.body.outlets).toEqual([
        { id: expect.any(Number), name: 'Cabang Utama' },
      ]);
      expect(res.body.user).toEqual({
        id: expect.any(Number),
        username: 'budi',
        fullName: 'Budi Santoso',
        role: 'OWNER',
        businessId: expect.any(Number),
        businessName: 'Toko Baru',
        outletId: null,
      });
      expect(JSON.stringify(res.body)).not.toMatch(/password/i);

      await request(app.getHttpServer())
        .get('/users')
        .set('Authorization', `Bearer ${res.body.access_token}`)
        .expect(200);
    });

    it('menormalkan input: email huruf kecil, spasi dipangkas', async () => {
      const res = await register({
        businessName: '  Toko Baru  ',
        fullName: '  Budi  ',
        email: '  Budi@Example.COM ',
        username: '  budi  ',
        password: 'rahasia1',
      }).expect(201);
      expect(res.body.user.businessName).toBe('Toko Baru');
      expect(res.body.user.fullName).toBe('Budi');
      expect(res.body.user.username).toBe('budi');
      const row = await prisma.user.findUniqueOrThrow({
        where: { username: 'budi' },
      });
      expect(row.email).toBe('budi@example.com');
    });

    it('password 3 karakter -> 400', async () => {
      const before = await counts();
      await register({ ...validBody, password: 'abc' }).expect(400);
      expect(await counts()).toEqual(before);
    });

    it('password lebih dari 72 byte -> 400', async () => {
      await register({ ...validBody, password: 'a'.repeat(73) }).expect(400);
      // 37 karakter dua-byte = 74 byte
      await register({ ...validBody, password: 'é'.repeat(37) }).expect(400);
      await register({ ...validBody, password: 'a'.repeat(72) }).expect(201);
    });

    it.each([
      ['businessName', 'nama usaha', 100, 'a'.repeat(100), 'a'.repeat(101)],
      ['fullName', 'nama lengkap', 100, 'a'.repeat(100), 'a'.repeat(101)],
      ['username', 'username', 50, 'a'.repeat(50), 'a'.repeat(51)],
      ['email', 'email', 254, emailOfLength(254), emailOfLength(255)],
    ])(
      '%s: lebih dari batas -> 400, tepat di batas diterima',
      async (field, label, max, longest, tooLong) => {
        const before = await counts();
        const res = await register({ ...validBody, [field]: tooLong }).expect(
          400,
        );
        expect(res.body.message).toContain(`${label} maksimal ${max} karakter`);
        expect(await counts()).toEqual(before);
        // Spasi di tepi dipangkas lebih dulu, jadi tidak ikut dihitung.
        await register({ ...validBody, [field]: ` ${longest} ` }).expect(201);
      },
    );

    it('username tidak membedakan huruf besar: Budi lalu budi -> 409', async () => {
      const first = await register({ ...validBody, username: ' Budi ' });
      expect(first.status).toBe(201);
      expect(first.body.user.username).toBe('budi');
      const before = await counts();
      const res = await register({ ...validBody, email: 'lain@example.com' });
      expect(res.status).toBe(409);
      expect(res.body.message).toBe('Username sudah dipakai');
      expect(await counts()).toEqual(before);
    });

    it.each(['businessName', 'fullName', 'username'])(
      '%s kosong setelah dipangkas -> 400',
      async (field) => {
        const before = await counts();
        await register({ ...validBody, [field]: '   ' }).expect(400);
        expect(await counts()).toEqual(before);
      },
    );

    it.each(['businessName', 'fullName', 'username', 'email'])(
      '%s berisi karakter kontrol -> 400',
      async (field) => {
        const before = await counts();
        for (const char of ['\u0000', '\u001b', '\u007f']) {
          await register({
            ...validBody,
            [field]: `bu${char}di@example.com`,
          }).expect(400);
        }
        expect(await counts()).toEqual(before);
      },
    );

    it('email tidak valid atau hilang -> 400', async () => {
      await register({ ...validBody, email: 'bukan-email' }).expect(400);
      const { email, ...noEmail } = validBody;
      await register(noEmail).expect(400);
    });

    it('username dipakai usaha lain -> 409 tanpa Business/Outlet yatim', async () => {
      const before = await counts();
      const res = await register({ ...validBody, username: a.ownerUsername });
      expect(res.status).toBe(409);
      expect(res.body.message).toBe('Username sudah dipakai');
      expect(await counts()).toEqual(before);
    });

    it('email dipakai -> 409 (termasuk beda huruf besar) tanpa yatim', async () => {
      await register(validBody).expect(201);
      const before = await counts();
      for (const email of ['budi@example.com', 'BUDI@Example.com']) {
        const res = await register({
          ...validBody,
          username: 'budi2',
          email,
        });
        expect(res.status).toBe(409);
        expect(res.body.message).toBe('Email sudah dipakai');
      }
      expect(await counts()).toEqual(before);
    });

    it('businessId/outletId/role di body tidak dipakai', async () => {
      const beforeA = await prisma.user.findMany({
        where: { businessId: a.businessId },
        orderBy: { id: 'asc' },
      });
      const outletsA = await prisma.outlet.count({
        where: { businessId: a.businessId },
      });
      const businesses = await prisma.business.count();

      const res = await register({
        ...validBody,
        businessId: a.businessId,
        outletId: a.outlets[0],
        role: 'CASHIER',
        isActive: false,
        id: 1,
      }).expect(201);

      expect(res.body.user.role).toBe('OWNER');
      expect(res.body.user.businessId).not.toBe(a.businessId);
      expect(res.body.user.outletId).toBeNull();
      expect(await prisma.business.count()).toBe(businesses + 1);
      expect(
        await prisma.outlet.count({ where: { businessId: a.businessId } }),
      ).toBe(outletsA);
      expect(
        await prisma.user.findMany({
          where: { businessId: a.businessId },
          orderBy: { id: 'asc' },
        }),
      ).toEqual(beforeA);
      const created = await prisma.user.findUniqueOrThrow({
        where: { username: 'budi' },
      });
      expect(created).toMatchObject({
        role: 'OWNER',
        isActive: true,
        outletId: null,
      });
      expect(created.businessId).not.toBe(a.businessId);
      expect(created.businessId).not.toBe(b.businessId);
    });
  });

  describe('login', () => {
    it('owner mendapat semua cabang usahanya, urut id', async () => {
      const res = await login(a.ownerUsername, TEST_PASSWORD).expect(201);
      expect(res.body.user).toMatchObject({
        id: a.ownerId,
        role: 'OWNER',
        businessId: a.businessId,
        businessName: 'Usaha a',
        outletId: null,
      });
      expect(res.body.outlets.map((o: { id: number }) => o.id)).toEqual(
        a.outlets,
      );
      expect(JSON.stringify(res.body)).not.toMatch(/password/i);
    });

    it('kasir mendapat outletId dan hanya cabangnya', async () => {
      const res = await login(a.cashierUsernames[1], TEST_PASSWORD).expect(201);
      expect(res.body.user.role).toBe('CASHIER');
      expect(res.body.user.outletId).toBe(a.outlets[1]);
      expect(res.body.outlets).toEqual([
        { id: a.outlets[1], name: 'Cabang a2' },
      ]);
    });

    it('password salah dan user tak ada -> 401 pesan sama', async () => {
      const wrong = await login(a.ownerUsername, 'salah123').expect(401);
      const missing = await login('tidak-ada', 'salah123').expect(401);
      expect(missing.body.message).toBe(wrong.body.message);
    });

    it('user nonaktif -> 401 pesan sama dengan password salah', async () => {
      const wrong = await login(a.cashierUsernames[0], 'salah123').expect(401);
      await prisma.user.update({
        where: { id: a.cashierIds[0] },
        data: { isActive: false },
      });
      const res = await login(a.cashierUsernames[0], TEST_PASSWORD).expect(401);
      expect(res.body.message).toBe(wrong.body.message);
    });

    it('username berisi karakter kontrol -> 400', async () => {
      await login('bu\u0000di', TEST_PASSWORD).expect(400);
    });

    it('body tidak lengkap -> 400', async () => {
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({})
        .expect(400);
    });

    it('username tidak membedakan huruf besar', async () => {
      await register(validBody).expect(201);
      const res = await login(' BUDI ', 'rahasia1').expect(201);
      expect(res.body.user.username).toBe('budi');
    });

    it('hasil register bisa dipakai login', async () => {
      await register(validBody).expect(201);
      const res = await login('budi', 'rahasia1').expect(201);
      expect(res.body.user.role).toBe('OWNER');
      expect(res.body.outlets).toHaveLength(1);
    });
  });
});
