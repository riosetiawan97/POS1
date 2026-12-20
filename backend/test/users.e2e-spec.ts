import { INestApplication } from '@nestjs/common';
import { PrismaClient, User } from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types';
import {
  createTestApp,
  emailOfLength,
  Fixture,
  resetDb,
  seedTwoBusinesses,
  signToken,
  TEST_PASSWORD,
} from './helpers';

type Method = 'get' | 'post' | 'patch' | 'delete';

const MAX_INT = 2147483647;
const LAST_OWNER = 'Usaha harus punya minimal satu owner aktif';

describe('Users (e2e)', () => {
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

  const call = (
    method: Method,
    token: string,
    path: string | number = '',
    body?: object,
  ) =>
    request(app.getHttpServer())
      [method](`/users${path === '' ? '' : `/${path}`}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  const login = (username: string, password: string) =>
    request(app.getHttpServer())
      .post('/auth/login')
      .send({ username, password });
  const row = (id: number) => db.user.findUniqueOrThrow({ where: { id } });
  const countUsers = () => db.user.count();
  const activeOwners = () =>
    db.user.count({
      where: { businessId: a.businessId, role: 'OWNER', isActive: true },
    });

  /** Owner tambahan di usaha A, langsung lewat database. */
  const addOwner = async (
    username: string,
    isActive = true,
  ): Promise<{ user: User; token: string }> => {
    const user = await db.user.create({
      data: {
        businessId: a.businessId,
        username,
        password: 'x',
        role: 'OWNER',
        isActive,
      },
    });
    const token = signToken({
      sub: user.id,
      businessId: a.businessId,
      role: 'OWNER',
    });
    return { user, token };
  };

  const newCashier = () => ({
    username: 'kasir-baru',
    password: 'rahasia1',
    role: 'CASHIER',
    outletId: a.outlets[1],
  });

  describe('access', () => {
    it.each<[Method, string]>([
      ['get', ''],
      ['post', ''],
      ['patch', '/1'],
      ['delete', '/1'],
    ])('%s /users%s requires login', async (method, path) => {
      await request(app.getHttpServer())[method](`/users${path}`).expect(401);
    });

    it('cashier gets 403 on every route and nothing changes', async () => {
      const token = a.cashierTokens[0];
      const id = a.cashierIds[1];
      const before = await row(id);
      const total = await countUsers();
      await call('get', token).expect(403);
      await call('post', token, '', newCashier()).expect(403);
      await call('patch', token, id, { fullName: 'x' }).expect(403);
      await call('patch', token, a.cashierIds[0], { role: 'OWNER' }).expect(
        403,
      );
      await call('delete', token, id).expect(403);
      expect(await row(id)).toEqual(before);
      expect(await countUsers()).toBe(total);
    });
  });

  describe('GET /users', () => {
    it('lists only own users in the documented shape, ordered by id', async () => {
      // Menulis ulang baris pertama, supaya urutan fisik tabel berubah.
      await db.user.update({
        where: { id: a.ownerId },
        data: { fullName: 'Pemilik', email: 'pemilik@example.com' },
      });
      const res = await call('get', a.ownerToken).expect(200);
      expect(res.body).toEqual([
        {
          id: a.ownerId,
          username: a.ownerUsername,
          fullName: 'Pemilik',
          email: 'pemilik@example.com',
          role: 'OWNER',
          outletId: null,
          outlet: null,
          isActive: true,
        },
        ...[0, 1].map((i) => ({
          id: a.cashierIds[i],
          username: a.cashierUsernames[i],
          fullName: null,
          email: null,
          role: 'CASHIER',
          outletId: a.outlets[i],
          outlet: { name: `Cabang a${i + 1}` },
          isActive: true,
        })),
      ]);
    });
  });

  describe('POST /users', () => {
    it('creates a cashier who can log in at the chosen outlet', async () => {
      const res = await call('post', a.ownerToken, '', {
        ...newCashier(),
        username: '  kasir-baru ',
        fullName: '  Kasir Baru ',
        email: ' Kasir@Example.COM ',
      }).expect(201);
      expect(res.body).toEqual({
        id: expect.any(Number),
        username: 'kasir-baru',
        fullName: 'Kasir Baru',
        email: 'kasir@example.com',
        role: 'CASHIER',
        outletId: a.outlets[1],
        outlet: { name: 'Cabang a2' },
        isActive: true,
      });
      const stored = await row(res.body.id);
      expect(stored.businessId).toBe(a.businessId);
      expect(stored.password).not.toContain('rahasia1');

      const session = await login('kasir-baru', 'rahasia1').expect(201);
      expect(session.body.user.outletId).toBe(a.outlets[1]);
    });

    it.each([[{}], [{ outletId: null }]])(
      'creates an owner without outlet (%j)',
      async (extra) => {
        const res = await call('post', a.ownerToken, '', {
          username: 'owner-baru',
          password: 'rahasia1',
          role: 'OWNER',
          ...extra,
        }).expect(201);
        expect(res.body).toMatchObject({
          role: 'OWNER',
          outletId: null,
          outlet: null,
        });
        const session = await login('owner-baru', 'rahasia1').expect(201);
        await call('get', session.body.access_token).expect(200);
      },
    );

    it('empty or null fullName and email are stored as null, more than once', async () => {
      for (const [i, empty] of ['', '   ', null].entries()) {
        const res = await call('post', a.ownerToken, '', {
          ...newCashier(),
          username: `kosong-${i}`,
          fullName: empty,
          email: empty,
        }).expect(201);
        expect(res.body).toMatchObject({ fullName: null, email: null });
      }
    });

    it('ignores businessId, id and isActive from the client', async () => {
      const res = await call('post', a.ownerToken, '', {
        ...newCashier(),
        id: 1,
        businessId: b.businessId,
        isActive: false,
      }).expect(201);
      expect(res.body.id).not.toBe(1);
      expect(await row(res.body.id)).toMatchObject({
        businessId: a.businessId,
        isActive: true,
      });
    });

    it('cashier without an outlet of this business is 400', async () => {
      const total = await countUsers();
      for (const outletId of [
        undefined,
        null,
        b.outlets[0],
        MAX_INT,
        MAX_INT + 1,
        0,
        -1,
        1.5,
        String(a.outlets[0]),
      ]) {
        const res = await call('post', a.ownerToken, '', {
          ...newCashier(),
          outletId,
        }).expect(400);
        expect(JSON.stringify(res.body.message)).toMatch(/cabang/i);
      }
      expect(await countUsers()).toBe(total);
    });

    it('owner with an outletId is 400', async () => {
      await call('post', a.ownerToken, '', {
        ...newCashier(),
        role: 'OWNER',
      }).expect(400);
    });

    it.each([
      ['missing username', { username: undefined }],
      ['blank username', { username: '  ' }],
      ['non-string username', { username: 5 }],
      ['missing password', { password: undefined }],
      ['short password', { password: 'abcde' }],
      ['password over 72 bytes', { password: 'é'.repeat(37) }],
      ['invalid email', { email: 'bukan-email' }],
      ['non-string fullName', { fullName: 5 }],
      ['missing role', { role: undefined }],
      ['unknown role', { role: 'ADMIN' }],
      ['NUL in username', { username: 'ka\u0000sir' }],
      ['NUL in fullName', { fullName: 'Ka\u0000sir' }],
      ['NUL in email', { email: 'ka\u0000sir@example.com' }],
    ])('rejects %s with 400', async (_label, override) => {
      const total = await countUsers();
      await call('post', a.ownerToken, '', {
        ...newCashier(),
        ...override,
      }).expect(400);
      expect(await countUsers()).toBe(total);
    });

    it.each([
      [
        'username over 50',
        { username: 'a'.repeat(51) },
        /username maksimal 50/,
      ],
      [
        'fullName over 100',
        { fullName: 'a'.repeat(101) },
        /nama lengkap maksimal 100/,
      ],
      ['email over 254', { email: emailOfLength(255) }, /email maksimal 254/],
    ])('rejects %s with 400', async (_label, override, message) => {
      const total = await countUsers();
      const res = await call('post', a.ownerToken, '', {
        ...newCashier(),
        ...override,
      }).expect(400);
      expect(JSON.stringify(res.body.message)).toMatch(message);
      expect(await countUsers()).toBe(total);
    });

    it('accepts fields at their maximum length', async () => {
      const longest = {
        username: 'a'.repeat(50),
        fullName: 'b'.repeat(100),
        email: emailOfLength(254),
      };
      const res = await call('post', a.ownerToken, '', {
        ...newCashier(),
        ...longest,
      }).expect(201);
      expect(res.body).toMatchObject(longest);
    });

    it('lowercases the username, so a different case is a duplicate', async () => {
      const res = await call('post', a.ownerToken, '', {
        ...newCashier(),
        username: 'Kasir-BARU',
      }).expect(201);
      expect(res.body.username).toBe('kasir-baru');
      await call('post', a.ownerToken, '', newCashier()).expect(409);
    });

    it('username or email used anywhere is 409 naming the field', async () => {
      await db.user.update({
        where: { id: b.ownerId },
        data: { email: 'b@example.com' },
      });
      const total = await countUsers();
      const name = await call('post', a.ownerToken, '', {
        ...newCashier(),
        username: b.ownerUsername,
      }).expect(409);
      expect(name.body.message).toBe('Username sudah dipakai');
      const email = await call('post', a.ownerToken, '', {
        ...newCashier(),
        email: 'B@Example.com',
      }).expect(409);
      expect(email.body.message).toBe('Email sudah dipakai');
      expect(await countUsers()).toBe(total);
    });
  });

  describe('PATCH /users/:id', () => {
    it('changes only what is sent', async () => {
      const id = a.cashierIds[0];
      const before = await row(id);
      const res = await call('patch', a.ownerToken, id, {
        username: ' kasir-x ',
        fullName: ' Kasir X ',
        email: ' X@Example.com ',
      }).expect(200);
      const item = {
        id,
        username: 'kasir-x',
        fullName: 'Kasir X',
        email: 'x@example.com',
        role: 'CASHIER',
        outletId: a.outlets[0],
        outlet: { name: 'Cabang a1' },
        isActive: true,
      };
      expect(res.body).toEqual(item);
      expect((await row(id)).password).toBe(before.password);

      const same = await call('patch', a.ownerToken, id, {}).expect(200);
      expect(same.body).toEqual(item);
      // Nilai miliknya sendiri bukan duplikat.
      await call('patch', a.ownerToken, id, {
        username: 'kasir-x',
        email: 'x@example.com',
      }).expect(200);
    });

    it('lowercases the username, so a different case is a duplicate', async () => {
      const [first, second] = a.cashierIds;
      const res = await call('patch', a.ownerToken, first, {
        username: ' Kasir-X ',
      }).expect(200);
      expect(res.body.username).toBe('kasir-x');
      expect((await row(first)).username).toBe('kasir-x');
      await call('patch', a.ownerToken, second, {
        username: 'KASIR-X',
      }).expect(409);
    });

    it.each([
      [
        'username over 50',
        { username: 'a'.repeat(51) },
        /username maksimal 50/,
      ],
      [
        'fullName over 100',
        { fullName: 'a'.repeat(101) },
        /nama lengkap maksimal 100/,
      ],
      ['email over 254', { email: emailOfLength(255) }, /email maksimal 254/],
    ])(
      'rejects %s with 400 and changes nothing',
      async (_label, body, message) => {
        const id = a.cashierIds[0];
        const before = await row(id);
        const res = await call('patch', a.ownerToken, id, body).expect(400);
        expect(JSON.stringify(res.body.message)).toMatch(message);
        expect(await row(id)).toEqual(before);
      },
    );

    it('accepts fields at their maximum length', async () => {
      const longest = {
        username: 'a'.repeat(50),
        fullName: 'b'.repeat(100),
        email: emailOfLength(254),
      };
      const res = await call('patch', a.ownerToken, a.cashierIds[0], longest);
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject(longest);
    });

    it.each(['', null])('%j clears fullName and email', async (empty) => {
      const id = a.cashierIds[0];
      await db.user.update({
        where: { id },
        data: { fullName: 'Ada', email: 'ada@example.com' },
      });
      const res = await call('patch', a.ownerToken, id, {
        fullName: empty,
        email: empty,
      }).expect(200);
      expect(res.body).toMatchObject({ fullName: null, email: null });
    });

    it('ignores businessId and id from the client', async () => {
      const id = a.cashierIds[0];
      const before = await row(id);
      await call('patch', a.ownerToken, id, {
        id: MAX_INT,
        businessId: b.businessId,
      }).expect(200);
      expect(await row(id)).toEqual(before);
    });

    it.each([
      ['null username', { username: null }],
      ['blank username', { username: ' ' }],
      ['null password', { password: null }],
      ['empty password', { password: '' }],
      ['short password', { password: 'abcde' }],
      ['password over 72 bytes', { password: 'a'.repeat(73) }],
      ['invalid email', { email: 'bukan-email' }],
      ['null role', { role: null }],
      ['unknown role', { role: 'ADMIN' }],
      ['null isActive', { isActive: null }],
      ['non-boolean isActive', { isActive: 'false' }],
      ['cashier with null outletId', { outletId: null }],
      ['NUL in username', { username: 'ka\u0000sir' }],
      ['NUL in fullName', { fullName: 'Ka\u0000sir' }],
      ['NUL in email', { email: 'ka\u0000sir@example.com' }],
    ])('rejects %s with 400 and changes nothing', async (_label, body) => {
      const id = a.cashierIds[0];
      const before = await row(id);
      await call('patch', a.ownerToken, id, body).expect(400);
      expect(await row(id)).toEqual(before);
    });

    it('duplicate username or email is 409 naming the field', async () => {
      await db.user.update({
        where: { id: b.ownerId },
        data: { email: 'b@example.com' },
      });
      const id = a.cashierIds[0];
      const before = await row(id);
      const name = await call('patch', a.ownerToken, id, {
        username: b.ownerUsername,
      }).expect(409);
      expect(name.body.message).toBe('Username sudah dipakai');
      const email = await call('patch', a.ownerToken, id, {
        email: 'b@example.com',
      }).expect(409);
      expect(email.body.message).toBe('Email sudah dipakai');
      expect(await row(id)).toEqual(before);
    });

    it('a new password works at the next login and the old one fails', async () => {
      const username = a.cashierUsernames[0];
      const res = await call('patch', a.ownerToken, a.cashierIds[0], {
        password: 'password-baru',
      }).expect(200);
      expect(JSON.stringify(res.body)).not.toMatch(/password|\$2/);
      await login(username, 'password-baru').expect(201);
      await login(username, TEST_PASSWORD).expect(401);
    });

    it('moving a cashier applies to the old token on the next request', async () => {
      const token = a.cashierTokens[0];
      const myOutlets = async () =>
        (
          await request(app.getHttpServer())
            .get('/outlets')
            .set('Authorization', `Bearer ${token}`)
            .expect(200)
        ).body.map((o: { id: number }) => o.id);
      expect(await myOutlets()).toEqual([a.outlets[0]]);
      const res = await call('patch', a.ownerToken, a.cashierIds[0], {
        outletId: a.outlets[1],
      }).expect(200);
      expect(res.body).toMatchObject({
        outletId: a.outlets[1],
        outlet: { name: 'Cabang a2' },
      });
      expect(await myOutlets()).toEqual([a.outlets[1]]);
    });

    it('deactivating and reactivating applies to the old token', async () => {
      const id = a.cashierIds[0];
      const status = async () =>
        (
          await request(app.getHttpServer())
            .get('/outlets')
            .set('Authorization', `Bearer ${a.cashierTokens[0]}`)
        ).status;
      const off = await call('patch', a.ownerToken, id, {
        isActive: false,
      }).expect(200);
      expect(off.body.isActive).toBe(false);
      expect(await status()).toBe(401);
      await login(a.cashierUsernames[0], TEST_PASSWORD).expect(401);
      await call('patch', a.ownerToken, id, { isActive: true }).expect(200);
      expect(await status()).toBe(200);
    });

    it('promoting clears the outlet; role changes apply to the old token', async () => {
      const id = a.cashierIds[0];
      const token = a.cashierTokens[0];
      const res = await call('patch', a.ownerToken, id, {
        role: 'OWNER',
      }).expect(200);
      expect(res.body).toMatchObject({
        role: 'OWNER',
        outletId: null,
        outlet: null,
      });
      await call('get', token).expect(200);

      await call('patch', a.ownerToken, id, {
        role: 'CASHIER',
        outletId: a.outlets[1],
      }).expect(200);
      await call('get', token).expect(403);
    });

    it('an owner cannot have an outletId', async () => {
      const { user } = await addOwner('owner-2');
      await call('patch', a.ownerToken, user.id, {
        outletId: a.outlets[0],
      }).expect(400);
      await call('patch', a.ownerToken, a.cashierIds[0], {
        role: 'OWNER',
        outletId: a.outlets[0],
      }).expect(400);
      expect(await row(user.id)).toEqual(user);
      expect(await row(a.cashierIds[0])).toMatchObject({
        role: 'CASHIER',
        outletId: a.outlets[0],
      });
      await call('patch', a.ownerToken, user.id, { outletId: null }).expect(
        200,
      );
    });

    it('a cashier needs an outlet of this business', async () => {
      const { user } = await addOwner('owner-2');
      for (const outletId of [undefined, null, b.outlets[0], MAX_INT]) {
        await call('patch', a.ownerToken, user.id, {
          role: 'CASHIER',
          outletId,
        }).expect(400);
      }
      expect(await row(user.id)).toEqual(user);
      await call('patch', a.ownerToken, a.cashierIds[0], {
        outletId: b.outlets[0],
      }).expect(400);
      expect((await row(a.cashierIds[0])).outletId).toBe(a.outlets[0]);
      // Cabang yang sudah ada di baris kasir cukup.
      await call('patch', a.ownerToken, a.cashierIds[0], {
        role: 'CASHIER',
      }).expect(200);
    });
  });

  describe('DELETE /users/:id', () => {
    it('deletes a user and returns the deleted item without password', async () => {
      const id = a.cashierIds[0];
      const res = await call('delete', a.ownerToken, id).expect(200);
      expect(res.body).toEqual({
        id,
        username: a.cashierUsernames[0],
        fullName: null,
        email: null,
        role: 'CASHIER',
        outletId: a.outlets[0],
        outlet: { name: 'Cabang a1' },
        isActive: true,
      });
      expect(await db.user.findUnique({ where: { id } })).toBeNull();
      await call('delete', a.ownerToken, id).expect(404);
    });

    it('a user with transactions is 409 advising to deactivate', async () => {
      const id = a.cashierIds[0];
      await db.transaction.create({
        data: {
          businessId: a.businessId,
          outletId: a.outlets[0],
          userId: id,
          totalAmount: 10000,
        },
      });
      const before = await row(id);
      const res = await call('delete', a.ownerToken, id).expect(409);
      expect(res.body.message).toMatch(/nonaktifkan/i);
      expect(await row(id)).toEqual(before);
    });
  });

  describe('ids', () => {
    it.each<Method>(['patch', 'delete'])(
      '%s: invalid id is 400, unknown or out-of-range id is 404',
      async (method) => {
        for (const id of ['abc', '1.5']) {
          await call(method, a.ownerToken, id, {}).expect(400);
        }
        for (const id of [MAX_INT, 99999999999, 0, -1]) {
          const res = await call(method, a.ownerToken, id, {}).expect(404);
          expect(res.body.message).toBe('User tidak ditemukan');
        }
      },
    );

    it('users of another business are 404 and unchanged', async () => {
      for (const id of [b.ownerId, b.cashierIds[0]]) {
        const before = await row(id);
        await call('patch', a.ownerToken, id, {
          fullName: 'Dibajak',
          password: 'dibajak1',
          isActive: false,
        }).expect(404);
        await call('delete', a.ownerToken, id).expect(404);
        expect(await row(id)).toEqual(before);
      }
    });
  });

  describe('self and last active owner', () => {
    it('nobody can deactivate or delete themselves', async () => {
      await addOwner('owner-2');
      const before = await row(a.ownerId);
      const off = await call('patch', a.ownerToken, a.ownerId, {
        isActive: false,
      }).expect(400);
      expect(off.body.message).toMatch(/diri sendiri/);
      const del = await call('delete', a.ownerToken, a.ownerId).expect(400);
      expect(del.body.message).toMatch(/diri sendiri/);
      expect(await row(a.ownerId)).toEqual(before);
    });

    it('an owner may edit and demote themselves while another is active', async () => {
      await addOwner('owner-2');
      await call('patch', a.ownerToken, a.ownerId, {
        fullName: 'Saya',
        isActive: true,
      }).expect(200);
      await call('patch', a.ownerToken, a.ownerId, {
        role: 'CASHIER',
        outletId: a.outlets[0],
      }).expect(200);
      await call('get', a.ownerToken).expect(403);
    });

    it('the only active owner stays; inactive and foreign owners do not count', async () => {
      await addOwner('owner-nonaktif', false);
      const before = await row(a.ownerId);
      const tries = [
        () =>
          call('patch', a.ownerToken, a.ownerId, {
            role: 'CASHIER',
            outletId: a.outlets[0],
          }),
        () => call('patch', a.ownerToken, a.ownerId, { isActive: false }),
        () => call('delete', a.ownerToken, a.ownerId),
      ];
      for (const attempt of tries) {
        const res = await attempt().expect(400);
        expect(res.body.message).toBe(LAST_OWNER);
      }
      expect(await row(a.ownerId)).toEqual(before);
    });

    it('an inactive owner can be demoted or deleted', async () => {
      const one = await addOwner('nonaktif-1', false);
      const two = await addOwner('nonaktif-2', false);
      await call('patch', a.ownerToken, one.user.id, {
        role: 'CASHIER',
        outletId: a.outlets[0],
      }).expect(200);
      await call('delete', a.ownerToken, two.user.id).expect(200);
    });

    const ROUNDS = 10;
    const attacks: [string, (token: string, id: number) => request.Test][] = [
      [
        'demote',
        (token, id) =>
          call('patch', token, id, {
            role: 'CASHIER',
            outletId: a.outlets[0],
          }),
      ],
      [
        'deactivate',
        (token, id) => call('patch', token, id, { isActive: false }),
      ],
      ['delete', (token, id) => call('delete', token, id)],
    ];

    it.each(attacks)(
      'two owners who %s each other at once leave exactly one active',
      async (_label, attack) => {
        for (let round = 0; round < ROUNDS; round++) {
          await db.user.deleteMany({
            where: { businessId: a.businessId, role: 'OWNER' },
          });
          const x = await addOwner(`x-${round}`);
          const y = await addOwner(`y-${round}`);
          const results = await Promise.all([
            attack(x.token, y.user.id),
            attack(y.token, x.user.id),
          ]);
          const statuses = results.map((r) => r.status).sort();
          expect(statuses[0]).toBe(200);
          // 401/403: yang kalah baru diperiksa guard setelah lawannya selesai.
          expect([400, 401, 403]).toContain(statuses[1]);
          for (const res of results.filter((r) => r.status === 400)) {
            expect(res.body.message).toBe(LAST_OWNER);
          }
          expect(await activeOwners()).toBe(1);
        }
      },
      30_000,
    );
  });
});
