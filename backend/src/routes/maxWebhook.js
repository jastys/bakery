const crypto = require('crypto');
const { Router } = require('express');
const { notificationService } = require('../services/notificationService');
const { claimClientInvite, InviteClaimError } = require('../services/clientInviteService');

const router = Router();

function secretsMatch(actual, expected) {
  const actualBuffer = Buffer.from(String(actual || ''));
  const expectedBuffer = Buffer.from(String(expected || ''));
  return actualBuffer.length === expectedBuffer.length
    && crypto.timingSafeEqual(actualBuffer, expectedBuffer);
}

router.post('/webhook', async (req, res) => {
  try {
    const expectedSecret = process.env.MAX_WEBHOOK_SECRET;
    if (!expectedSecret) {
      return res.status(503).json({ error: 'MAX webhook is not configured' });
    }

    if (!secretsMatch(req.get('X-Max-Bot-Api-Secret'), expectedSecret)) {
      return res.status(401).json({ error: 'Invalid webhook secret' });
    }

    const update = req.body || {};
    if (update.update_type !== 'bot_started') {
      return res.json({ ok: true });
    }

    const maxUserId = update.user?.user_id;
    if (!maxUserId) {
      return res.status(400).json({ error: 'MAX user_id is missing' });
    }

    if (update.payload) {
      try {
        await claimClientInvite(maxUserId, update.payload);
      } catch (error) {
        if (!(error instanceof InviteClaimError) || error.code !== 'MAX_ACCOUNT_ALREADY_LINKED') {
          const message = error instanceof InviteClaimError
            ? error.message
            : 'Не удалось применить приглашение. Попросите менеджера создать новую ссылку.';
          await notificationService.sendPush(maxUserId, message);
          return res.json({ ok: true });
        }
      }
    }

    const result = await notificationService.sendBotStarted(maxUserId);
    if (result?.error) {
      return res.status(502).json({ error: 'Failed to send MAX welcome message' });
    }

    return res.json({ ok: true });
  } catch (error) {
    console.error('MAX webhook error:', error);
    return res.status(500).json({ error: 'MAX webhook processing failed' });
  }
});

module.exports = router;
