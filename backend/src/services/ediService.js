const { XMLParser, XMLBuilder } = require('fast-xml-parser');
const prisma = require('../db');

const parser = new XMLParser({
  ignoreAttributes: false,
  trimValues: true,
  processEntities: false
});
const builder = new XMLBuilder({ format: true, ignoreAttributes: false, suppressEmptyNode: false });

const VAT_RATE = Number(process.env.VAT_RATE || 20);

function toDate(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function pad2(value) {
  return String(value).padStart(2, '0');
}

function formatDate(value) {
  const date = toDate(value);
  if (!date) return '';
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function formatDateTime(value) {
  const date = toDate(value);
  if (!date) return '';
  return `${formatDate(date)}T${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
}

function numberValue(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function money(value) {
  return numberValue(value).toFixed(2);
}

function quantity(value) {
  const parsed = numberValue(value);
  return Number.isInteger(parsed) ? String(parsed) : String(parsed);
}

function grossToNet(value) {
  return numberValue(value) / (1 + VAT_RATE / 100);
}

function taxFromGross(value) {
  return numberValue(value) - grossToNet(value);
}

function ediUnit(unit) {
  const normalized = String(unit || '').trim().toLowerCase();
  if (normalized.includes('кг') || normalized === 'kg' || normalized === 'kgm') return 'KGM';
  if (normalized.includes('л') || normalized === 'l' || normalized === 'ltr') return 'LTR';
  return 'PCE';
}

function emptyContact() {
  return {
    ContactPerson: '',
    PhoneNumber: '',
    'E-mail': '',
    Web: ''
  };
}

function operatorDetails() {
  return {
    Name: '',
    CodeByBuyer: '',
    TelephoneNumber: '',
    'E-mail': ''
  };
}

function localizationSettings() {
  return {
    PaymentTerms: '',
    DiscountGroup: '',
    AssortmentGroup: ''
  };
}

function baseParty(data = {}) {
  return {
    ILN: data.iln || '',
    CodeBySender: data.codeBySender || '',
    CodeByReceiver: data.codeByReceiver || '',
    Name: data.name || '',
    CodeBySupplier: data.codeBySupplier || data.externalId || '',
    CodeByBuyer: data.codeByBuyer || '',
    TaxID: data.taxId || data.inn || '',
    AccountNumber: data.accountNumber || '',
    UtilizationRegisterNumber: data.utilizationRegisterNumber || '',
    RoomNumber: data.roomNumber || '',
    Housing: data.housing || '',
    HouseNumber: data.houseNumber || '',
    StreetAndNumber: data.streetAndNumber || '',
    CityName: data.cityName || '',
    State: data.state || '',
    PostalCode: data.postalCode || '',
    Country: data.country || 'RU'
  };
}

function extendedParty(data = {}) {
  return {
    ...baseParty(data),
    ...emptyContact(),
    Type: data.type || '',
    District: data.district || '',
    Locality: data.locality || '',
    StateCode: data.stateCode || '',
    AdditionalInformation: data.additionalInformation || ''
  };
}

function buyerParty(client) {
  return {
    ...baseParty({
      name: client?.name || '',
      inn: client?.inn || '',
      externalId: client?.externalId || ''
    }),
    OperatorDetails: operatorDetails(),
    LocalizationSettings: localizationSettings(),
    Type: '',
    District: '',
    Locality: '',
    StateCode: '',
    AdditionalInformation: ''
  };
}

function sellerParty() {
  const seller = {
    name: process.env.SUPPLIER_NAME || 'Хлебокомбинат',
    inn: process.env.SUPPLIER_TAX_ID || '',
    codeBySupplier: process.env.SUPPLIER_CODE || '',
    streetAndNumber: process.env.SUPPLIER_ADDRESS || '',
    cityName: process.env.SUPPLIER_CITY || '',
    state: process.env.SUPPLIER_REGION || '',
    postalCode: process.env.SUPPLIER_POSTAL_CODE || ''
  };

  return {
    ...baseParty(seller),
    SalesRepresentative: {
      SystemUniqueCode: '',
      Name: '',
      TelephoneNumber: '',
      'E-mail': '',
      CodeBySeller: ''
    },
    OperatorDetails: operatorDetails(),
    Type: '',
    District: '',
    Locality: '',
    StateCode: '',
    AdditionalInformation: ''
  };
}

function deliveryParty(order) {
  const deliveryAddress = order.deliveryAddress?.address || order.deliveryAddressText || '';
  const deliveryName = order.deliveryAddress?.name || '';

  return {
    ILN: '',
    SystemID: '',
    CodeBySender: '',
    CodeByReceiver: '',
    Name: deliveryName,
    CodeBySupplier: '',
    CodeByBuyer: '',
    TaxID: order.client?.inn || '',
    AccountNumber: '',
    UtilizationRegisterNumber: '',
    RoomNumber: '',
    Housing: '',
    HouseNumber: '',
    StreetAndNumber: deliveryAddress,
    CityName: '',
    State: '',
    StateCode: '',
    PostalCode: '',
    Country: 'RU',
    TradeFormat: '',
    ...emptyContact(),
    AdditionalInformation: '',
    LocalizationSettings: localizationSettings(),
    Type: '',
    District: '',
    Locality: ''
  };
}

function documentParty(data = {}) {
  return {
    ILN: data.iln || '',
    CodeBySender: data.codeBySender || '',
    CodeByReceiver: data.codeByReceiver || '',
    Name: data.name || '',
    TaxID: data.taxId || ''
  };
}

function referenceElement() {
  return {
    'Reference-Type': '',
    'Reference-Id': '',
    'Reference-Date': '',
    AdditionalData: {
      Content: ''
    }
  };
}

function lineReference() {
  return {
    'Reference-Elements': {
      'Reference-Element': referenceElement()
    }
  };
}

const ediService = {
  async importFromXml(xmlString) {
    if (/<!DOCTYPE|<!ENTITY/i.test(xmlString)) {
      throw new Error('DOCTYPE and custom entities are not allowed');
    }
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

    const source = `edi:${buyerInn || 'unknown'}`;
    const duplicate = await prisma.order.findUnique({
      where: { source_externalOrderId: { source, externalOrderId: String(orderNumber) } },
      include: { items: true, client: true }
    });
    if (duplicate) {
      return {
        order: duplicate,
        matchedClient: duplicate.client,
        unmatchedItems: duplicate.items.filter(item => !item.productId).length,
        duplicate: true
      };
    }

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

    let order;
    try {
      order = await prisma.order.create({
        data: {
          clientId: client ? client.id : null,
          source,
          externalOrderId: String(orderNumber),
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
    } catch (err) {
      if (err.code !== 'P2002') throw err;
      const existing = await prisma.order.findUnique({
        where: { source_externalOrderId: { source, externalOrderId: String(orderNumber) } },
        include: { items: true, client: true }
      });
      if (!existing) throw err;
      return {
        order: existing,
        matchedClient: existing.client,
        unmatchedItems: existing.items.filter(item => !item.productId).length,
        duplicate: true
      };
    }

    return {
      order,
      matchedClient: client,
      unmatchedItems: items.filter(i => !i.product).length
    };
  },

  exportOrder(order) {
    const orderId = String(order.id || Date.now());
    const shortId = orderId.slice(0, 8);
    const createdAt = toDate(order.createdAt) || new Date();
    const processedAt = new Date();
    const deliveryDate = order.deliveryDate || null;
    const buyer = buyerParty(order.client);
    const seller = sellerParty();
    const deliveryPoint = deliveryParty(order);
    const shipFrom = extendedParty({
      name: process.env.SUPPLIER_NAME || 'Хлебокомбинат',
      inn: process.env.SUPPLIER_TAX_ID || '',
      codeBySupplier: process.env.SUPPLIER_CODE || '',
      streetAndNumber: process.env.SUPPLIER_ADDRESS || '',
      cityName: process.env.SUPPLIER_CITY || '',
      state: process.env.SUPPLIER_REGION || '',
      postalCode: process.env.SUPPLIER_POSTAL_CODE || ''
    });
    const payer = {
      ...baseParty({
        name: order.client?.name || '',
        inn: order.client?.inn || '',
        externalId: order.client?.externalId || ''
      }),
      ...emptyContact()
    };

    const lines = (order.items || []).map((item, idx) => {
      const product = item.product || {};
      const orderedQuantity = numberValue(item.quantity);
      const unitGross = numberValue(item.price);
      const lineGross = numberValue(item.total, orderedQuantity * unitGross);
      const unitNet = grossToNet(unitGross);
      const lineNet = grossToNet(lineGross);
      const lineTax = taxFromGross(lineGross);
      const unitOfMeasure = ediUnit(product.unit || 'шт');
      const supplierItemCode = product.externalId || '';
      const ean = product.barcode || '';
      const itemDescription = item.productName || product.name || '';

      return {
        'Line-Item': {
          LineNumber: idx + 1,
          LineType: '1',
          SystemID: supplierItemCode,
          BuyerLineNumber: idx + 1,
          EAN: ean,
          BuyerItemCode: '',
          SupplierItemCode: supplierItemCode,
          GS1DataBar: '',
          ItemDescription: itemDescription,
          SupplierItemDescription: product.fullName || itemDescription,
          Model: '',
          ItemType: '',
          OrderedQuantity: quantity(orderedQuantity),
          RecommendedQuantity: quantity(orderedQuantity),
          OrderedUnitPacksize: '',
          BuyerUnitPacksize: '',
          SupplierUnitPacksize: '',
          UnitWeight: '',
          ItemNumerator: '',
          ItemDenumerator: '',
          OrderedBoxes: '',
          OrderedPallets: '',
          UnitOfMeasure: unitOfMeasure,
          SupplierUnitOfMeasure: unitOfMeasure,
          SupplierStackingCode: '',
          OrderedUnitNetPrice: money(unitNet),
          SupplierUnitNetPrice: money(unitNet),
          OrderedUnitGrossPrice: money(unitGross),
          OrderedNetAmount: money(lineNet),
          OrderedTaxAmount: money(lineTax),
          OrderedGrossAmount: money(lineGross),
          TaxRate: VAT_RATE,
          Discount: '0',
          ExpirationDate: '',
          MaxExpirationDate: '',
          ItemStatusCode: '',
          Remarks: '',
          NetWeight: '',
          GrossWeight: '',
          Volume: '',
          MinOrderedQuantity: '',
          ProdcatVolume: '',
          ProdcatPackSize: '',
          ProdcatPalletSize: '',
          ProdcatUnitNetWeight: '',
          ProdcatWeight: '',
          ExpirationPercent: '',
          ProdcatBoxWeight: '',
          ProdcatPalletWeight: '',
          Caliber: '',
          CountryOfOrigin: '',
          ExpectedDespatchDate: '',
          RequestedDeliveryDate: formatDate(deliveryDate)
        },
        'Line-Delivery': {
          ExpectedDeliveryDate: formatDate(deliveryDate),
          LastExpectedDeliveryDate: formatDate(deliveryDate),
          BuyerLocationCode: order.deliveryAddressId || '',
          SellerLocationCode: ''
        },
        'Line-Control': {
          'Line-UltimateCustomer': {
            ILN: '',
            CodeBySender: '',
            CodeByReceiver: '',
            Name: order.client?.name || '',
            CodeByBuyer: order.client?.externalId || '',
            CodeBySeller: '',
            TaxID: order.client?.inn || '',
            AccountNumber: '',
            UtilizationRegisterNumber: '',
            RoomNumber: '',
            Housing: '',
            HouseNumber: '',
            StreetAndNumber: deliveryPoint.StreetAndNumber,
            CityName: deliveryPoint.CityName,
            State: deliveryPoint.State,
            PostalCode: deliveryPoint.PostalCode,
            Country: deliveryPoint.Country,
            ...emptyContact()
          },
          EanCatalog: ean,
          SupplierItemCodeCatalog: supplierItemCode
        },
        'Package-Identification': {
          'Goods-Identity': {
            Type: '',
            Range: {
              'ID-Begin': '',
              'ID-End': ''
            },
            QuantityPerPack: '',
            BaseUnit: unitOfMeasure,
            PackagingUnit: ''
          }
        },
        'Line-Reference': lineReference(),
        'Line-AdditionalData': {
          Content: ''
        },
        'Line-Contract': {
          ContractNumber: '',
          ContractDate: '',
          'Reference-Elements': {
            'Reference-Element': referenceElement()
          }
        },
        'Package-Measurements': {
          GTIN: ean,
          StrictAcceptance: '',
          MaxPalletWeight: '',
          MaxPalletHeight: '',
          PalletLayers: '',
          UnitsPerBlock: '',
          UnitsPerBox: '',
          UnitsPerLayer: '',
          UnitsPerPallet: '',
          TypePacking: product.packageType || ''
        }
      };
    });

    const totalQuantity = (order.items || []).reduce((sum, item) => sum + numberValue(item.quantity), 0);
    const totalGross = (order.items || []).reduce((sum, item) => {
      const qty = numberValue(item.quantity);
      const price = numberValue(item.price);
      return sum + numberValue(item.total, qty * price);
    }, 0);
    const totalNet = grossToNet(totalGross);
    const totalTax = taxFromGross(totalGross);

    const doc = {
      'Document-Order': {
        'Document-Header': {
          DocumentReceiveDateTime: formatDateTime(createdAt),
          DocumentProcessDateTime: formatDateTime(processedAt),
          DocumentID: shortId,
          DocumentUID: orderId,
          DocumentLink: '',
          DocumentVersion: '1',
          DocumentType: 'ORDER',
          DocumentSource: '',
          OriginalFileName: `order-${shortId}.xml`,
          SenderMessageID: orderId
        },
        'Order-Header': {
          OrderNumber: shortId,
          OrderDate: formatDate(createdAt),
          OrderCurrency: 'RUB',
          Discount: '0',
          ExpectedDeliveryDate: formatDate(deliveryDate),
          ExpectedDeliveryTime: '',
          LastExpectedDeliveryDate: formatDate(deliveryDate),
          LastExpectedDeliveryTime: '',
          PromotionReference: '',
          OrderPaymentDueDate: '',
          OrderPaymentTerms: '',
          DocumentFunctionCode: '9',
          DocumentNameCode: '220',
          Remarks: order.comment || '',
          SpecialInstructions: '',
          'Order-Transport': {
            TermsOfDelivery: '',
            ConveyanceReferenceNumber: '',
            ModeOfTransport: '',
            TemperatureMode: '',
            OperatingShift: ''
          },
          Reference: {
            OrderReferenceNumber: '',
            OrderReferenceDate: '',
            OrderCorrectionDate: '',
            ContractNumber: '',
            ContractDate: '',
            'Reference-Elements': {
              'Reference-Element': referenceElement()
            }
          },
          AdditionalData: {
            Content: ''
          }
        },
        'Document-Parties': {
          Sender: documentParty({
            name: order.client?.name || '',
            taxId: order.client?.inn || ''
          }),
          Receiver: documentParty({
            name: process.env.SUPPLIER_NAME || 'Хлебокомбинат',
            taxId: process.env.SUPPLIER_TAX_ID || ''
          }),
          Creator: {
            SystemUniqueCode: '',
            CodeBySender: '',
            CodeByReceiver: '',
            Name: process.env.SUPPLIER_NAME || 'Хлебокомбинат',
            TelephoneNumber: '',
            'E-mail': '',
            CreationType: ''
          }
        },
        DetailsOfTransport: {
          'Line-Transport': {
            DespatchDateTime: '',
            EndOfDespatchingTime: '',
            DeliveryDateTime: deliveryDate ? `${formatDate(deliveryDate)}T00:00:00` : '',
            EndOfLoadingTime: '',
            TruckQuantity: ''
          }
        },
        'Order-Parties': {
          Buyer: buyer,
          Seller: seller,
          DeliveryPoint: deliveryPoint,
          ShipFrom: shipFrom,
          'ShipFrom-Lines': {
            ShipFrom: shipFrom
          },
          Payer: payer,
          Invoicee: payer,
          UltimateCustomer: {
            ...extendedParty({
              name: order.client?.name || '',
              inn: order.client?.inn || '',
              externalId: order.client?.externalId || '',
              streetAndNumber: deliveryPoint.StreetAndNumber,
              cityName: deliveryPoint.CityName,
              state: deliveryPoint.State,
              postalCode: deliveryPoint.PostalCode
            })
          }
        },
        'Order-Lines': {
          Line: lines
        },
        'Order-Summary': {
          TotalLines: lines.length,
          TotalOrderedAmount: quantity(totalQuantity),
          TotalNetAmount: money(totalNet),
          TotalGrossAmount: money(totalGross),
          TotalTaxAmount: money(totalTax),
          TotalNetWeight: '',
          TotalGrossWeight: '',
          TotalPalletAmount: '',
          TotalVolume: ''
        },
        'Document-Attachments': {
          'Document-File': {
            'Attachment-Type': '',
            'Content-Type': '',
            'Content-Encoding': '',
            'File-Name': '',
            Content: ''
          }
        }
      }
    };

    return '<?xml version="1.0" encoding="UTF-8"?>\n' + builder.build(doc);
  }
};

module.exports = { ediService };
