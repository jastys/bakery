const crypto = require('crypto');
const XLSX = require('@e965/xlsx');
const prisma = require('../db');

const PRICE_TYPE_PREFIX = 'PRICE_TYPE:';

class OneCValidationError extends Error {
  constructor(errors) {
    super('Данные 1С не прошли проверку');
    this.name = 'OneCValidationError';
    this.errors = errors;
  }
}

class DryRunResult extends Error {
  constructor(result) {
    super('Dry run completed');
    this.name = 'DryRunResult';
    this.result = result;
  }
}

function text(value) {
  return value == null ? '' : String(value).replace(/\s+/g, ' ').trim();
}

function optionalText(value) {
  const valueText = text(value);
  return valueText || null;
}

function booleanValue(value, fallback = true) {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'boolean') return value;
  return !['false', '0', 'no', 'нет'].includes(text(value).toLowerCase());
}

function normalizeInn(value) {
  const inn = text(value).replace(/\D/g, '');
  return inn || null;
}

function generatedPriceCategoryId(name) {
  const hash = crypto.createHash('sha1').update(text(name)).digest('hex').slice(0, 16);
  return `${PRICE_TYPE_PREFIX}${hash}`;
}

function readWorkbook(buffer) {
  const workbook = XLSX.read(buffer, { type: 'buffer', codepage: 1251 });
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!firstSheet) throw new OneCValidationError([{ row: 1, message: 'В книге нет листов' }]);
  return XLSX.utils.sheet_to_json(firstSheet, { defval: null, raw: false });
}

function pick(row, aliases) {
  const keys = Object.keys(row);
  const normalized = new Map(keys.map((key) => [key.toLowerCase().replace(/[\s_-]+/g, ''), key]));
  for (const alias of aliases) {
    const key = normalized.get(alias.toLowerCase().replace(/[\s_-]+/g, ''));
    if (key) return row[key];
  }
  return undefined;
}

function parseCounterpartiesWorkbook(buffer) {
  const groups = new Map();
  for (const [index, row] of readWorkbook(buffer).entries()) {
    const externalId = text(pick(row, ['externalId', 'clientCode', 'кодКонтрагента', 'кодОрганизации']));
    const name = text(pick(row, ['name', 'clientName', 'контрагент', 'организация', 'наименование']));
    if (!externalId || !name) {
      throw new OneCValidationError([{ row: index + 2, message: 'Нужны externalId и name' }]);
    }
    if (!groups.has(externalId)) {
      groups.set(externalId, {
        externalId,
        name,
        inn: pick(row, ['inn', 'инн']),
        status: pick(row, ['status', 'статус']),
        priceCategoryExternalId: pick(row, ['priceCategoryExternalId', 'priceTypeCode', 'кодЦеновойКатегории']),
        points: []
      });
    }
    const pointExternalId = text(pick(row, ['pointExternalId', 'placeCode', 'кодТочки']));
    const pointName = text(pick(row, ['pointName', 'placeName', 'точка', 'наименованиеТочки']));
    const address = text(pick(row, ['address', 'адрес']));
    if (pointExternalId || pointName || address) {
      groups.get(externalId).points.push({ externalId: pointExternalId, name: pointName, address });
    }
  }
  return [...groups.values()];
}

function parseProductsWorkbook(buffer) {
  return readWorkbook(buffer).map((row) => ({
    externalId: pick(row, ['externalId', 'productCode', 'код', 'кодТовара']),
    name: pick(row, ['name', 'наименование', 'товар']),
    category: pick(row, ['category', 'group', 'группа', 'категория']),
    unit: pick(row, ['unit', 'единица', 'едИзм']),
    fullName: pick(row, ['fullName', 'полноеНаименование']),
    barcode: pick(row, ['barcode', 'штрихкод']),
    packageType: pick(row, ['packageType', 'упаковка']),
    isActive: pick(row, ['isActive', 'активен']),
    sortOrder: pick(row, ['sortOrder', 'порядок'])
  }));
}

function parsePriceCategoriesWorkbook(buffer) {
  return readWorkbook(buffer).map((row) => ({
    externalId: pick(row, ['externalId', 'priceCategoryExternalId', 'код', 'кодЦеновойКатегории']),
    name: pick(row, ['name', 'наименование', 'ценоваяКатегория']),
    isActive: pick(row, ['isActive', 'активна'])
  }));
}

