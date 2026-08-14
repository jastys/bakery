const crypto = require('crypto');

function constantTimeEqual(left, right) {
  const a = Buffer.from(String(left || ''), 'utf8');
  const b = Buffer.from(String(right || ''), 'utf8');
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}

function requestUsesHttps(req) {
  const forwarded = String(req.headers?.['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return req.secure === true || req.protocol === 'https' || forwarded === 'https';
}

function requireOneCAuth(req, res, next) {
  const configuredToken = process.env.ONE_C_API_TOKEN;
  if (!configuredToken) {
    return res.status(503).json({ error: 'Интеграция с 1С не настроена' });
  }
  if (process.env.NODE_ENV === 'production' && configuredToken.length < 32) {
    return res.status(503).json({ error: 'Токен интеграции 1С должен содержать не менее 32 символов' });
  }

  if (process.env.NODE_ENV === 'production' && !requestUsesHttps(req)) {
    return res.status(426).json({ error: 'Интеграция с 1С доступна только по HTTPS' });
  }

  const match = String(req.headers?.authorization || '').match(/^Bearer\s+(.+)$/i);
  if (!match || !constantTimeEqual(match[1], configuredToken)) {
    return res.status(401).json({ error: 'Неверный токен интеграции' });
  }

  req.user = { id: '1c', role: 'integration_1c' };
  next();
}

module.exports = { constantTimeEqual, requestUsesHttps, requireOneCAuth };
