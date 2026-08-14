const prisma = require('../db');
const { notificationService } = require('./notificationService');
const { pricingService } = require('./pricingService');

const LOYALTY_CONFIG = {
  earnRate: 100,   // 1 балл за каждые 100 ₽
  maxSpendPercent: 20  // макс 20% суммы можно покрыть баллами
};

function toCents(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) throw new Error('Некорректная сумма');
  return Math.round(numeric * 100);
}

function fromCents(cents) {
  return cents / 100;
}

const orderService = {
  async createOrder({ clientId, createdByUserId, items, deliveryDate, comment, loyaltyToUse, addressId }) {
    if (items.length > 200) {
      throw new Error('Слишком много позиций в заказе');
    }

    const result = await prisma.$transaction(async (tx) => {
      const client = await tx.client.findUnique({
        where: { id: clientId },
        include: { manager: { select: { maxUserId: true } } }
      });

      if (!client) {
        throw new Error('Клиент не найден');
      }

      let deliveryAddress = null;
      if (addressId) {
        deliveryAddress = await tx.deliveryAddress.findFirst({
          where: { id: addressId, clientId },
          select: { id: true, name: true, address: true }
        });

        if (!deliveryAddress) {
          throw new Error('Адрес доставки не найден');
        }
      }

      const prices = await pricingService.getClientPrices(clientId, tx);

      const products = await tx.product.findMany({
        where: { isActive: true }
      });
      const productMap = {};
      for (const p of products) {
        productMap[p.id] = p;
      }

      const orderItems = [];
      let subtotalCents = 0;

      for (const item of items) {
        const quantity = Number(item.quantity);
        if (!item.productId || !Number.isFinite(quantity) || quantity <= 0) {
          throw new Error('В заказе есть товар с некорректным количеством');
        }

        const rawPrice = prices[item.productId];
        if (rawPrice == null) {
          throw new Error(`Товар ${item.productId} не имеет цены для данного клиента`);
        }

        const priceCents = toCents(rawPrice);
        const price = fromCents(priceCents);

        if (quantity > 100000 || !Number.isFinite(price * quantity)) {
          throw new Error('Слишком большое количество товара');
        }

        const product = productMap[item.productId];
        if (!product) {
          throw new Error(`Товар ${item.productId} не найден`);
        }

        const totalCents = Math.round(priceCents * quantity);
        const total = fromCents(totalCents);
        subtotalCents += totalCents;

        orderItems.push({
          productId: item.productId,
          productName: product.name,
          quantity,
          price,
          total
        });
      }

      let loyaltyUsed = 0;
      if (loyaltyToUse > 0) {
        const requested = Math.floor(Number(loyaltyToUse));
        const maxLoyalty = Math.floor(fromCents(subtotalCents) * (LOYALTY_CONFIG.maxSpendPercent / 100));
        loyaltyUsed = Math.min(requested, maxLoyalty, Math.max(0, client.loyaltyPoints));
      }

      const totalAmount = fromCents(subtotalCents - toCents(loyaltyUsed));

      if (!Number.isFinite(totalAmount)) {
        throw new Error('Некорректная сумма заказа');
      }

      const loyaltyEarned = totalAmount > 0 ? Math.floor(totalAmount / LOYALTY_CONFIG.earnRate) : 0;

        const order = await tx.order.create({
          data: {
            clientId,
            createdByUserId: createdByUserId || null,
          deliveryAddressId: deliveryAddress?.id || null,
          deliveryAddressText: deliveryAddress ? `${deliveryAddress.name}: ${deliveryAddress.address}` : null,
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
        include: { items: true, deliveryAddress: true, client: true }
      });

      if (loyaltyUsed > 0) {
        const debited = await tx.client.updateMany({
          where: { id: clientId, loyaltyPoints: { gte: Math.round(loyaltyUsed) } },
          data: { loyaltyPoints: { decrement: Math.round(loyaltyUsed) } }
        });
        if (debited.count !== 1) throw new Error('Недостаточно бонусных баллов');
      }

      if (loyaltyEarned > 0) {
        await tx.client.update({
          where: { id: clientId },
          data: { loyaltyPoints: { increment: loyaltyEarned } }
        });
      }
      if (loyaltyUsed > 0) {
        await tx.loyaltyTransaction.create({
          data: { clientId, orderId: order.id, kind: 'spent', points: -Math.round(loyaltyUsed) }
        });
      }
      if (loyaltyEarned > 0) {
        await tx.loyaltyTransaction.create({
          data: { clientId, orderId: order.id, kind: 'earned', points: loyaltyEarned }
        });
      }

      return { order, client };
    });

    await notificationService.notifyNewOrder(
      result.order,
      result.client,
      result.client.manager?.maxUserId
    );

    return result.order;
  }
};

module.exports = { orderService, toCents, fromCents };
