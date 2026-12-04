import test from 'node:test';
import assert from 'node:assert/strict';
import { enqueueOfflineItem, removeSyncedItem, markItemFailed, type OfflineQueueItem } from './offlineQueue';

test('enqueueOfflineItem prevents duplicate idempotency keys', () => {
  let queue: OfflineQueueItem[] = [];
  queue = enqueueOfflineItem(queue, {
    id: '1',
    clientIdempotencyKey: 'KEY-ABC',
    actionType: 'CREATE_SALE',
    branchId: 'b1',
    payload: { total: 5000 },
    createdAt: '2026-12-03T10:00:00Z',
  });
  queue = enqueueOfflineItem(queue, {
    id: '2',
    clientIdempotencyKey: 'KEY-ABC',
    actionType: 'CREATE_SALE',
    branchId: 'b1',
    payload: { total: 5000 },
    createdAt: '2026-12-03T10:00:01Z',
  });
  assert.equal(queue.length, 1);

  queue = markItemFailed(queue, '1', 'Network timeout');
  assert.equal(queue[0].status, 'failed');
  assert.equal(queue[0].attempts, 1);

  queue = removeSyncedItem(queue, '1');
  assert.equal(queue.length, 0);
});
