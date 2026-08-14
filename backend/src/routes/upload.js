const { Router } = require('express');
const multer = require('multer');
const XLSX = require('@e965/xlsx');
const crypto = require('crypto');
const prisma = require('../db');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { ediService } = require('../services/ediService');
const { parseClientListRows } = require('../services/clientListImportService');
const audit = require('../services/auditService');

const router = Router();

const uploadOptions = {
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }
};
const spreadsheetUpload = multer({
  ...uploadOptions,
  fileFilter(req, file, callback) {
    callback(null, /\.xlsx$/i.test(file.originalname));
  }
});
const clientSpreadsheetUpload = multer({
  ...uploadOptions,
  fileFilter(req, file, callback) {
    callback(null, /\.xlsx?$/i.test(file.originalname));
  }
});
const xmlUpload = multer({
  ...uploadOptions,
  fileFilter(req, file, callback) {
    callback(null, /\.xml$/i.test(file.originalname));
  }
});

const PRICE_TYPE_PREFIX = 'PRICE_TYPE:';

class PriceImportValidationError extends Error {
  constructor(result) {
    super('Price import validation failed');
    this.result = result;
  }
}

class PriceImportPreview extends Error {
  constructor(result) {
    super('Price import preview');
    this.result = result;
  }
}

function readWorkbookRows(buffer) {
  const workbook = XLSX.read(buffer, { type: 'buffer', codepage: 1251 });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) return null;
  return XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, defval: null });
}

function cellText(value) {
  if (value == null) return '';
  return String(value).replace(/\s+/g, ' ').trim();
}

function normalizeProductCode(value) {
  const raw = cellText(value);
  if (!raw) return '';

  const withoutDecimalTail = raw.replace(/\.0$/, '');
  if (/^\d+$/.test(withoutDecimalTail)) {
    return withoutDecimalTail.length < 9
      ? withoutDecimalTail.padStart(9, '0')
      : withoutDecimalTail;
  }

  return raw;
}

function isProductCode(value) {
  const code = normalizeProductCode(value);
  return /^\d{6,}$/.test(code) && !/^0+$/.test(code);
}

function parsePrice(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }

  const normalized = cellText(value)
    .replace(/\u00a0/g, '')
    .replace(/\s/g, '')
    .replace(',', '.');

  if (!normalized) return null;

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function priceTypeExternalId(priceType) {
  const hash = crypto.createHash('sha1').update(priceType).digest('hex').slice(0, 16);
  return `${PRICE_TYPE_PREFIX}${hash}`;
}

function categorize(name) {
  const n = name.toLowerCase();
  if (n.includes('хлеб')||n.includes('хлебцы')||n.includes('хліб')||n.includes('чиабатта')||n.includes('лаваш')||n.includes('лепёшка')||n.includes('лепешка')||n.includes('гренок')||n.includes('гренки')||n.includes('сухарь')||n.includes('сухари')||n.includes('формовой')||n.includes('подовый')||/^бат\b/.test(n)||/^бат /.test(n)||n.includes('батон')||n.includes('батет')||n.includes('каравай')||n.includes('калач')||n.includes('баранк')||n.includes('хлебобулочн')) return 'Хлеб';
  if (n.includes('багет')||n.includes('тостовый')||n.includes('плетёнка')||n.includes('плетенка')||n.includes('хала')||n.includes('витушка')||n.includes('витушк')||n.startsWith('бул')||n.includes('булка для')||n.includes('бутерброд')) return 'Хлеб';
  if (n.includes('булочка')||n.includes('сдоба')||n.includes('плюшка')||n.includes('ватрушка')||n.includes('круассан')||n.includes('рогалик')||n.includes('улитка')||n.includes('слойка')||n.includes('пирог')||n.includes('кулебяка')||n.includes('пирожок')||n.includes('пирожк')||n.includes('беляш')||n.includes('сочник')||n.includes('коржик')||n.includes('чесночная')||n.includes('пампушк')||n.includes('конверт')||n.includes('котлета в тесте')||n.includes('булка с ')||n.includes('бул с ')||n.includes('кулич')) return 'Сдоба';
  if (n.includes('торт')||n.includes('рулет')||n.includes('кекс')||n.includes('маффин')||n.includes('пирожное')||n.includes('бисквит')||n.includes('суфле')||n.includes('трайфл')||n.includes('чизкейк')||n.includes('брауни')||n.includes('десерт')||n.includes('панна-котта')||n.includes('тирамису')||n.includes('ромовая баба')) return 'Торты';
  if (n.includes('печенье')||n.includes('пряник')||n.includes('коврижка')||n.includes('галета')||n.includes('крекер')||n.includes('песочное')) return 'Печенье';
  if (n.includes('замороз')) return 'Заморозка';
  if (n.includes('мука ')||n.includes('квас')||n.includes('тесто')) return 'Бакалея';
  if (n.includes('пицц')||n.includes('расстега')||n.includes('корзиночк')||n.includes('розанч')||n.includes('сдоб')||n.includes('сд.')||n.includes('сд ')) return 'Сдоба';
  if (n.includes('рожк')||n.includes('вафельн')||n.includes('трубочк')) return 'Печенье';
  if (n.includes('сайк')||n.includes('умница')||n.includes('штол')||n.includes('плетенк')) return 'Хлеб';
  if (n.includes('штрудел')) return 'Торты';
  return 'Прочее';
}

