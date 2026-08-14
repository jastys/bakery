const express = require('express');
const { Router } = express;
const multer = require('multer');
const prisma = require('../db');
const { requireOneCAuth } = require('../middleware/oneCAuth');
const { notificationService, selectOrderRecipientMaxUserIds } = require('../services/notificationService');
const { ediService } = require('../services/ediService');
const { ORDER_STATUSES, OrderTransitionError, updateOrderWithStatus } = require('../services/orderStatusService');
const audit = require('../services/auditService');
const {
  OneCValidationError,
  buildTemplateWorkbook,
  generateOrdersWorkbook,
  importCounterparties,
  importPriceCategories,
  importPrices,
  importProducts,
  parseCounterpartiesWorkbook,
  parsePriceCategoriesWorkbook,
  parsePricesWorkbook,
  parseProductsWorkbook,
  serializeOrder
} = require('../services/oneCService');

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter(req, file, callback) {
    callback(null, /\.xlsx?$/i.test(file.originalname));
  }
});

const orderInclude = {
  items: { include: { product: { select: { externalId: true, unit: true } } } },
  client: {
    select: {
      id: true,
      externalId: true,
      name: true,
      inn: true,
      maxUserId: true,
      users: { where: { status: 'active' }, select: { id: true, maxUserId: true } }
    }
  },
  deliveryAddress: { select: { externalId: true, name: true, address: true } }
};

router.use((req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});
router.use(requireOneCAuth);
router.use(express.json({ limit: '10mb' }));

function parseBoolean(value) {
  return ['true', '1', 'yes'].includes(String(value || '').toLowerCase());
}

function requestItems(req, fileParser) {
  if (req.file) return fileParser(req.file.buffer);
  if (Array.isArray(req.body)) return req.body;
  return req.body?.items || req.body?.data || [];
}

function importOptions(req) {
  return {
    dryRun: parseBoolean(req.query.dryRun ?? req.body?.dryRun),
    replace: parseBoolean(req.query.replace ?? req.body?.replace)
  };
}

function parseDate(value, field) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new OneCValidationError([{ field, message: 'Некорректная дата' }]);
  return date;
}

async function writeSyncLog(type, status, recordsCount, errorMessage = null) {
  try {
    await prisma.syncLog.create({ data: { type, status, recordsCount, errorMessage } });
  } catch (error) {
    console.error('1C sync log error:', error.message);
  }
}

async function runImport(req, res, type, parser, importer) {
  try {
    const items = requestItems(req, parser);
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Не переданы данные для импорта' });
    }
    const result = await importer(items, importOptions(req));
    await writeSyncLog(type, result.committed ? 'success' : 'preview', result.received || 0);
    audit(`1c_${type}`, req, { targetType: 'integration_1c', ...result });
    return res.json(result);
  } catch (error) {
    const status = error instanceof OneCValidationError ? 422 : 500;
    await writeSyncLog(type, 'error', 0, error.message);
    if (status === 500) console.error(`1C ${type} import error:`, error);
    return res.status(status).json({ error: error.message, errors: error.errors || undefined, committed: false });
  }
}

function orderWhere(query, defaultStatus = 'new') {
  const where = { source: 'app' };
  const status = query.status === 'all' ? null : (query.status || defaultStatus);
  if (status && !ORDER_STATUSES.includes(status)) {
    throw new OneCValidationError([{ field: 'status', message: 'Неизвестный статус заказа' }]);
  }
  if (status) where.status = status;
  const dateFrom = parseDate(query.dateFrom || query.createdFrom, 'dateFrom');
  const dateTo = parseDate(query.dateTo || query.createdTo, 'dateTo');
  if (dateFrom || dateTo) {
    where.createdAt = {};
    if (dateFrom) where.createdAt.gte = dateFrom;
    if (dateTo) where.createdAt.lte = dateTo;
  }
  return where;
}