function parsePricesWorkbook(buffer) {
  return readWorkbook(buffer).map((row) => ({
    priceCategoryExternalId: pick(row, ['priceCategoryExternalId', 'priceTypeCode', 'кодЦеновойКатегории']),
    productExternalId: pick(row, ['productExternalId', 'productCode', 'кодТовара']),
    price: pick(row, ['price', 'цена'])
  }));
}

function normalizeCounterparties(items) {
  const errors = [];
  const normalized = (items || []).map((item, index) => {
    const externalId = text(item.externalId || item.code);
    const name = text(item.name);
    const inn = normalizeInn(item.inn);
    if (!externalId) errors.push({ index, field: 'externalId', message: 'Обязательное поле' });
    if (!name) errors.push({ index, field: 'name', message: 'Обязательное поле' });
    if (inn && ![10, 12].includes(inn.length)) errors.push({ index, field: 'inn', message: 'ИНН должен содержать 10 или 12 цифр' });

    const points = (item.points || item.deliveryPoints || []).map((point, pointIndex) => {
      const normalizedPoint = {
        externalId: text(point.externalId || point.code),
        name: text(point.name),
        address: text(point.address)
      };
      if (!normalizedPoint.externalId) errors.push({ index, pointIndex, field: 'externalId', message: 'Обязательное поле точки' });
      if (!normalizedPoint.name) errors.push({ index, pointIndex, field: 'name', message: 'Обязательное поле точки' });
      if (!normalizedPoint.address) errors.push({ index, pointIndex, field: 'address', message: 'Обязательное поле точки' });
      return normalizedPoint;
    });

    const status = text(item.status) || 'active';
    if (!['active', 'inactive'].includes(status)) errors.push({ index, field: 'status', message: 'Допустимы active или inactive' });
    return {
      externalId,
      name,
      inn,
      description: optionalText(item.description),
      status,
      priceCategoryExternalId: optionalText(item.priceCategoryExternalId || item.priceTypeExternalId),
      points
    };
  });
  if (errors.length) throw new OneCValidationError(errors);
  return normalized;
}

function normalizeProducts(items) {
  const errors = [];
  const normalized = (items || []).map((item, index) => {
    const externalId = text(item.externalId || item.code);
    const name = text(item.name);
    if (!externalId) errors.push({ index, field: 'externalId', message: 'Обязательное поле' });
    if (!name) errors.push({ index, field: 'name', message: 'Обязательное поле' });
    const sortOrder = item.sortOrder == null || item.sortOrder === '' ? 0 : Number(item.sortOrder);
    if (!Number.isInteger(sortOrder)) errors.push({ index, field: 'sortOrder', message: 'Ожидается целое число' });
    return {
      externalId,
      name,
      category: optionalText(item.category),
      unit: text(item.unit) || 'шт',
      fullName: optionalText(item.fullName),
      barcode: optionalText(item.barcode),
      packageType: optionalText(item.packageType),
      imageUrl: optionalText(item.imageUrl),
      isActive: booleanValue(item.isActive, true),
      sortOrder: Number.isInteger(sortOrder) ? sortOrder : 0
    };
  });
  if (errors.length) throw new OneCValidationError(errors);
  return normalized;
}

function normalizePriceCategories(items) {
  const errors = [];
  const normalized = (items || []).map((item, index) => {
    const name = text(item.name);
    const externalId = text(item.externalId || item.code) || (name ? generatedPriceCategoryId(name) : '');
    if (!externalId) errors.push({ index, field: 'externalId', message: 'Обязательное поле' });
    if (!name) errors.push({ index, field: 'name', message: 'Обязательное поле' });
    return { externalId, name, isActive: booleanValue(item.isActive, true) };
  });
  if (errors.length) throw new OneCValidationError(errors);
  return normalized;
}

