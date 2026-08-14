const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function main() {
  const products = await prisma.product.findMany({
    where: { externalId: { not: null } },
    select: {
      externalId: true,
      name: true,
      category: true,
      unit: true,
      fullName: true,
      barcode: true,
      packageType: true,
      imageUrl: true,
      isActive: true,
      sortOrder: true
    },
    orderBy: { externalId: 'asc' }
  });

  const templates = await prisma.client.findMany({
    where: { isTemplate: true, externalId: { not: null } },
    select: {
      externalId: true,
      name: true,
      description: true,
      status: true
    },
    orderBy: { externalId: 'asc' }
  });

  const prices = await prisma.clientPrice.findMany({
    where: {
      client: { isTemplate: true, externalId: { not: null } },
      product: { externalId: { not: null } }
    },
    select: {
      price: true,
      client: { select: { externalId: true } },
      product: { select: { externalId: true } }
    },
    orderBy: [{ client: { externalId: 'asc' } }, { product: { externalId: 'asc' } }]
  });

  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    products,
    templates,
    prices: prices.map((row) => ({
      templateExternalId: row.client.externalId,
      productExternalId: row.product.externalId,
      price: row.price.toString()
    }))
  };

  const target = path.join(__dirname, 'catalog-data.json');
  fs.writeFileSync(target, `${JSON.stringify(payload)}\n`, 'utf8');
  console.log(`Catalog exported: ${products.length} products, ${templates.length} templates, ${prices.length} prices`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
