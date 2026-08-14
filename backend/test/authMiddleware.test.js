const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { authenticateToken, requireClientToken } = require('../src/middleware/auth');
const { getJwtSecret } = require('../src/config');

function responseRecorder() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };
}

test('client-only middleware rejects manager tokens', () => {
  const response = responseRecorder();
  let called = false;

  requireClientToken(
    { user: { id: 'manager-1', role: 'manager' } },
    response,
    () => { called = true; }
  );

  assert.equal(called, false);
  assert.equal(response.statusCode, 403);
});

test('client-only middleware accepts a scoped client token', () => {
  const response = responseRecorder();
  let called = false;

  requireClientToken(
    { user: { id: 'user-1', role: 'client', clientId: 'client-1' } },
    response,
    () => { called = true; }
  );

  assert.equal(called, true);
  assert.equal(response.statusCode, 200);
});

test('token middleware accepts Bearer HS256 and rejects other schemes or algorithms', () => {
  const secret = getJwtSecret();
  const validToken = jwt.sign({ role: 'client', clientId: 'client-1' }, secret, { algorithm: 'HS256' });
  const wrongAlgorithmToken = jwt.sign({ role: 'client', clientId: 'client-1' }, secret, { algorithm: 'HS512' });

  let called = false;
  authenticateToken(
    { headers: { authorization: `Bearer ${validToken}` } },
    responseRecorder(),
    () => { called = true; }
  );
  assert.equal(called, true);

  const wrongScheme = responseRecorder();
  authenticateToken(
    { headers: { authorization: `Token ${validToken}` } },
    wrongScheme,
    () => {}
  );
  assert.equal(wrongScheme.statusCode, 401);

  const wrongAlgorithm = responseRecorder();
  authenticateToken(
    { headers: { authorization: `Bearer ${wrongAlgorithmToken}` } },
    wrongAlgorithm,
    () => {}
  );
  assert.equal(wrongAlgorithm.statusCode, 401);
});
