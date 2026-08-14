const crypto = require('crypto');
const prisma = require('../db');

function hashInviteCode(code) {
  return crypto.createHash('sha256').update(String(code)).digest('hex');
}

class InviteClaimError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.code = code;
    Object.assign(this, details);
  }
}

async function claimClientInvite(maxUserId, inviteCode, db = prisma) {
  const normalizedUserId = String(maxUserId || '');
  if (!normalizedUserId || !inviteCode) {
    throw new InviteClaimError('INVITE_INVALID', 'Приглашение недействительно или уже использовано');
  }

  const existingUser = await db.clientUser.findUnique({
    where: { maxUserId: normalizedUserId },
    include: { client: true }
  });
  if (existingUser) {
    throw new InviteClaimError(
      'MAX_ACCOUNT_ALREADY_LINKED',
      `Этот MAX-аккаунт уже подключён к организации «${existingUser.client.name}».`,
      { user: existingUser }
    );
  }

  const invite = await db.clientInvite.findFirst({
    where: {
      tokenHash: hashInviteCode(inviteCode),
      usedAt: null,
      revokedAt: null,
      expiresAt: { gt: new Date() },
      client: { status: 'active' }
    },
    include: { client: true }
  });
  if (!invite) {
    throw new InviteClaimError('INVITE_INVALID', 'Приглашение недействительно или уже использовано');
  }

  try {
    const user = await db.$transaction(async (tx) => {
      const claimed = await tx.clientInvite.updateMany({
        where: { id: invite.id, usedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
        data: { usedAt: new Date() }
      });
      if (claimed.count !== 1) {
        throw new InviteClaimError('INVITE_INVALID', 'Приглашение уже использовано');
      }

      return tx.clientUser.create({
        data: {
          clientId: invite.clientId,
          maxUserId: normalizedUserId,
          role: invite.role,
          deliveryAddressId: invite.deliveryAddressId
        }
      });
    });

    return { client: invite.client, user };
  } catch (error) {
    if (error instanceof InviteClaimError) throw error;
    if (error.code === 'P2002') {
      throw new InviteClaimError('INVITE_INVALID', 'Приглашение уже использовано');
    }
    throw error;
  }
}

module.exports = { claimClientInvite, hashInviteCode, InviteClaimError };
