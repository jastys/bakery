const test = require('node:test');
const assert = require('node:assert/strict');
const { buildMaxInviteUrl } = require('../src/services/maxLinkService');

test('builds a MAX miniapp invite with startapp payload', () => {
  assert.equal(
    buildMaxInviteUrl('@bakery_bot', 'invite_code-123'),
    'https://max.ru/bakery_bot?startapp=invite_code-123'
  );
});

test('rejects an invalid MAX bot name', () => {
  assert.equal(buildMaxInviteUrl('https://max.ru/bot', 'invite'), null);
});
