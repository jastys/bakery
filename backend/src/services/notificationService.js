const { Queue, Worker } = require('bullmq');
const prisma = require('../db');

const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

let notificationQueue = null;
let worker = null;

try {
  notificationQueue = new Queue('notifications', { connection: { url: redisUrl } });
  worker = new Worker('notifications', async (job) => {
    const { maxUserId, message, buttons } = job.data;
    await notificationService.sendPush(maxUserId, message, buttons);
  }, { connection: { url: redisUrl } });
  worker.on('failed', (job, err) => {
    console.error('Notification failed:', job?.data?.maxUserId, err.message);
  });
} catch (err) {
  console.warn('[NOTIFICATION] Redis unavailable — push notifications disabled:', err.message);
}

const notificationService = {
  async sendPush(maxUserId, message, buttons = []) {
    try {
      if (!process.env.MAX_BOT_TOKEN) {
        console.log(`[NOTIFICATION STUB] Send to ${maxUserId}: ${message}`);
        return { stub: true, message: 'Уведомление залогировано (MAX_BOT_TOKEN не настроен)' };
      }

      const response = await fetch('https://api.max.ru/bot/sendMessage', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.MAX_BOT_TOKEN}`
        },
        body: JSON.stringify({
          recipient: { userId: maxUserId },
          body: {
            type: 'inlineKeyboardAttachment',
            text: message,
            payload: { buttons }
          }
        })
      });

      return response.json();
    } catch (err) {
      console.error('Push error:', err);
      return { error: err.message };
    }
  },

  async notifyNewOrder(order, client, managerMaxUserId) {
    if (managerMaxUserId) {
      if (notificationQueue) {
        await notificationQueue.add('newOrder', {
          maxUserId: managerMaxUserId,
          message: `Новый заказ #${order.id.slice(0, 8)} от ${client.name}\nСумма: ${order.totalAmount} ₽`,
          buttons: [{ text: 'Открыть заказ', url: `${process.env.DASHBOARD_URL}/orders/${order.id}` }]
        });
      }
    }
  },

  async notifyStatusChange(clientMaxUserId, orderId, status, deliveryDate) {
    const statusText = {
      new: 'создан',
      confirmed: 'подтверждён',
      in_production: 'в производстве',
      delivered: 'доставлен',
      cancelled: 'отменён'
    }[status] || status;

    if (clientMaxUserId) {
      if (notificationQueue) {
        await notificationQueue.add('statusChange', {
          maxUserId: clientMaxUserId,
          message: `Ваш заказ #${orderId.slice(0, 8)} ${statusText}${deliveryDate ? `\nДоставка: ${deliveryDate}` : ''}`,
          buttons: [{ text: 'Детали', url: `${process.env.MINI_APP_URL}/order/${orderId}` }]
        });
      }
    }
  }
};

module.exports = { notificationService, notificationQueue };
