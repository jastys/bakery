const test = require('node:test');
const assert = require('node:assert/strict');
const { constantTimeEqual, requestUsesHttps, requireOneCAuth } = require('../src/middleware/oneCAuth');

function responseRecorder() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
}

test('1C token comparison rejects empty and different tokens', () => {
  assert.equal(constantTimeEqual('', ''), false);
  assert.equal(constantTimeEqual('secret', 'secret'), true);
  assert.equal(constantTimeEqual('secret', 'other'), false);
});

test('1C HTTPS detection honors reverse proxy header', () => {
  assert.equal(requestUsesHttps({ headers: { 'x-forwarded-proto': 'https' } }), true);
  assert.equal(requestUsesHttps({ headers: { 'x-forwarded-proto': 'http' } }), false);
});

test('1C middleware accepts configured Bearer token', () => {
  const previousToken = process.env.ONE_C_API_TOKEN;
  const previousNodeEnv = process.env.NODE_ENV;
  process.env.ONE_C_API_TOKEN = 'test-integration-token';
  process.env.NODE_ENV = 'test';
  const req = { headers: { authorization: 'Bearer test-integration-token' } };
  const res = responseRecorder();
  let called = false;
  requireOneCAuth(req, res, () => { called = true; });
  assert.equal(called, true);
  assert.equal(req.user.role, 'integration_1c');
  process.env.ONE_C_API_TOKEN = previousToken;
  process.env.NODE_ENV = previousNodeEnv;
});

test('1C middleware rejects missing token', () => {
  const previousToken = process.env.ONE_C_API_TOKEN;
  process.env.ONE_C_API_TOKEN = 'test-integration-token';
  const res = responseRecorder();
  requireOneCAuth({ headers: {} }, res, () => {});
  assert.equal(res.statusCode, 401);
  process.env.ONE_C_API_TOKEN = previousToken;
});
