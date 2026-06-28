const { Router } = require('express');
const { PrismaClient } = require('@prisma/client');
const { authenticateToken, requireRole } = require('../middleware/auth');

const router = Router();
const prisma = new PrismaClient();

router.get('/log', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    const logs = await prisma.syncLog.findMany({
      orderBy: { syncedAt: 'desc' },
      take: 50
    });

    res.json(logs);
  } catch (err) {
    console.error('Sync log error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

module.exports = router;
