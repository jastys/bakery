const test = require('node:test');
const assert = require('node:assert/strict');
const XLSX = require('@e965/xlsx');
const {
  OneCValidationError,
  buildTemplateWorkbook,
  normalizeCounterparties,
  normalizePrices,
  serializeOrder
} = require('../src/services/oneCService');

test('1C counterparty normalization keeps organizations and delivery points', () => {
  const result = normalizeCounterparties([{
    externalId: 'CLIENT-1',
    name: 'ООО Тест',
    inn: '1234567890',
    priceCategoryExternalId: 'PRICE-1',
    points: [{ externalId: 'POINT-1', name: 'Магазин', address: 'ул. Тестовая, 1' }]
  }]);
  assert.equal(result[0].inn, '1234567890');
  assert.equal(result[0].points[0].externalId, 'POINT-1');
});

test('1C import validation rejects negative prices and invalid INN', () => {
  assert.throws(() => normalizePrices([{
    priceCategoryExternalId: 'PRICE-1', productExternalId: 'PRODUCT-1', price: -1
  }]), OneCValidationError);
  assert.throws(() => normalizeCounterparties([{
    externalId: 'CLIENT-1', name: 'Тест', inn: '123'
  }]), OneCValidationError);
});

test('1C order serializer exposes stable site and external IDs', () => {
  const result = serializeOrder({
    id: 'site-1', externalOrderId: '1C-1', source: 'app', status: 'new',
    createdAt: new Date(), updatedAt: new Date(), totalAmount: 25,
    client: { externalId: 'CLIENT-1', name: 'Тест', inn: '1234567890' },
    deliveryAddress: { externalId: 'POINT-1', name: 'Точка', address: 'Адрес' },
    items: [{ productName: 'Хлеб', quantity: 1, price: 25, total: 25, product: { externalId: 'PRODUCT-1', unit: 'шт' } }]
  });
  assert.equal(result.siteOrderId, 'site-1');
  assert.equal(result.oneCOrderId, '1C-1');
  assert.equal(result.items[0].externalId, 'PRODUCT-1');
});

test('1C XLSX templates contain documented headers', () => {
  const workbook = XLSX.read(buildTemplateWorkbook('prices'), { type: 'buffer' });
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1 });
  assert.deepEqual(rows[0], ['priceCategoryExternalId', 'productExternalId', 'price']);
});
