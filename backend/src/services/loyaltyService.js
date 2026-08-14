async function reverseOrderLoyalty(order, db) {
  if (!order.clientId || order.loyaltyReversedAt) return false;

  const spent = Math.round(Number(order.loyaltyUsed || 0));
  const earned = Math.round(Number(order.loyaltyEarned || 0));
  const delta = spent - earned;

  await db.order.update({
    where: { id: order.id },
    data: { loyaltyReversedAt: new Date() }
  });
  if (delta !== 0) {
    await db.client.update({
      where: { id: order.clientId },
      data: { loyaltyPoints: { increment: delta } }
    });
  }
  if (earned > 0) {
    await db.loyaltyTransaction.create({
      data: { clientId: order.clientId, orderId: order.id, kind: 'earned_reversal', points: -earned }
    });
  }
  if (spent > 0) {
    await db.loyaltyTransaction.create({
      data: { clientId: order.clientId, orderId: order.id, kind: 'spent_refund', points: spent }
    });
  }
  return true;
}

module.exports = { reverseOrderLoyalty };
