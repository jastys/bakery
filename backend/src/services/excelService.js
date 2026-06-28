const ExcelJS = require('exceljs');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const excelService = {
  async generateOrdersExport(where = {}) {
    const workbook = new ExcelJS.Workbook();

    const sheet = workbook.addWorksheet('Заказы');
    sheet.columns = [
      { header: '№ Заказа', key: 'order_num', width: 14 },
      { header: 'Дата заказа', key: 'date', width: 14 },
      { header: 'Клиент', key: 'client', width: 30 },
      { header: 'ИНН', key: 'inn', width: 14 },
      { header: 'Товар', key: 'product', width: 30 },
      { header: 'Кол-во', key: 'qty', width: 10 },
      { header: 'Цена', key: 'price', width: 12 },
      { header: 'Сумма', key: 'total', width: 14 },
      { header: 'Менеджер', key: 'manager', width: 20 },
      { header: 'Статус', key: 'status', width: 14 }
    ];

    sheet.getRow(1).font = { bold: true };
    sheet.views = [{ state: 'frozen', ySplit: 1 }];

    const orders = await prisma.order.findMany({
      where,
      include: {
        items: true,
        client: { select: { name: true, inn: true } },
        manager: { select: { name: true } }
      },
      orderBy: { createdAt: 'asc' }
    });

    let rowIndex = 2;
    for (const order of orders) {
      for (const item of order.items) {
        sheet.addRow({
          order_num: order.id.slice(0, 8),
          date: order.createdAt.toLocaleDateString('ru-RU'),
          client: order.client.name,
          inn: order.client.inn || '',
          product: item.productName,
          qty: `${item.quantity} ${'шт'}`,
          price: `${Number(item.price).toFixed(2)} ₽`,
          total: `${Number(item.total).toFixed(2)} ₽`,
          manager: order.manager?.name || '',
          status: order.status
        });
        rowIndex++;
      }
    }

    const statusLabels = {
      new: 'Новый',
      confirmed: 'Подтверждён',
      in_production: 'В производстве',
      delivered: 'Доставлен',
      cancelled: 'Отменён'
    };

    for (let r = 2; r <= rowIndex - 1; r++) {
      const cell = sheet.getCell(`J${r}`);
      cell.value = statusLabels[cell.value] || cell.value;
    }

    sheet.addRow({});
    const totalRow = sheet.addRow({
      product: 'ИТОГО:',
      total: { formula: `SUM(H2:H${rowIndex - 1})` }
    });
    totalRow.font = { bold: true };

    const summarySheet = workbook.addWorksheet('Сводка по клиентам');
    summarySheet.columns = [
      { header: 'Клиент', key: 'client', width: 30 },
      { header: 'Кол-во заказов', key: 'count', width: 16 },
      { header: 'Итого (₽)', key: 'total', width: 16 },
      { header: 'Менеджер', key: 'manager', width: 20 }
    ];
    summarySheet.getRow(1).font = { bold: true };
    summarySheet.views = [{ state: 'frozen', ySplit: 1 }];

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

      summarySheet.addRow({
        client: client?.name || row.clientId,
        count: row._count.id,
        total: Number(row._sum.totalAmount || 0).toFixed(2),
        manager: client?.manager?.name || ''
      });
    }

    const buffer = await workbook.xlsx.writeBuffer();
    return buffer;
  }
};

module.exports = { excelService };
