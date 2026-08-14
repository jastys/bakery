const { Router } = require('express');
const prisma = require('../db');
const { authenticateToken, requireActiveClient, requireClientRole } = require('../middleware/auth');

const router = Router();

router.get('/', authenticateToken, requireActiveClient, async (req, res) => {
  if (req.user.role !== 'client') {
    return res.status(403).json({ error: 'Только клиенты' });
  }

  try {
    const addresses = await prisma.deliveryAddress.findMany({
      where: {
        clientId: req.user.clientId,
        ...(req.user.deliveryAddressId ? { id: req.user.deliveryAddressId } : {})
      },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }]
    });
    res.json(addresses);
  } catch (err) {
    console.error('Addresses list error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.post('/', authenticateToken, requireActiveClient, requireClientRole('owner', 'operator'), async (req, res) => {
  if (req.user.role !== 'client') {
    return res.status(403).json({ error: 'Только клиенты' });
  }

  try {
    const { name, address } = req.body;

    if (!name || !address) {
      return res.status(400).json({ error: 'name и address обязательны' });
    }

    if (req.user.deliveryAddressId) {
      return res.status(403).json({ error: 'Оператор может использовать только назначенную точку' });
    }

    const addr = await prisma.deliveryAddress.create({
      data: {
        clientId: req.user.clientId,
        name,
        address
      }
    });

    res.status(201).json(addr);
  } catch (err) {
    console.error('Create address error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.patch('/:id', authenticateToken, requireActiveClient, requireClientRole('owner', 'operator'), async (req, res) => {
  if (req.user.role !== 'client') {
    return res.status(403).json({ error: 'Только клиенты' });
  }

  try {
    const existing = await prisma.deliveryAddress.findUnique({
      where: { id: req.params.id }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Адрес не найден' });
    }

    if (existing.clientId !== req.user.clientId) {
      return res.status(403).json({ error: 'Это не ваш адрес' });
    }

    if (req.user.deliveryAddressId && existing.id !== req.user.deliveryAddressId) {
      return res.status(403).json({ error: 'Нет доступа к этой точке' });
    }

    const { name, address } = req.body;
    const updated = await prisma.deliveryAddress.update({
      where: { id: req.params.id },
      data: {
        ...(name !== undefined && { name }),
        ...(address !== undefined && { address })
      }
    });

    res.json(updated);
  } catch (err) {
    console.error('Update address error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.delete('/:id', authenticateToken, requireActiveClient, requireClientRole('owner', 'operator'), async (req, res) => {
  if (req.user.role !== 'client') {
    return res.status(403).json({ error: 'Только клиенты' });
  }

  try {
    const existing = await prisma.deliveryAddress.findUnique({
      where: { id: req.params.id }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Адрес не найден' });
    }

    if (existing.clientId !== req.user.clientId) {
      return res.status(403).json({ error: 'Это не ваш адрес' });
    }

    if (req.user.deliveryAddressId && existing.id !== req.user.deliveryAddressId) {
      return res.status(403).json({ error: 'Нет доступа к этой точке' });
    }

    const [assignedUsers, pointTemplates, activeInvites] = await Promise.all([
      prisma.clientUser.count({ where: { deliveryAddressId: existing.id } }),
      prisma.orderTemplate.count({ where: { deliveryAddressId: existing.id } }),
      prisma.clientInvite.count({
        where: { deliveryAddressId: existing.id, usedAt: null, revokedAt: null, expiresAt: { gt: new Date() } }
      })
    ]);
    if (assignedUsers || pointTemplates || activeInvites) {
      return res.status(409).json({
        error: 'Нельзя удалить точку, пока к ней привязаны сотрудники, шаблоны или активные приглашения'
      });
    }

    await prisma.deliveryAddress.delete({ where: { id: req.params.id } });
    res.json({ message: 'Адрес удалён' });
  } catch (err) {
    console.error('Delete address error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.patch('/:id/default', authenticateToken, requireActiveClient, requireClientRole('owner', 'operator'), async (req, res) => {
  if (req.user.role !== 'client') {
    return res.status(403).json({ error: 'Только клиенты' });
  }

  try {
    const existing = await prisma.deliveryAddress.findUnique({
      where: { id: req.params.id }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Адрес не найден' });
    }

    if (existing.clientId !== req.user.clientId) {
      return res.status(403).json({ error: 'Это не ваш адрес' });
    }

    if (req.user.deliveryAddressId && existing.id !== req.user.deliveryAddressId) {
      return res.status(403).json({ error: 'Нет доступа к этой точке' });
    }

    await prisma.deliveryAddress.updateMany({
      where: { clientId: req.user.clientId },
      data: { isDefault: false }
    });

    const updated = await prisma.deliveryAddress.update({
      where: { id: req.params.id },
      data: { isDefault: true }
    });

    res.json(updated);
  } catch (err) {
    console.error('Set default address error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

module.exports = router;
