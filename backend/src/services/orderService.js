const { PrismaClient } = require('@prisma/client');
const { pricingService } = require('./pricingService');
const { promotionService } = require('./promotionService');

const prisma = new PrismaClient();

const LOYALTY_CONFIG = {
  earnRate: 100,   // 1 балл за каждые 100 ₽
  maxSpendPercent: 20  // макс 20% суммы можно покрыть баллами
};

const orderService = {
  async createOrder({ clientId, items, deliveryDate, comment, loyaltyToUse }) {
    return prisma.$transaction(async (tx) => {
      const prices = await pricingService.getClientPrices(clientId);
      const products = await tx.product.findMany({
        where: { isActive: true }
      });
      const productMap = {};
      for (const p of products) {
        productMap[p.id] = p;
      }

      const orderItems = [];
      let subtotal = 0;

      for (const item of items) {
        const price = prices[item.productId];
        if (!price) {
          throw new Error(`Товар ${item.productId} не имеет цены для данного клиента`);
        }

        const product = productMap[item.productId];
        if (!product) {
          throw new Error(`Товар ${item.productId} не найден`);
        }

        const total = Number((price * Number(item.quantity)).toFixed(2));
        subtotal += total;

        orderItems.push({
          productId: item.productId,
          productName: product.name,
          quantity: Number(item.quantity),
          price,
          total
        });
      }

      const { applied: appliedPromotions, totalDiscount } = await promotionService.checkPromotions(orderItems, clientId);
      const afterDiscount = Math.max(0, subtotal - totalDiscount);

      let loyaltyUsed = 0;
      if (loyaltyToUse > 0) {
        const maxLoyalty = afterDiscount * (LOYALTY_CONFIG.maxSpendPercent / 100);
        loyaltyUsed = Math.min(Number(loyaltyToUse), maxLoyalty);
      }

      const totalAmount = Number((afterDiscount - loyaltyUsed).toFixed(2));
      const loyaltyEarned = Math.floor(totalAmount / LOYALTY_CONFIG.earnRate);

      const order = await tx.order.create({
        data: {
          clientId,
          deliveryDate,
          comment,
          totalAmount,
          loyaltyUsed,
          loyaltyEarned,
          status: 'new',
          items: {
            create: orderItems
          }
        },
        include: { items: true }
      });

      if (loyaltyUsed > 0) {
        await tx.client.update({
          where: { id: clientId },
          data: {
            loyaltyPoints: { decrement: Math.round(loyaltyUsed) }
          }
        });
      }

      await tx.client.update({
        where: { id: clientId },
        data: {
          loyaltyPoints: { increment: loyaltyEarned }
        }
      });

      return order;
    });
  }
};

module.exports = { orderService };