router.post(
  '/clients',
  authenticateToken,
  requireRole('manager', 'admin'),
  clientSpreadsheetUpload.single('file'),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'Загрузите файл XLS или XLSX' });
      }

      const rows = readWorkbookRows(req.file.buffer);
      if (!rows) return res.status(400).json({ error: 'Файл не содержит листов' });

      const parsed = parseClientListRows(rows);
      if (!parsed.organizations.length) {
        return res.status(422).json({ error: 'В файле не найдены организации и места доставки' });
      }

      const dryRun = String(req.body?.dryRun || '').toLowerCase() === 'true';
      const requestedManagerId = String(req.body?.managerId || '').trim() || null;
      const priceTemplateId = String(req.body?.priceTemplateId || '').trim() || null;
      const assignedManagerId = req.user.role === 'manager' ? req.user.id : requestedManagerId;

      if (assignedManagerId) {
        const manager = await prisma.manager.findFirst({
          where: { id: assignedManagerId, role: { in: ['manager', 'admin'] } },
          select: { id: true }
        });
        if (!manager) return res.status(400).json({ error: 'Ответственный менеджер не найден' });
      }

      if (priceTemplateId) {
        const template = await prisma.client.findFirst({
          where: { id: priceTemplateId, isTemplate: true, status: 'active' },
          select: { id: true }
        });
        if (!template) return res.status(400).json({ error: 'Ценовая группа не найдена' });
      }

      const externalIds = parsed.organizations.map((organization) => organization.externalId);
      const inns = parsed.organizations.map((organization) => organization.inn).filter(Boolean);
      const names = parsed.organizations.map((organization) => organization.name);
      const existingClients = await prisma.client.findMany({
        where: {
          isTemplate: false,
          OR: [
            { externalId: { in: externalIds } },
            ...(inns.length ? [{ inn: { in: inns } }] : []),
            { name: { in: names, mode: 'insensitive' } }
          ]
        },
        select: { id: true, externalId: true, inn: true, name: true }
      });
      const existingByExternalId = new Map(existingClients.filter((client) => client.externalId).map((client) => [client.externalId, client]));
      const existingByInn = new Map(existingClients.filter((client) => client.inn).map((client) => [client.inn, client]));
      const existingByName = new Map(existingClients.map((client) => [client.name.toLocaleLowerCase('ru-RU'), client]));
      const matchedClientIds = new Set();
      const matchedClientsByOrganization = new Map();
      for (const organization of parsed.organizations) {
        const match = existingByExternalId.get(organization.externalId)
          || (organization.inn && existingByInn.get(organization.inn))
          || existingByName.get(organization.name.toLocaleLowerCase('ru-RU'));
        if (match) {
          matchedClientIds.add(match.id);
          matchedClientsByOrganization.set(organization.externalId, match);
        }
      }

      const placeCodes = parsed.organizations.flatMap((organization) => organization.places.map((place) => place.externalId));
      const existingPlaces = matchedClientIds.size
        ? await prisma.deliveryAddress.findMany({
            where: { clientId: { in: Array.from(matchedClientIds) }, externalId: { in: placeCodes } },
            select: { clientId: true, externalId: true }
          })
        : [];
      const existingPlaceKeys = new Set(existingPlaces.map((place) => `${place.clientId}:${place.externalId}`));
      const placesToUpdate = parsed.organizations.reduce((count, organization) => {
        const client = matchedClientsByOrganization.get(organization.externalId);
        if (!client) return count;
        return count + organization.places.filter((place) => existingPlaceKeys.has(`${client.id}:${place.externalId}`)).length;
      }, 0);

      const preview = {
        ...parsed.stats,
        organizationsToCreate: parsed.stats.organizations - matchedClientsByOrganization.size,
        organizationsToUpdate: matchedClientsByOrganization.size,
        placesToCreate: parsed.stats.places - placesToUpdate,
        placesToUpdate
      };
      if (dryRun) return res.json({ preview: true, committed: false, ...preview });

      const result = await prisma.$transaction(async (tx) => {
        let organizationsCreated = 0;
        let organizationsUpdated = 0;
        let placesCreated = 0;
        let placesUpdated = 0;
        let placesRemoved = 0;
        const desiredImportedCodesByClient = new Map();

        for (const organization of parsed.organizations) {
          let client = await tx.client.findUnique({ where: { externalId: organization.externalId } });
          if (!client && organization.inn) {
            client = await tx.client.findFirst({ where: { inn: organization.inn, isTemplate: false } });
          }
          if (!client) {
            client = await tx.client.findFirst({
              where: { name: { equals: organization.name, mode: 'insensitive' }, isTemplate: false }
            });
          }

          if (client) {
            client = await tx.client.update({
              where: { id: client.id },
              data: {
                externalId: client.externalId || organization.externalId,
                inn: client.inn || organization.inn,
                managerId: assignedManagerId || client.managerId,
                priceTemplateId: priceTemplateId || client.priceTemplateId,
                status: 'active',
                description: client.description || 'Импортировано из списка контрагентов 1С'
              }
            });
            organizationsUpdated += 1;
          } else {
            client = await tx.client.create({
              data: {
                externalId: organization.externalId,
                name: organization.name,
                inn: organization.inn,
                managerId: assignedManagerId,
                priceTemplateId,
                status: 'active',
                description: 'Импортировано из списка контрагентов 1С'
              }
            });
            organizationsCreated += 1;
          }

          const existingAddresses = await tx.deliveryAddress.findMany({
            where: { clientId: client.id },
            select: { id: true, externalId: true, name: true, address: true, isDefault: true }
          });
          const addressesByCode = new Map(
            existingAddresses.filter((address) => address.externalId).map((address) => [address.externalId, address])
          );
          const unlinkedByContent = new Map(
            existingAddresses
              .filter((address) => !address.externalId)
              .map((address) => [`${address.name.toLocaleLowerCase('ru-RU')}|${address.address.toLocaleLowerCase('ru-RU')}`, address])
          );
          const claimedAddressIds = new Set();
          const addressesToCreate = [];

          for (const place of organization.places) {
            const fingerprint = `${place.name.toLocaleLowerCase('ru-RU')}|${place.address.toLocaleLowerCase('ru-RU')}`;
            let existingAddress = addressesByCode.get(place.externalId) || unlinkedByContent.get(fingerprint);
            if (existingAddress && claimedAddressIds.has(existingAddress.id)) existingAddress = null;

            if (existingAddress) {
              claimedAddressIds.add(existingAddress.id);
              placesUpdated += 1;
              if (existingAddress.externalId !== place.externalId
                || existingAddress.name !== place.name
                || existingAddress.address !== place.address) {
                await tx.deliveryAddress.update({
                  where: { id: existingAddress.id },
                  data: { externalId: place.externalId, name: place.name, address: place.address }
                });
              }
            } else {
              addressesToCreate.push({
                clientId: client.id,
                externalId: place.externalId,
                name: place.name,
                address: place.address,
                isDefault: existingAddresses.length === 0 && addressesToCreate.length === 0
              });
            }
          }

          if (addressesToCreate.length) {
            const created = await tx.deliveryAddress.createMany({ data: addressesToCreate });
            placesCreated += created.count;
          }

          const desiredCodes = desiredImportedCodesByClient.get(client.id) || new Set();
          for (const place of organization.places) desiredCodes.add(place.externalId);
          desiredImportedCodesByClient.set(client.id, desiredCodes);
        }

        for (const [clientId, desiredCodes] of desiredImportedCodesByClient) {
          const removed = await tx.deliveryAddress.deleteMany({
            where: {
              clientId,
              externalId: { not: null, notIn: Array.from(desiredCodes) }
            }
          });
          placesRemoved += removed.count;
        }

        return { organizationsCreated, organizationsUpdated, placesCreated, placesUpdated, placesRemoved };
      }, { timeout: 300000 });

      audit('client_list_imported', req, {
        targetType: 'client',
        fileName: req.file.originalname,
        ...result
      });
      res.json({ preview: false, committed: true, ...parsed.stats, ...result });
    } catch (err) {
      console.error('Client list upload error:', err);
      res.status(500).json({ error: 'Не удалось импортировать список клиентов' });
    }
  }
);

