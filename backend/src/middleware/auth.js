const jwt = require('jsonwebtoken');
const prisma = require('../db');
const { getJwtSecret } = require('../config');

const JWT_SECRET = getJwtSecret();

function authenticateToken(req, res, next) {
  const authHeader = String(req.headers.authorization || '');
  const match = authHeader.match(/^Bearer ([A-Za-z0-9._~-]+)$/);
  const token = match?.[1];
  if (!token) return res.status(401).json({ error: 'Требуется авторизация' });
  try {
    req.user = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
    next();
  } catch {
    return res.status(401).json({ error: 'Недействительный токен' });
  }
}

function requireClientToken(req, res, next) {
  if (!req.user || req.user.role !== 'client' || !req.user.clientId) {
    return res.status(403).json({ error: 'Маршрут доступен только клиентам' });
  }
  next();
}

function requireRole(...roles) {
  return async (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) return res.status(403).json({ error: 'Недостаточно прав' });
    if (!['manager', 'admin'].includes(req.user.role)) return next();

    try {
      const manager = await prisma.manager.findUnique({
        where: { id: req.user.id },
        select: { id: true, role: true, tokenVersion: true }
      });
      if (!manager || !roles.includes(manager.role) || req.user.tokenVersion !== manager.tokenVersion) {
        return res.status(403).json({ error: 'Недостаточно прав' });
      }
      req.user.role = manager.role;
      next();
    } catch (err) {
      console.error('requireRole error:', err);
      res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
  };
}

async function requireActiveClient(req, res, next) {
  if (!req.user || req.user.role !== 'client') return next();
  try {
    const user = await prisma.clientUser.findUnique({
      where: { id: req.user.userId },
      include: { client: { select: { id: true, status: true } } }
    });
    if (!user || user.clientId !== req.user.clientId || !user.client) {
      return res.status(401).json({ error: 'Пользователь не найден' });
    }
    if (user.status !== 'active' || user.client.status !== 'active') {
      return res.status(403).json({
        error: 'Доступ отключён',
        status: user.status !== 'active' ? user.status : user.client.status
      });
    }
    req.user.clientRole = user.role;
    req.user.deliveryAddressId = user.deliveryAddressId || null;
    next();
  } catch (err) {
    console.error('requireActiveClient error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
}

function requireClientRole(...roles) {
  return (req, res, next) => {
    if (!req.user || req.user.role !== 'client' || !roles.includes(req.user.clientRole)) {
      return res.status(403).json({ error: 'Недостаточно прав для этого действия' });
    }
    next();
  };
}

module.exports = { authenticateToken, requireClientToken, requireRole, requireActiveClient, requireClientRole };
