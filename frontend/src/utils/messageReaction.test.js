import test from 'node:test';
import assert from 'node:assert/strict';
import { saveMessageReaction } from './messageReaction.js';

test('reaction selects immediately while the network is pending, then uses the server-confirmed emoji', async () => {
  const states = [];
  let finish;
  const pending = saveMessageReaction({ emoji: '❤️', update: value => states.push(value), send: () => new Promise(resolve => { finish = resolve; }) });
  assert.deepEqual(states, ['❤️']);
  finish({ reaction: { emoji: '😊' } });
  await pending;
  assert.deepEqual(states, ['❤️', '😊']);
});

test('failed reactions roll back the selection and remain retryable', async () => {
  const states = [];
  await assert.rejects(saveMessageReaction({ emoji: '❤️', update: value => states.push(value), send: async () => { throw new Error('offline'); } }), /offline/);
  assert.deepEqual(states, ['❤️', null]);
  await saveMessageReaction({ emoji: '😊', update: value => states.push(value), send: async () => ({ reaction: { emoji: '😊' } }) });
  assert.deepEqual(states.slice(-2), ['😊', '😊']);
});