router.get('/orders/export.xlsx', async (req, res) => {
  try {
    const orders = await prisma.order.findMany({
      where: orderWhere(req.query, 'new'),
      include: orderInclude,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }]
    });
    const buffer = generateOrdersWorkbook(orders);
    await writeSyncLog('1c_orders_xlsx', 'success', orders.length);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=orders-1c-${Date.now()}.xlsx`);
    res.send(buffer);
  } catch (error) {
    const status = error instanceof OneCValidationError ? 422 : 500;
    await writeSyncLog('1c_orders_xlsx', 'error', 0, error.message);
    res.status(status).json({ error: error.message, errors: error.errors || undefined });
  }
});

router.get('/orders', async (req, res) => {
  try {
    const limit = Math.min(500, Math.max(1, Math.floor(Number(req.query.limit) || 100)));
    const cursor = req.query.cursor ? String(req.query.cursor) : null;
    const orders = await prisma.order.findMany({
      where: orderWhere(req.query, 'new'),
      include: orderInclude,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {})
    });
    const hasMore = orders.length > limit;
    const page = hasMore ? orders.slice(0, limit) : orders;
    await writeSyncLog('1c_orders_json', 'success', page.length);
    res.json({
      items: page.map(serializeOrder),
      nextCursor: hasMore ? page[page.length - 1].id : null,
      hasMore
    });
  } catch (error) {
    const status = error instanceof OneCValidationError ? 422 : 500;
    await writeSyncLog('1c_orders_json', 'error', 0, error.message);
    res.status(status).json({ error: error.message, errors: error.errors || undefined });
  }
});

router.get('/orders/:id.xml', async (req, res) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: {
        items: { include: { product: true } },
        client: true,
        deliveryAddress: true
      }
    });
    if (!order) return res.status(404).json({ error: 'Заказ не найден' });
    const xml = ediService.exportOrder(order);
    await writeSyncLog('1c_order_xml', 'success', 1);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename=order-${order.id}.xml`);
    res.send(xml);
  } catch (error) {
    await writeSyncLog('1c_order_xml', 'error', 0, error.message);
    res.status(500).json({ error: 'Ошибка экспорта XML' });
  }
});

router.get('/orders/:id', async (req, res) => {
  try {
    const order = await prisma.order.findUnique({ where: { id: req.params.id }, include: orderInclude });
    if (!order) return res.status(404).json({ error: 'Заказ не найден' });
    await writeSyncLog('1c_order_json', 'success', 1);
    res.json(serializeOrder(order));
  } catch (error) {
    await writeSyncLog('1c_order_json', 'error', 0, error.message);
    res.status(500).json({ error: 'Не удалось получить заказ' });
  }
});

router.patch('/orders/:id', async (req, res) => {
  try {
    const status = req.body?.status ? String(req.body.status) : undefined;
    const oneCOrderId = req.body?.oneCOrderId === undefined
      ? undefined
      : String(req.body.oneCOrderId || '').trim() || null;
    if (oneCOrderId && oneCOrderId.length > 128) {
      return res.status(422).json({ error: 'Номер заказа 1С не должен превышать 128 символов' });
    }
    if (status === undefined && oneCOrderId === undefined) {
      return res.status(400).json({ error: 'Передайте status или oneCOrderId' });
    }

    const existing = await prisma.order.findUnique({ where: { id: req.params.id }, include: orderInclude });
    if (!existing) return res.status(404).json({ error: 'Заказ не найден' });

    const data = {};
    if (status !== undefined) data.status = status;
    if (oneCOrderId !== undefined) data.externalOrderId = oneCOrderId;
    const result = await prisma.$transaction((db) => updateOrderWithStatus(db, existing, data, orderInclude));

    if (result.statusChanged) {
      await notificationService.notifyStatusChange(
        selectOrderRecipientMaxUserIds(existing),
        result.order.id,
        result.order.status,
        result.order.deliveryDate ? result.order.deliveryDate.toLocaleDateString('ru-RU') : null
      );
    }
    await writeSyncLog('1c_order_status', 'success', 1);
    audit('1c_order_update', req, {
      targetType: 'order',
      targetId: result.order.id,
      previousStatus: existing.status,
      status: result.order.status,
      oneCOrderId: result.order.externalOrderId
    });
    res.json(serializeOrder(result.order));
  } catch (error) {
    await writeSyncLog('1c_order_status', 'error', 0, error.message);
    if (error instanceof OrderTransitionError) return res.status(409).json({ error: error.message });
    if (error.code === 'P2002') return res.status(409).json({ error: 'Этот номер заказа 1С уже используется' });
    console.error('1C order update error:', error);
    res.status(500).json({ error: 'Не удалось обновить заказ' });
  }
});

router.post('/counterparties', upload.single('file'), (req, res) =>
  runImport(req, res, 'counterparties', parseCounterpartiesWorkbook, importCounterparties));

router.post('/products', upload.single('file'), (req, res) =>
  runImport(req, res, 'products', parseProductsWorkbook, importProducts));

router.post('/price-categories', upload.single('file'), (req, res) =>
  runImport(req, res, 'price_categories', parsePriceCategoriesWorkbook, importPriceCategories));

router.post('/prices', upload.single('file'), (req, res) =>
  runImport(req, res, 'prices', parsePricesWorkbook, importPrices));

router.get('/templates/:type.xlsx', (req, res) => {
  const buffer = buildTemplateWorkbook(req.params.type);
  if (!buffer) return res.status(404).json({ error: 'Шаблон не найден' });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename=1c-${req.params.type}-template.xlsx`);
  res.send(buffer);
});

router.use((error, req, res, next) => {
  if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: 'Файл превышает допустимый размер 10 МБ' });
  }
  if (error?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Запрос превышает допустимый размер 10 МБ' });
  }
  console.error('Unhandled 1C API error:', error);
  res.status(500).json({ error: 'Внутренняя ошибка интерфейса 1С' });
});

module.exports = router;
