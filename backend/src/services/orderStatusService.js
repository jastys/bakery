const { reverseOrderLoyalty } = require('./loyaltyService');

const ORDER_STATUSES = ['new', 'confirmed', 'in_production', 'delivered', 'cancelled'];
const TRANSITIONS = {
  new: ['confirmed', 'cancelled'],
  confirmed: ['in_production', 'cancelled'],
  in_production: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: []
};

class OrderTransitionError extends Error {
  constructor(message) {
    super(message);
    this.name = 'OrderTransitionError';
  }
}

function validateOrderTransition(currentStatus, nextStatus) {
  if (!ORDER_STATUSES.includes(nextStatus)) {
    throw new OrderTransitionError(`Недопустимый статус заказа: ${nextStatus}`);
  }
  if (currentStatus === nextStatus) return false;
  if (!TRANSITIONS[currentStatus]?.includes(nextStatus)) {
    throw new OrderTransitionError(`Нельзя перевести заказ из статуса "${currentStatus}" в "${nextStatus}"`);
  }
  return true;
}

async function updateOrderWithStatus(db, existingOrder, data, include) {
  const statusChanged = data.status ? validateOrderTransition(existingOrder.status, data.status) : false;
  const updated = await db.order.update({
    where: { id: existingOrder.id },
    data,
    ...(include ? { include } : {})
  });

  if (statusChanged && data.status === 'cancelled') {
    await reverseOrderLoyalty(existingOrder, db);
  }

  return { order: updated, statusChanged };
}

module.exports = {
  ORDER_STATUSES,
  TRANSITIONS,
  OrderTransitionError,
  updateOrderWithStatus,
  validateOrderTransition
};
