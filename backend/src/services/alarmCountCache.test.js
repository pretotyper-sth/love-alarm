import test from 'node:test';
import assert from 'node:assert/strict';
import { createAlarmCountCache } from './alarmCountCache.js';

test('count reads share one query, expire, and invalidate after mutation', async () => {
  let time = 0, calls = 0;
  const cache = createAlarmCountCache({ now: () => time });
  const prisma = { alarm: { count: async () => ++calls } };
  assert.deepEqual(await Promise.all(Array.from({ length: 50 }, () => cache.get(prisma, 'same'))), Array(50).fill(1));
  assert.equal(await cache.get(prisma, 'same'), 1);
  time = 3000;
  assert.equal(await cache.get(prisma, 'same'), 2);
  cache.invalidate('same');
  assert.equal(await cache.get(prisma, 'same'), 3);
  assert.equal(await cache.get(prisma, 'different'), 4);
});

test('failed reads are not cached and the cache stays bounded', async () => {
  let calls = 0;
  const cache = createAlarmCountCache({ capacity: 2 });
  const prisma = { alarm: { count: async () => { if (++calls === 1) throw new Error('offline'); return calls; } } };
  await assert.rejects(cache.get(prisma, 'a'), /offline/);
  assert.equal(await cache.get(prisma, 'a'), 2);
  await cache.get(prisma, 'b'); await cache.get(prisma, 'c');
  assert.equal(await cache.get(prisma, 'a'), 5);
});
