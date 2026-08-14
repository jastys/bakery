const prisma = require('../db');

module.exports = async function audit(action, req, metadata) {
  try {
    await prisma.auditLog.create({
      data: {
        action,
        actorId: req.user?.id || null,
        actorType: req.user?.role || null,
        targetType: metadata?.targetType || null,
        targetId: metadata?.targetId || null,
        metadata: metadata ? JSON.stringify(metadata) : null,
        ip: req.ip || null
      }
    });
  } catch (err) {
    console.error('Audit log write failed:', err.message);
  }
};
