const { Queue, Worker } = require('bullmq');

const MAX_API_URL = 'https://platform-api2.max.ru';
const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
const queueEnabled = process.env.ENABLE_NOTIFICATION_QUEUE === 'true';
let notificationQueue = null;
let worker = null;

function normalizeButton(button) {
  if (!button?.text) return null;

  if (button.type === 'open_app') {
    const webApp = button.web_app || button.webApp || button.url;
    if (!webApp) return null;
    return {
      type: 'open_app',
      text: String(button.text),
      web_app: String(webApp)
    };
  }

  if (button.url) {
    return {
      type: 'link',
      text: String(button.text),
      url: String(button.url)
    };
  }

  return null;
}

function normalizeButtons(buttons) {
  return (buttons || []).map(normalizeButton).filter(Boolean);
}

async function readResponse(response) {
  const text = await response.text();
  let data = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text };
    }
  }

  if (!response.ok) {
    const error = new Error(data.message || data.error || `MAX API returned ${response.status}`);
    error.status = response.status;
    error.response = data;
    throw error;
  }

  return data;
}

const notificationService = {
  async sendMessage({ userId, chatId }, message, buttons = []) {
    if (!process.env.MAX_BOT_TOKEN) {
      console.log(`[NOTIFICATION STUB] Send to ${userId || chatId}: ${message}`);
      return { stub: true };
    }

    const query = new URLSearchParams();
    if (userId) query.set('user_id', String(userId));
    else if (chatId) query.set('chat_id', String(chatId));
    else throw new Error('MAX recipient is required');

    const normalizedButtons = normalizeButtons(buttons);
    const body = { text: message };
    if (normalizedButtons.length > 0) {
      body.attachments = [{
        type: 'inline_keyboard',
        payload: { buttons: [normalizedButtons] }
      }];
    }

    const response = await fetch(`${MAX_API_URL}/messages?${query}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: process.env.MAX_BOT_TOKEN
      },
      body: JSON.stringify(body)
    });

    return readResponse(response);
  },

  async sendPush(maxUserId, message, buttons = []) {
    try {
      return await this.sendMessage({ userId: maxUserId }, message, buttons);
    } catch (err) {
      console.error('MAX push error:', err.message, err.response || '');
      return { error: err.message };
    }
  },

  async sendToMany(maxUserIds, message, buttons = []) {
    for (const maxUserId of [...new Set((maxUserIds || []).filter(Boolean).map(String))]) {
      if (notificationQueue) await notificationQueue.add('notification', { maxUserId, message, buttons });
      else await this.sendPush(maxUserId, message, buttons);
    }
  },

  async sendBotStarted(maxUserId) {
    const miniAppUrl = process.env.MINI_APP_URL;
    if (!miniAppUrl) throw new Error('MINI_APP_URL is not configured');

    return this.sendPush(
      maxUserId,
      'Добро пожаловать! Нажмите кнопку ниже, чтобы открыть каталог и оформить заказ.',
      [{
        type: 'open_app',
        text: 'Открыть приложение',
        web_app: miniAppUrl
      }]
    );
  },

  async notifyNewOrder(order, client, managerMaxUserId) {
    if (!managerMaxUserId) return;
    await this.sendToMany(
      [managerMaxUserId],
      `Новый заказ #${order.id.slice(0, 8)} от ${client.name}\nСумма: ${order.totalAmount} ₽`,
      [{ text: 'Открыть заказ', url: `${process.env.DASHBOARD_URL}/orders/${order.id}` }]
    );
  },

  async notifyStatusChange(clientMaxUserIds, orderId, status, deliveryDate) {
    const statusText = {
      new: 'создан',
      confirmed: 'подтверждён',
      in_production: 'в производстве',
      delivered: 'доставлен',
      cancelled: 'отменён'
    }[status] || status;
    await this.sendToMany(
      Array.isArray(clientMaxUserIds) ? clientMaxUserIds : [clientMaxUserIds],
      `Ваш заказ #${orderId.slice(0, 8)} ${statusText}${deliveryDate ? `\nДоставка: ${deliveryDate}` : ''}`,
      [{ text: 'Детали', url: `${process.env.MINI_APP_URL}/order/${orderId}` }]
    );
  }
};

function selectOrderRecipientMaxUserIds(order) {
  const users = order?.client?.users || [];
  const recipients = [];

  if (order?.createdByUserId) {
    const creator = users.find(user => user.id === order.createdByUserId);
    if (creator?.maxUserId) recipients.push(creator.maxUserId);
  }

  if (recipients.length === 0 && users.length === 0 && order?.client?.maxUserId) {
    recipients.push(order.client.maxUserId);
  }

  return [...new Set(recipients.map(String).filter(Boolean))];
}

if (queueEnabled) {
  try {
    notificationQueue = new Queue('notifications', { connection: { url: redisUrl } });
    worker = new Worker('notifications', async (job) => {
      const { maxUserId, message, buttons } = job.data;
      await notificationService.sendPush(maxUserId, message, buttons);
    }, { connection: { url: redisUrl } });
    worker.on('failed', (job, err) => console.error('Notification failed:', job?.data?.maxUserId, err.message));
  } catch (err) {
    console.warn('[NOTIFICATION] Redis unavailable - using direct push fallback:', err.message);
    notificationQueue = null;
    worker = null;
  }
}

module.exports = {
  MAX_API_URL,
  normalizeButtons,
  selectOrderRecipientMaxUserIds,
  notificationService,
  notificationQueue,
  worker
};
