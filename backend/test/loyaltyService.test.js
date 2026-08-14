const test = require('node:test');
const assert = require('node:assert/strict');
const { reverseOrderLoyalty } = require('../src/services/loyaltyService');

test('cancelling an order reverses earned points and refunds spent points once', async () => {
  const calls = [];
  const db = {
    order: { update: async (args) => calls.push(['order.update', args]) },
    client: { update: async (args) => calls.push(['client.update', args]) },
    loyaltyTransaction: { create: async (args) => calls.push(['loyaltyTransaction.create', args]) }
  };
  const changed = await reverseOrderLoyalty({
    id: 'order-1', clientId: 'client-1', loyaltyUsed: 8, loyaltyEarned: 3, loyaltyReversedAt: null
  }, db);

  assert.equal(changed, true);
  assert.equal(calls[1][1].data.loyaltyPoints.increment, 5);
  assert.deepEqual(calls.slice(2).map(([, args]) => args.data.points), [-3, 8]);
  assert.equal(await reverseOrderLoyalty({ id: 'order-1', clientId: 'client-1', loyaltyReversedAt: new Date() }, db), false);
});
