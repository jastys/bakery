const XLSX = require('@e965/xlsx');
const prisma = require('../db');

function safe(s) {
  if (!s) return s;
  const str = String(s);
  if (/^[=+\-@\t\r]/.test(str)) return "'" + str;
  return str;
}

const excelService = {
  generateOrderExport(order) {
    const workbook = XLSX.utils.book_new();
    const address = order.deliveryAddressText || order.deliveryAddress?.address || '';
    const statusLabels = {
      new: 'Новый',
      confirmed: 'Подтверждён',
      in_production: 'В производстве',
      delivered: 'Доставлен',
      cancelled: 'Отменён'
    };
    const rows = [
      ['ЗАКАЗ', `№ ${order.id.slice(0, 8)}`],
      ['Номер в 1С', safe(order.externalOrderId || '')],
      ['Дата заказа', order.createdAt],
      ['Организация', safe(order.client?.name || '')],
      ['ИНН', safe(order.client?.inn || '')],
      ['Точка доставки', safe(order.deliveryAddress?.name || '')],
      ['Адрес доставки', safe(address)],
      ['Менеджер', safe(order.manager?.name || '')],
      ['Статус', statusLabels[order.status] || safe(order.status)],
      ['Комментарий', safe(order.comment || '')],
      [],
      ['Код', 'Товар', 'Ед. изм.', 'Количество', 'Цена, ₽', 'Сумма, ₽']
    ];

    for (const item of order.items) {
      rows.push([
        safe(item.product?.externalId || ''),
        safe(item.productName),
        safe(item.product?.unit || ''),
        Number(item.quantity),
        Number(item.price),
        Number(item.total)
      ]);
    }

    const firstItemRow = 13;
    const lastItemRow = rows.length;
    rows.push([]);
    rows.push(['', '', '', '', 'ИТОГО:', { t: 'n', f: `SUM(F${firstItemRow}:F${lastItemRow})` }]);

    const sheet = XLSX.utils.aoa_to_sheet(rows, { cellDates: true });
    sheet['!cols'] = [16, 42, 12, 14, 14, 16].map((wch) => ({ wch }));
    sheet['!autofilter'] = { ref: `A12:F${lastItemRow}` };
    sheet['!freeze'] = { xSplit: 0, ySplit: 12 };
    if (sheet.B3) sheet.B3.z = 'dd.mm.yyyy hh:mm';
    for (let row = firstItemRow; row <= lastItemRow; row += 1) {
      if (sheet[`D${row}`]) sheet[`D${row}`].z = '0.###';
      if (sheet[`E${row}`]) sheet[`E${row}`].z = '#,##0.00';
      if (sheet[`F${row}`]) sheet[`F${row}`].z = '#,##0.00';
    }
    const totalCell = sheet[`F${lastItemRow + 2}`];
    if (totalCell) totalCell.z = '#,##0.00';
    XLSX.utils.book_append_sheet(workbook, sheet, 'Заказ');

    return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  },

  async generateOrdersExport(where = {}) {
    const workbook = XLSX.utils.book_new();
    const orderRows = [[
      '№ Заказа',
      'Номер в 1С',
      'Дата заказа',
      'Клиент',
      'ИНН',
      'Товар',
      'Кол-во',
      'Цена',
      'Сумма',
      'Адрес доставки',
      'Менеджер',
      'Статус'
    ]];

    const orders = await prisma.order.findMany({
      where,
      include: {
        items: true,
        deliveryAddress: true,
        client: { select: { name: true, inn: true } },
        manager: { select: { name: true } }
      },
      orderBy: { createdAt: 'asc' }
    });

    const statusLabels = {
      new: 'Новый',
      confirmed: 'Подтверждён',
      in_production: 'В производстве',
      delivered: 'Доставлен',
      cancelled: 'Отменён'
    };

    for (const order of orders) {
      for (const item of order.items) {
        orderRows.push([
          order.id.slice(0, 8),
          safe(order.externalOrderId || ''),
          order.createdAt.toLocaleDateString('ru-RU'),
          safe(order.client.name),
          safe(order.client.inn || ''),
          safe(item.productName),
          Number(item.quantity),
          Number(item.price),
          Number(item.total),
          safe(order.deliveryAddressText || order.deliveryAddress?.address || ''),
          safe(order.manager?.name || ''),
          statusLabels[order.status] || safe(order.status)
        ]);
      }
    }

    const lastDataRow = orderRows.length;
    orderRows.push([]);
    orderRows.push(['', '', '', '', '', 'ИТОГО:', '', '', { t: 'n', f: `SUM(I2:I${lastDataRow})` }]);

    const ordersSheet = XLSX.utils.aoa_to_sheet(orderRows);
    ordersSheet['!cols'] = [14, 18, 14, 30, 14, 30, 10, 12, 14, 34, 20, 14].map((wch) => ({ wch }));
    XLSX.utils.book_append_sheet(workbook, ordersSheet, 'Заказы');

    const summaryRows = [['Клиент', 'Кол-во заказов', 'Итого (₽)', 'Менеджер']];

    const summary = await prisma.order.groupBy({
      by: ['clientId'],
      where,
      _count: { id: true },
      _sum: { totalAmount: true }
    });

    for (const row of summary) {
      const client = await prisma.client.findUnique({
        where: { id: row.clientId },
        include: { manager: { select: { name: true } } }
      });

      summaryRows.push([
        safe(client?.name || row.clientId),
        row._count.id,
        Number(row._sum.totalAmount || 0),
        safe(client?.manager?.name || '')
      ]);
    }

    const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows);
    summarySheet['!cols'] = [30, 16, 16, 20].map((wch) => ({ wch }));
    XLSX.utils.book_append_sheet(workbook, summarySheet, 'Сводка по клиентам');

    return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  }
};

module.exports = { excelService };