function normalizePrices(items) {
  const errors = [];
  const normalized = (items || []).map((item, index) => {
    const priceCategoryExternalId = text(item.priceCategoryExternalId || item.priceTypeExternalId);
    const productExternalId = text(item.productExternalId || item.productCode);
    const price = typeof item.price === 'number'
      ? item.price
      : Number(text(item.price).replace(/\s/g, '').replace(',', '.'));
    if (!priceCategoryExternalId) errors.push({ index, field: 'priceCategoryExternalId', message: 'Обязательное поле' });
    if (!productExternalId) errors.push({ index, field: 'productExternalId', message: 'Обязательное поле' });
    if (!Number.isFinite(price) || price < 0 || price > 9999999999.99) {
      errors.push({ index, field: 'price', message: 'Цена должна быть числом от 0 до 9999999999.99' });
    }
    return { priceCategoryExternalId, productExternalId, price: Math.round(price * 100) / 100 };
  });
  if (errors.length) throw new OneCValidationError(errors);
  return normalized;
}

async function transactionalImport(dryRun, operation) {
  try {
    return await prisma.$transaction(async (db) => {
      const result = await operation(db);
      if (dryRun) throw new DryRunResult(result);
      return result;
    }, { timeout: 300000 });
  } catch (error) {
    if (error instanceof DryRunResult) return { ...error.result, preview: true, committed: false };
    throw error;
  }
}

async function importPriceCategories(items, options = {}) {
  const categories = normalizePriceCategories(items);
  return transactionalImport(options.dryRun, async (db) => {
    let created = 0;
    let updated = 0;
    const externalIds = categories.map((category) => category.externalId);
    for (const category of categories) {
      const existing = await db.client.findUnique({ where: { externalId: category.externalId }, select: { id: true, isTemplate: true } });
      if (existing && !existing.isTemplate) {
        throw new OneCValidationError([{
          field: 'externalId',
          value: category.externalId,
          message: 'Код ценовой категории уже используется контрагентом'
        }]);
      }
      await db.client.upsert({
        where: { externalId: category.externalId },
        update: { name: category.name, isTemplate: true, status: category.isActive ? 'active' : 'inactive' },
        create: {
          externalId: category.externalId,
          name: category.name,
          isTemplate: true,
          status: category.isActive ? 'active' : 'inactive',
          description: 'Ценовая категория из 1С'
        }
      });
      if (existing) updated += 1; else created += 1;
    }
    let deactivated = 0;
    if (options.replace && externalIds.length) {
      const result = await db.client.updateMany({
        where: { isTemplate: true, externalId: { notIn: externalIds }, status: 'active' },
        data: { status: 'inactive' }
      });
      deactivated = result.count;
    }
    return { received: categories.length, created, updated, deactivated, preview: false, committed: true };
  });
}

async function importProducts(items, options = {}) {
  const products = normalizeProducts(items);
  return transactionalImport(options.dryRun, async (db) => {
    let created = 0;
    let updated = 0;
    const externalIds = products.map((product) => product.externalId);
    for (const product of products) {
      const existing = await db.product.findUnique({ where: { externalId: product.externalId }, select: { id: true } });
      await db.product.upsert({
        where: { externalId: product.externalId },
        update: product,
        create: product
      });
      if (existing) updated += 1; else created += 1;
    }
    let deactivated = 0;
    if (options.replace && externalIds.length) {
      const result = await db.product.updateMany({
        where: { externalId: { not: null, notIn: externalIds }, isActive: true },
        data: { isActive: false }
      });
      deactivated = result.count;
    }
    return { received: products.length, created, updated, deactivated, preview: false, committed: true };
  });
}

