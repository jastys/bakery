const test = require('node:test');
const assert = require('node:assert/strict');
const { ensureProductionConfig, getAllowedOrigins, getJwtSecret, isOriginAllowed } = require('../src/config');

function withEnv(values, fn) {
  const old = {};
  for (const key of Object.keys(values)) {
    old[key] = process.env[key];
    if (values[key] === undefined) delete process.env[key];
    else process.env[key] = values[key];
  }

  try {
    return fn();
  } finally {
    for (const [key, value] of Object.entries(old)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test('production config rejects weak JWT secret and dev auth', () => {
  assert.throws(() => withEnv({
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://u:p@db:5432/app',
    JWT_SECRET: 'dev-secret',
    CORS_ORIGIN: 'https://example.ru',
    MINI_APP_URL: 'https://example.ru',
    DASHBOARD_URL: 'https://example.ru/manager',
    MAX_BOT_TOKEN: 'token',
    MAX_BOT_NAME: 'example_bot',
    MAX_WEBHOOK_SECRET: 'example_webhook_secret',
    ALLOW_DEV_AUTH: 'false'
  }, ensureProductionConfig), /JWT_SECRET/);

  assert.throws(() => withEnv({
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://u:p@db:5432/app',
    JWT_SECRET: '12345678901234567890123456789012',
    CORS_ORIGIN: 'https://example.ru',
    MINI_APP_URL: 'https://example.ru',
    DASHBOARD_URL: 'https://example.ru/manager',
    MAX_BOT_TOKEN: 'token',
    MAX_BOT_NAME: 'example_bot',
    MAX_WEBHOOK_SECRET: 'example_webhook_secret',
    ALLOW_DEV_AUTH: 'true'
  }, ensureProductionConfig), /ALLOW_DEV_AUTH/);
});

test('production config accepts strong env and parses origins', () => {
  withEnv({
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://u:p@db:5432/app',
    JWT_SECRET: '12345678901234567890123456789012',
    CORS_ORIGIN: 'https://example.ru,https://admin.example.ru',
    MINI_APP_URL: 'https://example.ru',
    DASHBOARD_URL: 'https://example.ru/manager',
    MAX_BOT_TOKEN: 'token',
    MAX_BOT_NAME: 'example_bot',
    MAX_WEBHOOK_SECRET: 'example_webhook_secret',
    ALLOW_DEV_AUTH: 'false'
  }, () => {
    assert.doesNotThrow(ensureProductionConfig);
    assert.equal(getJwtSecret(), '12345678901234567890123456789012');
    assert.deepEqual(getAllowedOrigins(), ['https://example.ru', 'https://admin.example.ru']);
  });
});

test('development CORS allows local and Cloudflare tunnel origins', () => {
  withEnv({
    NODE_ENV: 'development',
    CORS_ORIGIN: undefined
  }, () => {
    assert.equal(isOriginAllowed('http://localhost:5173'), true);
    assert.equal(isOriginAllowed('http://127.0.0.1:3002'), true);
    assert.equal(isOriginAllowed('https://lone-accessories-tourist-whose.trycloudflare.com'), true);
    assert.equal(isOriginAllowed('https://example.ru'), false);
  });
});
