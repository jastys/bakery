const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeInn, parseClientListRows } = require('../src/services/clientListImportService');

test('extracts the INN part without importing KPP', () => {
  assert.equal(normalizeInn('7715277300\\774901001'), '7715277300');
  assert.equal(normalizeInn('713510900708'), '713510900708');
  assert.equal(normalizeInn('магазин'), null);
});

test('extracts organizations and their places without duplicating detail rows', () => {
  const rows = [
    ['Список контрагентов'],
    [' '],
    ['Код', 'Наименование', 'Наименование', 'ИНН', 'Телефоны', 'Почтовый адрес'],
    [null, 'Покупатели'],
    [null, 'Организация А'],
    ['00000001', 'Магазин 1', null, '7715277300/774901001', null, 'ул. Первая, 1'],
    ['00000001', 'Полное название', null, 'Полное название', null, 'ул. Первая, 1'],
    ['00000002', 'Магазин 2', null, '7715277300/774901001', null, null],
    [null, 'Торговое название А'],
    ['00000003', 'Магазин 3', null, '7715277300/774901001', null, 'ул. Третья, 3'],
    [null, 'Организация Б'],
    ['00000004', 'Магазин 4', null, '123456789012', null, 'ул. Четвёртая, 4']
  ];

  const parsed = parseClientListRows(rows);

  assert.equal(parsed.stats.organizations, 3);
  assert.equal(parsed.stats.places, 4);
  assert.equal(parsed.stats.placesWithoutAddress, 1);
  assert.equal(parsed.stats.sourceRows, 4);
  assert.equal(parsed.stats.organizationsWithoutInn, 0);
  assert.equal(parsed.organizations[0].inn, '7715277300');
  assert.equal(parsed.organizations[0].sourceRows, 2);
  assert.deepEqual(parsed.organizations[0].places.map((place) => place.externalId), ['00000001', '00000002']);
  assert.equal(parsed.organizations[0].places[0].address, 'ул. Первая, 1');
  assert.equal(parsed.organizations[0].places[1].address, 'Адрес не указан');
  assert.equal(parsed.organizations[1].name, 'Торговое название А');
});

test('moves a long ungrouped 1C tail out of the final named organization', () => {
  const rows = [
    ['Список контрагентов'],
    [' '],
    ['Код', 'Наименование', 'Наименование', 'ИНН', 'Телефоны', 'Почтовый адрес'],
    [null, 'Последняя группа'],
    ['00000001', 'Последняя группа', null, '7715277300', null, 'Адрес 1'],
    ['00000002', 'Место группы', null, '7715277300', null, 'Адрес 2']
  ];
  for (let index = 0; index < 50; index += 1) {
    rows.push([
      String(index + 100).padStart(8, '0'),
      `Самостоятельный клиент ${index}`,
      null,
      String(1000000000 + index),
      null,
      `Самостоятельный адрес ${index}`
    ]);
  }

  const parsed = parseClientListRows(rows);

  assert.equal(parsed.stats.groupedOrganizations, 1);
  assert.equal(parsed.stats.standaloneOrganizations, 50);
  assert.equal(parsed.stats.organizations, 51);
  assert.equal(parsed.stats.places, 52);
  assert.equal(parsed.organizations[0].places.length, 2);
});
