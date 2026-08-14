const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const BATCH_SIZE = 100;

async function runBatches(operations) {
  for (let index = 0; index < operations.length; index += BATCH_SIZE) {
    await prisma.$transaction(operations.slice(index, index + BATCH_SIZE), { timeout: 60_000 });
  }
}

async function main() {
  const source = path.join(__dirname, 'catalog-data.json');
  if (!fs.existsSync(source)) throw new Error('catalog-data.json is missing');

  const catalog = JSON.parse(fs.readFileSync(source, 'utf8'));
  if (catalog.version !== 1 || !Array.isArray(catalog.products) || !Array.isArray(catalog.templates) || !Array.isArray(catalog.prices)) {
    throw new Error('Unsupported catalog-data.json format');
  }

  await runBatches(catalog.products.map((product) => prisma.product.upsert({
    where: { externalId: product.externalId },
    update: {
      name: product.name,
      category: product.category,
      unit: product.unit,
      fullName: product.fullName,
      barcode: product.barcode,
      packageType: product.packageType,
      imageUrl: product.imageUrl,
      isActive: product.isActive,
      sortOrder: product.sortOrder
    },
    create: product
  })));

  await runBatches(catalog.templates.map((template) => prisma.client.upsert({
    where: { externalId: template.externalId },
    update: {
      name: template.name,
      description: template.description,
      status: 'active',
      isTemplate: true
    },
    create: {
      ...template,
      status: 'active',
      isTemplate: true
    }
  })));

  const products = await prisma.product.findMany({
    where: { externalId: { in: catalog.products.map((product) => product.externalId) } },
    select: { id: true, externalId: true }
  });
  const templates = await prisma.client.findMany({
    where: { externalId: { in: catalog.templates.map((template) => template.externalId) }, isTemplate: true },
    select: { id: true, externalId: true }
  });
  const productIds = new Map(products.map((product) => [product.externalId, product.id]));
  const templateIds = new Map(templates.map((template) => [template.externalId, template.id]));

  const priceOperations = catalog.prices.map((row) => {
    const clientId = templateIds.get(row.templateExternalId);
    const productId = productIds.get(row.productExternalId);
    if (!clientId || !productId) {
      throw new Error(`Catalog reference is missing: ${row.templateExternalId} / ${row.productExternalId}`);
    }
    return prisma.clientPrice.upsert({
      where: { clientId_productId: { clientId, productId } },
      update: { price: row.price, syncedAt: new Date() },
      create: { clientId, productId, price: row.price }
    });
  });
  await runBatches(priceOperations);

  console.log(`Catalog imported: ${products.length} products, ${templates.length} templates, ${priceOperations.length} prices`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