async function getPriceTemplate(priceType, cache, stats, db = prisma) {
  const key = priceType.toLocaleLowerCase('ru-RU');
  const cached = cache.get(key);
  if (cached) return cached;

  const externalId = priceTypeExternalId(priceType);
  let client = await db.client.findUnique({ where: { externalId } });

  if (!client) {
    client = await db.client.findFirst({
      where: {
        name: priceType,
        OR: [
          { isTemplate: true },
          { description: { contains: 'выгрузки цен' } }
        ]
      }
    });
  }

  if (!client) {
    client = await db.client.create({
      data: {
        externalId,
        name: priceType,
        status: 'active',
        isTemplate: true,
        description: 'Ценовая категория из выгрузки 1С'
      }
    });
    stats.newClients += 1;
  } else if (client.externalId !== externalId || !client.isTemplate || client.status !== 'active') {
    client = await db.client.update({
      where: { id: client.id },
      data: {
        externalId,
        status: 'active',
        isTemplate: true,
        description: client.description || 'Ценовая категория из выгрузки 1С'
      }
    });
  }

  cache.set(key, client);
  return client;
}

async function getProductFromPriceRow(row, productCode, cache, stats, db = prisma) {
  const cached = cache.get(productCode);
  if (cached) return cached;

  const barcode = cellText(row[5]);

  let product = await db.product.findUnique({
    where: { externalId: productCode }
  });

  if (!product && barcode) {
    product = await db.product.findFirst({
      where: { barcode }
    });
  }

  if (!product) {
    stats.missingProducts += 1;
    throw new Error('Товар отсутствует в номенклатуре');
  }

  cache.set(productCode, product);
  return product;
}

