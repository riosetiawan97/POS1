import { Controller, Get, INestApplication, Req } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import request from 'supertest';
import { App } from 'supertest/types';
import { Auth } from '../src/auth/auth.decorator';
import { PrismaService } from '../src/prisma/prisma.service';
import { TenantContext } from '../src/tenant/tenant-context';
import {
  createTestApp,
  Fixture,
  resetDb,
  seedTwoBusinesses,
  signToken,
  TEST_PASSWORD,
} from './helpers';

@Controller('test')
class TestController {
  constructor(
    private readonly tenant: TenantContext,
    private readonly prisma: PrismaService,
  ) {}

  @Get('context')
  @Auth()
  context() {
    return this.tenant.get();
  }

  @Get('owner')
  @Auth('OWNER')
  owner() {
    return this.tenant.get();
  }

  @Get('user')
  @Auth()
  user(@Req() req: Request) {
    return req.user;
  }

  @Get('outlets')
  @Auth()
  outlets() {
    return this.prisma.scoped.outlet.findMany({ orderBy: { id: 'asc' } });
  }
}

describe('@Auth (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let a: Fixture;
  let b: Fixture;

  beforeAll(async () => {
    app = await createTestApp({ controllers: [TestController] });
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(async () => {
    await resetDb();
    ({ a, b } = await seedTwoBusinesses());
  });

  function get(path: string, token?: string, outletHeader?: string) {
    const req = request(app.getHttpServer()).get(`/test/${path}`);
    if (token !== undefined) req.set('Authorization', `Bearer ${token}`);
    if (outletHeader !== undefined) req.set('X-Outlet-Id', outletHeader);
    return req;
  }

  const ownerContext = (outletId: number | null) => ({
    userId: a.ownerId,
    businessId: a.businessId,
    role: 'OWNER',
    outletId,
  });
  const cashierContext = (outletId: number) => ({
    userId: a.cashierIds[0],
    businessId: a.businessId,
    role: 'CASHIER',
    outletId,
  });

  describe('token', () => {
    it('tanpa token -> 401', () => get('context').expect(401));

    it('token rusak -> 401', () => get('context', 'bukan.jwt').expect(401));

    it('token bertanda tangan kunci lain -> 401', () => {
      const token = new JwtService({ secret: 'kunci-lain' }).sign({
        sub: a.ownerId,
        businessId: a.businessId,
        role: 'OWNER',
      });
      return get('context', token).expect(401);
    });

    it('user dinonaktifkan -> token lama 401', async () => {
      await get('context', a.cashierTokens[0]).expect(200);
      await prisma.user.update({
        where: { id: a.cashierIds[0] },
        data: { isActive: false },
      });
      await get('context', a.cashierTokens[0]).expect(401);
    });

    it('user dihapus -> token lama 401', async () => {
      await prisma.user.delete({ where: { id: a.cashierIds[0] } });
      await get('context', a.cashierTokens[0]).expect(401);
    });

    it('businessId token tidak cocok dengan user -> 401', () =>
      get(
        'context',
        signToken({ sub: a.ownerId, businessId: b.businessId, role: 'OWNER' }),
      ).expect(401));

    it.each([{ businessId: undefined }, { sub: undefined }, { sub: 'x' }])(
      'klaim token tidak lengkap/salah tipe %p -> 401',
      (claims) => {
        const token = signToken({
          sub: a.ownerId,
          businessId: a.businessId,
          role: 'OWNER',
          ...(claims as object),
        });
        return get('context', token).expect(401);
      },
    );

    it('role di token diabaikan, role dari DB yang berlaku', async () => {
      const forged = signToken({
        sub: a.cashierIds[0],
        businessId: a.businessId,
        role: 'OWNER',
      });
      await get('owner', forged).expect(403);
      await get('context', forged)
        .expect(200)
        .expect(cashierContext(a.outlets[0]));
    });

    it('perubahan role berlaku untuk token lama', async () => {
      const token = a.cashierTokens[0];
      await get('owner', token).expect(403);
      await prisma.user.update({
        where: { id: a.cashierIds[0] },
        data: { role: 'OWNER', outletId: null },
      });
      await get('owner', token).expect(200).expect({
        userId: a.cashierIds[0],
        businessId: a.businessId,
        role: 'OWNER',
        outletId: null,
      });
    });

    it('request.user tidak memuat password', async () => {
      const res = await get('user', a.ownerToken).expect(200);
      expect(res.body).toEqual(ownerContext(null));
    });
  });

  describe('cabang aktif owner', () => {
    it.each([undefined, '', 'all'])('header %p -> null', (header) =>
      get('context', a.ownerToken, header)
        .expect(200)
        .expect(ownerContext(null)),
    );

    it('cabang milik usaha sendiri -> aktif', () =>
      get('context', a.ownerToken, String(a.outlets[1]))
        .expect(200)
        .expect(ownerContext(a.outlets[1])));

    it('cabang usaha lain -> 403', () =>
      get('context', a.ownerToken, String(b.outlets[0])).expect(403));

    it.each(['2147483647', '99999999999999999999'])(
      'cabang yang tidak ada (%p) -> 403',
      (header) => get('context', a.ownerToken, header).expect(403),
    );

    it.each(['abc', '0', '-1', '1.5', '1e3', '0x1', '1,2', 'ALL'])(
      'header tidak valid %p -> 400',
      (header) => get('context', a.ownerToken, header).expect(400),
    );
  });

  describe('cabang aktif kasir', () => {
    it('header diabaikan, termasuk yang rusak', async () => {
      const headers = [
        undefined,
        'all',
        'abc',
        '-1',
        String(a.outlets[1]),
        String(b.outlets[0]),
      ];
      for (const header of headers) {
        await get('context', a.cashierTokens[0], header)
          .expect(200)
          .expect(cashierContext(a.outlets[0]));
      }
    });

    it('tanpa cabang -> 403', async () => {
      await prisma.user.update({
        where: { id: a.cashierIds[0] },
        data: { outletId: null },
      });
      await get('context', a.cashierTokens[0]).expect(403);
      await get('context', a.cashierTokens[0], String(a.outlets[0])).expect(
        403,
      );
    });

    it('pindah cabang berlaku untuk token lama', async () => {
      await prisma.user.update({
        where: { id: a.cashierIds[0] },
        data: { outletId: a.outlets[1] },
      });
      await get('context', a.cashierTokens[0])
        .expect(200)
        .expect(cashierContext(a.outlets[1]));
    });
  });

  describe('role', () => {
    it('@Auth(OWNER): owner 200, kasir 403', async () => {
      await get('owner', a.ownerToken).expect(200);
      await get('owner', a.cashierTokens[0]).expect(403);
    });

    it('controller users: owner 200, kasir 403', async () => {
      const users = (token: string) =>
        request(app.getHttpServer())
          .get('/users')
          .set('Authorization', `Bearer ${token}`);
      await users(a.ownerToken).expect(200);
      await users(a.cashierTokens[0]).expect(403);
    });
  });

  it('konteks tidak tercampur antar request paralel', async () => {
    const requests = Array.from({ length: 10 }, () => [a, b]).flat();
    const responses = await Promise.all(
      requests.map((f) => get('outlets', f.ownerToken)),
    );
    responses.forEach((res, i) => {
      const rows = res.body as { id: number }[];
      expect(rows.map((o) => o.id)).toEqual(requests[i].outlets);
    });
  });

  it('login menghasilkan payload { sub, businessId, role }', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: a.ownerUsername, password: TEST_PASSWORD })
      .expect(201);
    const { access_token: token } = res.body as { access_token: string };
    const claims: Record<string, unknown> = app.get(JwtService).decode(token);
    delete claims.iat;
    delete claims.exp;
    expect(claims).toEqual({
      sub: a.ownerId,
      businessId: a.businessId,
      role: 'OWNER',
    });
    await get('context', token).expect(200).expect(ownerContext(null));
  });
});
