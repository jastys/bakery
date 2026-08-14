const test = require('node:test');
const assert = require('node:assert/strict');
const { selectOrderRecipientMaxUserIds } = require('../src/services/notificationService');

test('order notifications go only to the MAX user who created the order', () => {
  const recipients = selectOrderRecipientMaxUserIds({
    createdByUserId: 'u1',
    deliveryAddressId: 'addr1',
    client: {
      maxUserId: 'legacy-owner',
      users: [
        { id: 'u1', maxUserId: 'creator', deliveryAddressId: 'addr1' },
        { id: 'u2', maxUserId: 'same-point', deliveryAddressId: 'addr1' },
        { id: 'u3', maxUserId: 'other-point', deliveryAddressId: 'addr2' },
        { id: 'u4', maxUserId: 'floating-user', deliveryAddressId: null }
      ]
    }
  });

  assert.deepEqual(recipients, ['creator']);
});

test('order notifications keep legacy client max user only when no multi-users exist', () => {
  assert.deepEqual(selectOrderRecipientMaxUserIds({
    createdByUserId: null,
    deliveryAddressId: null,
    client: { maxUserId: 'legacy-owner', users: [] }
  }), ['legacy-owner']);

  assert.deepEqual(selectOrderRecipientMaxUserIds({
    createdByUserId: null,
    deliveryAddressId: null,
    client: {
      maxUserId: 'legacy-owner',
      users: [{ id: 'u1', maxUserId: 'regular-user', deliveryAddressId: null }]
    }
  }), []);
});
