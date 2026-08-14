const test = require('node:test');
const assert = require('node:assert/strict');
const { XMLParser } = require('fast-xml-parser');
const { ediService } = require('../src/services/ediService');

const parser = new XMLParser({ ignoreAttributes: false, trimValues: true, parseTagValue: false });

test('exportOrder produces the extended 1C order XML structure', () => {
  const xml = ediService.exportOrder({
    id: 'order1234567890',
    createdAt: new Date('2026-07-08T08:00:00'),
    deliveryDate: new Date('2026-07-09T00:00:00'),
    deliveryAddressId: 'addr1',
    deliveryAddress: { name: 'Main warehouse', address: 'Industrial 5' },
    comment: 'Comment',
    client: { name: 'Client', inn: '1234567890', externalId: 'C-001' },
    items: [{
      quantity: 2,
      price: 60,
      total: 120,
      productName: 'Bread',
      product: {
        barcode: '4660105242628',
        externalId: '000001540',
        unit: 'шт',
        fullName: 'Bread full',
        packageType: 'Tray'
      }
    }]
  });

  const doc = parser.parse(xml)['Document-Order'];

  for (const section of [
    'Document-Header',
    'Order-Header',
    'Document-Parties',
    'DetailsOfTransport',
    'Order-Parties',
    'Order-Lines',
    'Order-Summary',
    'Document-Attachments'
  ]) {
    assert.ok(doc[section], `missing ${section}`);
  }

  const line = doc['Order-Lines'].Line['Line-Item'];
  for (const key of [
    'LineNumber',
    'LineType',
    'EAN',
    'BuyerItemCode',
    'SupplierItemCode',
    'OrderedQuantity',
    'UnitOfMeasure',
    'OrderedUnitNetPrice',
    'SupplierUnitNetPrice',
    'OrderedUnitGrossPrice',
    'OrderedNetAmount',
    'OrderedTaxAmount',
    'OrderedGrossAmount',
    'TaxRate',
    'RequestedDeliveryDate'
  ]) {
    assert.ok(Object.prototype.hasOwnProperty.call(line, key), `missing line key ${key}`);
  }

  assert.equal(doc['Order-Summary'].TotalGrossAmount, '120.00');
  assert.equal(doc['Order-Summary'].TotalTaxAmount, '20.00');
});

test('XML import rejects DOCTYPE and custom entity declarations', async () => {
  await assert.rejects(
    () => ediService.importFromXml('<!DOCTYPE order [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><order>&xxe;</order>'),
    /DOCTYPE and custom entities are not allowed/
  );
});
