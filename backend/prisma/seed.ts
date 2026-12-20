import 'dotenv/config';
import { Outlet, PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

interface SeedProduct {
  name: string;
  category: string;
  price: number;
  trackStock: boolean;
  // harga override di cabang kedua (null = pakai harga default)
  secondOutletPrice?: number;
}

interface SeedBusiness {
  name: string;
  outlets: [string, string];
  owner: { username: string; fullName: string };
  cashiers: [{ username: string; fullName: string }, { username: string; fullName: string }];
  products: SeedProduct[];
}

const businesses: SeedBusiness[] = [
  {
    name: 'Kopi Senja',
    outlets: ['Senja Kemang', 'Senja Depok'],
    owner: { username: 'owner1', fullName: 'Owner Kopi Senja' },
    cashiers: [
      { username: 'kasir1a', fullName: 'Kasir Senja Kemang' },
      { username: 'kasir1b', fullName: 'Kasir Senja Depok' },
    ],
    products: [
      { name: 'Kopi Susu', category: 'Minuman', price: 18000, trackStock: true, secondOutletPrice: 16000 },
      { name: 'Americano', category: 'Minuman', price: 15000, trackStock: true },
      { name: 'Teh Tarik', category: 'Minuman', price: 12000, trackStock: true },
      { name: 'Croissant', category: 'Makanan', price: 20000, trackStock: true },
      { name: 'Air Mineral', category: 'Minuman', price: 5000, trackStock: false },
    ],
  },
  {
    name: 'Toko Makmur',
    outlets: ['Makmur Pusat', 'Makmur Cabang 2'],
    owner: { username: 'owner2', fullName: 'Owner Toko Makmur' },
    cashiers: [
      { username: 'kasir2a', fullName: 'Kasir Makmur Pusat' },
      { username: 'kasir2b', fullName: 'Kasir Makmur Cabang 2' },
    ],
    products: [
      { name: 'Beras 5kg', category: 'Sembako', price: 70000, trackStock: true, secondOutletPrice: 72000 },
      { name: 'Minyak Goreng 1L', category: 'Sembako', price: 18000, trackStock: true },
      { name: 'Gula Pasir 1kg', category: 'Sembako', price: 16000, trackStock: true },
      { name: 'Mie Instan', category: 'Makanan', price: 3500, trackStock: true },
      { name: 'Jasa Antar', category: 'Layanan', price: 10000, trackStock: false },
    ],
  },
];

async function seedBusiness(b: SeedBusiness) {
  const ownerHash = await bcrypt.hash('owner123', 10);
  const cashierHash = await bcrypt.hash('kasir123', 10);

  const business =
    (await prisma.business.findFirst({ where: { name: b.name } })) ??
    (await prisma.business.create({ data: { name: b.name } }));

  const outlets: Outlet[] = [];
  for (const name of b.outlets) {
    outlets.push(
      (await prisma.outlet.findFirst({ where: { businessId: business.id, name } })) ??
        (await prisma.outlet.create({ data: { businessId: business.id, name } })),
    );
  }

  await prisma.user.upsert({
    where: { username: b.owner.username },
    update: {},
    create: {
      businessId: business.id,
      username: b.owner.username,
      password: ownerHash,
      fullName: b.owner.fullName,
      role: 'OWNER',
    },
  });
  for (const [i, c] of b.cashiers.entries()) {
    await prisma.user.upsert({
      where: { username: c.username },
      update: {},
      create: {
        businessId: business.id,
        outletId: outlets[i].id,
        username: c.username,
        password: cashierHash,
        fullName: c.fullName,
        role: 'CASHIER',
      },
    });
  }

  for (const p of b.products) {
    const product =
      (await prisma.product.findFirst({ where: { businessId: business.id, name: p.name } })) ??
      (await prisma.product.create({
        data: {
          businessId: business.id,
          name: p.name,
          category: p.category,
          price: p.price,
          trackStock: p.trackStock,
        },
      }));
    for (const [i, outlet] of outlets.entries()) {
      const price = i === 1 && p.secondOutletPrice ? p.secondOutletPrice : null;
      await prisma.outletProduct.upsert({
        where: { outletId_productId: { outletId: outlet.id, productId: product.id } },
        update: {},
        create: { outletId: outlet.id, productId: product.id, price, stock: 20 },
      });
    }
  }
}

async function main() {
  for (const b of businesses) {
    await seedBusiness(b);
  }
  console.log({
    businesses: await prisma.business.count(),
    outlets: await prisma.outlet.count(),
    users: await prisma.user.count(),
    products: await prisma.product.count(),
    outletProducts: await prisma.outletProduct.count(),
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
