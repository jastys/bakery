const { Router } = require('express');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const prisma = require('../db');
const { maxAuthMiddleware } = require('../middleware/maxAuth');
const { authenticateToken, requireClientToken } = require('../middleware/auth');
const { getJwtSecret, isProduction } = require('../config');
const { claimClientInvite, InviteClaimError } = require('../services/clientInviteService');

const router = Router();
const JWT_SECRET = getJwtSecret();
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '15m';
const JWT_REFRESH_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN || '30d';

function durationMs(value) {
  const match = String(value).match(/^(\d+)([mhd])$/);
  if (!match) return 30 * 24 * 60 * 60 * 1000;
  const amount = Number(match[1]);
  return amount * ({ m: 60_000, h: 3_600_000, d: 86_400_000 }[match[2]]);
}

function hashValue(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function clientPayload(client) {
  return {
    id: client.id,
    name: client.name,
    inn: client.inn,
    status: client.status,
    description: client.description,
    loyaltyPoints: client.loyaltyPoints
  };
}

async function issueTokens(user, db = prisma) {
  const payload = {
    id: user.id,
    userId: user.id,
    role: 'client',
    clientRole: user.role,
    clientId: user.clientId,
    deliveryAddressId: user.deliveryAddressId || null
  };
  const accessToken = jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
  const refreshToken = jwt.sign(
    { ...payload, type: 'refresh', jti: crypto.randomUUID() },
    JWT_SECRET,
    { expiresIn: JWT_REFRESH_EXPIRES_IN }
  );
  await db.clientSession.create({
    data: {
      clientUserId: user.id,
      tokenHash: hashValue(refreshToken),
      expiresAt: new Date(Date.now() + durationMs(JWT_REFRESH_EXPIRES_IN))
    }
  });
  return { accessToken, refreshToken };
}

async function authResult(client, user, extra = {}, db = prisma) {
  return {
    ...(await issueTokens(user, db)),
    ...extra,
    client: clientPayload(client),
    user: {
      id: user.id,
      role: user.role,
      status: user.status,
      deliveryAddressId: user.deliveryAddressId || null
    }
  };
}

async function ensureClientUser(clientId, maxUserId, role = 'operator') {
  const existing = await prisma.clientUser.findUnique({ where: { maxUserId: String(maxUserId) } });
  if (existing) return existing;
  return prisma.clientUser.create({ data: { clientId, maxUserId: String(maxUserId), role } });
}

function registerMaxMiddleware(req, res, next) {
  if (!isProduction() && process.env.ALLOW_DEV_AUTH === 'true' && !req.body?.initData) {
    req.maxUser = { id: req.body?.maxUserId };
    return next();
  }
  return maxAuthMiddleware(req, res, next);
}

router.post('/max', maxAuthMiddleware, async (req, res) => {
  try {
    const maxUserId = String(req.maxUser.id || '');
    if (!maxUserId) return res.status(400).json({ error: 'В данных MAX нет идентификатора пользователя' });
    const inviteCode = req.body?.inviteCode || req.maxUser.startParam;

    let user = await prisma.clientUser.findUnique({ where: { maxUserId }, include: { client: true } });
    if (user) {
      if (user.status !== 'active') return res.status(403).json({ error: 'Пользователь отключён', status: user.status });
      if (inviteCode) {
        return res.status(409).json({
          code: 'MAX_ACCOUNT_ALREADY_LINKED',
          error: `Этот MAX-аккаунт уже подключён к организации «${user.client.name}». Откройте приглашение с MAX-аккаунта нового сотрудника.`
        });
      }
      await prisma.clientUser.update({ where: { id: user.id }, data: { lastSeenAt: new Date() } });
      return res.json(await authResult(user.client, user));
    }

    const legacyClient = await prisma.client.findUnique({ where: { maxUserId } });
    if (legacyClient) {
      user = await ensureClientUser(legacyClient.id, maxUserId, 'owner');
      return res.json(await authResult(legacyClient, user));
    }

    if (inviteCode) {
      const linked = await claimClientInvite(maxUserId, inviteCode);
      return res.status(201).json(await authResult(linked.client, linked.user, { linked: true }));
    }

    return res.status(404).json({
      needsRegistration: true,
      message: 'MAX-пользователь ещё не подключён. Откройте приглашение организации или оставьте заявку.'
    });
  } catch (err) {
    if (err instanceof InviteClaimError) {
      const status = err.code === 'MAX_ACCOUNT_ALREADY_LINKED' ? 409 : 410;
      return res.status(status).json({ code: err.code, error: err.message });
    }
    console.error('MAX auth error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.post('/dev', async (req, res) => {
  if (isProduction() || process.env.ALLOW_DEV_AUTH !== 'true') return res.status(404).json({ error: 'Not found' });
  try {
    const requested = req.body?.externalId;
    let client = await prisma.client.findUnique({ where: { externalId: requested || 'C-001' } });
    if (!client && !requested) client = await prisma.client.findFirst();
    if (!client) return res.status(404).json({ needsRegistration: true, maxUserId: `demo-${requested || 'new'}` });
    const user = await ensureClientUser(client.id, `demo-${client.externalId || client.id}`);
    return res.json(await authResult(client, user));
  } catch (err) {
    console.error('Dev auth error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

router.post('/register', registerMaxMiddleware, async (req, res) => {
  try {
    const { name, inn, description } = req.body;
    const maxUserId = String(req.maxUser?.id || '');
    if (!maxUserId) return res.status(400).json({ error: 'Не найден идентификатор MAX' });
    if (!name || !String(name).trim()) return res.status(400).json({ error: 'Укажите название организации' });
    if (!description || !String(description).trim()) return res.status(400).json({ error: 'Добавьте описание организации' });

    const cleanInn = inn ? String(inn).replace(/\D/g, '') : null;
    if (cleanInn && cleanInn.length !== 10 && cleanInn.length !== 12) {
      return res.status(400).json({ error: 'ИНН должен содержать 10 или 12 цифр' });
    }

    if (cleanInn) {
      const existingClient = await prisma.client.findFirst({
        where: { inn: cleanInn, isTemplate: false, status: { not: 'rejected' } },
        select: { id: true }
      });
      if (existingClient) {
        return res.status(409).json({
          error: 'Организация уже подключена. Попросите менеджера выдать приглашение для вашего MAX-аккаунта.'
        });
      }
    }

    const alreadyLinked = await prisma.clientUser.findUnique({ where: { maxUserId }, include: { client: true } });
    if (alreadyLinked) return res.status(409).json({ error: 'Этот аккаунт уже привязан к организации. Обратитесь к менеджеру.' });

    const client = await prisma.client.create({
      data: {
        name: String(name).trim(),
        inn: cleanInn || null,
        description: String(description).trim(),
        status: 'pending'
      }
    });
    const user = await ensureClientUser(client.id, maxUserId, 'owner');
    return res.status(201).json(await authResult(client, user));
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Не удалось отправить заявку' });
  }
});

router.post('/refresh', async (req, res) => {
  const { refreshToken } = req.body || {};
  if (!refreshToken) return res.status(400).json({ error: 'Отсутствует refresh-токен' });
  if (typeof refreshToken !== 'string' || refreshToken.length > 4096) {
    return res.status(400).json({ error: 'Некорректный refresh-токен' });
  }
  try {
    const decoded = jwt.verify(refreshToken, JWT_SECRET, { algorithms: ['HS256'] });
    if (decoded.type !== 'refresh' || !decoded.userId || !decoded.jti) {
      return res.status(403).json({ error: 'Неверный refresh-токен' });
    }
    const session = await prisma.clientSession.findUnique({
      where: { tokenHash: hashValue(refreshToken) },
      include: { clientUser: { include: { client: true } } }
    });
    const user = session?.clientUser;
    if (!session || session.revokedAt || session.expiresAt <= new Date() || !user || user.status !== 'active' || user.client.status !== 'active') {
      return res.status(403).json({ error: 'Сессия отозвана' });
    }
    const result = await prisma.$transaction(async (tx) => {
      const revoked = await tx.clientSession.updateMany({
        where: { id: session.id, revokedAt: null },
        data: { revokedAt: new Date() }
      });
      if (revoked.count !== 1) throw new Error('session_already_rotated');
      await tx.clientUser.update({ where: { id: user.id }, data: { lastSeenAt: new Date() } });
      return authResult(user.client, user, {}, tx);
    });
    return res.json(await result);
  } catch (err) {
    res.status(403).json({ error: 'Недействительный refresh-токен' });
  }
});

router.post('/logout', authenticateToken, requireClientToken, async (req, res) => {
  const { refreshToken } = req.body || {};
  if (refreshToken) await prisma.clientSession.updateMany({ where: { tokenHash: hashValue(refreshToken), clientUserId: req.user.userId }, data: { revokedAt: new Date() } });
  res.json({ ok: true });
});

router.get('/profile', authenticateToken, requireClientToken, async (req, res) => {
  try {
    const client = await prisma.client.findUnique({
      where: { id: req.user.clientId },
      include: { manager: { select: { name: true, email: true, maxUserId: true } } }
    });
    if (!client) return res.status(404).json({ error: 'Клиент не найден' });
    const user = req.user.userId ? await prisma.clientUser.findUnique({
      where: { id: req.user.userId },
      select: { id: true, role: true, status: true, deliveryAddressId: true }
    }) : null;
    res.json({ ...clientPayload(client), manager: client.manager || null, user });
  } catch (err) {
    console.error('Profile error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

module.exports = router;
