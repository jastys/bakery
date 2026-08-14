function buildMaxInviteUrl(botName, code) {
  const normalizedBotName = String(botName || '').replace(/^@/, '');
  if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(normalizedBotName) || !code) return null;
  return `https://max.ru/${normalizedBotName}?startapp=${encodeURIComponent(String(code))}`;
}

module.exports = { buildMaxInviteUrl };