router.post(
  '/nomenclature',
  authenticateToken,
  requireRole('admin'),
  spreadsheetUpload.single('file'),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'Файл не загружен' });
      }

      const rows = readWorkbookRows(req.file.buffer);
      if (!rows) {
        return res.status(400).json({ error: 'Файл не содержит листов' });
      }
      const dryRun = String(req.body?.dryRun || '').toLowerCase() === 'true';
      const deactivateMissing = String(req.body?.deactivateMissing || '').toLowerCase() === 'true';

      let imported = 0;
      let updated = 0;
      let skipped = 0;
      const importedCodes = new Set();

      for (const row of rows) {
        if (!Array.isArray(row)) continue;

        const name = cellText(row[1]);
        const code = normalizeProductCode(row[2]);
        const fullName = cellText(row[3]);
        const barcode = cellText(row[5]);

        if (!name || !isProductCode(code)) {
          skipped += 1;
          continue;
        }
        importedCodes.add(code);

        const category = categorize(name);

        const existing = await prisma.product.findUnique({
          where: { externalId: code }
        });

        await prisma.product.upsert({
          where: { externalId: code },
          update: {
            name,
            fullName: fullName || null,
            category,
            barcode: barcode || null,
            isActive: true
          },
          create: {
            externalId: code,
            name,
            fullName: fullName || null,
            category,
            barcode: barcode || null,
            unit: 'шт',
            isActive: true
          }
        });

        if (existing) {
          updated += 1;
        } else {
          imported += 1;
        }
      }

      let deactivated = 0;
      if (deactivateMissing && importedCodes.size > 0) {
        const result = await prisma.product.updateMany({
          where: {
            externalId: { not: null, notIn: Array.from(importedCodes) },
            isActive: true
          },
          data: { isActive: false }
        });
        deactivated = result.count;
      }

      res.json({ imported, updated, skipped, deactivated, replaceCatalog: deactivateMissing });
    } catch (err) {
      console.error('Nomenclature upload error:', err);
      res.status(500).json({ error: 'Ошибка при импорте номенклатуры' });
    }
  }
);

router.post(
  '/orders',
  authenticateToken,
  requireRole('admin'),
  xmlUpload.single('file'),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'Файл не загружен' });
      }

      const xmlString = req.file.buffer.toString('utf-8');
      const result = await ediService.importFromXml(xmlString);

      res.json({
        orderId: result.order.id,
        duplicate: Boolean(result.duplicate),
        matchedClient: result.matchedClient
          ? { id: result.matchedClient.id, name: result.matchedClient.name }
          : null,
        unmatchedItems: result.unmatchedItems,
        totalAmount: result.order.totalAmount
      });
    } catch (err) {
      console.error('Order XML import error:', err);
      res.status(500).json({ error: 'Ошибка при импорте заказа' });
    }
  }
);