async function importCounterparties(items, options = {}) {
  const counterparties = normalizeCounterparties(items);
  return transactionalImport(options.dryRun, async (db) => {
    const categoryCodes = [...new Set(counterparties.map((item) => item.priceCategoryExternalId).filter(Boolean))];
    const categories = categoryCodes.length
      ? await db.client.findMany({ where: { externalId: { in: categoryCodes }, isTemplate: true }, select: { id: true, externalId: true } })
      : [];
    const categoryByCode = new Map(categories.map((category) => [category.externalId, category]));
    const missingCategories = categoryCodes.filter((code) => !categoryByCode.has(code));
    if (missingCategories.length) {
      throw new OneCValidationError(missingCategories.map((code) => ({ field: 'priceCategoryExternalId', value: code, message: 'Ценовая категория не найдена' })));
    }

    let created = 0;
    let updated = 0;
    let pointsCreated = 0;
    let pointsUpdated = 0;
    let pointsRemoved = 0;
    const importedIds = [];

    for (const item of counterparties) {
      let existing = await db.client.findUnique({ where: { externalId: item.externalId } });
      if (existing?.isTemplate) {
        throw new OneCValidationError([{
          field: 'externalId',
          value: item.externalId,
          message: 'Код контрагента уже используется ценовой категорией'
        }]);
      }
      if (!existing && item.inn) existing = await db.client.findFirst({ where: { inn: item.inn, isTemplate: false } });
      if (!existing) existing = await db.client.findFirst({ where: { name: { equals: item.name, mode: 'insensitive' }, isTemplate: false } });
      if (existing?.externalId && existing.externalId !== item.externalId) {
        throw new OneCValidationError([{ field: 'externalId', value: item.externalId, message: `ИНН или название уже связано с кодом ${existing.externalId}` }]);
      }

      const clientData = {
        externalId: item.externalId,
        name: item.name,
        inn: item.inn,
        description: item.description,
        status: item.status,
        isTemplate: false,
        priceTemplateId: item.priceCategoryExternalId ? categoryByCode.get(item.priceCategoryExternalId).id : null
      };
      const client = existing
        ? await db.client.update({ where: { id: existing.id }, data: clientData })
        : await db.client.create({ data: clientData });
      importedIds.push(client.id);
      if (existing) updated += 1; else created += 1;

      const desiredPointCodes = item.points.map((point) => point.externalId);
      for (const [pointIndex, point] of item.points.entries()) {
        const current = await db.deliveryAddress.findUnique({
          where: { clientId_externalId: { clientId: client.id, externalId: point.externalId } },
          select: { id: true }
        });
        await db.deliveryAddress.upsert({
          where: { clientId_externalId: { clientId: client.id, externalId: point.externalId } },
          update: { name: point.name, address: point.address },
          create: { clientId: client.id, externalId: point.externalId, name: point.name, address: point.address, isDefault: pointIndex === 0 }
        });
        if (current) pointsUpdated += 1; else pointsCreated += 1;
      }
      if (options.replace) {
        const removed = await db.deliveryAddress.deleteMany({
          where: { clientId: client.id, externalId: { not: null, notIn: desiredPointCodes } }
        });
        pointsRemoved += removed.count;
      }
    }

    let deactivated = 0;
    if (options.replace && importedIds.length) {
      const result = await db.client.updateMany({
        where: { isTemplate: false, id: { notIn: importedIds }, status: 'active' },
        data: { status: 'inactive' }
      });
      deactivated = result.count;
    }
    return { received: counterparties.length, created, updated, deactivated, pointsCreated, pointsUpdated, pointsRemoved, preview: false, committed: true };
  });
}

async function importPrices(items, options = {}) {
  const prices = normalizePrices(items);
  return transactionalImport(options.dryRun, async (db) => {
    const categoryCodes = [...new Set(prices.map((item) => item.priceCategoryExternalId))];
    const productCodes = [...new Set(prices.map((item) => item.productExternalId))];
    const [categories, products] = await Promise.all([
      db.client.findMany({ where: { externalId: { in: categoryCodes }, isTemplate: true }, select: { id: true, externalId: true } }),
      db.product.findMany({ where: { externalId: { in: productCodes } }, select: { id: true, externalId: true } })
    ]);
    const categoryByCode = new Map(categories.map((item) => [item.externalId, item]));
    const productByCode = new Map(products.map((item) => [item.externalId, item]));
    const errors = [];
    for (const code of categoryCodes) if (!categoryByCode.has(code)) errors.push({ field: 'priceCategoryExternalId', value: code, message: 'Ценовая категория не найдена' });
    for (const code of productCodes) if (!productByCode.has(code)) errors.push({ field: 'productExternalId', value: code, message: 'Товар не найден' });
    if (errors.length) throw new OneCValidationError(errors);

    let removed = 0;
    if (options.replace && categories.length) {
      const result = await db.clientPrice.deleteMany({ where: { clientId: { in: categories.map((item) => item.id) } } });
      removed += result.count;
    }
    let created = 0;
    let updated = 0;
    for (const item of prices) {
      const clientId = categoryByCode.get(item.priceCategoryExternalId).id;
      const productId = productByCode.get(item.productExternalId).id;
      const where = { clientId_productId: { clientId, productId } };
      const existing = await db.clientPrice.findUnique({ where, select: { id: true } });
      if (item.price === 0) {
        const result = await db.clientPrice.deleteMany({ where: { clientId, productId } });
        removed += result.count;
        continue;
      }
      await db.clientPrice.upsert({
        where,
        update: { price: item.price, syncedAt: new Date() },
        create: { clientId, productId, price: item.price }
      });
      if (existing) updated += 1; else created += 1;
    }
    return { received: prices.length, created, updated, removed, preview: false, committed: true };
  });
}

