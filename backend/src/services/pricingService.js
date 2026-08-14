const prisma = require('../db');

function mergePriceRows(priceRows, clientId, priceTemplateId) {
  const map = {};

  for (const price of priceRows) {
    if (price.clientId === priceTemplateId) {
      map[price.productId] = Number(price.price);
    }
  }

  for (const price of priceRows) {
    if (price.clientId === clientId) {
      if (!priceTemplateId || map[price.productId] != null) {
        map[price.productId] = Number(price.price);
      }
    }
  }

  return map;
}

const pricingService = {
  async getClientPrice(clientId, productId, db = prisma) {
    const prices = await this.getClientPrices(clientId, db);
    return prices[productId] ?? null;
  },

  async getClientPrices(clientId, db = prisma) {
    const client = await db.client.findUnique({
      where: { id: clientId },
      select: { id: true, priceTemplateId: true }
    });

    if (!client) return {};

    const priceOwnerIds = client.priceTemplateId
      ? [client.priceTemplateId, client.id]
      : [client.id];

    const prices = await db.clientPrice.findMany({
      where: { clientId: { in: priceOwnerIds } }
    });

    return mergePriceRows(prices, client.id, client.priceTemplateId);
  }
};

module.exports = { pricingService, mergePriceRows };
