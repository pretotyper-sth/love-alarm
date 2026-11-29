import test from 'node:test';
import assert from 'node:assert/strict';
import { createReviewRequester } from './appReview.js';

const DAY = 86400000;
function setup({ supported = true, fail = false, data = new Map(), time = 40 * DAY } = {}) {
  const events = [];
  let calls = 0;
  const request = Object.assign(async () => { calls++; if (fail) throw new Error('native failure'); }, { isSupported: () => supported });
  const dependencies = {
    storage: { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) },
    loadRequest: async () => request,
    log: (name, params) => events.push({ name, params }),
    now: () => time,
  };
  return { dependencies, run: createReviewRequester(dependencies), events, calls: () => calls, data };
}

test('parallel triggers request once and only log a return, never a review completion', async () => {
  const s = setup();
  await Promise.all([s.run('private-account'), s.run('private-account')]);
  assert.equal(s.calls(), 1);
  assert.deepEqual(s.events.map(e => e.name), ['review_prompt_eligible', 'review_request_start', 'review_request_return']);
  assert.equal(s.events.at(-1).params.status, 'result_unavailable');
  assert.equal(JSON.stringify(s.events).includes('private-account'), false);
});

test('30-day cooldown survives a new requester; accounts have independent cooldowns', async () => {
  const s = setup();
  await s.run('a');
  await createReviewRequester(s.dependencies)('a');
  assert.equal(s.calls(), 1);
  assert.equal(s.events.at(-1).params.status, 'cooldown');
  await createReviewRequester({ ...s.dependencies, now: () => 70 * DAY })('a');
  assert.equal(s.calls(), 2);
  await createReviewRequester(s.dependencies)('b');
  assert.equal(s.calls(), 3);
});

test('unsupported hosts skip silently without consuming persistent cooldown', async () => {
  const s = setup({ supported: false });
  await s.run('a'); await s.run('a');
  assert.equal(s.calls(), 0);
  assert.equal(s.data.size, 0);
  assert.equal(s.events.at(-1).params.status, 'unsupported');
});

test('guests, busy context, and a page left during SDK loading never open a native modal', async () => {
  const s = setup();
  await s.run(null); await s.run('a', () => false);
  assert.equal(s.events.length, 0);
  let active = true;
  const run = createReviewRequester({ ...s.dependencies, loadRequest: async () => {
    active = false; return s.dependencies.loadRequest();
  } });
  await run('a', () => active);
  assert.equal(s.calls(), 0);
  assert.equal(s.data.size, 0);
});

test('a capability check without the native bridge is treated as unsupported', async () => {
  const s = setup();
  const run = createReviewRequester({ ...s.dependencies, loadRequest: async () => Object.assign(
    async () => assert.fail('must not invoke native review'),
    { isSupported: () => { throw new Error('native bridge missing'); } },
  ) });
  await run('a');
  assert.equal(s.events.at(-1).params.status, 'unsupported');
  assert.equal(s.data.size, 0);
});

test('storage and native failures remain nonblocking and cannot cause repeated requests', async () => {
  const s = setup({ fail: true });
  await s.run('a'); await s.run('a');
  assert.equal(s.calls(), 1);
  assert.equal(s.events.at(-1).name, 'review_request_fail');
  const run = createReviewRequester({ ...s.dependencies, storage: {
    getItem: () => { throw new Error('storage unavailable'); },
    setItem: () => assert.fail('must not write'),
  } });
  await run('b');
  assert.equal(s.calls(), 1);
  assert.equal(s.events.at(-1).name, 'review_request_fail');
});
