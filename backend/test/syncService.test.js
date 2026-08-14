const test = require('node:test');
const assert = require('node:assert/strict');
const { syncService } = require('../src/services/syncService');

test('sync service never reports a fake successful 1C synchronization', async () => {
  assert.equal(syncService.isConfigured(), false);
  const result = await syncService.syncAll();
  assert.equal(result.status, 'manual_required');
});
