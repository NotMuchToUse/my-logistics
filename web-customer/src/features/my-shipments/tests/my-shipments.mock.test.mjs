import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cancelMockPickupRequest } from '../api/my-shipments.mock.ts';

const pending = { kind: 'pickup_request', public_id: 'req-1', request_code: 'R1', status: 'pending', created_at: '2026-11-30 10:00:00', version: 4 };
const reason = 'Customer changed plans';

test('cancel pending owner request validates reason and increments version', () => {
  const updated = cancelMockPickupRequest([pending], 'req-1', reason, 4);
  assert.equal(updated.status, 'cancelled');
  assert.equal(updated.version, 5);
  assert.equal(updated.cancel_reason, reason);
});

test('request belonging to another owner is not found', () => {
  assert.throws(() => cancelMockPickupRequest([], 'req-1', reason, 4), /not found|Không tìm thấy/i);
});

test('non-pending request cannot be cancelled', () => {
  assert.throws(() => cancelMockPickupRequest([{ ...pending, status: 'assigned' }], 'req-1', reason, 4), /pending/);
});

test('missing reason and reason over the storage limit are rejected', () => {
  assert.throws(() => cancelMockPickupRequest([pending], 'req-1', '  ', 4));
  assert.throws(() => cancelMockPickupRequest([pending], 'req-1', 'x'.repeat(256), 4));
  assert.equal(cancelMockPickupRequest([pending], 'req-1', 'x', 4).cancel_reason, 'x');
});

test('stale version returns 409_VERSION_CONFLICT and leaves source unchanged', () => {
  assert.throws(
    () => cancelMockPickupRequest([pending], 'req-1', reason, 3),
    (error) => error.code === '409_VERSION_CONFLICT',
  );
  assert.equal(pending.status, 'pending');
});

test('sequential duplicate cancellation has one success and one rejection', () => {
  const first = cancelMockPickupRequest([pending], 'req-1', reason, 4);
  assert.equal(first.status, 'cancelled');
  assert.throws(() => cancelMockPickupRequest([first], 'req-1', reason, 4), (error) => error.code === '409_VERSION_CONFLICT');
  assert.equal(first.version, 5);
});
