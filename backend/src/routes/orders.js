const { Router } = require('express');
const prisma = require('../db');
const { authenticateToken, requireClientToken, requireActiveClient, requireClientRole } = require('../middleware/auth');
const { orderService } = require('../services/orderService');

const router = Router();

router.post('/', authenticateToken, requireClientToken, requireActiveClient, requireClientRole('owner', 'operator'), async (req, res) => {
  if (req.user.role !== 'client') {
    return res.status(403).json({ error: 'Только клиенты могут создавать заказы' });
  }

  try {
    const { items, deliveryDate, comment, loyaltyToUse, addressId } = req.body;

    if (!Array.isArray(items) || !items.length) {
      return res.status(400).json({ error: 'Корзина пуста' });
    }

    const selectedAddressId = addressId || req.user.deliveryAddressId || null;
    if (req.user.deliveryAddressId && addressId && addressId !== req.user.deliveryAddressId) {
      return res.status(403).json({ error: 'Заказ можно оформить только на назначенную точку' });
    }

    const recentCount = await prisma.order.count({
      where: { clientId: req.user.clientId, createdAt: { gte: new Date(Date.now() - 3600000) } }
    });
    if (recentCount >= 10) {
      return res.status(429).json({ error: 'Слишком много заказов' });
    }

    const order = await orderService.createOrder({
      clientId: req.user.clientId,
      createdByUserId: req.user.userId || req.user.id,
      items,
      deliveryDate: deliveryDate ? new Date(deliveryDate) : null,
      comment,
      loyaltyToUse: loyaltyToUse || 0,
      addressId: selectedAddressId
    });

    res.status(201).json(order);
  } catch (err) {
    console.error('Create order error:', err);
    res.status(400).json({ error: 'Ошибка при создании заказа' });
  }
});

router.get('/', authenticateToken, requireClientToken, requireActiveClient, async (req, res) => {
  try {
    const where = {};

    if (req.user.role === 'client') {
      where.clientId = req.user.clientId;
      if (req.user.deliveryAddressId) where.deliveryAddressId = req.user.deliveryAddressId;
    } else if (req.user.role === 'manager') {
      where.managerId = req.user.id;
    }

    const orders = await prisma.order.findMany({
      where,
      include: {
        items: true,
        deliveryAddress: true,
        client: { select: { id: true, name: true } }
      },
      orderBy: { createdAt: 'desc' }
    });

    res.json(orders);
  } catch (err) {
    console.error('Orders list error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.get('/:id', authenticateToken, requireClientToken, requireActiveClient, async (req, res) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: {
        items: { include: { product: true } },
        deliveryAddress: true,
        client: { select: { id: true, name: true } }
      }
    });

    if (!order) {
      return res.status(404).json({ error: 'Заказ не найден' });
    }

    if (req.user.role === 'client' && order.clientId !== req.user.clientId) {
      return res.status(403).json({ error: 'Это не ваш заказ' });
    }

    if (req.user.role === 'client' && req.user.deliveryAddressId && order.deliveryAddressId !== req.user.deliveryAddressId) {
      return res.status(403).json({ error: 'Нет доступа к заказу другой точки' });
    }

    res.json(order);
  } catch (err) {
    console.error('Order detail error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

module.exports = router;
