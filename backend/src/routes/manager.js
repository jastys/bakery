const { Router } = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const prisma = require('../db');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { excelService } = require('../services/excelService');
const { notificationService, selectOrderRecipientMaxUserIds } = require('../services/notificationService');
const { ediService } = require('../services/ediService');
const { syncService } = require('../services/syncService');
const { buildMaxInviteUrl } = require('../services/maxLinkService');
const { getJwtSecret } = require('../config');
const audit = require('../services/auditService');
const {
  ORDER_STATUSES,
  OrderTransitionError,
  updateOrderWithStatus
} = require('../services/orderStatusService');

const router = Router();

const JWT_SECRET = getJwtSecret();
const LOGIN_MAX_FAILURES = Math.max(1, Number(process.env.MANAGER_LOGIN_MAX_ATTEMPTS || 5));
const LOGIN_LOCK_MS = Math.max(60_000, Number(process.env.MANAGER_LOGIN_WINDOW_MS || 15 * 60 * 1000));
const DUMMY_PASSWORD_HASH = '$2a$10$oRZ70945XXi5/bVakX4JKe/TAexoLdnwOYzqQXyJilnOyWO4FF5uS';
const MANAGER_ROLES = ['manager', 'admin'];
const FULL_ACCESS_ROLES = ['admin'];

function inviteHash(code) {
  return crypto.createHash('sha256').update(code).digest('hex');
}

function cleanInn(value) {
  return value ? String(value).replace(/\D/g, '') : null;
}

function validInn(value) {
  return !value || value.length === 10 || value.length === 12;
}

function applyManagerOrderScope(where, user) {
  if (user.role !== 'manager') return;
  where.OR = [
    { managerId: user.id },
    { managerId: null, client: { managerId: user.id } }
  ];
}

function hasFullAccess(user) {
  return FULL_ACCESS_ROLES.includes(user.role);
}

function serializeConditions(conditions) {
  if (conditions === undefined) return undefined;
  if (conditions === null || conditions === '') return null;
  return typeof conditions === 'string' ? conditions : JSON.stringify(conditions);
}

router.post('/auth/login', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = req.body?.password;

    if (!email || typeof password !== 'string' || !password) {
      return res.status(400).json({ error: 'Укажите email и пароль' });
    }
    if (email.length > 254 || password.length > 256) {
      return res.status(400).json({ error: 'Некорректный email или пароль' });
    }

    const manager = await prisma.manager.findUnique({ where: { email } });
    const valid = await bcrypt.compare(password, manager?.passwordHash || DUMMY_PASSWORD_HASH);

    if (manager?.lockedUntil && manager.lockedUntil > new Date()) {
      const retryAfter = Math.max(1, Math.ceil((manager.lockedUntil.getTime() - Date.now()) / 1000));
      res.setHeader('Retry-After', String(retryAfter));
      audit('manager_login_fail', req, { email });
      return res.status(429).json({ error: 'Учётная запись временно заблокирована. Попробуйте позже' });
    }

    if (!manager || !valid) {
      audit('manager_login_fail', req, { email });
      if (manager) {
        const failed = await prisma.manager.update({
          where: { id: manager.id },
          data: { failedLoginAttempts: { increment: 1 } },
          select: { failedLoginAttempts: true }
        });
        if (failed.failedLoginAttempts >= LOGIN_MAX_FAILURES) {
          await prisma.manager.update({
            where: { id: manager.id },
            data: {
              failedLoginAttempts: 0,
              lockedUntil: new Date(Date.now() + LOGIN_LOCK_MS)
            }
          });
        }
      }
      return res.status(401).json({ error: 'Неверный email или пароль' });
    }

    if (manager.failedLoginAttempts || manager.lockedUntil) {
      await prisma.manager.update({
        where: { id: manager.id },
        data: { failedLoginAttempts: 0, lockedUntil: null }
      });
    }

    const token = jwt.sign(
      { id: manager.id, role: manager.role, email: manager.email, tokenVersion: manager.tokenVersion },
      JWT_SECRET,
      { expiresIn: '8h' }
    );

    const reqWithUser = { ...req, user: { id: manager.id, role: manager.role } };
    audit('manager_login_success', reqWithUser, { email });

    res.json({
      token,
      manager: { id: manager.id, name: manager.name, email: manager.email, role: manager.role }
    });
  } catch (err) {
    console.error('Manager login error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.get('/auth/me', authenticateToken, requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const manager = await prisma.manager.findUnique({
      where: { id: req.user.id },
      select: { id: true, name: true, email: true, role: true }
    });

    if (!manager) return res.status(401).json({ error: 'Учётная запись не найдена' });
    res.json(manager);
  } catch (err) {
    console.error('Manager profile error:', err);
    res.status(500).json({ error: 'Не удалось загрузить профиль менеджера' });
  }
});

