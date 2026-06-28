const { Router } = require('express');
const { PrismaClient } = require('@prisma/client');
const { authenticateToken, requireActiveClient } = require('../middleware/auth');
const { orderService } = require('../services/orderService');

const router = Router();
const prisma = new PrismaClient();

router.post('/', authenticateToken, requireActiveClient, async (req, res) => {
  if (req.user.role !== 'client') {
    return res.status(403).json({ error: 'Только клиенты могут создавать заказы' });
  }

  try {
    const { items, deliveryDate, comment, loyaltyToUse } = req.body;

    if (!items || !items.length) {
      return res.status(400).json({ error: 'Корзина пуста' });
    }

    const order = await orderService.createOrder({
      clientId: req.user.clientId,
      items,
      deliveryDate: deliveryDate ? new Date(deliveryDate) : null,
      comment,
      loyaltyToUse: loyaltyToUse || 0
    });

    res.status(201).json(order);
  } catch (err) {
    console.error('Create order error:', err);
    res.status(400).json({ error: err.message || 'Ошибка при создании заказа' });
  }
});

router.get('/', authenticateToken, async (req, res) => {
  try {
    const where = {};

    if (req.user.role === 'client') {
      where.clientId = req.user.clientId;
    } else if (req.user.role === 'manager') {
      where.managerId = req.user.id;
    }

    const orders = await prisma.order.findMany({
      where,
      include: {
        items: true,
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

router.get('/:id', authenticateToken, async (req, res) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: {
        items: { include: { product: true } },
        client: { select: { id: true, name: true } }
      }
    });

    if (!order) {
      return res.status(404).json({ error: 'Заказ не найден' });
    }

    if (req.user.role === 'client' && order.clientId !== req.user.clientId) {
      return res.status(403).json({ error: 'Это не ваш заказ' });
    }

    res.json(order);
  } catch (err) {
    console.error('Order detail error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

module.exports = router;