router.post(
  '/prices',
  authenticateToken,
  requireRole('admin'),
  spreadsheetUpload.single('file'),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'Файл не загружен' });
      }

      const rows = readWorkbookRows(req.file.buffer);
      if (!rows) {
        return res.status(400).json({ error: 'Файл не содержит листов' });
      }
      const dryRun = String(req.body?.dryRun || '').toLowerCase() === 'true';

      const processImport = async (db) => {
      let processed = 0;
      const errors = [];
      const clientCache = new Map();
      const productCache = new Map();
      const seenPriceTypes = new Set();
      const stats = {
        rows: 0,
        pricePairs: 0,
        updated: 0,
        created: 0,
        zeroPrices: 0,
        deletedZeroPrices: 0,
        skippedRows: 0,
        newClients: 0,
        newProducts: 0,
        missingProducts: 0
      };

      for (let i = 3; i < rows.length; i++) {
        const row = rows[i];
        if (!Array.isArray(row)) continue;

        const productCode = normalizeProductCode(row[1]);
        if (!isProductCode(productCode)) {
          stats.skippedRows += 1;
          continue;
        }

        stats.rows += 1;

        const priceEntries = [];
        for (let col = 6; col < row.length; col += 2) {
          const priceType = cellText(row[col]);
          const rawPrice = row[col + 1];

          if (!priceType && (rawPrice == null || cellText(rawPrice) === '')) continue;
          if (!priceType) {
            errors.push({ row: i + 1, column: col + 1, productCode, message: 'Не указан тип цен' });
            continue;
          }

          const priceVal = parsePrice(rawPrice);
          if (priceVal == null) {
            errors.push({ row: i + 1, column: col + 2, productCode, priceType, message: 'Некорректная цена' });
            continue;
          }

          priceEntries.push({ column: col + 1, priceType, priceVal });
        }

        if (priceEntries.length === 0) continue;

        let product;
        try {
          product = await getProductFromPriceRow(row, productCode, productCache, stats, db);
        } catch (e) {
          errors.push({ row: i + 1, productCode, message: e.message });
          continue;
        }

        for (const { column, priceType, priceVal } of priceEntries) {
          stats.pricePairs += 1;
          seenPriceTypes.add(priceType);

          try {
            const client = await getPriceTemplate(priceType, clientCache, stats, db);

            if (priceVal <= 0) {
              stats.zeroPrices += 1;
              const deleted = await db.clientPrice.deleteMany({
                where: { clientId: client.id, productId: product.id }
              });
              stats.deletedZeroPrices += deleted.count;
              continue;
            }

            const existing = await db.clientPrice.findUnique({
              where: { clientId_productId: { clientId: client.id, productId: product.id } }
            });

            await db.clientPrice.upsert({
              where: { clientId_productId: { clientId: client.id, productId: product.id } },
              update: { price: priceVal, syncedAt: new Date() },
              create: { clientId: client.id, productId: product.id, price: priceVal }
            });

            processed += 1;
            if (existing) stats.updated += 1; else stats.created += 1;
          } catch (e) {
            errors.push({ row: i + 1, column, productCode, priceType, message: e.message });
          }
        }
      }

      const result = {
        processed,
        ...stats,
        priceTypes: seenPriceTypes.size,
        errors: errors.slice(0, 50)
      };
      if (errors.length > 0) throw new PriceImportValidationError(result);

      await db.syncLog.create({
        data: {
          type: 'price_upload',
          status: 'success',
          recordsCount: processed,
          errorMessage: null
        }
      });
      return result;
      };

      const result = await prisma.$transaction(async (tx) => {
        const parsed = await processImport(tx);
        if (dryRun) throw new PriceImportPreview(parsed);
        return parsed;
      }, { timeout: 60000 });
      res.json({ ...result, committed: true, preview: false });
    } catch (err) {
      if (err instanceof PriceImportPreview) {
        return res.json({ ...err.result, committed: false, preview: true });
      }
      if (err instanceof PriceImportValidationError) {
        return res.status(422).json({
          ...err.result,
          committed: false,
          error: 'Файл не применён: исправьте указанные ошибки и загрузите его повторно'
        });
      }
      console.error('Price upload error:', err);
      res.status(500).json({ error: 'Ошибка при загрузке цен' });
    }
  }
);

module.exports = router;
module.exports.__test = {
  readWorkbookRows,
  cellText,
  normalizeProductCode,
  isProductCode,
  parsePrice,
  priceTypeExternalId
};