router.get('/orders', authenticateToken, requireRole(...MANAGER_ROLES), async (req, res) => {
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

    if (managerId) {
      where.managerId = managerId;
    }
    applyManagerOrderScope(where, req.user);

    const orders = await prisma.order.findMany({
      where,
      include: {
        items: true,
        deliveryAddress: true,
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

router.patch('/orders/:id', authenticateToken, requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const { status, managerId, comment } = req.body;
    const data = {};

    if (status) {
      if (!ORDER_STATUSES.includes(status)) {
        return res.status(400).json({ error: 'Недопустимый статус заказа' });
      }
      data.status = status;
    }
    if (comment !== undefined) data.comment = comment;

    const existing = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: {
        client: {
          select: {
            managerId: true,
            maxUserId: true,
            users: {
              where: { status: 'active' },
              select: { id: true, maxUserId: true, deliveryAddressId: true }
            }
          }
        }
      }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Заказ не найден' });
    }
    if (req.user.role === 'manager' && existing.managerId !== req.user.id && existing.client?.managerId !== req.user.id) {
      return res.status(403).json({ error: 'Нет доступа к заказу' });
    }

    if (hasFullAccess(req.user) && managerId !== undefined) {
      data.managerId = managerId || null;
    } else if (req.user.role === 'manager' && !existing.managerId) {
      data.managerId = req.user.id;
    }

    const order = await prisma.$transaction(async (tx) => {
      const result = await updateOrderWithStatus(tx, existing, data, {
          items: true,
          deliveryAddress: true,
          client: true
      });
      return result.order;
    });

    if (status && status !== existing.status) {
      await notificationService.notifyStatusChange(
        selectOrderRecipientMaxUserIds(existing),
        order.id,
        status,
        order.deliveryDate ? order.deliveryDate.toLocaleDateString('ru-RU') : null
      );
      audit('order_status', req, { targetType: 'order', targetId: req.params.id, orderId: req.params.id, status, previousStatus: existing.status });
    }

    res.json(order);
  } catch (err) {
    if (err instanceof OrderTransitionError) {
      return res.status(400).json({ error: err.message });
    }
    console.error('Update order error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.get('/orders/:id/xml', authenticateToken, requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: {
        items: { include: { product: true } },
        client: true,
        deliveryAddress: true
      }
    });

    if (!order) {
      return res.status(404).json({ error: 'Заказ не найден' });
    }
    if (req.user.role === 'manager' && order.managerId !== req.user.id && order.client?.managerId !== req.user.id) {
      return res.status(403).json({ error: 'Нет доступа к заказу' });
    }

    const xml = ediService.exportOrder(order);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename=order-${order.id.slice(0, 8)}.xml`);
    res.send(xml);
  } catch (err) {
    console.error('XML export error:', err);
    res.status(500).json({ error: 'Ошибка экспорта XML' });
  }
});

router.get('/orders/:id/export', authenticateToken, requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: {
        items: { include: { product: { select: { externalId: true, unit: true } } } },
        client: { select: { name: true, inn: true, managerId: true } },
        manager: { select: { name: true } },
        deliveryAddress: { select: { name: true, address: true } }
      }
    });

    if (!order) return res.status(404).json({ error: 'Заказ не найден' });
    if (req.user.role === 'manager' && order.managerId !== req.user.id && order.client?.managerId !== req.user.id) {
      return res.status(403).json({ error: 'Нет доступа к заказу' });
    }

    const buffer = excelService.generateOrderExport(order);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=order-${order.id.slice(0, 8)}.xlsx`);
    res.send(buffer);
  } catch (err) {
    console.error('Order Excel export error:', err);
    res.status(500).json({ error: 'Ошибка при выгрузке заказа в Excel' });
  }
});

