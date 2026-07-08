const { Router } = require('express');
const multer = require('multer');
const XLSX = require('xlsx');
const prisma = require('../db');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { ediService } = require('../services/ediService');

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }
});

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
  '/nomenclature',
  authenticateToken,
  requireRole('admin'),
  upload.single('file'),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'Файл не загружен' });
      }

      const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
      const sheetName = workbook.SheetNames[0];
      if (!sheetName) {
        return res.status(400).json({ error: 'Файл не содержит листов' });
      }

      const sheet = workbook.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null });

      let imported = 0;
      let updated = 0;

      for (const row of rows) {
        if (!Array.isArray(row)) continue;

        const name = row[1] != null ? String(row[1]).trim() : '';
        const code = row[2] != null ? String(row[2]).trim() : '';
        const barcode = row[5] != null ? String(row[5]).trim() : '';

        if (!name || !code) continue;

        const category = categorize(name);

        const existing = await prisma.product.findUnique({
          where: { externalId: code }
        });

        await prisma.product.upsert({
          where: { externalId: code },
          update: {
            name,
            category,
            barcode: barcode || null
          },
          create: {
            externalId: code,
            name,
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

      res.json({ imported, updated });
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
  upload.single('file'),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'Файл не загружен' });
      }

      const xmlString = req.file.buffer.toString('utf-8');
      const result = await ediService.importFromXml(xmlString);

      res.json({
        orderId: result.order.id,
        matchedClient: result.matchedClient
          ? { id: result.matchedClient.id, name: result.matchedClient.name }
          : null,
        unmatchedItems: result.unmatchedItems,
        totalAmount: result.order.totalAmount
      });
    } catch (err) {
      console.error('Order XML import error:', err);
      res.status(500).json({ error: err.message || 'Ошибка при импорте заказа' });
    }
  }
);

router.post(
  '/prices',
  authenticateToken,
  requireRole('admin'),
  upload.single('file'),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'Файл не загружен' });
      }

      const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
      const sheetName = workbook.SheetNames[0];
      if (!sheetName) {
        return res.status(400).json({ error: 'Файл не содержит листов' });
      }

      const sheet = workbook.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null });

      // Формат: строка 2 — заголовки (Наименование|Код|Ед|Полн|Упаковка|Штрихкод|Тип цен|Цена)
      // строки 3+ — данные
      let processed = 0;
      const errors = [];
      const clientCache = new Map();
      const productCache = new Map();
      const stats = { updated: 0, created: 0, newClients: 0, newProducts: 0 };

      for (let i = 3; i < rows.length; i++) {
        const row = rows[i];
        if (!Array.isArray(row)) continue;

        const productCode = row[1] != null ? String(row[1]).trim() : '';
        const priceType = row[6] != null ? String(row[6]).trim() : '';
        const priceVal = row[7] != null ? Number(row[7]) : NaN;

        if (!productCode || !priceType || isNaN(priceVal) || priceVal <= 0) continue;

        try {
          // клиент по названию типа цен
          let client = clientCache.get(priceType);
          if (!client) {
            client = await prisma.client.findFirst({
              where: { name: { contains: priceType } }
            });
            if (!client) {
              client = await prisma.client.create({
                data: {
                  name: priceType,
                  status: 'active',
                  description: 'Автосоздан из выгрузки цен'
                }
              });
              stats.newClients++;
            }
            clientCache.set(priceType, client);
          }

          // товар по коду — если нет, создаём
          let product = productCache.get(productCode);
          if (!product) {
            product = await prisma.product.findFirst({
              where: { OR: [{ externalId: productCode }, { barcode: productCode }] }
            });
            if (!product) {
              const name = row[0] != null ? String(row[0]).trim() : '';
              const barcode = row[5] != null ? String(row[5]).trim() : '';
              const fullName = row[3] != null ? String(row[3]).trim() : '';
              const packageType = row[4] != null ? String(row[4]).trim() : '';

              product = await prisma.product.create({
                data: {
                  externalId: productCode,
                  name: name || 'Товар ' + productCode,
                  fullName: fullName || null,
                  barcode: barcode || null,
                  packageType: packageType || null,
                  category: categorize(name),
                  unit: 'шт',
                  isActive: true
                }
              });
              stats.newProducts++;
            }
            productCache.set(productCode, product);
          }

          const existing = await prisma.clientPrice.findUnique({
            where: { clientId_productId: { clientId: client.id, productId: product.id } }
          });

          await prisma.clientPrice.upsert({
            where: { clientId_productId: { clientId: client.id, productId: product.id } },
            update: { price: priceVal, syncedAt: new Date() },
            create: { clientId: client.id, productId: product.id, price: priceVal }
          });

          processed++;
          if (existing) stats.updated++; else stats.created++;
        } catch (e) {
          errors.push({ row: i, productCode, priceType, message: e.message });
        }
      }

      await prisma.syncLog.create({
        data: {
          type: 'price_upload',
          status: errors.length > 0 ? 'partial' : 'success',
          recordsCount: processed,
          errorMessage: errors.length > 0 ? JSON.stringify(errors.slice(0, 30)) : null
        }
      });

      res.json({ processed, ...stats, errors: errors.slice(0, 50) });
    } catch (err) {
      console.error('Price upload error:', err);
      res.status(500).json({ error: 'Ошибка при загрузке цен' });
    }
  }
);

module.exports = router;
