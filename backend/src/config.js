const DEV_CORS_ORIGIN = 'http://localhost:5173,http://localhost:5174,http://localhost:3001,http://localhost:3002,http://127.0.0.1:3002';

function isProduction() {
  return process.env.NODE_ENV === 'production';
}

function splitCsv(value) {
  return String(value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function isWeakJwtSecret(secret) {
  return !secret
    || secret === 'dev-secret'
    || secret === 'generate-a-random-string-here'
    || secret === 'replace_with_32plus_random_chars'
    || secret.length < 32;
}

function getJwtSecret() {
  const secret = process.env.JWT_SECRET || 'dev-secret';
  if (isProduction() && isWeakJwtSecret(secret)) {
    throw new Error('JWT_SECRET must be set to a strong value in production');
  }
  return secret;
}

function getAllowedOrigins() {
  const raw = process.env.CORS_ORIGIN || (isProduction() ? '' : DEV_CORS_ORIGIN);
  return splitCsv(raw);
}

function isDevDynamicOrigin(origin) {
  if (isProduction()) return false;

  try {
    const { hostname } = new URL(origin);
    return hostname === 'localhost'
      || hostname === '127.0.0.1'
      || hostname === '[::1]'
      || hostname.endsWith('.trycloudflare.com');
  } catch {
    return false;
  }
}

function isOriginAllowed(origin, allowedOrigins = getAllowedOrigins()) {
  if (!origin) return true;
  if (allowedOrigins.includes('*') || allowedOrigins.includes(origin)) return true;
  return isDevDynamicOrigin(origin);
}

function ensureProductionConfig() {
  if (!isProduction()) return;

  const required = ['DATABASE_URL', 'JWT_SECRET', 'CORS_ORIGIN', 'MINI_APP_URL', 'DASHBOARD_URL'];
  const missing = required.filter((name) => !process.env[name]);
  if (missing.length > 0) {
    throw new Error(`Missing required production env: ${missing.join(', ')}`);
  }

  if (isWeakJwtSecret(process.env.JWT_SECRET)) {
    throw new Error('JWT_SECRET must be at least 32 characters and must not use a dev fallback');
  }

  if (process.env.ALLOW_DEV_AUTH === 'true') {
    throw new Error('ALLOW_DEV_AUTH must be disabled in production');
  }

  const origins = getAllowedOrigins();
  if (origins.length === 0 || origins.includes('*') || origins.some((origin) => origin.includes('localhost'))) {
    throw new Error('CORS_ORIGIN must contain only real production origins');
  }

  const maxFields = ['MAX_BOT_TOKEN', 'MAX_BOT_NAME', 'MAX_WEBHOOK_SECRET'];
  const missingMaxFields = maxFields.filter((name) => !process.env[name]);
  if (missingMaxFields.length > 0) {
    throw new Error(`${missingMaxFields.join(', ')} must be configured in production`);
  }

  if (!/^[A-Za-z0-9_-]{5,256}$/.test(process.env.MAX_WEBHOOK_SECRET)) {
    throw new Error('MAX_WEBHOOK_SECRET must contain 5-256 letters, digits, underscores or hyphens');
  }
}

module.exports = {
  ensureProductionConfig,
  getAllowedOrigins,
  getJwtSecret,
  isOriginAllowed,
  isProduction
};