router.get('/orders/export', authenticateToken, requireRole(...MANAGER_ROLES), async (req, res) => {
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
    applyManagerOrderScope(where, req.user);

    const buffer = await excelService.generateOrdersExport(where);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=orders-${Date.now()}.xlsx`);
    res.send(buffer);
  } catch (err) {
    console.error('Export error:', err);
    res.status(500).json({ error: 'Ошибка при выгрузке Excel' });
  }
});

router.get('/clients', authenticateToken, requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const includeTemplates = req.query.includeTemplates === '1' || req.query.includeTemplates === 'true';
    const where = includeTemplates ? {} : { isTemplate: false };

    if (req.user.role === 'manager') {
      where.OR = [{ managerId: req.user.id }, { status: 'pending' }];
    }

    const clients = await prisma.client.findMany({
      where,
      include: {
        manager: { select: { id: true, name: true } },
        company: { select: { id: true, name: true, inn: true } },
        priceTemplate: { select: { id: true, name: true } },
        deliveryAddresses: {
          where: { isDefault: true },
          select: { id: true, name: true, address: true },
          take: 1
        },
        _count: {
          select: {
            orders: true,
            deliveryAddresses: true,
            users: true,
            invites: true
          }
        }
      },
      orderBy: { name: 'asc' }
    });

    res.json(clients);
  } catch (err) {
    console.error('Clients error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.post('/clients', authenticateToken, requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const { name, inn, description, managerId, priceTemplateId } = req.body || {};
    const normalizedName = String(name || '').trim();
    const normalizedInn = cleanInn(inn);

    if (!normalizedName) return res.status(400).json({ error: 'Укажите название организации' });
    if (!validInn(normalizedInn)) return res.status(400).json({ error: 'ИНН должен содержать 10 или 12 цифр' });

    if (normalizedInn) {
      const duplicate = await prisma.client.findFirst({
        where: { inn: normalizedInn, isTemplate: false, status: { not: 'rejected' } },
        select: { id: true }
      });
      if (duplicate) return res.status(409).json({ error: 'Организация с таким ИНН уже существует' });
    }

    let assignedManagerId = req.user.role === 'manager' ? req.user.id : (managerId || null);
    if (assignedManagerId) {
      const manager = await prisma.manager.findUnique({
        where: { id: assignedManagerId },
        select: { id: true, role: true }
      });
      if (!manager || !['manager', 'admin'].includes(manager.role)) {
        return res.status(400).json({ error: 'Менеджер не найден' });
      }
    }

    if (priceTemplateId) {
      const template = await prisma.client.findFirst({
        where: { id: priceTemplateId, isTemplate: true, status: 'active' },
        select: { id: true }
      });
      if (!template) return res.status(400).json({ error: 'Ценовая категория не найдена' });
    }

    const client = await prisma.client.create({
      data: {
        name: normalizedName,
        inn: normalizedInn,
        description: description ? String(description).trim() : null,
        managerId: assignedManagerId,
        priceTemplateId: priceTemplateId || null,
        status: 'active'
      },
      include: {
        manager: { select: { id: true, name: true } },
        priceTemplate: { select: { id: true, name: true } },
        deliveryAddresses: {
          where: { isDefault: true },
          select: { id: true, name: true, address: true },
          take: 1
        },
        _count: {
          select: {
            orders: true,
            deliveryAddresses: true,
            users: true,
            invites: true
          }
        }
      }
    });

    audit('client_created', req, { targetType: 'client', targetId: client.id, clientId: client.id });
    res.status(201).json(client);
  } catch (err) {
    console.error('Create client error:', err);
    res.status(500).json({ error: 'Не удалось создать организацию' });
  }
});

router.delete('/clients/:id', authenticateToken, requireRole(...FULL_ACCESS_ROLES), async (req, res) => {
  try {
    const client = await prisma.client.findUnique({
      where: { id: req.params.id },
      select: {
        id: true,
        name: true,
        companyId: true,
        isTemplate: true,
        _count: { select: { orders: true } }
      }
    });
    if (!client || client.isTemplate) return res.status(404).json({ error: 'Организация не найдена' });
    if (client._count.orders > 0) {
      return res.status(409).json({
        error: 'Организацию с заказами нельзя удалить. Отключите её, чтобы сохранить историю.'
      });
    }

    await prisma.$transaction(async (tx) => {
      await tx.client.delete({ where: { id: client.id } });
      if (client.companyId) {
        const linkedClients = await tx.client.count({ where: { companyId: client.companyId } });
        if (linkedClients === 0) await tx.company.deleteMany({ where: { id: client.companyId } });
      }
    });
    audit('client_deleted', req, {
      targetType: 'client',
      targetId: client.id,
      clientName: client.name
    });
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete client error:', err);
    res.status(500).json({ error: 'Не удалось удалить организацию' });
  }
});

router.get('/companies', authenticateToken, requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const companies = await prisma.company.findMany({
      where: req.user.role === 'manager' ? { managerId: req.user.id } : {},
      include: {
        _count: { select: { clients: true } }
      },
      orderBy: { name: 'asc' }
    });
    res.json(companies);
  } catch (err) {
    console.error('Companies list error:', err);
    res.status(500).json({ error: 'Не удалось загрузить компании' });
  }
});

router.post('/companies', authenticateToken, requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const { name, inn, description } = req.body || {};
    if (!name || !String(name).trim()) return res.status(400).json({ error: 'Укажите название компании' });

    const company = await prisma.company.create({
      data: {
        name: String(name).trim(),
        inn: inn ? String(inn).trim() : null,
        description: description ? String(description).trim() : null,
        managerId: req.user.role === 'manager' ? req.user.id : null
      },
      include: { _count: { select: { clients: true } } }
    });
    audit('company_created', req, { targetType: 'company', targetId: company.id });
    res.status(201).json(company);
  } catch (err) {
    if (err.code === 'P2002') return res.status(409).json({ error: 'Компания с таким ИНН уже существует' });
    console.error('Create company error:', err);
    res.status(500).json({ error: 'Не удалось создать компанию' });
  }
});

router.patch('/companies/:id', authenticateToken, requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const company = await prisma.company.findUnique({ where: { id: req.params.id }, select: { id: true, managerId: true } });
    if (!company) return res.status(404).json({ error: 'Компания не найдена' });
    if (req.user.role === 'manager' && company.managerId !== req.user.id) return res.status(403).json({ error: 'Нет доступа к компании' });

    const { name, inn, description } = req.body || {};
    const data = {};
    if (name !== undefined) {
      if (!String(name).trim()) return res.status(400).json({ error: 'Укажите название компании' });
      data.name = String(name).trim();
    }
    if (inn !== undefined) data.inn = inn ? String(inn).trim() : null;
    if (description !== undefined) data.description = description ? String(description).trim() : null;

    const updated = await prisma.company.update({
      where: { id: company.id },
      data,
      include: { _count: { select: { clients: true } } }
    });
    res.json(updated);
  } catch (err) {
    if (err.code === 'P2002') return res.status(409).json({ error: 'Компания с таким ИНН уже существует' });
    console.error('Update company error:', err);
    res.status(500).json({ error: 'Не удалось обновить компанию' });
  }
});

router.get('/clients/:id/invites', authenticateToken, requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const client = await prisma.client.findUnique({ where: { id: req.params.id }, select: { id: true, managerId: true } });
    if (!client) return res.status(404).json({ error: 'Клиент не найден' });
    if (req.user.role === 'manager' && client.managerId !== req.user.id) return res.status(403).json({ error: 'Нет доступа к клиенту' });

    const invites = await prisma.clientInvite.findMany({
      where: { clientId: client.id },
      include: { deliveryAddress: { select: { id: true, name: true, address: true } } },
      orderBy: { createdAt: 'desc' }
    });
    res.json(invites.map(invite => ({
      id: invite.id,
      role: invite.role,
      expiresAt: invite.expiresAt,
      usedAt: invite.usedAt,
      revokedAt: invite.revokedAt,
      createdAt: invite.createdAt,
      deliveryAddress: invite.deliveryAddress
    })));
  } catch (err) {
    console.error('List client invites error:', err);
    res.status(500).json({ error: 'Не удалось загрузить приглашения' });
  }
});

router.get('/clients/:id/addresses', authenticateToken, requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const client = await prisma.client.findUnique({ where: { id: req.params.id }, select: { id: true, managerId: true } });
    if (!client) return res.status(404).json({ error: 'Клиент не найден' });
    if (req.user.role === 'manager' && client.managerId !== req.user.id) return res.status(403).json({ error: 'Нет доступа к клиенту' });
    const addresses = await prisma.deliveryAddress.findMany({
      where: { clientId: client.id },
      select: { id: true, externalId: true, name: true, address: true, isDefault: true },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }]
    });
    res.json(addresses);
  } catch (err) {
    console.error('List client addresses error:', err);
    res.status(500).json({ error: 'Не удалось загрузить точки' });
  }
});

router.post('/clients/:id/addresses', authenticateToken, requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const { name, address, isDefault } = req.body || {};
    if (!name || !String(name).trim() || !address || !String(address).trim()) {
      return res.status(400).json({ error: 'Укажите название точки и адрес' });
    }
    const client = await prisma.client.findUnique({ where: { id: req.params.id }, select: { id: true, managerId: true } });
    if (!client) return res.status(404).json({ error: 'Клиент не найден' });
    if (req.user.role === 'manager' && client.managerId !== req.user.id) return res.status(403).json({ error: 'Нет доступа к клиенту' });

    const created = await prisma.$transaction(async (tx) => {
      const hasAddresses = await tx.deliveryAddress.count({ where: { clientId: client.id } });
      const makeDefault = Boolean(isDefault) || hasAddresses === 0;
      if (makeDefault) await tx.deliveryAddress.updateMany({ where: { clientId: client.id }, data: { isDefault: false } });
      return tx.deliveryAddress.create({
        data: { clientId: client.id, name: String(name).trim(), address: String(address).trim(), isDefault: makeDefault },
        select: { id: true, name: true, address: true, isDefault: true }
      });
    });
    audit('client_address_created', req, { targetType: 'delivery_address', targetId: created.id, clientId: client.id });
    res.status(201).json(created);
  } catch (err) {
    console.error('Create client address error:', err);
    res.status(500).json({ error: 'Не удалось добавить точку' });
  }
});

router.patch('/clients/:clientId/addresses/:addressId', authenticateToken, requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const client = await prisma.client.findUnique({ where: { id: req.params.clientId }, select: { id: true, managerId: true } });
    if (!client) return res.status(404).json({ error: 'Клиент не найден' });
    if (req.user.role === 'manager' && client.managerId !== req.user.id) return res.status(403).json({ error: 'Нет доступа к клиенту' });
    const existing = await prisma.deliveryAddress.findFirst({ where: { id: req.params.addressId, clientId: client.id } });
    if (!existing) return res.status(404).json({ error: 'Точка не найдена' });

    const { name, address, isDefault } = req.body || {};
    if (name !== undefined && !String(name).trim()) return res.status(400).json({ error: 'Укажите название точки' });
    if (address !== undefined && !String(address).trim()) return res.status(400).json({ error: 'Укажите адрес точки' });
    if (isDefault === false && existing.isDefault) return res.status(400).json({ error: 'Сначала назначьте другую основную точку' });
    const updated = await prisma.$transaction(async (tx) => {
      if (isDefault === true) await tx.deliveryAddress.updateMany({ where: { clientId: client.id }, data: { isDefault: false } });
      return tx.deliveryAddress.update({
        where: { id: existing.id },
        data: {
          ...(name !== undefined ? { name: String(name).trim() } : {}),
          ...(address !== undefined ? { address: String(address).trim() } : {}),
          ...(isDefault !== undefined ? { isDefault: Boolean(isDefault) } : {})
        },
        select: { id: true, name: true, address: true, isDefault: true }
      });
    });
    res.json(updated);
  } catch (err) {
    console.error('Update client address error:', err);
    res.status(500).json({ error: 'Не удалось обновить точку' });
  }
});

router.delete('/clients/:clientId/addresses/:addressId', authenticateToken, requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const client = await prisma.client.findUnique({ where: { id: req.params.clientId }, select: { id: true, managerId: true } });
    if (!client) return res.status(404).json({ error: 'Клиент не найден' });
    if (req.user.role === 'manager' && client.managerId !== req.user.id) return res.status(403).json({ error: 'Нет доступа к клиенту' });

    const address = await prisma.deliveryAddress.findFirst({
      where: { id: req.params.addressId, clientId: client.id },
      select: { id: true, name: true, isDefault: true }
    });
    if (!address) return res.status(404).json({ error: 'Точка не найдена' });

    const [orders, users, templates, activeInvites] = await Promise.all([
      prisma.order.count({ where: { deliveryAddressId: address.id } }),
      prisma.clientUser.count({ where: { deliveryAddressId: address.id } }),
      prisma.orderTemplate.count({ where: { deliveryAddressId: address.id } }),
      prisma.clientInvite.count({
        where: { deliveryAddressId: address.id, usedAt: null, revokedAt: null, expiresAt: { gt: new Date() } }
      })
    ]);
    if (orders || users || templates || activeInvites) {
      return res.status(409).json({
        error: 'Нельзя удалить точку, пока к ней привязаны заказы, сотрудники, шаблоны или действующие приглашения'
      });
    }

    await prisma.$transaction(async (tx) => {
      if (address.isDefault) {
        const nextDefault = await tx.deliveryAddress.findFirst({
          where: { clientId: client.id, id: { not: address.id } },
          orderBy: { createdAt: 'asc' },
          select: { id: true }
        });
        if (nextDefault) {
          await tx.deliveryAddress.update({ where: { id: nextDefault.id }, data: { isDefault: true } });
        }
      }
      await tx.deliveryAddress.delete({ where: { id: address.id } });
    });

    audit('client_address_deleted', req, {
      targetType: 'delivery_address',
      targetId: address.id,
      clientId: client.id,
      addressName: address.name
    });
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete client address error:', err);
    res.status(500).json({ error: 'Не удалось удалить точку' });
  }
});

router.get('/clients/:id/users', authenticateToken, requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const client = await prisma.client.findUnique({ where: { id: req.params.id }, select: { id: true, managerId: true } });
    if (!client) return res.status(404).json({ error: 'Клиент не найден' });
    if (req.user.role === 'manager' && client.managerId !== req.user.id) return res.status(403).json({ error: 'Нет доступа к клиенту' });
    const users = await prisma.clientUser.findMany({
      where: { clientId: client.id },
      select: { id: true, role: true, status: true, deliveryAddressId: true, createdAt: true, lastSeenAt: true },
      orderBy: { createdAt: 'asc' }
    });
    res.json(users);
  } catch (err) {
    console.error('List client users error:', err);
    res.status(500).json({ error: 'Не удалось загрузить сотрудников' });
  }
});

router.patch('/clients/:clientId/users/:userId', authenticateToken, requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const { status, role, deliveryAddressId } = req.body || {};
    const client = await prisma.client.findUnique({ where: { id: req.params.clientId }, select: { id: true, managerId: true } });
    if (!client) return res.status(404).json({ error: 'Клиент не найден' });
    if (req.user.role === 'manager' && client.managerId !== req.user.id) return res.status(403).json({ error: 'Нет доступа к клиенту' });
    if (status !== undefined && !['active', 'disabled'].includes(status)) return res.status(400).json({ error: 'Недопустимый статус сотрудника' });
    if (role !== undefined && !['owner', 'operator', 'viewer'].includes(role)) return res.status(400).json({ error: 'Недопустимая роль сотрудника' });
    if (deliveryAddressId) {
      const address = await prisma.deliveryAddress.findFirst({ where: { id: deliveryAddressId, clientId: client.id } });
      if (!address) return res.status(400).json({ error: 'Точка не принадлежит организации' });
    }
    const user = await prisma.clientUser.findFirst({ where: { id: req.params.userId, clientId: client.id } });
    if (!user) return res.status(404).json({ error: 'Сотрудник не найден' });
    const nextRole = role === undefined ? user.role : role;
    const nextStatus = status === undefined ? user.status : status;
    const nextAddressId = deliveryAddressId === undefined ? user.deliveryAddressId : (deliveryAddressId || null);

    if (nextRole === 'owner' && nextAddressId) {
      return res.status(400).json({ error: 'Владелец организации не может быть ограничен одной точкой' });
    }

    if (user.role === 'owner' && (nextRole !== 'owner' || nextStatus !== 'active')) {
      const otherOwners = await prisma.clientUser.count({
        where: { clientId: client.id, role: 'owner', status: 'active', id: { not: user.id } }
      });
      if (otherOwners === 0) {
        return res.status(400).json({ error: 'Нельзя отключить или понизить последнего владельца организации' });
      }
    }
    const updated = await prisma.$transaction(async (tx) => {
      if (nextStatus === 'disabled' || nextRole !== user.role || nextAddressId !== user.deliveryAddressId) {
        await tx.clientSession.updateMany({ where: { clientUserId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });
      }
      return tx.clientUser.update({
        where: { id: user.id },
        data: {
          ...(status !== undefined ? { status } : {}),
          ...(role !== undefined ? { role } : {}),
          ...(deliveryAddressId !== undefined ? { deliveryAddressId: deliveryAddressId || null } : {})
        },
        select: { id: true, role: true, status: true, deliveryAddressId: true, createdAt: true, lastSeenAt: true }
      });
    });
    res.json(updated);
  } catch (err) {
    console.error('Update client user error:', err);
    res.status(500).json({ error: 'Не удалось обновить сотрудника' });
  }
});

router.delete('/clients/:clientId/users/:userId', authenticateToken, requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const client = await prisma.client.findUnique({ where: { id: req.params.clientId }, select: { id: true, managerId: true } });
    if (!client) return res.status(404).json({ error: 'Клиент не найден' });
    if (req.user.role === 'manager' && client.managerId !== req.user.id) return res.status(403).json({ error: 'Нет доступа к клиенту' });

    const user = await prisma.clientUser.findFirst({
      where: { id: req.params.userId, clientId: client.id },
      select: { id: true, role: true, maxUserId: true }
    });
    if (!user) return res.status(404).json({ error: 'Сотрудник не найден' });
    if (req.user.role === 'manager' && user.role === 'owner') {
      return res.status(403).json({ error: 'Менеджер не может удалить владельца организации' });
    }

    await prisma.clientUser.delete({ where: { id: user.id } });
    audit('client_user_deleted', req, {
      targetType: 'client_user',
      targetId: user.id,
      clientId: client.id,
      clientRole: user.role,
      maxUserId: user.maxUserId
    });
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete client user error:', err);
    res.status(500).json({ error: 'Не удалось удалить сотрудника' });
  }
});

router.post('/clients/:id/invites', authenticateToken, requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const { deliveryAddressId, role, expiresInHours } = req.body || {};
    const client = await prisma.client.findUnique({ where: { id: req.params.id }, select: { id: true, managerId: true, status: true } });
    if (!client) return res.status(404).json({ error: 'Клиент не найден' });
    if (req.user.role === 'manager' && client.managerId !== req.user.id) return res.status(403).json({ error: 'Нет доступа к клиенту' });
    if (client.status !== 'active') return res.status(400).json({ error: 'Сначала активируйте организацию' });

    if (deliveryAddressId) {
      const address = await prisma.deliveryAddress.findFirst({ where: { id: deliveryAddressId, clientId: client.id } });
      if (!address) return res.status(400).json({ error: 'Точка доставки не принадлежит организации' });
    }
    if (role !== undefined && !['owner', 'operator', 'viewer'].includes(role)) {
      return res.status(400).json({ error: 'Недопустимая роль приглашения' });
    }
    if (role === 'owner' && deliveryAddressId) {
      return res.status(400).json({ error: 'Владелец организации должен иметь доступ ко всем точкам' });
    }

    const hours = Math.min(Math.max(Number(expiresInHours) || 72, 1), 168);
    const code = crypto.randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000);
    const invite = await prisma.clientInvite.create({
      data: {
        clientId: client.id,
        deliveryAddressId: deliveryAddressId || null,
        role: role || 'operator',
        tokenHash: inviteHash(code),
        expiresAt
      },
      include: { deliveryAddress: { select: { id: true, name: true, address: true } } }
    });

    const url = buildMaxInviteUrl(process.env.MAX_BOT_NAME, code);
    res.status(201).json({
      id: invite.id,
      code,
      startParam: code,
      url,
      role: invite.role,
      expiresAt: invite.expiresAt,
      deliveryAddress: invite.deliveryAddress
    });
  } catch (err) {
    console.error('Create client invite error:', err);
    res.status(500).json({ error: 'Не удалось создать приглашение' });
  }
});

router.delete('/clients/:clientId/invites/:id', authenticateToken, requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const invite = await prisma.clientInvite.findUnique({ where: { id: req.params.id }, include: { client: { select: { managerId: true } } } });
    if (!invite || invite.clientId !== req.params.clientId) return res.status(404).json({ error: 'Приглашение не найдено' });
    if (req.user.role === 'manager' && invite.client.managerId !== req.user.id) return res.status(403).json({ error: 'Нет доступа к клиенту' });
    await prisma.clientInvite.update({ where: { id: invite.id }, data: { revokedAt: new Date() } });
    res.json({ ok: true });
  } catch (err) {
    console.error('Revoke client invite error:', err);
    res.status(500).json({ error: 'Не удалось отозвать приглашение' });
  }
});

router.get('/price-templates', authenticateToken, requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const templates = await prisma.client.findMany({
      where: { isTemplate: true, status: 'active' },
      select: {
        id: true,
        name: true,
        description: true,
        _count: { select: { clientPrices: true, priceTemplateClients: true } }
      },
      orderBy: { name: 'asc' }
    });

    res.json(templates);
  } catch (err) {
    console.error('Price templates error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.patch('/clients/:id', authenticateToken, requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const { name, inn, description, managerId, status, priceTemplateId, companyId } = req.body;
    const data = {};

    const existing = await prisma.client.findUnique({
      where: { id: req.params.id },
      select: { id: true, managerId: true, maxUserId: true, isTemplate: true, status: true }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Клиент не найден' });
    }
    if (req.user.role === 'manager' && existing.managerId && existing.managerId !== req.user.id) {
      return res.status(403).json({ error: 'Нет доступа к клиенту' });
    }

    if (name !== undefined) {
      const normalizedName = String(name).trim();
      if (!normalizedName) return res.status(400).json({ error: 'Укажите название организации' });
      data.name = normalizedName;
    }

    if (inn !== undefined) {
      const normalizedInn = cleanInn(inn);
      if (!validInn(normalizedInn)) return res.status(400).json({ error: 'ИНН должен содержать 10 или 12 цифр' });
      if (normalizedInn) {
        const duplicate = await prisma.client.findFirst({
          where: {
            id: { not: existing.id },
            inn: normalizedInn,
            isTemplate: false,
            status: { not: 'rejected' }
          },
          select: { id: true }
        });
        if (duplicate) return res.status(409).json({ error: 'Организация с таким ИНН уже существует' });
      }
      data.inn = normalizedInn;
    }

    if (description !== undefined) {
      data.description = description ? String(description).trim() : null;
    }

    if (status !== undefined) {
      if (!['pending', 'active', 'rejected'].includes(status)) {
        return res.status(400).json({ error: 'Недопустимый статус' });
      }
      data.status = status;
    }

    if (hasFullAccess(req.user) && managerId !== undefined) {
      if (!managerId) {
        data.managerId = null;
      } else {
        const manager = await prisma.manager.findUnique({
          where: { id: managerId },
          select: { id: true, role: true }
        });
        if (!manager || !['manager', 'admin'].includes(manager.role)) {
          return res.status(400).json({ error: 'Менеджер не найден' });
        }
        data.managerId = manager.id;
      }
    }

    if (priceTemplateId !== undefined) {
      if (existing.isTemplate) {
        return res.status(400).json({ error: 'Ценовой шаблон нельзя привязать к другому шаблону' });
      }

      if (!priceTemplateId) {
        data.priceTemplateId = null;
      } else if (priceTemplateId === req.params.id) {
        return res.status(400).json({ error: 'Клиент не может быть своей ценовой категорией' });
      } else {
        const template = await prisma.client.findFirst({
          where: { id: priceTemplateId, isTemplate: true, status: 'active' },
          select: { id: true }
        });

        if (!template) {
          return res.status(400).json({ error: 'Ценовая категория не найдена' });
        }

        data.priceTemplateId = priceTemplateId;
      }
    }

    if (companyId !== undefined) {
      if (existing.isTemplate) return res.status(400).json({ error: 'Ценовой шаблон нельзя добавлять в компанию' });
      if (!companyId) {
        data.companyId = null;
      } else {
        const company = await prisma.company.findUnique({ where: { id: companyId }, select: { id: true, managerId: true } });
        if (!company) return res.status(400).json({ error: 'Компания не найдена' });
        if (req.user.role === 'manager' && company.managerId !== req.user.id) return res.status(403).json({ error: 'Нет доступа к компании' });
        data.companyId = company.id;
      }
    }

    if (status === 'active' && existing.status !== 'active') {
      if (!existing?.managerId && data.managerId === undefined) {
        data.managerId = req.user.id;
      }
    }

    const client = await prisma.client.update({
      where: { id: req.params.id },
      data,
      include: {
        manager: { select: { id: true, name: true } },
        company: { select: { id: true, name: true, inn: true } },
        priceTemplate: { select: { id: true, name: true } }
      }
    });

    if (status === 'active') {
      const { notificationService } = require('../services/notificationService');
      const users = await prisma.clientUser.findMany({
        where: { clientId: client.id, status: 'active' },
        select: { maxUserId: true }
      });
      await notificationService.sendToMany(
        users.map(user => user.maxUserId).concat(client.maxUserId || []),
        `Ваша заявка подтверждена! Добро пожаловать. Индивидуальные цены уже доступны в каталоге.`,
        [{ text: 'Открыть каталог', url: `${process.env.MINI_APP_URL}/catalog` }]
      );
    }

    if (data.status === 'active' && existing.status !== 'active') {
      audit('client_approved', req, { targetType: 'client', targetId: req.params.id, clientId: req.params.id });
    }

    res.json(client);
  } catch (err) {
    console.error('Update client error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.get('/products', authenticateToken, requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const products = await prisma.product.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: {
        _count: { select: { clientPrices: true } }
      }
    });
    res.json(products);
  } catch (err) {
    console.error('Products list error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.post('/products', authenticateToken, requireRole(...FULL_ACCESS_ROLES), async (req, res) => {
  try {
    const { name, category, unit, imageUrl, sortOrder } = req.body;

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

      return created;
    });

    res.status(201).json(product);
  } catch (err) {
    console.error('Create product error:', err);
    res.status(500).json({ error: 'Не удалось создать товар' });
  }
});

router.patch('/products/:id', authenticateToken, requireRole(...FULL_ACCESS_ROLES), async (req, res) => {
  try {
    const { name, category, unit, imageUrl, sortOrder, isActive } = req.body;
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

    res.json(product);
  } catch (err) {
    console.error('Update product error:', err);
    res.status(500).json({ error: 'Не удалось обновить товар' });
  }
});

router.get('/sync/status', authenticateToken, requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const lastSync = await prisma.syncLog.findFirst({
      orderBy: { syncedAt: 'desc' }
    });

    res.json({
      lastSync: lastSync || null,
      isRunning: false,
      isConfigured: syncService.isConfigured()
    });
  } catch (err) {
    console.error('Sync status error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.post('/sync/run', authenticateToken, requireRole(...FULL_ACCESS_ROLES), async (req, res) => {
  try {
    const result = await syncService.syncAll();
    res.status(result.status === 'manual_required' ? 409 : 200).json(result);
  } catch (err) {
    console.error('Manual sync error:', err);
    res.status(500).json({ error: 'Ошибка синхронизации' });
  }
});

router.get('/managers', authenticateToken, requireRole(...FULL_ACCESS_ROLES), async (req, res) => {
  try {
    const managers = await prisma.manager.findMany({
      select: { id: true, name: true, email: true, role: true, createdAt: true },
      orderBy: { name: 'asc' }
    });
    res.json(managers);
  } catch (err) {
    console.error('List managers error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.get('/audit-logs', authenticateToken, requireRole(...FULL_ACCESS_ROLES), async (req, res) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 500);
    const logs = await prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit
    });
    res.json(logs);
  } catch (err) {
    console.error('Audit logs error:', err);
    res.status(500).json({ error: 'Не удалось загрузить журнал аудита' });
  }
});

router.post('/managers', authenticateToken, requireRole(...FULL_ACCESS_ROLES), async (req, res) => {
  try {
    const { name, email, password, role } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Укажите name, email и password' });
    }
    if (!MANAGER_ROLES.includes(role || 'manager')) {
      return res.status(400).json({ error: 'Недопустимая роль менеджера' });
    }
    if (String(password).length < 12 || String(password).length > 128) {
      return res.status(400).json({ error: 'Пароль менеджера должен содержать от 12 до 128 символов' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existing = await prisma.manager.findUnique({ where: { email: normalizedEmail } });
    if (existing) {
      return res.status(409).json({ error: 'Менеджер с таким email уже существует' });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const manager = await prisma.manager.create({
      data: {
        name,
        email: normalizedEmail,
        passwordHash,
        role: role || 'manager'
      },
      select: { id: true, name: true, email: true, role: true, createdAt: true }
    });

    audit('manager_created', req, { targetType: 'manager', targetId: manager.id, email });

    res.status(201).json(manager);
  } catch (err) {
    console.error('Create manager error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.patch('/managers/:id', authenticateToken, requireRole(...FULL_ACCESS_ROLES), async (req, res) => {
  try {
    const { name, email, password, role } = req.body;
    const data = {};

    if (name) data.name = String(name).trim();
    if (email) data.email = String(email).trim().toLowerCase();
    if (role && !MANAGER_ROLES.includes(role)) return res.status(400).json({ error: 'Недопустимая роль сотрудника' });
    if (role && req.params.id === req.user.id && !FULL_ACCESS_ROLES.includes(role)) return res.status(400).json({ error: 'Нельзя снять с себя полные права' });
    if (role) data.role = role;
    if (password) {
      if (String(password).length < 12 || String(password).length > 128) {
        return res.status(400).json({ error: 'Пароль менеджера должен содержать от 12 до 128 символов' });
      }
      data.passwordHash = await bcrypt.hash(password, 10);
      data.tokenVersion = { increment: 1 };
    }

    const manager = await prisma.manager.update({
      where: { id: req.params.id },
      data,
      select: { id: true, name: true, email: true, role: true, createdAt: true }
    });

    res.json(manager);
  } catch (err) {
    console.error('Update manager error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.delete('/managers/:id', authenticateToken, requireRole(...FULL_ACCESS_ROLES), async (req, res) => {
  try {
    if (req.params.id === req.user.id) {
      return res.status(400).json({ error: 'Нельзя удалить самого себя' });
    }

    await prisma.manager.delete({ where: { id: req.params.id } });
    audit('manager_deleted', req, { targetType: 'manager', targetId: req.params.id });
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete manager error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

module.exports = router;
