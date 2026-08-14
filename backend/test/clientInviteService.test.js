const test = require('node:test');
const assert = require('node:assert/strict');
const { claimClientInvite, hashInviteCode } = require('../src/services/clientInviteService');

test('claims a valid invite for the MAX user in one transaction', async () => {
  const client = { id: 'client-1', name: 'Организация', status: 'active' };
  const invite = {
    id: 'invite-1',
    clientId: client.id,
    role: 'operator',
    deliveryAddressId: 'address-1',
    client
  };
  const createdUsers = [];
  const db = {
    clientUser: { findUnique: async () => null },
    clientInvite: {
      findFirst: async ({ where }) => {
        assert.equal(where.tokenHash, hashInviteCode('invite-code'));
        return invite;
      }
    },
    $transaction: async (callback) => callback({
      clientInvite: { updateMany: async () => ({ count: 1 }) },
      clientUser: {
        create: async ({ data }) => {
          createdUsers.push(data);
          return { id: 'user-1', ...data };
        }
      }
    })
  };

  const result = await claimClientInvite('max-42', 'invite-code', db);

  assert.equal(result.client.id, client.id);
  assert.deepEqual(createdUsers, [{
    clientId: client.id,
    maxUserId: 'max-42',
    role: 'operator',
    deliveryAddressId: 'address-1'
  }]);
});

test('rejects an invite when the MAX account is already linked', async () => {
  const db = {
    clientUser: {
      findUnique: async () => ({
        id: 'user-1',
        maxUserId: 'max-42',
        client: { id: 'client-1', name: 'Организация' }
      })
    }
  };

  await assert.rejects(
    () => claimClientInvite('max-42', 'invite-code', db),
    (error) => error.code === 'MAX_ACCOUNT_ALREADY_LINKED'
  );
});
