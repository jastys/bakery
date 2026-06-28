const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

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
      await this.sendPush(
        managerMaxUserId,
        `Новый заказ #${order.id.slice(0, 8)} от ${client.name}\nСумма: ${order.totalAmount} ₽`,
        [{ text: 'Открыть заказ', url: `${process.env.DASHBOARD_URL}/orders/${order.id}` }]
      );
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
      await this.sendPush(
        clientMaxUserId,
        `Ваш заказ #${orderId.slice(0, 8)} ${statusText}${deliveryDate ? `\nДоставка: ${deliveryDate}` : ''}`,
        [{ text: 'Детали', url: `${process.env.MINI_APP_URL}/order/${orderId}` }]
      );
    }
  }
};

module.exports = { notificationService };
