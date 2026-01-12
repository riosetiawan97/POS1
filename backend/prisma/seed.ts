const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');
const prisma = new PrismaClient();

async function main() {
    const hashedPassword = await bcrypt.hash('admin', 10);
    const user = await prisma.user.upsert({
        where: { username: 'admin' },
        update: {},
        create: {
            username: 'admin',
            password: hashedPassword,
            role: 'ADMIN',
        },
    });

    const hashedCashierPassword = await bcrypt.hash('kasir', 10);
    const cashier = await prisma.user.upsert({
        where: { username: 'kasir' },
        update: {},
        create: {
            username: 'kasir',
            password: hashedCashierPassword,
            role: 'CASHIER',
        },
    });

    console.log({ user, cashier });
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
