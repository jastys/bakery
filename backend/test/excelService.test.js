const test = require('node:test');
const assert = require('node:assert/strict');
const XLSX = require('@e965/xlsx');
const { excelService } = require('../src/services/excelService');

test('single order export contains order details, items and total formula', () => {
  const buffer = excelService.generateOrderExport({
    id: 'order123456789',
    externalOrderId: '1C-42',
    createdAt: new Date('2026-08-06T09:30:00Z'),
    status: 'confirmed',
    comment: 'Позвонить перед доставкой',
    deliveryAddressText: null,
    client: { name: 'ООО Тест', inn: '1234567890', managerId: null },
    manager: { name: 'Администратор' },
    deliveryAddress: { name: 'Магазин №1', address: 'ул. Тестовая, 1' },
    items: [
      {
        productName: 'Хлеб ржаной',
        quantity: 2,
        price: 45.5,
        total: 91,
        product: { externalId: '000000001', unit: 'шт' }
      }
    ]
  });

  const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true });
  const sheet = workbook.Sheets['Заказ'];
  assert.ok(sheet);
  assert.equal(sheet.B2.v, '1C-42');
  assert.equal(sheet.B4.v, 'ООО Тест');
  assert.equal(sheet.B7.v, 'ул. Тестовая, 1');
  assert.equal(sheet.B13.v, 'Хлеб ржаной');
  assert.equal(sheet.D13.v, 2);
  assert.equal(sheet.F13.v, 91);
  assert.equal(sheet.F15.f, 'SUM(F13:F13)');
});
