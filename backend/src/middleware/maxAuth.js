const crypto = require('crypto');

const MAX_INIT_DATA_MAX_AGE_SECONDS = Number(process.env.MAX_INIT_DATA_MAX_AGE_SECONDS || 604800);

function verifyMaxSignature(initData, botToken) {
  const params = new URLSearchParams(initData);
  const entries = Array.from(params.entries());
  const hashes = entries.filter(([key]) => key === 'hash');
  if (hashes.length !== 1 || !hashes[0][1]) return false;

  const seen = new Set();
  for (const [key] of entries) {
    if (seen.has(key)) return false;
    seen.add(key);
  }

  const dataCheckString = entries
    .filter(([key]) => key !== 'hash')
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');
  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const expected = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest();

  try {
    const received = Buffer.from(hashes[0][1], 'hex');
    return received.length === expected.length && crypto.timingSafeEqual(expected, received);
  } catch {
    return false;
  }
}

function maxAuthMiddleware(req, res, next) {
  const { initData } = req.body || {};
  const botToken = process.env.MAX_BOT_TOKEN;
  if (!initData || !botToken) return res.status(400).json({ error: 'Missing MAX authorization data' });
  if (typeof initData !== 'string' || initData.length > 16_384) {
    return res.status(400).json({ error: 'Invalid MAX authorization data size' });
  }
  if (!verifyMaxSignature(initData, botToken)) return res.status(403).json({ error: 'Invalid MAX signature' });

  const params = new URLSearchParams(initData);
  const authDate = Number(params.get('auth_date'));
  if (!Number.isFinite(authDate) || Math.abs(Math.floor(Date.now() / 1000) - authDate) > MAX_INIT_DATA_MAX_AGE_SECONDS) {
    return res.status(403).json({ error: 'MAX authorization data has expired' });
  }

  try {
    const user = JSON.parse(params.get('user') || '{}');
    const userId = user.id || user.user_id || params.get('user_id');
    if (!userId) return res.status(400).json({ error: 'MAX authorization data has no user' });
    req.maxUser = { id: String(userId), startParam: params.get('start_param') };
    next();
  } catch {
    res.status(400).json({ error: 'Malformed MAX user data' });
  }
}

module.exports = { maxAuthMiddleware, verifyMaxSignature };
