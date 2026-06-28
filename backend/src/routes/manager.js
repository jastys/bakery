const { Router } = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { excelService } = require('../services/excelService');

const router = Router();
const prisma = new PrismaClient();

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret';

router.post('/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Укажите email и пароль' });
    }

    const manager = await prisma.manager.findUnique({ where: { email } });

    if (!manager) {
      return res.status(401).json({ error: 'Неверный email или пароль' });
    }

    const valid = await bcrypt.compare(password, manager.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Неверный email или пароль' });
    }

    const token = jwt.sign(
      { id: manager.id, role: manager.role, email: manager.email },
      JWT_SECRET,
      { expiresIn: '8h' }
    );

    res.json({
      token,
      manager: { id: manager.id, name: manager.name, email: manager.email, role: manager.role }
    });
  } catch (err) {
    console.error('Manager login error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.get('/orders', authenticateToken, requireRole('manager', 'admin'), async (req, res) => {
  try {
    const { status, clientId, dateFrom, dateTo, managerId } = req.query;
    const where = {};

    if (status) where.status = status;
    if (clientId) where.clientId = clientId;
    if (dateFrom || dateTo) {
      where.createdAt = {};
      if (dateFrom) where.createdAt.gte = new Date(dateFrom);
      if (dateTo) where.createdAt.lte = new Date(dateTo);
    }

    if (req.user.role === 'manager') {
      where.managerId = req.user.id;
    } else if (managerId) {
      where.managerId = managerId;
    }

    const orders = await prisma.order.findMany({
      where,
      include: {
        items: true,
        client: { select: { id: true, name: true, inn: true } },
        manager: { select: { id: true, name: true } }
      },
      orderBy: { createdAt: 'desc' }
    });

    res.json(orders);
  } catch (err) {
    console.error('Manager orders error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.patch('/orders/:id', authenticateToken, requireRole('manager', 'admin'), async (req, res) => {
  try {
    const { status, managerId, comment } = req.body;
    const data = {};

    if (status) data.status = status;
    if (comment !== undefined) data.comment = comment;

    if (req.user.role === 'admin' && managerId) {
      data.managerId = managerId;
    } else if (!managerId) {
      data.managerId = req.user.id;
    }

    const order = await prisma.order.update({
      where: { id: req.params.id },
      data,
      include: {
        items: true,
        client: true
      }
    });

    res.json(order);
  } catch (err) {
    console.error('Update order error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.get('/orders/export', authenticateToken, requireRole('manager', 'admin'), async (req, res) => {
  try {
    const { status, clientId, dateFrom, dateTo } = req.query;
    const where = {};

    if (status) where.status = status;
    if (clientId) where.clientId = clientId;
    if (dateFrom || dateTo) {
      where.createdAt = {};
      if (dateFrom) where.createdAt.gte = new Date(dateFrom);
      if (dateTo) where.createdAt.lte = new Date(dateTo);
    }

    if (req.user.role === 'manager') {
      where.managerId = req.user.id;
    }

    const buffer = await excelService.generateOrdersExport(where);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=orders-${Date.now()}.xlsx`);
    res.send(buffer);
  } catch (err) {
    console.error('Export error:', err);
    res.status(500).json({ error: 'Ошибка при выгрузке Excel' });
  }
});

router.get('/clients', authenticateToken, requireRole('manager', 'admin'), async (req, res) => {
  try {
    const where = {};

    if (req.user.role === 'manager') {
      where.OR = [{ managerId: req.user.id }, { status: 'pending' }];
    }

    const clients = await prisma.client.findMany({
      where,
      include: {
        manager: { select: { id: true, name: true } },
        _count: { select: { orders: true } }
      },
      orderBy: { name: 'asc' }
    });

    res.json(clients);
  } catch (err) {
    console.error('Clients error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.patch('/clients/:id', authenticateToken, requireRole('manager', 'admin'), async (req, res) => {
  try {
    const { managerId, status } = req.body;
    const data = {};

    if (status !== undefined) {
      if (!['pending', 'active', 'rejected'].includes(status)) {
        return res.status(400).json({ error: 'Недопустимый статус' });
      }
      data.status = status;
    }

    if (req.user.role === 'admin' && managerId !== undefined) {
      data.managerId = managerId;
    }

    if (status === 'active') {
      const existing = await prisma.client.findUnique({
        where: { id: req.params.id },
        select: { managerId: true }
      });
      if (!existing?.managerId && data.managerId === undefined) {
        data.managerId = req.user.id;
      }
    }

    const client = await prisma.client.update({
      where: { id: req.params.id },
      data,
      include: { manager: { select: { id: true, name: true } } }
    });

    if (status === 'active' && client.maxUserId) {
      const { notificationService } = require('../services/notificationService');
      await notificationService.sendPush(
        client.maxUserId,
        `Ваша заявка подтверждена! Добро пожаловать. Индивидуальные цены уже доступны в каталоге.`,
        [{ text: 'Открыть каталог', url: `${process.env.MINI_APP_URL}/catalog` }]
      );
    }

    res.json(client);
  } catch (err) {
    console.error('Update client error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.get('/promotions', authenticateToken, requireRole('manager', 'admin'), async (req, res) => {
  try {
    const promotions = await prisma.promotion.findMany({
      orderBy: { createdAt: 'desc' }
    });
    res.json(promotions);
  } catch (err) {
    console.error('Promotions list error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.post('/promotions', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    const { title, description, type, conditions, discountValue, startsAt, endsAt } = req.body;

    const promotion = await prisma.promotion.create({
      data: {
        title,
        description,
        type,
        conditions: conditions || undefined,
        discountValue: discountValue ? Number(discountValue) : null,
        startsAt: startsAt ? new Date(startsAt) : new Date(),
        endsAt: endsAt ? new Date(endsAt) : null
      }
    });

    res.status(201).json(promotion);
  } catch (err) {
    console.error('Create promotion error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.patch('/promotions/:id', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    const { title, description, type, conditions, discountValue, isActive, startsAt, endsAt } = req.body;
    const data = {};

    if (title !== undefined) data.title = title;
    if (description !== undefined) data.description = description;
    if (type !== undefined) data.type = type;
    if (conditions !== undefined) data.conditions = conditions;
    if (discountValue !== undefined) data.discountValue = Number(discountValue);
    if (isActive !== undefined) data.isActive = isActive;
    if (startsAt !== undefined) data.startsAt = new Date(startsAt);
    if (endsAt !== undefined) data.endsAt = endsAt ? new Date(endsAt) : null;

    const promotion = await prisma.promotion.update({
      where: { id: req.params.id },
      data
    });

    res.json(promotion);
  } catch (err) {
    console.error('Update promotion error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.get('/products', authenticateToken, requireRole('manager', 'admin'), async (req, res) => {
  try {
    const products = await prisma.product.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: { _count: { select: { clientPrices: true } } }
    });
    res.json(products);
  } catch (err) {
    console.error('Products list error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.post('/products', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    const { name, category, unit, imageUrl, sortOrder, basePrice } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Укажите название товара' });
    }

    const product = await prisma.$transaction(async (tx) => {
      const created = await tx.product.create({
        data: {
          name: String(name).trim(),
          category: category ? String(category).trim() : null,
          unit: unit ? String(unit).trim() : 'шт',
          imageUrl: imageUrl ? String(imageUrl).trim() : null,
          sortOrder: sortOrder != null ? Number(sortOrder) : 0,
          isActive: true
        }
      });

      if (basePrice != null && Number(basePrice) > 0) {
        const clients = await tx.client.findMany({ select: { id: true } });
        if (clients.length) {
          await tx.clientPrice.createMany({
            data: clients.map((c) => ({
              clientId: c.id,
              productId: created.id,
              price: Number(basePrice)
            }))
          });
        }
      }

      return created;
    });

    res.status(201).json(product);
  } catch (err) {
    console.error('Create product error:', err);
    res.status(500).json({ error: 'Не удалось создать товар' });
  }
});

router.patch('/products/:id', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    const { name, category, unit, imageUrl, sortOrder, isActive, basePrice } = req.body;
    const data = {};

    if (name !== undefined) data.name = String(name).trim();
    if (category !== undefined) data.category = category ? String(category).trim() : null;
    if (unit !== undefined) data.unit = String(unit).trim();
    if (imageUrl !== undefined) data.imageUrl = imageUrl ? String(imageUrl).trim() : null;
    if (sortOrder !== undefined) data.sortOrder = Number(sortOrder);
    if (isActive !== undefined) data.isActive = Boolean(isActive);

    const product = await prisma.product.update({
      where: { id: req.params.id },
      data
    });

    if (basePrice != null && Number(basePrice) > 0) {
      const clients = await prisma.client.findMany({ select: { id: true } });
      for (const c of clients) {
        await prisma.clientPrice.upsert({
          where: { clientId_productId: { clientId: c.id, productId: product.id } },
          update: { price: Number(basePrice) },
          create: { clientId: c.id, productId: product.id, price: Number(basePrice) }
        });
      }
    }

    res.json(product);
  } catch (err) {
    console.error('Update product error:', err);
    res.status(500).json({ error: 'Не удалось обновить товар' });
  }
});

router.get('/sync/status', authenticateToken, requireRole('manager', 'admin'), async (req, res) => {
  try {
    const lastSync = await prisma.syncLog.findFirst({
      orderBy: { syncedAt: 'desc' }
    });

    res.json({
      lastSync: lastSync || null,
      isRunning: false
    });
  } catch (err) {
    console.error('Sync status error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.post('/sync/run', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    const { syncService } = require('../services/syncService');
    const result = await syncService.syncAll();
    res.json(result);
  } catch (err) {
    console.error('Manual sync error:', err);
    res.status(500).json({ error: 'Ошибка синхронизации' });
  }
});

module.exports = router;
