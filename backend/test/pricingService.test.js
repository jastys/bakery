const test = require('node:test');
const assert = require('node:assert/strict');
const { mergePriceRows, pricingService } = require('../src/services/pricingService');

test('mergePriceRows falls back to template prices and lets direct prices override', () => {
  const prices = mergePriceRows([
    { clientId: 'template', productId: 'bread', price: 44 },
    { clientId: 'template', productId: 'baguette', price: 57 },
    { clientId: 'client', productId: 'bread', price: 40 }
  ], 'client', 'template');

  assert.deepEqual(prices, {
    bread: 40,
    baguette: 57
  });
});

test('mergePriceRows does not add products outside a client assigned template', () => {
  const prices = mergePriceRows([
    { clientId: 'template', productId: 'bread', price: 44 },
    { clientId: 'client', productId: 'bread', price: 40 },
    { clientId: 'client', productId: 'cake', price: 250 }
  ], 'client', 'template');

  assert.deepEqual(prices, { bread: 40 });
});

test('pricingService.getClientPrices queries both client and template owners', async () => {
  const calls = [];
  const fakeDb = {
    client: {
      findUnique: async (query) => {
        calls.push(['client.findUnique', query]);
        return { id: 'client', priceTemplateId: 'template' };
      }
    },
    clientPrice: {
      findMany: async (query) => {
        calls.push(['clientPrice.findMany', query]);
        return [
          { clientId: 'template', productId: 'p1', price: 10 },
          { clientId: 'client', productId: 'p1', price: 9 }
        ];
      }
    }
  };

  const prices = await pricingService.getClientPrices('client', fakeDb);

  assert.equal(prices.p1, 9);
  assert.deepEqual(calls[1][1].where.clientId.in, ['template', 'client']);
});
