const jwt = require('jsonwebtoken');
const { PrismaClient } = require('@prisma/client');

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret';
const prisma = new PrismaClient();

function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Требуется авторизация' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(403).json({ error: 'Недействительный токен' });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Недостаточно прав' });
    }
    next();
  };
}

async function requireActiveClient(req, res, next) {
  if (!req.user || req.user.role !== 'client') return next();

  try {
    const client = await prisma.client.findUnique({
      where: { id: req.user.clientId },
      select: { status: true }
    });

    if (!client) {
      return res.status(404).json({ error: 'Клиент не найден' });
    }

    if (client.status !== 'active') {
      return res.status(403).json({
        error: 'Аккаунт ещё не подтверждён',
        status: client.status
      });
    }

    next();
  } catch (err) {
    console.error('requireActiveClient error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
}

module.exports = { authenticateToken, requireRole, requireActiveClient };
