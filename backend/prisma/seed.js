const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

const adminPassword = process.env.ADMIN_SEED_PASSWORD || 'admin123';
const managerPassword = process.env.MANAGER_SEED_PASSWORD || 'manager123';

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed demo data in production. Use prisma/create-admin.js instead.');
  }

  console.log('Seeding database...');

  const adminManager = await prisma.manager.upsert({
    where: { email: 'admin@bakery.ru' },
    update: {},
    create: {
      name: 'Администратор',
      email: 'admin@bakery.ru',
      passwordHash: await bcrypt.hash(adminPassword, 10),
      role: 'admin'
    }
  });

  const manager1 = await prisma.manager.upsert({
    where: { email: 'manager@bakery.ru' },
    update: {},
    create: {
      name: 'Петрова А.',
      email: 'manager@bakery.ru',
      passwordHash: await bcrypt.hash(managerPassword, 10),
      role: 'manager'
    }
  });

  const client1 = await prisma.client.upsert({
    where: { externalId: 'C-001' },
    update: { status: 'active' },
    create: {
      externalId: 'C-001',
      name: 'ООО «Магнит»',
      inn: '7725123456',
      managerId: manager1.id,
      status: 'active',
      description: 'Сеть розничных магазинов у дома, 14 точек. Поставка хлеба ежедневно к 06:00.',
      loyaltyPoints: 240
    }
  });

  const client2 = await prisma.client.upsert({
    where: { externalId: 'C-002' },
    update: { status: 'active' },
    create: {
      externalId: 'C-002',
      name: 'ИП Иванов',
      inn: '5018123456',
      managerId: manager1.id,
      status: 'active',
      description: 'Кофейня в БЦ «Север», 1 точка. Сдоба и батоны 3 раза в неделю.',
      loyaltyPoints: 120
    }
  });

  await prisma.client.upsert({
    where: { externalId: 'C-003' },
    update: {},
    create: {
      externalId: 'C-003',
      name: 'ООО «Пекарь+»',
      inn: '7733004455',
      maxUserId: 'demo-pending-user',
      status: 'pending',
      description: 'Новая столовая при заводе. Просим подключить: нужны хлеб ч/б и булочки ежедневно, ~200 шт/день. Контакт: Сергей, +7 900 000-00-00.',
      loyaltyPoints: 0
    }
  });

  const img = (id) => `https://images.unsplash.com/photo-${id}?w=600&q=80&auto=format&fit=crop`;
  const products = [
    { externalId: 'P-001', name: 'Хлеб ч/б', category: 'Хлеб', unit: 'шт', sortOrder: 1, price: 24.00, imageUrl: img('1509440159596-0249088772ff') },
    { externalId: 'P-002', name: 'Батон нарезной', category: 'Хлеб', unit: 'шт', sortOrder: 2, price: 15.50, imageUrl: img('1549931319-a545dcf3bc73') },
    { externalId: 'P-003', name: 'Булочка с маком', category: 'Сдоба', unit: 'шт', sortOrder: 3, price: 8.00, imageUrl: img('1598373182133-52452f7691ef') },
    { externalId: 'P-004', name: 'Пирожок с мясом', category: 'Сдоба', unit: 'шт', sortOrder: 4, price: 12.00, imageUrl: img('1568254183919-78a4f43a2877') },
    { externalId: 'P-005', name: 'Торт «Наполеон»', category: 'Торты', unit: 'шт', sortOrder: 5, price: 450.00, imageUrl: img('1565958011703-44f9829ba187') },
    { externalId: 'P-006', name: 'Печенье овсяное', category: 'Печенье', unit: 'кг', sortOrder: 6, price: 180.00, imageUrl: img('1499636136210-6f4ee915583e') },
    { externalId: 'P-007', name: 'Сухари ржаные', category: 'Хлеб', unit: 'упак', sortOrder: 7, price: 35.00, imageUrl: img('1534620808146-d33bb39128b2') },
    { externalId: 'P-008', name: 'Пряники медовые', category: 'Печенье', unit: 'кг', sortOrder: 8, price: 220.00, imageUrl: img('1481391319762-47dff72954d9') }
  ];

  for (const p of products) {
    const { price, ...productData } = p;
    await prisma.product.upsert({
      where: { externalId: p.externalId },
      update: { name: productData.name, category: productData.category, unit: productData.unit, sortOrder: productData.sortOrder, imageUrl: productData.imageUrl },
      create: productData
    });
  }

  const dbProducts = await prisma.product.findMany();
  for (const dbProd of dbProducts) {
    const seedProduct = products.find(p => p.externalId === dbProd.externalId);
    if (!seedProduct) continue;

    await prisma.clientPrice.upsert({
      where: {
        clientId_productId: { clientId: client1.id, productId: dbProd.id }
      },
      update: { price: seedProduct.price },
      create: { clientId: client1.id, productId: dbProd.id, price: seedProduct.price }
    });

    const client2Price = seedProduct.price * (dbProd.externalId === 'P-001' ? 1 : 0.95);
    await prisma.clientPrice.upsert({
      where: {
        clientId_productId: { clientId: client2.id, productId: dbProd.id }
      },
      update: { price: Number(client2Price.toFixed(2)) },
      create: { clientId: client2.id, productId: dbProd.id, price: Number(client2Price.toFixed(2)) }
    });
  }

  await prisma.deliveryAddress.createMany({
    data: [
      { clientId: client1.id, name: 'Основной склад', address: 'ул. Промышленная, 5, цех 2', isDefault: true },
      { clientId: client1.id, name: 'Магазин №1', address: 'ул. Ленина, 42', isDefault: false }
    ]
  });

  const firstThreeProducts = dbProducts.slice(0, 3);
  await prisma.orderTemplate.create({
    data: {
      clientId: client1.id,
      name: 'Ежедневный',
      items: JSON.stringify(
        firstThreeProducts.map((p, i) => ({
          productId: p.id,
          productName: p.name,
          quantity: (i + 1) * 10
        }))
      )
    }
  });

  console.log('Seed completed successfully');
  console.log(`Created: 2 managers, 2 clients, ${products.length} products, 2 addresses, 1 template`);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
