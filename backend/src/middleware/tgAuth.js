const crypto = require('crypto');

function verifyTelegramSignature(initData, botToken) {
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return false;
  params.delete('hash');

  const sorted = Array.from(params.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const computedHash = crypto.createHmac('sha256', secretKey).update(sorted).digest('hex');

  return computedHash === hash;
}

function tgAuthMiddleware(req, res, next) {
  const { initData } = req.body;
  const botToken = process.env.TG_BOT_TOKEN;

  if (!initData || !botToken) {
    return res.status(400).json({ error: 'Отсутствуют данные авторизации' });
  }

  if (!verifyTelegramSignature(initData, botToken)) {
    return res.status(403).json({ error: 'Недействительная подпись' });
  }

  const params = new URLSearchParams(initData);
  const userRaw = params.get('user');
  if (!userRaw) {
    return res.status(400).json({ error: 'Нет данных пользователя' });
  }

  const user = JSON.parse(userRaw);
  req.tgUser = { id: String(user.id), username: user.username, firstName: user.first_name };

  next();
}

module.exports = { tgAuthMiddleware, verifyTelegramSignature };
