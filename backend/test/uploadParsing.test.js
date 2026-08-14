const test = require('node:test');
const assert = require('node:assert/strict');
const XLSX = require('@e965/xlsx');
const { __test: helpers } = require('../src/routes/upload');

test('reads uploaded XLSX rows with the maintained parser', () => {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
    ['Название', 'Код'],
    ['Хлеб', '000001540']
  ]), 'Лист1');
  const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

  assert.deepEqual(helpers.readWorkbookRows(buffer), [
    ['Название', 'Код'],
    ['Хлеб', '000001540']
  ]);
});

test('normalizes product codes from Excel values', () => {
  assert.equal(helpers.normalizeProductCode('1540'), '000001540');
  assert.equal(helpers.normalizeProductCode('000001540'), '000001540');
  assert.equal(helpers.normalizeProductCode('1540.0'), '000001540');
});

test('rejects service product codes and accepts real product codes', () => {
  assert.equal(helpers.isProductCode('000000000'), false);
  assert.equal(helpers.isProductCode('Код'), false);
  assert.equal(helpers.isProductCode('000001540'), true);
});

test('parses prices with comma, spaces and zero values', () => {
  assert.equal(helpers.parsePrice('1 234,50'), 1234.5);
  assert.equal(helpers.parsePrice('0'), 0);
  assert.equal(helpers.parsePrice('abc'), null);
});

test('price type external ids are stable and namespaced', () => {
  const first = helpers.priceTypeExternalId('Отпускная цена');
  const second = helpers.priceTypeExternalId('Отпускная цена');

  assert.equal(first, second);
  assert.match(first, /^PRICE_TYPE:[a-f0-9]{16}$/);
});
