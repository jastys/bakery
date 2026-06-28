const { Router } = require('express');
const { PrismaClient } = require('@prisma/client');
const { authenticateToken, requireActiveClient } = require('../middleware/auth');

const router = Router();
const prisma = new PrismaClient();

router.get('/', authenticateToken, requireActiveClient, async (req, res) => {
  try {
    const products = await prisma.product.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' }
    });

    if (req.user.role === 'client') {
      const prices = await prisma.clientPrice.findMany({
        where: { clientId: req.user.clientId }
      });

      const priceMap = {};
      for (const p of prices) {
        priceMap[p.productId] = Number(p.price);
      }

      const result = products.map(product => ({
        ...product,
        price: priceMap[product.id] || null
      }));

      return res.json(result);
    }

    res.json(products.map(p => ({ ...p, price: null })));
  } catch (err) {
    console.error('Catalog error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.get('/categories', authenticateToken, requireActiveClient, async (req, res) => {
  try {
    const categories = await prisma.product.findMany({
      where: {
        isActive: true,
        category: { not: null }
      },
      select: { category: true },
      distinct: ['category'],
      orderBy: { category: 'asc' }
    });

    res.json(categories.map(c => c.category));
  } catch (err) {
    console.error('Categories error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

module.exports = router;
