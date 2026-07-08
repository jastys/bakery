const { XMLParser, XMLBuilder } = require('fast-xml-parser');
const prisma = require('../db');

const parser = new XMLParser({ ignoreAttributes: false, trimValues: true });
const builder = new XMLBuilder({ format: true, ignoreAttributes: false, suppressEmptyNode: true });

const ediService = {
  async importFromXml(xmlString) {
    const doc = parser.parse(xmlString);
    const root = doc['Document-Order'];
    if (!root) throw new Error('Invalid EDI document: missing Document-Order');

    const header = root['Order-Header'] || {};
    const parties = root['Order-Parties'] || {};
    const lines = root['Order-Lines'] || {};

    const buyer = parties.Buyer || {};
    const buyerInn = buyer.TaxID ? String(buyer.TaxID).trim() : null;
    const deliveryPoint = parties.DeliveryPoint || {};

    let client = null;
    if (buyerInn) {
      client = await prisma.client.findFirst({ where: { inn: buyerInn } });
    }

    const orderNumber = header.OrderNumber || ('EDI-' + Date.now());
    const orderDate = header.OrderDate ? new Date(header.OrderDate) : new Date();
    const deliveryDate = header.ExpectedDeliveryDate
      ? new Date(header.ExpectedDeliveryDate)
      : null;

    const items = [];
    const rawLines = Array.isArray(lines.Line) ? lines.Line : (lines.Line ? [lines.Line] : []);

    for (const line of rawLines) {
      const item = line['Line-Item'] || {};
      const barcode = item.EAN ? String(item.EAN).trim() : null;
      const supplierCode = item.SupplierItemCode ? String(item.SupplierItemCode).trim() : null;
      const buyerCode = item.BuyerItemCode ? String(item.BuyerItemCode).trim() : null;
      const description = item.ItemDescription || item.SupplierItemDescription || '';

      let product = null;
      if (barcode) {
        product = await prisma.product.findFirst({ where: { barcode } });
      }
      if (!product && supplierCode) {
        product = await prisma.product.findFirst({ where: { externalId: supplierCode } });
      }
      if (!product && buyerCode) {
        product = await prisma.product.findFirst({ where: { externalId: buyerCode } });
      }

      const quantity = Number(item.OrderedQuantity) || 1;
      const netPrice = Number(item.OrderedUnitNetPrice) || 0;
      const grossPrice = Number(item.OrderedUnitGrossPrice) || 0;
      const taxRate = Number(item.TaxRate) || 0;

      items.push({
        product,
        barcode,
        supplierCode,
        buyerCode,
        productName: product ? product.name : String(description).slice(0, 255),
        quantity,
        netPrice,
        grossPrice,
        taxRate,
        totalNet: Number(item.OrderedNetAmount) || (quantity * netPrice),
        totalGross: Number(item.OrderedGrossAmount) || (quantity * grossPrice)
      });
    }

    const totalNet = Number(header['Order-Summary']?.TotalNetAmount) || items.reduce((s, i) => s + i.totalNet, 0);
    const totalGross = items.reduce((s, i) => s + i.totalGross, 0);

    const order = await prisma.order.create({
      data: {
        clientId: client ? client.id : null,
        status: 'new',
        deliveryDate,
        comment: `EDI импорт: ${orderNumber} от ${orderDate.toLocaleDateString('ru-RU')}`,
        totalAmount: totalGross,
        items: {
          create: items.map(it => ({
            productId: it.product ? it.product.id : null,
            productName: it.productName,
            quantity: it.quantity,
            price: it.grossPrice,
            total: it.totalGross
          }))
        }
      },
      include: {
        items: true,
        client: true
      }
    });

    return {
      order,
      matchedClient: client,
      unmatchedItems: items.filter(i => !i.product).length
    };
  },

  exportOrder(order) {
    const doc = {
      'Document-Order': {
        'Document-Header': {
          DocumentReceiveDateTime: order.createdAt.toISOString(),
          DocumentProcessDateTime: new Date().toISOString(),
          DocumentID: order.id.slice(0, 8),
          DocumentType: 'ORDER'
        },
        'Order-Header': {
          OrderNumber: order.id.slice(0, 8),
          OrderDate: order.createdAt.toISOString().slice(0, 10),
          OrderCurrency: 'RUB',
          ExpectedDeliveryDate: order.deliveryDate
            ? order.deliveryDate.toISOString().slice(0, 10)
            : '',
          Remarks: order.comment || '',
          Discount: 0
        },
        'Order-Parties': {
          Buyer: order.client ? {
            Name: order.client.name,
            TaxID: order.client.inn || '',
            CityName: ''
          } : {},
          Seller: {
            Name: 'Хлебокомбинат',
            TaxID: '',
            CityName: '',
            StreetAndNumber: ''
          },
          DeliveryPoint: {
            Name: '',
            CityName: '',
            StreetAndNumber: ''
          }
        },
        'Order-Lines': {
          Line: (order.items || []).map((item, idx) => ({
            'Line-Item': {
              LineNumber: idx + 1,
              EAN: item.product?.barcode || '',
              SupplierItemCode: item.product?.externalId || '',
              ItemDescription: item.productName,
              OrderedQuantity: item.quantity,
              UnitOfMeasure: item.product?.unit || 'шт',
              OrderedUnitNetPrice: (Number(item.price) / 1.20).toFixed(2),
              OrderedUnitGrossPrice: Number(item.price).toFixed(2),
              OrderedNetAmount: (Number(item.total) / 1.20).toFixed(2),
              OrderedGrossAmount: Number(item.total).toFixed(2),
              TaxRate: 20,
              OrderedTaxAmount: (Number(item.total) - Number(item.total) / 1.20).toFixed(2)
            }
          }))
        },
        'Order-Summary': {
          TotalLines: (order.items || []).length,
          TotalOrderedAmount: (order.items || []).reduce((s, i) => s + i.quantity, 0),
          TotalNetAmount: (Number(order.totalAmount || 0) / 1.20).toFixed(2),
          TotalGrossAmount: Number(order.totalAmount || 0).toFixed(2),
          TotalTaxAmount: (Number(order.totalAmount || 0) - Number(order.totalAmount || 0) / 1.20).toFixed(2)
        }
      }
    };

    return '<?xml version="1.0" encoding="UTF-8"?>\n' + builder.build(doc);
  }
};

module.exports = { ediService };
