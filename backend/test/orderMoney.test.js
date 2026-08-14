const test = require('node:test');
const assert = require('node:assert/strict');
const { toCents, fromCents } = require('../src/services/orderService');

test('order money helpers keep common decimal sums exact', () => {
  const total = fromCents(toCents(19.99) + toCents(4.01));
  assert.equal(total, 24);
  assert.equal(fromCents(toCents(0.1) + toCents(0.2)), 0.3);
});
