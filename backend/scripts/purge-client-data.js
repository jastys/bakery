const prisma = require('../src/db');

const confirmed = process.argv.includes('--confirm');

async function getScope() {
  const clients = await prisma.client.findMany({
    where: { isTemplate: false },
    select: { id: true }
  });
  const clientIds = clients.map((client) => client.id);
  const users = clientIds.length
    ? await prisma.clientUser.findMany({
      where: { clientId: { in: clientIds } },
      select: { id: true }
    })
    : [];

  return { clientIds, clientUserIds: users.map((user) => user.id) };
}

async function getSummary(scope) {
  const clientFilter = { in: scope.clientIds };
  const orderWhere = {
    OR: [
      { clientId: clientFilter },
      { createdByUserId: { in: scope.clientUserIds } }
    ]
  };

  const [clients, companies, addresses, users, invites, templates, prices, orders, loyaltyTransactions] = await Promise.all([
    prisma.client.count({ where: { id: clientFilter } }),
    prisma.company.count(),
    prisma.deliveryAddress.count({ where: { clientId: clientFilter } }),
    prisma.clientUser.count({ where: { clientId: clientFilter } }),
    prisma.clientInvite.count({ where: { clientId: clientFilter } }),
    prisma.orderTemplate.count({ where: { clientId: clientFilter } }),
    prisma.clientPrice.count({ where: { clientId: clientFilter } }),
    prisma.order.count({ where: orderWhere }),
    prisma.loyaltyTransaction.count({ where: { clientId: clientFilter } })
  ]);

  return { clients, companies, addresses, users, invites, templates, prices, orders, loyaltyTransactions };
}

function printSummary(summary) {
  console.log('Will delete:');
  for (const [name, count] of Object.entries(summary)) console.log(`- ${name}: ${count}`);
  console.log('Will keep: managers, products, price-category templates, and their prices.');
}

async function main() {
  const scope = await getScope();
  const summary = await getSummary(scope);
  printSummary(summary);

  if (!confirmed) {
    console.log('\nDry run only. To permanently delete this data, run with --confirm.');
    return;
  }

  if (!scope.clientIds.length) {
    console.log('\nThere are no client organizations to delete.');
    return;
  }

  const clientFilter = { in: scope.clientIds };
  await prisma.$transaction(async (tx) => {
    await tx.order.deleteMany({
      where: {
        OR: [
          { clientId: clientFilter },
          { createdByUserId: { in: scope.clientUserIds } }
        ]
      }
    });
    await tx.loyaltyTransaction.deleteMany({ where: { clientId: clientFilter } });
    await tx.client.deleteMany({ where: { id: clientFilter } });
    await tx.company.deleteMany({ where: { clients: { none: {} } } });
    await tx.syncLog.deleteMany();
  }, { timeout: 30000 });

  console.log('\nClient data was permanently deleted.');
}

main()
  .catch((error) => {
    console.error(`Client data purge failed: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
