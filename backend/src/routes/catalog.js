const { Router } = require('express');
const prisma = require('../db');
const { authenticateToken, requireClientToken, requireActiveClient } = require('../middleware/auth');
const { pricingService } = require('../services/pricingService');

const router = Router();

router.get('/', authenticateToken, requireClientToken, requireActiveClient, async (req, res) => {
  try {
    const products = await prisma.product.findMany({
      where: {
        isActive: true,
        externalId: { not: null }
      },
      orderBy: { sortOrder: 'asc' }
    });

    if (req.user.role === 'client') {
      const priceMap = await pricingService.getClientPrices(req.user.clientId);
      const result = products
        .filter(product => priceMap[product.id] != null)
        .map(product => ({
        ...product,
        price: priceMap[product.id]
        }));

      return res.json(result);
    }

    res.json(products.map(p => ({ ...p, price: null })));
  } catch (err) {
    console.error('Catalog error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.get('/categories', authenticateToken, requireClientToken, requireActiveClient, async (req, res) => {
  try {
    const products = await prisma.product.findMany({
      where: { isActive: true, externalId: { not: null }, category: { not: null } },
      select: { category: true, id: true },
      orderBy: { sortOrder: 'asc' }
    });

    const priceMap = req.user.role === 'client'
      ? await pricingService.getClientPrices(req.user.clientId)
      : null;
    const visible = req.user.role === 'client'
      ? products.filter(product => priceMap[product.id] != null)
      : products;
    res.json([...new Set(visible.map(product => product.category))]);
  } catch (err) {
    console.error('Categories error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

module.exports = router;
