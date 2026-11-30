import test from 'node:test';
import assert from 'node:assert/strict';
import { createMessagePassData } from './messagePassData.js';

test('wallet and native catalog load in parallel; reopening shares requests and slow restore cannot block readiness', async () => {
  let walletDone, catalogDone, pendingDone, catalogReads = 0, pendingReads = 0;
  const wallet = new Promise(resolve => { walletDone = resolve; });
  const IAP = {
    getProductItemList: () => { catalogReads++; return new Promise(resolve => { catalogDone = resolve; }); },
    getPendingOrders: () => { pendingReads++; return new Promise(resolve => { pendingDone = resolve; }); },
  };
  const api = { hasSession: () => true, getCurrentUser: () => ({ id: 'a' }), getMessagePassWallet: () => wallet };
  const data = createMessagePassData({ api, getIAP: () => IAP });
  const first = data.prepare(), second = data.prepare(), recovery = data.restore(), anotherRecovery = data.restore();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(catalogReads, 1);
  walletDone({ balance: 0, products: [] });
  catalogDone({ products: [{ sku: 'single', displayAmount: '1,100원' }] });
  assert.equal((await first).products[0].sku, 'single'); await second;
  assert.equal(pendingReads, 1);
  assert.equal(data.peek().products.length, 1);
  await data.prepare(); assert.equal(catalogReads, 1);
  pendingDone({ orders: [] }); await recovery; await anotherRecovery;
});

test('late catalog responses cannot cross accounts; failed catalog reads can retry', async () => {
  let owner = 'a', finish, fail = false, time = 1000;
  const api = { hasSession: () => !!owner, getCurrentUser: () => ({ id: owner }), getMessagePassWallet: async () => ({ balance: 0 }) };
  const IAP = { getProductItemList: () => fail ? Promise.reject(new Error('offline')) : new Promise(resolve => { finish = resolve; }) };
  const data = createMessagePassData({ api, getIAP: () => IAP, now: () => time });
  const old = data.prepare(); await new Promise(resolve => setImmediate(resolve));
  owner = 'b'; assert.equal(data.peek(), null);
  finish({ products: [{ sku: 'old' }] }); await assert.rejects(old, /바뀌었어요/);
  assert.equal(data.peek(), null);
  fail = true; await assert.rejects(data.prepare(), /offline/);
  fail = false; const next = data.prepare(); await new Promise(resolve => setImmediate(resolve));
  finish({ products: [{ sku: 'new' }] }); await next;
  assert.equal(data.peek().owner, 'b');
  time += 300001;
  const refresh = data.prepare(); await new Promise(resolve => setImmediate(resolve));
  finish({ products: [{ sku: 'updated' }] }); await refresh;
  assert.equal(data.peek().products[0].sku, 'updated');
});
