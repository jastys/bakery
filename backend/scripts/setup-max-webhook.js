require('dotenv').config();

const API_URL = 'https://platform-api2.max.ru';
const token = process.env.MAX_BOT_TOKEN;
const secret = process.env.MAX_WEBHOOK_SECRET;

if (!token) throw new Error('MAX_BOT_TOKEN is required');
if (!process.env.MINI_APP_URL && !process.env.MAX_WEBHOOK_URL) {
  throw new Error('MINI_APP_URL or MAX_WEBHOOK_URL is required');
}
const webhookUrl = process.env.MAX_WEBHOOK_URL
  || new URL('/api/max/webhook', process.env.MINI_APP_URL).toString();
if (!/^[A-Za-z0-9_-]{5,256}$/.test(secret || '')) {
  throw new Error('MAX_WEBHOOK_SECRET must contain 5-256 letters, digits, underscores or hyphens');
}
if (!webhookUrl.startsWith('https://')) {
  throw new Error('MAX webhook URL must use HTTPS');
}

async function request(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      Authorization: token,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers
    }
  });
  const text = await response.text();
  let data = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text };
    }
  }
  if (!response.ok || data.success === false) {
    throw new Error(data.message || data.error || `MAX API returned ${response.status}`);
  }
  return data;
}

async function main() {
  const current = await request('/subscriptions');
  const subscriptions = current.subscriptions || [];

  for (const subscription of subscriptions) {
    await request(`/subscriptions?url=${encodeURIComponent(subscription.url)}`, { method: 'DELETE' });
    console.log(`Removed old webhook: ${subscription.url}`);
  }

  await request('/subscriptions', {
    method: 'POST',
    body: JSON.stringify({
      url: webhookUrl,
      update_types: ['bot_started'],
      secret
    })
  });

  console.log(`MAX webhook configured: ${webhookUrl}`);
}

main().catch((error) => {
  console.error(`MAX webhook setup failed: ${error.message}`);
  process.exit(1);
});
