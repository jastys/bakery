const crypto = require('crypto');

function verifyMaxSignature(initData, botToken) {
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  params.delete('hash');

  const sorted = Array.from(params.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const computedHash = crypto.createHmac('sha256', secretKey).update(sorted).digest('hex');

  return computedHash === hash;
}

function maxAuthMiddleware(req, res, next) {
  const { initData } = req.body;
  const botToken = process.env.MAX_BOT_TOKEN;

  if (!initData || !botToken) {
    return res.status(400).json({ error: 'Отсутствуют данные авторизации' });
  }

  if (!verifyMaxSignature(initData, botToken)) {
    return res.status(403).json({ error: 'Недействительная подпись' });
  }

  const params = new URLSearchParams(initData);
  req.maxUser = { id: params.get('user_id') };
  next();
}

module.exports = { maxAuthMiddleware, verifyMaxSignature };
