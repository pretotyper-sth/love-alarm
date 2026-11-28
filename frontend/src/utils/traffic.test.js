import test from 'node:test';
import assert from 'node:assert/strict';
import { createClickGate, retryDelay } from './traffic.js';

test('rapid identical clicks are coalesced while different actions stay available', () => {
  const accept = createClickGate();
  assert.equal(accept('alarm', 2500, 100), true);
  for (let i = 101; i < 2600; i++) assert.equal(accept('alarm', 2500, i), false);
  assert.equal(accept('other', 400, 101), true);
  assert.equal(accept('alarm', 2500, 2600), true);
});

test('telemetry retries back off, cap their own delay, and honor longer Retry-After', () => {
  assert.equal(retryDelay(0, null, 0, 0), 5000);
  assert.equal(retryDelay(1, null, 0, 0), 10000);
  assert.equal(retryDelay(100, null, 0, 0), 60000);
  assert.equal(retryDelay(0, '120', 0, 0), 120000);
  assert.equal(retryDelay(0, 'Thu, 01 Jan 1970 00:02:00 GMT', 0, 0), 120000);
  assert.equal(retryDelay(0, 'invalid', 0, 0), 5000);
});