function serializeOrder(order) {
  return {
    siteOrderId: order.id,
    oneCOrderId: order.externalOrderId || null,
    source: order.source,
    status: order.status,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    deliveryDate: order.deliveryDate,
    comment: order.comment,
    totalAmount: Number(order.totalAmount || 0),
    counterparty: order.client ? {
      externalId: order.client.externalId,
      name: order.client.name,
      inn: order.client.inn
    } : null,
    deliveryPoint: order.deliveryAddress ? {
      externalId: order.deliveryAddress.externalId,
      name: order.deliveryAddress.name,
      address: order.deliveryAddressText || order.deliveryAddress.address
    } : {
      externalId: null,
      name: null,
      address: order.deliveryAddressText || null
    },
    items: (order.items || []).map((item) => ({
      externalId: item.product?.externalId || null,
      name: item.productName,
      unit: item.product?.unit || null,
      quantity: Number(item.quantity),
      price: Number(item.price),
      total: Number(item.total)
    }))
  };
}

const templateColumns = {
  counterparties: ['externalId', 'name', 'inn', 'status', 'priceCategoryExternalId', 'pointExternalId', 'pointName', 'address'],
  products: ['externalId', 'name', 'category', 'unit', 'fullName', 'barcode', 'packageType', 'isActive', 'sortOrder'],
  'price-categories': ['externalId', 'name', 'isActive'],
  prices: ['priceCategoryExternalId', 'productExternalId', 'price']
};

function buildTemplateWorkbook(type) {
  const columns = templateColumns[type];
  if (!columns) return null;
  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([columns]);
  sheet['!cols'] = columns.map((column) => ({ wch: Math.max(14, column.length + 2) }));
  XLSX.utils.book_append_sheet(workbook, sheet, 'Импорт');
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
}

function generateOrdersWorkbook(orders) {
  const rows = [['siteOrderId', 'oneCOrderId', 'createdAt', 'status', 'counterpartyCode', 'counterparty', 'inn', 'pointCode', 'point', 'address', 'productCode', 'product', 'unit', 'quantity', 'price', 'total', 'comment']];
  for (const order of orders.map(serializeOrder)) {
    for (const item of order.items) {
      rows.push([
        order.siteOrderId, order.oneCOrderId, order.createdAt, order.status,
        order.counterparty?.externalId, order.counterparty?.name, order.counterparty?.inn,
        order.deliveryPoint?.externalId, order.deliveryPoint?.name, order.deliveryPoint?.address,
        item.externalId, item.name, item.unit, item.quantity, item.price, item.total, order.comment
      ]);
    }
  }
  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet(rows, { cellDates: true });
  sheet['!freeze'] = { xSplit: 0, ySplit: 1 };
  sheet['!autofilter'] = { ref: `A1:Q${Math.max(1, rows.length)}` };
  XLSX.utils.book_append_sheet(workbook, sheet, 'Заказы');
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
}

module.exports = {
  OneCValidationError,
  buildTemplateWorkbook,
  generateOrdersWorkbook,
  importCounterparties,
  importPriceCategories,
  importPrices,
  importProducts,
  normalizeCounterparties,
  normalizePriceCategories,
  normalizePrices,
  normalizeProducts,
  parseCounterpartiesWorkbook,
  parsePriceCategoriesWorkbook,
  parsePricesWorkbook,
  parseProductsWorkbook,
  serializeOrder
};
