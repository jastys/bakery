const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const promotionService = {
  async checkPromotions(items, clientId) {
    const now = new Date();
    const promotions = await prisma.promotion.findMany({
      where: {
        isActive: true,
        startsAt: { lte: now },
        OR: [
          { endsAt: { gte: now } },
          { endsAt: null }
        ]
      }
    });

    const appliedPromotions = [];
    let totalDiscount = 0;

    for (const promo of promotions) {
      const result = await this.evaluatePromotion(promo, items);
      if (result) {
        appliedPromotions.push(result);
        totalDiscount += result.discount;
      }
    }

    return { applied: appliedPromotions, totalDiscount: Number(totalDiscount.toFixed(2)) };
  },

  async evaluatePromotion(promo, items) {
    const conditions = typeof promo.conditions === 'string' ? JSON.parse(promo.conditions) : promo.conditions;

    if (!conditions) return null;

    switch (conditions.type) {
      case 'volume_discount': {
        const item = items.find(i => i.productId === conditions.product_id);
        if (item && Number(item.quantity) >= conditions.min_quantity) {
          const discountPercent = conditions.discount_percent || 0;
          const itemTotal = Number(item.quantity) * Number(item.price || 0);
          const discount = itemTotal * (discountPercent / 100);
          return { promotionId: promo.id, title: promo.title, type: 'volume', discount };
        }
        return null;
      }

      case 'combo': {
        const applicable = conditions.products.every(pid => {
          const item = items.find(i => i.productId === pid);
          return item && Number(item.quantity) >= (conditions.min_each || 1);
        });
        if (applicable) {
          const discountPercent = conditions.discount_percent || 0;
          const comboItems = items.filter(i => conditions.products.includes(i.productId));
          const comboTotal = comboItems.reduce((sum, i) => sum + Number(i.quantity) * Number(i.price || 0), 0);
          const discount = comboTotal * (discountPercent / 100);
          return { promotionId: promo.id, title: promo.title, type: 'combo', discount };
        }
        return null;
      }

      case 'free_item': {
        const trigger = items.find(i => i.productId === conditions.trigger_product_id);
        if (trigger && Number(trigger.quantity) >= conditions.trigger_min_quantity) {
          const freeQty = conditions.gift_quantity || 1;
          const freeItemPrice = Number(trigger.price || 0);
          const discount = freeItemPrice * freeQty;
          return { promotionId: promo.id, title: promo.title, type: 'free_item', discount };
        }
        return null;
      }

      case 'discount_percent': {
        const total = items.reduce((sum, i) => sum + Number(i.quantity) * Number(i.price || 0), 0);
        const discount = total * (Number(promo.discountValue || 0) / 100);
        return { promotionId: promo.id, title: promo.title, type: 'percent', discount };
      }

      case 'discount_amount':
        return { promotionId: promo.id, title: promo.title, type: 'amount', discount: Number(promo.discountValue || 0) };

      default:
        return null;
    }
  }
};

module.exports = { promotionService };
