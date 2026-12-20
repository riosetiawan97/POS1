import { INestApplication, ModuleMetadata } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaModule } from '../src/prisma/prisma.module';

/** Password semua user dari seedTwoBusinesses(). */
export const TEST_PASSWORD = 'rahasia123';

/** Email sah sepanjang `length` karakter (sekitar 254). */
export const emailOfLength = (length: number) => {
  const prefix = `${'a'.repeat(64)}@${'b'.repeat(63)}.${'c'.repeat(63)}.`;
  return `${prefix}${'d'.repeat(length - prefix.length - 4)}.com`;
};

export type Fixture = {
  businessId: number;
  outlets: [number, number];
  ownerId: number;
  ownerUsername: string;
  ownerToken: string;
  /** Kasir ke-i bertugas di outlets[i]. */
  cashierIds: [number, number];
  cashierUsernames: [string, string];
  cashierTokens: [string, string];
  /**
   * [0] lacak stok, [1] tidak lacak stok (trackStock=false).
   * Di tiap cabang: stok 10, tanpa harga khusus.
   */
  productIds: number[];
};

/** Aplikasi lengkap seperti main.ts, plus controller/module khusus tes. */
export async function createTestApp(
  extra: Pick<ModuleMetadata, 'controllers' | 'imports'> = {},
): Promise<INestApplication<App>> {
  const module = await Test.createTestingModule({
    imports: [AppModule, PrismaModule, ...(extra.imports ?? [])],
    controllers: extra.controllers,
  }).compile();
  const app = module.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  return app;
}

/** Token dengan bentuk payload yang sama seperti AuthService.login. */
export function signToken(payload: {
  sub: number;
  businessId: number;
  role: Role;
}): string {
  return new JwtService({ secret: process.env.JWT_SECRET }).sign(payload, {
    expiresIn: '1h',
  });
}

/** Kosongkan semua tabel. ID sengaja tidak diulang dari 1. */
export async function resetDb(): Promise<void> {
  await withTestDb(async (db) => {
    // Semua tabel lain merujuk ke Business, jadi ikut kosong lewat CASCADE.
    await db.$executeRaw`TRUNCATE TABLE "Business" CASCADE`;
  });
}

export async function seedTwoBusinesses(): Promise<{
  a: Fixture;
  b: Fixture;
}> {
  return withTestDb(async (db) => ({
    a: await seedBusiness(db, 'a'),
    b: await seedBusiness(db, 'b'),
  }));
}

/** Satu-satunya jalan helper ini ke database: menolak selain DB `*_test`. */
async function withTestDb<T>(fn: (db: PrismaClient) => Promise<T>): Promise<T> {
  const datasourceUrl = process.env.DATABASE_URL ?? '';
  const name = URL.canParse(datasourceUrl)
    ? new URL(datasourceUrl).pathname.slice(1)
    : '';
  if (!name.endsWith('_test')) {
    throw new Error(
      'Ditolak: nama database harus berakhiran _test. Jalankan lewat `npm run test:e2e`.',
    );
  }
  const db = new PrismaClient({ datasourceUrl });
  try {
    return await fn(db);
  } finally {
    await db.$disconnect();
  }
}

async function seedBusiness(db: PrismaClient, key: string): Promise<Fixture> {
  const password = await bcrypt.hash(TEST_PASSWORD, 4);
  const { id: businessId } = await db.business.create({
    data: { name: `Usaha ${key}` },
  });

  const createOutlet = async (n: number) =>
    (
      await db.outlet.create({
        data: { businessId, name: `Cabang ${key}${n}` },
      })
    ).id;
  const outlets: [number, number] = [
    await createOutlet(1),
    await createOutlet(2),
  ];

  const createUser = (username: string, role: Role, outletId: number | null) =>
    db.user.create({
      data: { businessId, username, password, role, outletId },
    });
  const owner = await createUser(`owner-${key}`, 'OWNER', null);
  const cashier1 = await createUser(`kasir-${key}1`, 'CASHIER', outlets[0]);
  const cashier2 = await createUser(`kasir-${key}2`, 'CASHIER', outlets[1]);

  const productIds: number[] = [];
  for (const trackStock of [true, false]) {
    const product = await db.product.create({
      data: {
        businessId,
        name: `Produk ${key}${productIds.length + 1}`,
        price: 10000,
        trackStock,
        outletProducts: {
          create: outlets.map((outletId) => ({ outletId, stock: 10 })),
        },
      },
    });
    productIds.push(product.id);
  }

  const tokenFor = (user: { id: number; role: Role }) =>
    signToken({ sub: user.id, businessId, role: user.role });
  return {
    businessId,
    outlets,
    ownerId: owner.id,
    ownerUsername: owner.username,
    ownerToken: tokenFor(owner),
    cashierIds: [cashier1.id, cashier2.id],
    cashierUsernames: [cashier1.username, cashier2.username],
    cashierTokens: [tokenFor(cashier1), tokenFor(cashier2)],
    productIds,
  };
}
