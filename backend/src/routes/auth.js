const { Router } = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');
const { maxAuthMiddleware } = require('../middleware/maxAuth');
const { authenticateToken } = require('../middleware/auth');

const router = Router();
const prisma = new PrismaClient();

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '8h';
const JWT_REFRESH_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN || '30d';

function generateTokens(user) {
  const accessToken = jwt.sign(
    { id: user.id, role: user.role || 'client', clientId: user.clientId },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
  const refreshToken = jwt.sign(
    { id: user.id, type: 'refresh' },
    JWT_SECRET,
    { expiresIn: JWT_REFRESH_EXPIRES_IN }
  );
  return { accessToken, refreshToken };
}

router.post('/max', maxAuthMiddleware, async (req, res) => {
  try {
    const client = await prisma.client.findUnique({
      where: { maxUserId: req.maxUser.id }
    });

    if (!client) {
      return res.status(404).json({
        needsRegistration: true,
        maxUserId: req.maxUser.id,
        message: 'Аккаунт ещё не подключён. Оставьте заявку — менеджер её подтвердит.'
      });
    }

    const tokens = generateTokens({ id: client.id, role: 'client', clientId: client.id });

    res.json({
      ...tokens,
      client: {
        id: client.id,
        name: client.name,
        inn: client.inn,
        status: client.status,
        description: client.description,
        loyaltyPoints: client.loyaltyPoints
      }
    });
  } catch (err) {
    console.error('Auth error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.post('/dev', async (req, res) => {
  if (process.env.ALLOW_DEV_AUTH !== 'true') {
    return res.status(404).json({ error: 'Not found' });
  }

  try {
    const requested = req.body?.externalId;
    let client = await prisma.client.findUnique({ where: { externalId: requested || 'C-001' } });

    if (!client && !requested) client = await prisma.client.findFirst();

    if (!client) {
      return res.status(404).json({
        needsRegistration: true,
        maxUserId: `demo-${requested || 'new'}`,
        message: 'Клиент не найден — это режим демонстрации заявки.'
      });
    }

    const tokens = generateTokens({ id: client.id, role: 'client', clientId: client.id });
    res.json({
      ...tokens,
      client: {
        id: client.id,
        name: client.name,
        inn: client.inn,
        status: client.status,
        description: client.description,
        loyaltyPoints: client.loyaltyPoints
      }
    });
  } catch (err) {
    console.error('Dev auth error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.post('/register', async (req, res) => {
  try {
    const { maxUserId, name, inn, description } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Укажите название организации' });
    }
    if (!description || !String(description).trim()) {
      return res.status(400).json({ error: 'Добавьте описание — кто вы и что заказываете' });
    }

    if (maxUserId) {
      const existing = await prisma.client.findFirst({ where: { maxUserId } });
      if (existing) {
        const tokens = generateTokens({ id: existing.id, role: 'client', clientId: existing.id });
        return res.json({
          ...tokens,
          client: { id: existing.id, name: existing.name, inn: existing.inn, status: existing.status, description: existing.description, loyaltyPoints: existing.loyaltyPoints }
        });
      }
    }

    if (inn) {
      const byInn = await prisma.client.findUnique({ where: { inn: String(inn).trim() } });
      if (byInn) {
        return res.status(409).json({ error: 'Организация с таким ИНН уже есть в системе. Обратитесь к менеджеру.' });
      }
    }

    const client = await prisma.client.create({
      data: {
        name: String(name).trim(),
        inn: inn ? String(inn).trim() : null,
        maxUserId: maxUserId || null,
        description: String(description).trim(),
        status: 'pending'
      }
    });

    const tokens = generateTokens({ id: client.id, role: 'client', clientId: client.id });
    res.status(201).json({
      ...tokens,
      client: { id: client.id, name: client.name, inn: client.inn, status: client.status, description: client.description, loyaltyPoints: client.loyaltyPoints }
    });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Не удалось отправить заявку' });
  }
});

router.post('/refresh', async (req, res) => {
  const { refreshToken } = req.body;

  if (!refreshToken) {
    return res.status(400).json({ error: 'Отсутствует refresh-токен' });
  }

  try {
    const decoded = jwt.verify(refreshToken, JWT_SECRET);
    if (decoded.type !== 'refresh') {
      return res.status(403).json({ error: 'Неверный тип токена' });
    }

    const client = await prisma.client.findUnique({ where: { id: decoded.id } });
    if (!client) {
      return res.status(404).json({ error: 'Клиент не найден' });
    }

    const tokens = generateTokens({ id: client.id, role: 'client', clientId: client.id });
    res.json(tokens);
  } catch (err) {
    res.status(403).json({ error: 'Недействительный refresh-токен' });
  }
});

router.post('/link', async (req, res) => {
  const { inn, maxUserId } = req.body;

  if (!inn || !maxUserId) {
    return res.status(400).json({ error: 'Укажите ИНН и user_id' });
  }

  try {
    const client = await prisma.client.findUnique({ where: { inn } });

    if (!client) {
      return res.status(404).json({ error: 'Клиент с таким ИНН не найден' });
    }

    if (client.maxUserId) {
      return res.status(409).json({ error: 'Этот клиент уже привязан к другому аккаунту' });
    }

    await prisma.client.update({
      where: { id: client.id },
      data: { maxUserId }
    });

    res.json({ message: 'Аккаунт успешно привязан' });
  } catch (err) {
    console.error('Link error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.get('/profile', authenticateToken, async (req, res) => {
  try {
    const client = await prisma.client.findUnique({
      where: { id: req.user.clientId },
      include: { manager: { select: { name: true, email: true, maxUserId: true } } }
    });

    if (!client) {
      return res.status(404).json({ error: 'Клиент не найден' });
    }

    res.json({
      id: client.id,
      name: client.name,
      inn: client.inn,
      status: client.status,
      description: client.description,
      loyaltyPoints: client.loyaltyPoints,
      manager: client.manager || null
    });
  } catch (err) {
    console.error('Profile error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

module.exports = router;
