const crypto = require('crypto');
const test = require('node:test');
const assert = require('node:assert/strict');
const { verifyMaxSignature } = require('../src/middleware/maxAuth');

function signedInitData(values, token) {
  const dataCheckString = Object.entries(values)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');
  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
  const hash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');
  return new URLSearchParams({ ...values, hash }).toString();
}

test('verifyMaxSignature accepts valid MAX init data', () => {
  const token = 'max-secret';
  const initData = signedInitData({ auth_date: '1783857600', user: '{"id":42}' }, token);

  assert.equal(verifyMaxSignature(initData, token), true);
  assert.equal(verifyMaxSignature(initData, 'another-secret'), false);
});

test('verifyMaxSignature rejects duplicate parameters', () => {
  const token = 'max-secret';
  const initData = signedInitData({ auth_date: '1783857600', user: '{"id":42}' }, token);

  assert.equal(verifyMaxSignature(`${initData}&user=%7B%22id%22%3A43%7D`, token), false);
});
