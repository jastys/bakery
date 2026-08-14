const test = require('node:test');
const assert = require('node:assert/strict');
const {
  OrderTransitionError,
  updateOrderWithStatus,
  validateOrderTransition
} = require('../src/services/orderStatusService');

test('order transition validator accepts forward transitions and idempotent status', () => {
  assert.equal(validateOrderTransition('new', 'confirmed'), true);
  assert.equal(validateOrderTransition('confirmed', 'confirmed'), false);
  assert.equal(validateOrderTransition('in_production', 'cancelled'), true);
});

test('order transition validator rejects skipped and terminal transitions', () => {
  assert.throws(() => validateOrderTransition('new', 'delivered'), OrderTransitionError);
  assert.throws(() => validateOrderTransition('delivered', 'cancelled'), OrderTransitionError);
});

test('shared order updater is idempotent for the same status', async () => {
  let updates = 0;
  const db = {
    order: { update: async ({ data }) => { updates += 1; return { id: 'order-1', ...data }; } }
  };
  const result = await updateOrderWithStatus(db, { id: 'order-1', status: 'confirmed' }, { status: 'confirmed' });
  assert.equal(result.statusChanged, false);
  assert.equal(updates, 1);
});
