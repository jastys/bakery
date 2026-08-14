const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME || 'Администратор';

  if (!email || !password) {
    throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD before running this script');
  }

  if (password.length < 12 || password.length > 128) {
    throw new Error('ADMIN_PASSWORD must be 12-128 characters');
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const manager = await prisma.manager.upsert({
    where: { email },
    update: {
      name,
      passwordHash,
      role: 'admin'
    },
    create: {
      name,
      email,
      passwordHash,
      role: 'admin'
    },
    select: {
      id: true,
      email: true,
      name: true,
      role: true
    }
  });

  console.log(`Admin ready: ${manager.email} (${manager.id})`);
}

main()
  .catch((error) => {
    console.error(error.message || error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
