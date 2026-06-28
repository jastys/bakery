const { Router } = require('express');
const { PrismaClient } = require('@prisma/client');
const { authenticateToken } = require('../middleware/auth');

const router = Router();
const prisma = new PrismaClient();

router.get('/active', authenticateToken, async (req, res) => {
  try {
    const now = new Date();
    const promotions = await prisma.promotion.findMany({
      where: {
        isActive: true,
        startsAt: { lte: now },
        OR: [
          { endsAt: { gte: now } },
          { endsAt: null }
        ]
      },
      orderBy: { createdAt: 'desc' }
    });

    res.json(promotions);
  } catch (err) {
    console.error('Promotions error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.post('/check', authenticateToken, async (req, res) => {
  try {
    const { items } = req.body;
    const { promotionService } = require('../services/promotionService');

    if (!items || !items.length) {
      return res.json({ applied: [], totalDiscount: 0 });
    }

    const result = await promotionService.checkPromotions(items, req.user.clientId);
    res.json(result);
  } catch (err) {
    console.error('Check promotions error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

module.exports = router;
