import test from 'node:test';
import assert from 'node:assert/strict';
import { createMessageData } from './messageData.js';
import { createAccountData } from './accountData.js';

function setup() {
  let owner = 'a', time = 1000, receivedCalls = 0;
  const base = {
    hasSession: () => !!owner, getCurrentUser: () => ({ id: owner }),
    getSentMessages: async () => [],
    getReceivedMessageState: async () => { receivedCalls++; return { instagramId: 'me', messages: [{ id: 'm', locked: true, message: null }] }; },
    openReceivedMessage: async () => ({ balance: 0, message: { id: 'm', locked: false, opened: true, message: 'authorized body' } }),
    reactToMessage: async () => ({ reaction: { emoji: '❤️' } }),
    reportMessage: async () => ({ ok: true }),
    verifyInstagramConfirm: async () => ({ ok: true }),
    disconnectInstagramAuth: async () => ({ ok: true }),
    logout: () => { owner = null; },
    withdrawAccount: async () => { owner = null; },
  };
  return { base, api: createMessageData(base, () => time), calls: () => receivedCalls,
    switchOwner: id => { owner = id; }, advance: ms => { time += ms; } };
}

test('recent lists including empty lists are immediately available; refresh deduplicates but does not wait for sent messages', async () => {
  const f = setup();
  f.base.getSentMessages = () => new Promise(() => {});
  const sent = f.api.getSentMessages(); void sent;
  await Promise.all([f.api.getReceivedMessageState(), f.api.getReceivedMessageState()]);
  assert.equal(f.calls(), 1);
  assert.equal(f.api.getCachedMessages().received.messages[0].locked, true);
  assert.equal(f.api.getCachedMessages().sent, undefined);
  await f.api.getReceivedMessageState(); assert.equal(f.calls(), 2);
  f.base.getReceivedMessageState = async () => ({ instagramId: 'me', messages: [] });
  await f.api.getReceivedMessageState();
  assert.deepEqual(f.api.getCachedMessages().received.messages, []);
  f.advance(300001);
  assert.deepEqual(f.api.getCachedMessages(), {});
});

test('opening, reacting and hiding update the next screen snapshot without stale reads resurrecting a message', async () => {
  const f = setup();
  await f.api.getReceivedMessageState();
  let finish;
  f.base.getReceivedMessageState = () => new Promise(resolve => { finish = resolve; });
  const old = f.api.getReceivedMessageState();
  await new Promise(resolve => setImmediate(resolve));
  await f.api.openReceivedMessage('m');
  assert.equal(f.api.getCachedMessages().received.messages[0].opened, true);
  await f.api.reactToMessage('m', '❤️');
  assert.equal(f.api.getCachedMessages().received.messages[0].reactions[0].emoji, '❤️');
  await f.api.reportMessage('m');
  finish({ instagramId: 'me', messages: [{ id: 'm', locked: true, message: null }] });
  assert.deepEqual((await old).messages, []);
  assert.deepEqual(f.api.getCachedMessages().received.messages, []);
});

test('logout, account changes and verification changes cannot reuse another identity or a delayed old response', async () => {
  const f = setup(); await f.api.getReceivedMessageState();
  let finish;
  f.base.getReceivedMessageState = () => new Promise(resolve => { finish = resolve; });
  const old = f.api.getReceivedMessageState(); await new Promise(resolve => setImmediate(resolve));
  f.api.logout(); f.switchOwner('b');
  assert.deepEqual(f.api.getCachedMessages(), {});
  finish({ instagramId: 'old', messages: [{ id: 'private' }] });
  await assert.rejects(old, { code: 'STALE_MESSAGE_READ' });
  assert.deepEqual(f.api.getCachedMessages(), {});
  f.base.getReceivedMessageState = async () => ({ instagramId: 'new', messages: [] });
  await f.api.getReceivedMessageState();
  await f.api.verifyInstagramConfirm(); assert.deepEqual(f.api.getCachedMessages(), {});
  await f.api.getReceivedMessageState();
  await f.api.disconnectInstagramAuth(); assert.deepEqual(f.api.getCachedMessages(), {});
});

test('temporary refresh failures preserve the list, authentication rejection clears it', async () => {
  const f = setup(); await f.api.getReceivedMessageState();
  f.base.getReceivedMessageState = async () => { throw new Error('offline'); };
  await assert.rejects(f.api.getReceivedMessageState(), /offline/);
  assert.equal(f.api.getCachedMessages().received.messages.length, 1);
  f.base.getReceivedMessageState = async () => { throw Object.assign(new Error('rejected'), { status: 403 }); };
  await assert.rejects(f.api.getReceivedMessageState(), { status: 403 });
  assert.deepEqual(f.api.getCachedMessages(), {});
});

test('the shared account wrapper preserves message snapshots without persisting message bodies', async () => {
  const f = setup(), saved = new Map();
  f.base.getRewardSummary = async () => ({ balance: 0, instagram: {}, alarms: {}, checkin: {} });
  const { api } = createAccountData(f.api, { getItem: key => saved.get(key), setItem: (key, value) => saved.set(key, value), removeItem: key => saved.delete(key) });
  await api.getReceivedMessageState();
  await api.openReceivedMessage('m');
  assert.equal(api.getCachedMessages().received.messages[0].message, 'authorized body');
  assert.ok([...saved.values()].every(value => !value.includes('authorized body')));
  api.logout();
  assert.deepEqual(api.getCachedMessages(), {});
});
