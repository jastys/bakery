const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const pricingService = {
  async getClientPrice(clientId, productId) {
    const clientPrice = await prisma.clientPrice.findUnique({
      where: {
        clientId_productId: { clientId, productId }
      }
    });

    return clientPrice ? Number(clientPrice.price) : null;
  },

  async getClientPrices(clientId) {
    const prices = await prisma.clientPrice.findMany({
      where: { clientId }
    });

    const map = {};
    for (const p of prices) {
      map[p.productId] = Number(p.price);
    }
    return map;
  }
};

module.exports = { pricingService };
