const cron = require('node-cron');
const { syncService } = require('../services/syncService');
const prisma = require('../db');

function setupCronJobs() {
  if (syncService.isConfigured()) {
    cron.schedule('0 */2 * * *', async () => {
      console.log('[CRON] Starting price sync...');
      try {
        await syncService.syncAll();
        console.log('[CRON] Price sync completed');
      } catch (err) {
        console.error('[CRON] Price sync failed:', err.message);
      }
    });
  }

  cron.schedule('0 9 * * *', async () => {
    console.log('[CRON] Checking reminders...');
    try {
      const clients = await prisma.client.findMany({
        where: {
          maxUserId: { not: null },
          orders: {
            some: {}
          }
        },
        include: {
          orders: {
            orderBy: { createdAt: 'desc' },
            take: 5
          }
        }
      });

      for (const client of clients) {
        if (client.orders.length < 3) continue;

        const intervals = [];
        for (let i = 1; i < client.orders.length; i++) {
          const diff = (client.orders[i - 1].createdAt - client.orders[i].createdAt) / (1000 * 60 * 60 * 24);
          intervals.push(diff);
        }

        const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
        if (avgInterval > 10) continue;

        const daysSinceLastOrder = (Date.now() - client.orders[0].createdAt) / (1000 * 60 * 60 * 24);
        if (daysSinceLastOrder >= avgInterval - 1 && daysSinceLastOrder <= avgInterval + 1) {
          const lastOrder = client.orders[0];
          const { notificationService } = require('../services/notificationService');

          await notificationService.sendPush(
            client.maxUserId,
            `Доброе утро! Обычно вы заказываете раз в ${Math.round(avgInterval)} дней. Хотите повторить заказ от ${lastOrder.createdAt.toLocaleDateString('ru-RU')}?`,
            [{ text: 'Открыть заказ', url: `${process.env.MINI_APP_URL}/order/${lastOrder.id}` }]
          );
        }
      }

      console.log('[CRON] Reminders completed');
    } catch (err) {
      console.error('[CRON] Reminders failed:', err.message);
    }
  });

  console.log('Cron jobs initialized');
}

module.exports = { setupCronJobs };
