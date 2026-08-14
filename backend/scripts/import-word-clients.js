const fs = require('fs/promises');
const path = require('path');
const prisma = require('../src/db');

const dataPath = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(__dirname, 'word-clients.json');

function truncate(value, maxLength) {
  if (!value) return value;
  return value.length > maxLength ? `${value.slice(0, maxLength - 3)}...` : value;
}

function buildDescription(item) {
  const lines = [];
  if (item.routes?.length) lines.push(`Маршруты: ${item.routes.join('; ')}`);
  if (item.phones?.length) lines.push(`Телефоны/контакты: ${item.phones.join(', ')}`);
  if (item.notes?.length) lines.push(`Примечания: ${item.notes.join('; ')}`);
  if (item.sources?.length) lines.push(`Источник: ${item.sources.join(', ')}`);
  return truncate(lines.join('\n'), 4000);
}

function buildAddress(item) {
  return truncate(item.routes?.[0] || item.name, 1000);
}

async function upsertClient(item) {
  const description = buildDescription(item);
  const existingByExternalId = await prisma.client.findUnique({
    where: { externalId: item.externalId }
  });
  const existingByName = existingByExternalId
    ? null
    : await prisma.client.findFirst({
      where: { name: item.name, isTemplate: false }
    });
  const existing = existingByExternalId || existingByName;

  const data = {
    externalId: item.externalId,
    name: item.name,
    status: 'active',
    isTemplate: false,
    description
  };

  if (existing) {
    return prisma.client.update({
      where: { id: existing.id },
      data
    });
  }

  return prisma.client.create({ data });
}

async function upsertAddress(client, item) {
  return prisma.deliveryAddress.upsert({
    where: {
      clientId_externalId: {
        clientId: client.id,
        externalId: 'word-list-main'
      }
    },
    create: {
      clientId: client.id,
      externalId: 'word-list-main',
      name: 'Основная точка',
      address: buildAddress(item),
      isDefault: true
    },
    update: {
      name: 'Основная точка',
      address: buildAddress(item),
      isDefault: true
    }
  });
}

async function main() {
  const raw = await fs.readFile(dataPath, 'utf8');
  const items = JSON.parse(raw);
  if (!Array.isArray(items)) {
    throw new Error('Import file must contain an array');
  }

  let created = 0;
  let updated = 0;
  let addresses = 0;

  for (const item of items) {
    if (!item.externalId || !item.name) {
      throw new Error(`Bad item in import file: ${JSON.stringify(item)}`);
    }
    const existed = await prisma.client.findFirst({
      where: {
        OR: [
          { externalId: item.externalId },
          { name: item.name, isTemplate: false }
        ]
      },
      select: { id: true }
    });

    const client = await upsertClient(item);
    await upsertAddress(client, item);
    addresses += 1;
    if (existed) updated += 1;
    else created += 1;
  }

  console.log(`Imported organizations: ${created} created, ${updated} updated, ${addresses} points synced`);
}

main()
  .catch((error) => {
    console.error(`Word client import failed: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
