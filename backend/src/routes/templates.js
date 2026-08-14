const { Router } = require('express');
const prisma = require('../db');
const { authenticateToken, requireActiveClient, requireClientRole } = require('../middleware/auth');

const router = Router();

router.get('/', authenticateToken, requireActiveClient, async (req, res) => {
  if (req.user.role !== 'client') {
    return res.status(403).json({ error: 'Только клиенты' });
  }

  try {
    const templates = await prisma.orderTemplate.findMany({
      where: {
        clientId: req.user.clientId,
        ...(req.user.deliveryAddressId
          ? { OR: [{ deliveryAddressId: req.user.deliveryAddressId }, { deliveryAddressId: null }] }
          : {})
      },
      orderBy: { createdAt: 'desc' }
    });

    const result = templates.map((t) => ({
      ...t,
      items: JSON.parse(t.items)
    }));

    res.json(result);
  } catch (err) {
    console.error('Templates list error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.post('/', authenticateToken, requireActiveClient, requireClientRole('owner', 'operator'), async (req, res) => {
  if (req.user.role !== 'client') {
    return res.status(403).json({ error: 'Только клиенты' });
  }

  try {
    const { name, items } = req.body;

    if (!name) {
      return res.status(400).json({ error: 'name обязателен' });
    }

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'items должен быть непустым массивом' });
    }

    const template = await prisma.orderTemplate.create({
      data: {
        clientId: req.user.clientId,
        deliveryAddressId: req.user.deliveryAddressId || null,
        name,
        items: JSON.stringify(items)
      }
    });

    res.status(201).json({
      ...template,
      items: JSON.parse(template.items)
    });
  } catch (err) {
    console.error('Create template error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.delete('/:id', authenticateToken, requireActiveClient, requireClientRole('owner', 'operator'), async (req, res) => {
  if (req.user.role !== 'client') {
    return res.status(403).json({ error: 'Только клиенты' });
  }

  try {
    const existing = await prisma.orderTemplate.findUnique({
      where: { id: req.params.id }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Шаблон не найден' });
    }

    if (existing.clientId !== req.user.clientId) {
      return res.status(403).json({ error: 'Это не ваш шаблон' });
    }
    if (req.user.deliveryAddressId && existing.deliveryAddressId && existing.deliveryAddressId !== req.user.deliveryAddressId) {
      return res.status(403).json({ error: 'Нет доступа к шаблону другой точки' });
    }

    await prisma.orderTemplate.delete({ where: { id: req.params.id } });
    res.json({ message: 'Шаблон удалён' });
  } catch (err) {
    console.error('Delete template error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

module.exports = router;
